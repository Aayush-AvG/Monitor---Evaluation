import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

type RouteContext = {
  params: Promise<{
    outputId: string;
    assignmentId: string;
  }>;
};

const revokeSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  const access = await requireAdmin();

  if (!access.authorized) {
    return access.response;
  }

  const { outputId, assignmentId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = revokeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "A revocation reason of at least 3 characters is required.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const existing = await prisma.outputAssignment.findFirst({
    where: {
      id: assignmentId,
      outputId,
      organizationId: access.admin.organizationId,
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
        },
      },
      output: {
        select: {
          title: true,
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Assignment not found." },
      { status: 404 },
    );
  }

  if (existing.revokedAt) {
    return NextResponse.json(
      { error: "This assignment has already been revoked." },
      { status: 409 },
    );
  }

  try {
    const revokedAt = new Date();

    const assignment = await prisma.$transaction(async (tx) => {
      const updated = await tx.outputAssignment.update({
        where: {
          id: existing.id,
        },
        data: {
          revokedAt,
          revokedById: access.admin.id,
          revocationReason: parsed.data.reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: access.admin.id,
          action: "OUTPUT_ASSIGNMENT_REVOKED",
          entityType: "OUTPUT_ASSIGNMENT",
          entityId: existing.id,
          beforeData: {
            userId: existing.userId,
            userName: existing.user.fullName,
            role: existing.role,
            outputId,
            outputTitle: existing.output.title,
            endAt: existing.endAt?.toISOString() ?? null,
          },
          afterData: {
            revokedAt: revokedAt.toISOString(),
            revokedById: access.admin.id,
            reason: parsed.data.reason,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      assignment,
    });
  } catch (error) {
    console.error(
      "[MEN Output Assignments] Revoke failed:",
      error,
    );

    return NextResponse.json(
      { error: "Unable to revoke Output assignment." },
      { status: 500 },
    );
  }
}