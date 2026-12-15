
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

const allowedStatuses = [
  "PENDING",
  "ON_HOLD",
  "ACCEPTED",
  "DECLINED",
  "APPEALED",
  "CLOSED",
] as const;

type ApplicationStatus = (typeof allowedStatuses)[number];

export async function GET(request: NextRequest) {
  try {
    const access = await requireAdmin();

    if (!access.authorized) {
      return access.response;
    }

    const searchParams = request.nextUrl.searchParams;
    const requestedStatus = searchParams.get("status");
    const search = searchParams.get("q")?.trim() ?? "";

    const status =
      requestedStatus &&
      allowedStatuses.includes(requestedStatus as ApplicationStatus)
        ? (requestedStatus as ApplicationStatus)
        : null;

    const parsedLimit = Number(searchParams.get("limit") ?? 50);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(Math.floor(parsedLimit), 1), 100)
      : 50;

    const where = {
      organizationId: access.admin.organizationId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            applicant: {
              OR: [
                {
                  fullName: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  email: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  username: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            },
          }
        : {}),
    };

    const organizationId = access.admin.organizationId;

    const [applications, pending, onHold, accepted, declined, appealed, closed, total] =
      await prisma.$transaction([
        prisma.onboardingApplication.findMany({
          where,
          take: limit,
          orderBy: { submittedAt: "desc" },
          select: {
            id: true,
            status: true,
            applicantNote: true,
            decisionNote: true,
            holdUntil: true,
            submittedAt: true,
            reviewedAt: true,
            applicant: {
              select: {
                id: true,
                fullName: true,
                username: true,
                email: true,
                avatarUrl: true,
                accountStatus: true,
                createdAt: true,
              },
            },
            reviewedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
            appeal: {
              select: {
                id: true,
                status: true,
                submittedAt: true,
              },
            },
          },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "PENDING" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "ON_HOLD" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "ACCEPTED" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "DECLINED" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "APPEALED" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId, status: "CLOSED" },
        }),

        prisma.onboardingApplication.count({
          where: { organizationId },
        }),
      ]);

    const summary = {
      total,
      pending,
      onHold,
      accepted,
      declined,
      appealed,
      closed,
    };

    return NextResponse.json({
      applications,
      summary,
      pagination: {
        limit,
        returned: applications.length,
        total,
      },
    });
  } catch (error) {
    console.error("[MEALL Admin] Failed to load onboarding applications:", error);

    return NextResponse.json(
      { error: "Unable to load onboarding applications." },
      { status: 500 },
    );
  }
}
