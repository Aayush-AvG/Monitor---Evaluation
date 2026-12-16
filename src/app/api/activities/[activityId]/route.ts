
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";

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
          priority: { archivedAt: null },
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
              name: true,
              priority: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
      assignedTo: {
        select: { id: true, fullName: true, email: true },
      },
      creator: {
        select: { id: true, fullName: true },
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
    access.canWork && activity.assignedToId === access.userId;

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

  if ("error" in result) return result.error;

  const history = await prisma.auditLog.findMany({
    where: {
      entityType: "ACTIVITY",
      entityId: activityId,
    },
    include: {
      actor: {
        select: { id: true, fullName: true },
      },
    },
    orderBy: { createdAt: "desc" },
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

  if ("error" in result) return result.error;

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid activity update.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const { activity, access, isAssignedEmployee } = result;
  const canManage = access.isAdmin || access.canLead;

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { error: "No changes were provided." },
      { status: 400 },
    );
  }

  if (!canManage) {
    const allowedKeys = ["status", "progressNote"];
    const submittedKeys = Object.keys(data);

    if (
      !isAssignedEmployee ||
      submittedKeys.some((key) => !allowedKeys.includes(key))
    ) {
      return NextResponse.json(
        { error: "You can only update progress on activities assigned to you." },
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
    const employeeAssignment = await prisma.outputAssignment.findFirst({
      where: {
        organizationId: access.organizationId,
        outputId: activity.project.outputId,
        userId: data.assignedToId,
        role: "EMPLOYEE",
        revokedAt: null,
        startAt: { lte: new Date() },
        OR: [{ endAt: null }, { endAt: { gt: new Date() } }],
        user: { accountStatus: "ACTIVE" },
      },
      select: { id: true },
    });

    if (!employeeAssignment) {
      return NextResponse.json(
        { error: "The selected person is not an active Employee assigned to this Output." },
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
    if (data.title !== undefined) updateData.title = data.title;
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
    const updatedActivity = await tx.activity.update({
      where: { id: activityId },
      data: updateData,
      include: {
        assignedTo: {
          select: { id: true, fullName: true, email: true },
        },
        creator: {
          select: { id: true, fullName: true },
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
      ...(data.progressNote ? { progressNote: data.progressNote } : {}),
    };

    await tx.auditLog.create({
      data: {
        actorId: access.userId,
        action: data.progressNote
          ? "ACTIVITY_PROGRESS_UPDATED"
          : "ACTIVITY_UPDATED",
        entityType: "ACTIVITY",
        entityId: activityId,
        beforeData,
        afterData,
      },
    });

    return updatedActivity;
  });

  return NextResponse.json({ activity: updated });
}
