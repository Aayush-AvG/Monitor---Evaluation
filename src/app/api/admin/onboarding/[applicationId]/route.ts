
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

type RouteContext = {
  params: Promise<{
    applicationId: string;
  }>;
};

const APPEAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const decisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    note: z.string().trim().max(2000).optional(),
  }),
  z.object({
    action: z.literal("decline"),
    note: z.string().trim().min(1).max(2000),
  }),
  z.object({
    action: z.literal("hold"),
    note: z.string().trim().min(1).max(2000),
    holdUntil: z.string().datetime(),
  }),
]);

const reviewableStatuses = ["PENDING", "ON_HOLD"] as const;

export async function GET(
  _request: NextRequest,
  { params }: RouteContext,
) {
  try {
    const access = await requireAdmin();

    if (!access.authorized) {
      return access.response;
    }

    const { applicationId } = await params;

    const application = await prisma.onboardingApplication.findFirst({
      where: {
        id: applicationId,
        organizationId: access.admin.organizationId,
      },
      include: {
        applicant: {
          select: {
            id: true,
            fullName: true,
            username: true,
            email: true,
            phone: true,
            avatarUrl: true,
            accountStatus: true,
            emailVerified: true,
            createdAt: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        appeal: {
          include: {
            reviewedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ application });
  } catch (error) {
    console.error("[MEN Admin] Failed to load application:", error);

    return NextResponse.json(
      { error: "Unable to load application details." },
      { status: 500 },
    );
  }
}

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
    const parsed = decisionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid decision details.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const decision = parsed.data;

    if (
      decision.action === "hold" &&
      new Date(decision.holdUntil).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "The hold expiry must be in the future." },
        { status: 400 },
      );
    }

    const existing = await prisma.onboardingApplication.findFirst({
      where: {
        id: applicationId,
        organizationId: access.admin.organizationId,
      },
      select: {
        id: true,
        status: true,
        decisionNote: true,
        holdUntil: true,
        appealDeadlineAt: true,
        userId: true,
        applicant: {
          select: {
            accountStatus: true,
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
      !reviewableStatuses.includes(
        existing.status as (typeof reviewableStatuses)[number],
      )
    ) {
      return NextResponse.json(
        {
          error:
            "This application is no longer in a reviewable state. Declined and closed applications cannot be reopened.",
        },
        { status: 409 },
      );
    }

    if (
      existing.applicant.accountStatus !== "PENDING" &&
      existing.applicant.accountStatus !== "ON_HOLD"
    ) {
      return NextResponse.json(
        {
          error: "The applicant account is no longer in a reviewable state.",
        },
        { status: 409 },
      );
    }

    const now = new Date();
    const appealDeadlineAt =
      decision.action === "decline"
        ? new Date(now.getTime() + APPEAL_WINDOW_MS)
        : null;

    const nextApplicationStatus =
      decision.action === "approve"
        ? "ACCEPTED"
        : decision.action === "decline"
          ? "DECLINED"
          : "ON_HOLD";

    const nextAccountStatus =
      decision.action === "approve"
        ? "ACTIVE"
        : decision.action === "decline"
          ? "DECLINED"
          : "ON_HOLD";

    const result = await prisma.$transaction(async (tx) => {
      const update = await tx.onboardingApplication.updateMany({
        where: {
          id: applicationId,
          organizationId: access.admin.organizationId,
          status: { in: [...reviewableStatuses] },
        },
        data: {
          status: nextApplicationStatus,
          decisionNote:
            decision.note !== undefined
              ? decision.note || null
              : existing.decisionNote,
          holdUntil:
            decision.action === "hold"
              ? new Date(decision.holdUntil)
              : null,
          appealDeadlineAt,
          reviewedById: access.admin.id,
          reviewedAt: now,
        },
      });

      if (update.count !== 1) {
        throw new Error("APPLICATION_REVIEW_CONFLICT");
      }

      await tx.user.update({
        where: { id: existing.userId },
        data: {
          accountStatus: nextAccountStatus,
          ...(decision.action === "approve"
            ? {
                approvedAt: now,
                approvedById: access.admin.id,
              }
            : {}),
        },
      });

      // A pending applicant may already have a Better Auth session.
      // Remove it when access is denied or placed on hold.
      if (nextAccountStatus !== "ACTIVE") {
        await tx.session.deleteMany({
          where: { userId: existing.userId },
        });
      }

      if (decision.action === "approve") {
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
          // Preserve an existing role instead of downgrading it.
          update: {},
        });
      }

      const actionNames = {
        approve: "ONBOARDING_APPLICATION_APPROVED",
        decline: "ONBOARDING_APPLICATION_DECLINED",
        hold: "ONBOARDING_APPLICATION_PUT_ON_HOLD",
      } as const;

      await tx.auditLog.create({
        data: {
          actorId: access.admin.id,
          action: actionNames[decision.action],
          entityType: "ONBOARDING_APPLICATION",
          entityId: applicationId,
          beforeData: {
            applicationStatus: existing.status,
            accountStatus: existing.applicant.accountStatus,
            holdUntil: existing.holdUntil?.toISOString() ?? null,
            appealDeadlineAt:
              existing.appealDeadlineAt?.toISOString() ?? null,
          },
          afterData: {
            applicationStatus: nextApplicationStatus,
            accountStatus: nextAccountStatus,
            holdUntil:
              decision.action === "hold" ? decision.holdUntil : null,
            appealDeadlineAt: appealDeadlineAt?.toISOString() ?? null,
          },
          metadata: {
            note: decision.note ?? null,
            applicantId: existing.userId,
          },
          ipAddress:
            request.headers
              .get("x-forwarded-for")
              ?.split(",")[0]
              ?.trim() ?? null,
          userAgent: request.headers.get("user-agent"),
        },
      });

      return {
        action: decision.action,
        applicationStatus: nextApplicationStatus,
        accountStatus: nextAccountStatus,
        appealDeadlineAt: appealDeadlineAt?.toISOString() ?? null,
      };
    });

    return NextResponse.json({
      success: true,
      ...result,
      message:
        decision.action === "approve"
          ? "Applicant approved successfully."
          : decision.action === "decline"
            ? "Application declined. The applicant has seven days to appeal."
            : "Application placed on hold.",
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "APPLICATION_REVIEW_CONFLICT"
    ) {
      return NextResponse.json(
        {
          error:
            "This application was changed by another administrator. Refresh and try again.",
        },
        { status: 409 },
      );
    }

    console.error("[MEN Admin] Application decision failed:", error);

    return NextResponse.json(
      { error: "Unable to process the application decision." },
      { status: 500 },
    );
  }
}