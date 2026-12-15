
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const appealSchema = z.object({
  note: z.string().trim().min(20).max(2000),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "You must be signed in to submit an appeal." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = appealSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Please provide an appeal note between 20 and 2,000 characters.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const now = new Date();

    const application = await prisma.onboardingApplication.findUnique({
      where: {
        userId: session.user.id,
      },
      select: {
        id: true,
        status: true,
        appealDeadlineAt: true,
        appeal: {
          select: {
            id: true,
          },
        },
        applicant: {
          select: {
            accountStatus: true,
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json(
        { error: "No onboarding application was found." },
        { status: 404 },
      );
    }

    if (
      application.status !== "DECLINED" ||
      application.applicant.accountStatus !== "DECLINED"
    ) {
      return NextResponse.json(
        { error: "This application is not eligible for an appeal." },
        { status: 409 },
      );
    }

    if (application.appeal) {
      return NextResponse.json(
        { error: "An appeal has already been submitted for this application." },
        { status: 409 },
      );
    }

    if (
      !application.appealDeadlineAt ||
      application.appealDeadlineAt.getTime() <= now.getTime()
    ) {
      return NextResponse.json(
        { error: "The seven-day appeal period has expired." },
        { status: 410 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Conditional update prevents two simultaneous requests from
      // creating an appeal after the application has changed.
      const updated = await tx.onboardingApplication.updateMany({
        where: {
          id: application.id,
          userId: session.user.id,
          status: "DECLINED",
          appealDeadlineAt: { gt: now },
          appeal: { is: null },
       applicant: {
  is: {
    accountStatus: "DECLINED",
  },
},
        },
        data: {
          status: "APPEALED",
        },
      });

      if (updated.count !== 1) {
        throw new Error("APPEAL_SUBMISSION_CONFLICT");
      }

      const appeal = await tx.onboardingAppeal.create({
        data: {
          applicationId: application.id,
          note: parsed.data.note,
          status: "SUBMITTED",
        },
        select: {
          id: true,
          status: true,
          submittedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ONBOARDING_APPEAL_SUBMITTED",
          entityType: "ONBOARDING_APPEAL",
          entityId: appeal.id,
          beforeData: {
            applicationStatus: "DECLINED",
            accountStatus: "DECLINED",
          },
          afterData: {
            applicationStatus: "APPEALED",
            accountStatus: "DECLINED",
            appealStatus: "SUBMITTED",
          },
          metadata: {
            applicationId: application.id,
          },
          ipAddress:
            request.headers
              .get("x-forwarded-for")
              ?.split(",")[0]
              ?.trim() ?? null,
          userAgent: request.headers.get("user-agent"),
        },
      });

      return appeal;
    });

    return NextResponse.json(
      {
        success: true,
        appeal: result,
        message:
          "Your appeal has been submitted. Your account will remain restricted while it is reviewed.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "APPEAL_SUBMISSION_CONFLICT"
    ) {
      return NextResponse.json(
        {
          error:
            "Your application has changed or an appeal has already been submitted. Refresh the page and check its status.",
        },
        { status: 409 },
      );
    }

    // The unique applicationId constraint is the final one-appeal safeguard.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An appeal has already been submitted for this application." },
        { status: 409 },
      );
    }

    console.error("[MEN Auth] Appeal submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit your appeal right now." },
      { status: 500 },
    );
  }
}
