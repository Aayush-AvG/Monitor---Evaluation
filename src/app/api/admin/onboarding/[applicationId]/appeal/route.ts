
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

type RouteContext = {
  params: Promise<{
    applicationId: string;
  }>;
};

const appealDecisionSchema = z.object({
  action: z.enum(["accept", "decline"]),
  note: z.string().trim().max(2000).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const access = await requireAdmin();

    if (!access.authorized) {
      return access.response;
    }

    const { applicationId } = await params;

    const body = await request.json().catch(() => null);
    const parsed = appealDecisionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid appeal decision.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const decision = parsed.data;
    const now = new Date();
    const accepting = decision.action === "accept";

    const existing = await prisma.onboardingApplication.findFirst({
      where: {
        id: applicationId,
        organizationId: access.admin.organizationId,
      },
      select: {
        id: true,
        status: true,
        userId: true,
        applicant: {
          select: {
            accountStatus: true,
          },
        },
        appeal: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 },
      );
    }

    if (
      existing.status !== "APPEALED" ||
      existing.applicant.accountStatus !== "DECLINED" ||
      existing.appeal?.status !== "SUBMITTED"
    ) {
      return NextResponse.json(
        {
          error:
            "This appeal has already been reviewed or is no longer eligible for review.",
        },
        { status: 409 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const appealStatus = accepting ? "ACCEPTED" : "DECLINED";
      const applicationStatus = accepting ? "ACCEPTED" : "CLOSED";
      const accountStatus = accepting ? "ACTIVE" : "DECLINED";

      const appealUpdate = await tx.onboardingAppeal.updateMany({
        where: {
          id: existing.appeal!.id,
          applicationId,
          status: "SUBMITTED",
        },
        data: {
          status: appealStatus,
          reviewedById: access.admin.id,
          reviewedAt: now,
          decisionNote: decision.note || null,
        },
      });

      if (appealUpdate.count !== 1) {
        throw new Error("APPEAL_ALREADY_REVIEWED");
      }

      const applicationUpdate = await tx.onboardingApplication.updateMany({
        where: {
          id: applicationId,
          organizationId: access.admin.organizationId,
          status: "APPEALED",
          applicant: {
            is: {
              accountStatus: "DECLINED",
            },
          },
          appeal: {
            is: {
              status: appealStatus,
            },
          },
        },
        data: {
          status: applicationStatus,
          ...(accepting ? { appealDeadlineAt: null } : {}),
        },
      });

      if (applicationUpdate.count !== 1) {
        throw new Error("APPLICATION_STATE_CHANGED");
      }

      if (accepting) {
        const userUpdate = await tx.user.updateMany({
          where: {
            id: existing.userId,
            accountStatus: "DECLINED",
          },
          data: {
            accountStatus: "ACTIVE",
            approvedAt: now,
            approvedById: access.admin.id,
          },
        });

        if (userUpdate.count !== 1) {
          throw new Error("APPLICANT_STATE_CHANGED");
        }

        // Ensure the accepted applicant has organization membership.
        await tx.organizationMember.upsert({
          where: {
            organizationId_userId: {
              organizationId: access.admin.organizationId,
              userId: existing.userId,
            },
          },
          create: {
            organizationId: access.admin.organizationId,
            userId: existing.userId,
            role: "MEMBER",
          },
          update: {},
        });
      } else {
        // Keep a declined applicant signed out even if an old session exists.
        await tx.session.deleteMany({
          where: { userId: existing.userId },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: access.admin.id,
          action: accepting
            ? "ONBOARDING_APPEAL_ACCEPTED"
            : "ONBOARDING_APPEAL_DECLINED",
          entityType: "OnboardingApplication",
          entityId: applicationId,
          beforeData: {
            applicationStatus: "APPEALED",
            appealStatus: "SUBMITTED",
            accountStatus: "DECLINED",
          },
          afterData: {
            applicationStatus,
            appealStatus,
            accountStatus,
          },
          metadata: {
            decisionNote: decision.note || null,
          },
        },
      });

      return {
        applicationStatus,
        appealStatus,
        accountStatus,
      };
    });

    return NextResponse.json({
      success: true,
      message: accepting
        ? "Appeal accepted. The applicant has been approved and their account is now active."
        : "Appeal declined. The application has been closed and is eligible for immediate applicant cleanup.",
      result,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "APPEAL_ALREADY_REVIEWED",
        "APPLICATION_STATE_CHANGED",
        "APPLICANT_STATE_CHANGED",
      ].includes(error.message)
    ) {
      return NextResponse.json(
        {
          error:
            "The appeal or applicant status changed before this decision could be saved. Refresh and review the application again.",
        },
        { status: 409 },
      );
    }

    console.error("[MEN Admin] Failed to review onboarding appeal:", error);

    return NextResponse.json(
      { error: "Unable to save the appeal decision." },
      { status: 500 },
    );
  }
}