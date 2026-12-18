import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getProjectAccess, getStrategyAccess } from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

type RouteContext = {
  params: Promise<{ activityId: string }>;
};

const updateSchema = z.object({
  assigneeIds: z.array(z.string().min(1)).max(50),
  primaryAssigneeId: z.string().min(1).nullable(),
  expectedVersion: z.number().int().min(1),
}).refine(
  (data) =>
    data.primaryAssigneeId === null ||
    data.assigneeIds.includes(data.primaryAssigneeId),
  {
    message: "The primary assignee must be included in the assigned team.",
    path: ["primaryAssigneeId"],
  },
).refine(
  (data) => new Set(data.assigneeIds).size === data.assigneeIds.length,
  {
    message: "An assignee cannot be selected more than once.",
    path: ["assigneeIds"],
  },
);

async function getAssignmentAccess(
  request: NextRequest,
  activityId: string,
  requireLead = false,
) {
  const base = await getStrategyAccess(request);

  if (!base.authorized) {
    return { response: base.response };
  }

  const activity = await prisma.activity.findFirst({
    where: {
      id: activityId,
      project: {
        organizationId: base.organizationId,
        archivedAt: null,
        output: {
          archivedAt: null,
          priority: { archivedAt: null },
        },
      },
    },
    select: {
      id: true,
      projectId: true,
      version: true,
      assignedToId: true,
    },
  });

  if (!activity) {
    return {
      response: NextResponse.json(
        { error: "Activity not found." },
        { status: 404 },
      ),
    };
  }

  const access = await getProjectAccess(request, activity.projectId);

  if (!access.authorized) {
    return { response: access.response };
  }

  if (
    (requireLead && !access.canLead) ||
    (!requireLead && !access.canLead && !access.canWork)
  ) {
    return {
      response: NextResponse.json(
        { error: "You do not have permission to view these assignments." },
        { status: 403 },
      ),
    };
  }

  return { activity, access };
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getAssignmentAccess(request, activityId);

  if (result.response) return result.response;

  const { activity } = result;

  const [assignments, availableMembers] = await Promise.all([
    prisma.activityAssignment.findMany({
      where: {
        activityId,
        removedAt: null,
      },
      select: {
        id: true,
        userId: true,
        isPrimary: true,
        assignedAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: [
        { isPrimary: "desc" },
        { assignedAt: "asc" },
      ],
    }),

    prisma.projectMember.findMany({
      where: {
        projectId: activity.projectId,
        leftAt: null,
        user: { accountStatus: "ACTIVE" },
      },
      select: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  return NextResponse.json({
    assignments,
    availableMembers: availableMembers.map((row) => row.user),
    primaryAssigneeId: activity.assignedToId,
    version: activity.version,
  });
}

export async function PUT(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getAssignmentAccess(request, activityId, true);

  if (result.response) return result.response;

  const { activity, access } = result;

  const parsed = updateSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid Activity assignment data.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (data.assigneeIds.length === 0 && data.primaryAssigneeId !== null) {
    return NextResponse.json(
      { error: "A primary assignee must be part of the assigned team." },
      { status: 400 },
    );
  }

  if (data.assigneeIds.length > 0 && !data.primaryAssigneeId) {
    return NextResponse.json(
      { error: "Select one primary accountable assignee." },
      { status: 400 },
    );
  }

  const eligibleMembers = await prisma.projectMember.findMany({
    where: {
      projectId: activity.projectId,
      userId: { in: data.assigneeIds },
      leftAt: null,
      user: { accountStatus: "ACTIVE" },
    },
    select: { userId: true },
  });

  if (eligibleMembers.length !== data.assigneeIds.length) {
    return NextResponse.json(
      {
        error: "Every assignee must be an active member of this Project.",
      },
      { status: 400 },
    );
  }

  const existingAssignments = await prisma.activityAssignment.findMany({
    where: { activityId, removedAt: null },
    select: {
      userId: true,
      isPrimary: true,
    },
  });

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const versionUpdate = await tx.activity.updateMany({
        where: {
          id: activityId,
          version: data.expectedVersion,
        },
        data: {
          assignedToId: data.primaryAssigneeId,
          version: { increment: 1 },
        },
      });

      if (versionUpdate.count !== 1) {
        return { kind: "VERSION_CONFLICT" as const };
      }

      const now = new Date();
      const existingIds = new Set(
        existingAssignments.map((item) => item.userId),
      );

      await tx.activityAssignment.updateMany({
        where: {
          activityId,
          removedAt: null,
          userId: { notIn: data.assigneeIds.length ? data.assigneeIds : ["__none__"] },
        },
        data: {
          removedAt: now,
          removedById: access.userId,
          isPrimary: false,
        },
      });

      for (const userId of data.assigneeIds) {
        await tx.activityAssignment.upsert({
          where: {
            activityId_userId: { activityId, userId },
          },
          create: {
            activityId,
            userId,
            isPrimary: userId === data.primaryAssigneeId,
            assignedById: access.userId,
          },
          update: {
            isPrimary: userId === data.primaryAssigneeId,
            removedAt: null,
            removedById: null,
            ...(existingIds.has(userId) ? {} : {
              assignedAt: now,
              assignedById: access.userId,
            }),
          },
        });
      }

      const afterAssignments = data.assigneeIds.map((userId) => ({
        userId,
        isPrimary: userId === data.primaryAssigneeId,
      }));

      await writeAuditLog(tx, {
        actorId: access.userId,
        actorRole: access.isAdmin
          ? "ADMIN"
          : access.membershipRole ?? "LEAD",
        action: "ACTIVITY_ASSIGNMENTS_UPDATED",
        entityType: "ACTIVITY",
        entityId: activityId,
        scopeType: "PROJECT",
        scopeId: activity.projectId,
        beforeData: {
          assignedToId: activity.assignedToId,
          assignments: existingAssignments,
          version: activity.version,
        },
        afterData: {
          assignedToId: data.primaryAssigneeId,
          assignments: afterAssignments,
          version: data.expectedVersion + 1,
        },
      });

      return {
        kind: "SUCCESS" as const,
        version: data.expectedVersion + 1,
      };
    });

    if (updated.kind === "VERSION_CONFLICT") {
      return NextResponse.json(
        {
          error: "This Activity has changed since you opened it. Refresh and try again.",
          code: "VERSION_CONFLICT",
        },
        { status: 409 },
      );
    }

    const assignments = await prisma.activityAssignment.findMany({
      where: { activityId, removedAt: null },
      select: {
        id: true,
        userId: true,
        isPrimary: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: [
        { isPrimary: "desc" },
        { assignedAt: "asc" },
      ],
    });

    return NextResponse.json({
      success: true,
      assignments,
      primaryAssigneeId: data.primaryAssigneeId,
      version: updated.version,
    });
  } catch (error) {
    console.error("[MEN Activity Assignments] Update failed:", error);
    return NextResponse.json(
      { error: "Unable to update Activity assignments." },
      { status: 500 },
    );
  }
}