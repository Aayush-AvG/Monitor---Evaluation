
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

const reviewSchema = z.object({
  entryId: z.string().min(1),
  status: z.enum(["APPROVED", "REJECTED", "REVISION_REQUESTED"]),
  reviewNote: z.string().trim().max(2000).nullable().optional(),
});

type RouteContext = {
  params: Promise<{ logId: string }>;
};

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) return access.response;

  const { logId } = await context.params;
  const parsed = reviewSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid review submission.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = parsed.data;

  const entry = await prisma.timeEntry.findFirst({
    where: {
      id: data.entryId,
      dailyWorkLogId: logId,
      archivedAt: null,
    },
    select: {
      id: true,
      projectId: true,
      status: true,
      minutes: true,
      dailyWorkLogId: true,
    },
  });

  if (!entry || !entry.dailyWorkLogId) {
    return NextResponse.json(
      { error: "Work allocation not found." },
      { status: 404 },
    );
  }

  const projectAccess = await getProjectAccess(request, entry.projectId);

  if (!projectAccess.authorized) return projectAccess.response;

  if (!projectAccess.isAdmin && !projectAccess.canLead) {
    return NextResponse.json(
      { error: "Only a Project Lead or Admin can review this allocation." },
      { status: 403 },
    );
  }

  if (entry.status !== "SUBMITTED") {
    return NextResponse.json(
      { error: "Only submitted allocations can be reviewed." },
      { status: 409 },
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedEntry = await tx.timeEntry.update({
      where: { id: entry.id },
      data: {
        status: data.status,
        reviewNote: data.reviewNote || null,
        reviewedAt: new Date(),
        reviewedById: access.userId,
        editedById: access.userId,
      },
    });

    const remaining = await tx.timeEntry.findMany({
      where: {
        dailyWorkLogId: logId,
        archivedAt: null,
      },
      select: {
        status: true,
      },
    });

    const statuses = remaining.map((item) => item.status);

    let parentStatus:
      | "SUBMITTED"
      | "APPROVED"
      | "REJECTED"
      | "REVISION_REQUESTED" = "SUBMITTED";

    if (statuses.length > 0 && statuses.every((status) => status === "APPROVED")) {
      parentStatus = "APPROVED";
    } else if (statuses.some((status) => status === "REVISION_REQUESTED")) {
      parentStatus = "REVISION_REQUESTED";
    } else if (
      statuses.length > 0 &&
      statuses.every((status) => status === "APPROVED" || status === "REJECTED")
    ) {
      parentStatus = "REJECTED";
    }

    await tx.dailyWorkLog.update({
      where: { id: logId },
      data: {
        status: parentStatus,
        version: { increment: 1 },
        reviewedAt: new Date(),
        reviewedById: access.userId,
        reviewNote: data.reviewNote || null,
      },
    });

    await writeAuditLog(tx, {
      actorId: access.userId,
      actorRole: access.isAdmin ? "ADMIN" : "LEAD",
      action: `TIME_ALLOCATION_${data.status}`,
      entityType: "TIME_ENTRY",
      entityId: entry.id,
      scopeType: "PROJECT",
      scopeId: entry.projectId,
      beforeData: {
        status: entry.status,
      },
      afterData: {
        status: updatedEntry.status,
        reviewNote: updatedEntry.reviewNote,
        reviewedById: access.userId,
      },
    });

    return {
      entry: updatedEntry,
      parentStatus,
    };
  });

  return NextResponse.json({
    success: true,
    status: result.entry.status,
    dailyWorkLogStatus: result.parentStatus,
  });
}
