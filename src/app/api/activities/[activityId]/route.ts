
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

const activityStatuses = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "BLOCKED",
  "CANCELLED",
] as const;

const updateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(activityStatuses).optional(),
  assignedToId: z.string().trim().nullable().optional(),
  startDate: z.string().date().nullable().optional(),
  dueDate: z.string().date().nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(100000).nullable().optional(),
  progressNote: z.string().trim().min(1).max(2000).optional(),
  expectedVersion: z.number().int().min(1),
});

type RouteContext = {
  params: Promise<{ activityId: string }>;
};

async function getAccessibleActivity(
  request: NextRequest,
  activityId: string,
) {
  const base = await getStrategyAccess(request);

  if (!base.authorized) {
    return { error: base.response };
  }

  const activity = await prisma.activity.findFirst({
    where: {
      id: activityId,
      project: {
        organizationId: base.organizationId,
        archivedAt: null,
        output: {
          archivedAt: null,
          priority: {
            archivedAt: null,
          },
        },
      },
    },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          outputId: true,
          output: {
            select: {
              id: true,
              title: true,
              priority: {
                select: {
                  id: true,
                  title: true,
                },
              },
            },
          },
        },
      },
      assignments: {
        where: {
          removedAt: null,
        },
        select: {
          userId: true,
        },
      },
      assignedTo: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      creator: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
  });

  if (!activity) {
    return {
      error: NextResponse.json(
        { error: "Activity not found." },
        { status: 404 },
      ),
    };
  }

  const access = await getProjectAccess(request, activity.projectId);

  if (!access.authorized) {
    return { error: access.response };
  }

  const isAssignedEmployee =
    access.canWork &&
    (
      activity.assignedToId === access.userId ||
      activity.assignments.some(
        (assignment) => assignment.userId === access.userId,
      )
    );

  if (!access.isAdmin && !access.canLead && !isAssignedEmployee) {
    return {
      error: NextResponse.json(
        { error: "You do not have access to this activity." },
        { status: 403 },
      ),
    };
  }

  return { activity, access, isAssignedEmployee };
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getAccessibleActivity(request, activityId);

  if ("error" in result) {
    return result.error;
  }

  const history = await prisma.auditLog.findMany({
    where: {
      entityType: "ACTIVITY",
      entityId: activityId,
    },
    include: {
      actor: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 30,
  });

  return NextResponse.json({
    activity: result.activity,
    history,
    permissions: {
      isAdmin: result.access.isAdmin,
      canLead: result.access.canLead,
      canWork: result.isAssignedEmployee,
      canEdit: result.access.isAdmin || result.access.canLead,
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getAccessibleActivity(request, activityId);

  if ("error" in result) {
    return result.error;
  }

  const parsed = updateSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid activity update.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const { activity, access, isAssignedEmployee } = result;
  const canManage = access.isAdmin || access.canLead;

  const submittedChanges = Object.keys(data).filter(
    (key) => key !== "expectedVersion",
  );

  if (submittedChanges.length === 0) {
    return NextResponse.json(
      { error: "No changes were provided." },
      { status: 400 },
    );
  }

  if (activity.version !== data.expectedVersion) {
    return NextResponse.json(
      {
        error:
          "This Activity has changed since you loaded it. Reload and try again.",
        code: "VERSION_CONFLICT",
        currentVersion: activity.version,
      },
      { status: 409 },
    );
  }

  if (!canManage) {
    const allowedKeys = ["status", "progressNote"];

    if (
      !isAssignedEmployee ||
      submittedChanges.some((key) => !allowedKeys.includes(key))
    ) {
      return NextResponse.json(
        {
          error:
            "You can only update progress on activities assigned to you.",
        },
        { status: 403 },
      );
    }

    if (
      data.status &&
      !["IN_PROGRESS", "COMPLETED", "BLOCKED"].includes(data.status)
    ) {
      return NextResponse.json(
        { error: "That status change is not permitted." },
        { status: 403 },
      );
    }
  }

  if (
    data.startDate !== undefined &&
    data.dueDate !== undefined &&
    data.startDate &&
    data.dueDate &&
    new Date(data.dueDate) < new Date(data.startDate)
  ) {
    return NextResponse.json(
      { error: "The due date cannot be earlier than the start date." },
      { status: 400 },
    );
  }

  const nextStartDate =
    data.startDate !== undefined
      ? data.startDate
      : activity.startDate?.toISOString().slice(0, 10) ?? null;

  const nextDueDate =
    data.dueDate !== undefined
      ? data.dueDate
      : activity.dueDate?.toISOString().slice(0, 10) ?? null;

  if (
    nextStartDate &&
    nextDueDate &&
    new Date(nextDueDate) < new Date(nextStartDate)
  ) {
    return NextResponse.json(
      { error: "The due date cannot be earlier than the start date." },
      { status: 400 },
    );
  }

  if (canManage && data.assignedToId !== undefined && data.assignedToId) {
    const projectMember = await prisma.projectMember.findFirst({
      where: {
        projectId: activity.projectId,
        leftAt: null,
        userId: data.assignedToId,
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: {
        id: true,
      },
    });

    if (!projectMember) {
      return NextResponse.json(
        {
          error:
            "The selected person is not an active member of this Project.",
        },
        { status: 400 },
      );
    }
  }

  const updateData: {
    title?: string;
    description?: string | null;
    status?: (typeof activityStatuses)[number];
    assignedToId?: string | null;
    startDate?: Date | null;
    dueDate?: Date | null;
    estimatedMinutes?: number | null;
    completedAt?: Date | null;
  } = {};

  if (canManage) {
    if (data.title !== undefined) {
      updateData.title = data.title;
    }

    if (data.description !== undefined) {
      updateData.description = data.description || null;
    }

    if (data.assignedToId !== undefined) {
      updateData.assignedToId = data.assignedToId || null;
    }

    if (data.startDate !== undefined) {
      updateData.startDate = data.startDate
        ? new Date(`${data.startDate}T00:00:00.000Z`)
        : null;
    }

    if (data.dueDate !== undefined) {
      updateData.dueDate = data.dueDate
        ? new Date(`${data.dueDate}T00:00:00.000Z`)
        : null;
    }

    if (data.estimatedMinutes !== undefined) {
      updateData.estimatedMinutes = data.estimatedMinutes;
    }
  }

  if (data.status !== undefined) {
    updateData.status = data.status;
    updateData.completedAt =
      data.status === "COMPLETED"
        ? activity.status === "COMPLETED" && activity.completedAt
          ? activity.completedAt
          : new Date()
        : null;
  }

  const beforeData = {
    title: activity.title,
    description: activity.description,
    status: activity.status,
    assignedToId: activity.assignedToId,
    startDate: activity.startDate?.toISOString() ?? null,
    dueDate: activity.dueDate?.toISOString() ?? null,
    estimatedMinutes: activity.estimatedMinutes,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const updateResult = await tx.activity.updateMany({
      where: {
        id: activityId,
        version: data.expectedVersion,
      },
      data: {
        ...updateData,
        version: {
          increment: 1,
        },
      },
    });

    if (updateResult.count === 0) {
      return null;
    }

    const updatedActivity = await tx.activity.findUniqueOrThrow({
      where: {
        id: activityId,
      },
      include: {
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        creator: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    const afterData = {
      title: updatedActivity.title,
      description: updatedActivity.description,
      status: updatedActivity.status,
      assignedToId: updatedActivity.assignedToId,
      startDate: updatedActivity.startDate?.toISOString() ?? null,
      dueDate: updatedActivity.dueDate?.toISOString() ?? null,
      estimatedMinutes: updatedActivity.estimatedMinutes,
      version: updatedActivity.version,
      ...(data.progressNote
        ? { progressNote: data.progressNote }
        : {}),
    };

    await writeAuditLog(tx, {
      actorId: access.userId,
      actorRole: access.isAdmin
        ? "ADMIN"
        : access.membershipRole ?? "MEMBER",
      action: data.progressNote
        ? "ACTIVITY_PROGRESS_UPDATED"
        : "ACTIVITY_UPDATED",
      entityType: "ACTIVITY",
      entityId: activityId,
      scopeType: "PROJECT",
      scopeId: activity.projectId,
      beforeData: {
        ...beforeData,
        version: activity.version,
      },
      afterData,
    });

    return updatedActivity;
  });

  if (!updated) {
    return NextResponse.json(
      {
        error:
          "This Activity was updated by someone else. Reload and try again.",
        code: "VERSION_CONFLICT",
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    activity: updated,
  });
}
