
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

const allocationSchema = z.object({
  id: z.string().optional(),
  projectId: z.string().min(1),
  activityId: z.string().nullable().optional(),
  minutes: z.number().int().min(1).max(1440),
  description: z.string().trim().max(2000).nullable().optional(),
});

const saveSchema = z.object({
  date: z.string().date(),
  expectedVersion: z.number().int().min(1).optional(),
  ownerId: z.string().optional(),
  submit: z.boolean().default(false),
  allocations: z.array(allocationSchema).min(1).max(30),
});

function dateValue(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) return access.response;

  const params = request.nextUrl.searchParams;
  const view = params.get("view") === "team" ? "team" : "personal";
  const from = params.get("from");
  const to = params.get("to");

  const memberships = access.isAdmin
    ? []
    : await prisma.projectMember.findMany({
        where: {
          userId: access.userId,
          leftAt: null,
        },
        select: {
          projectId: true,
          role: true,
        },
      });

  const leadProjectIds = memberships
    .filter((item) => item.role === "LEAD")
    .map((item) => item.projectId);

  const canViewTeam = access.isAdmin || leadProjectIds.length > 0;

  if (view === "team" && !canViewTeam) {
    return NextResponse.json(
      { error: "You do not have permission to view team work logs." },
      { status: 403 },
    );
  }

  const dateFilter = {
    ...(from ? { gte: dateValue(from) } : {}),
    ...(to ? { lte: dateValue(to) } : {}),
  };

  const logs = await prisma.dailyWorkLog.findMany({
    where: {
      ...(view === "personal"
        ? { userId: access.userId }
        : access.isAdmin
          ? {
              user: {
                organizationMemberships: {
                  some: {
                    organizationId: access.organizationId,
                  },
                },
              },
            }
          : {
              entries: {
                some: {
                  archivedAt: null,
                  projectId: { in: leadProjectIds },
                },
              },
            }),
      ...(from || to ? { date: dateFilter } : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
        },
      },
      entries: {
        where: {
          archivedAt: null,
          ...(view === "team" && !access.isAdmin
            ? { projectId: { in: leadProjectIds } }
            : {}),
        },
        include: {
          project: {
            select: {
              id: true,
              name: true,
            },
          },
          activity: {
            select: {
              id: true,
              title: true,
            },
          },
          editor: {
            select: {
              id: true,
              fullName: true,
            },
          },
          reviewer: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
        orderBy: {
          createdAt: "asc",
        },
      },
    },
    orderBy: [
      { date: "desc" },
      { updatedAt: "desc" },
    ],
    take: 100,
  });

  const projects = await prisma.project.findMany({
    where: {
      organizationId: access.organizationId,
      archivedAt: null,
      ...(access.isAdmin
        ? {}
        : {
            memberships: {
              some: {
                userId: access.userId,
                leftAt: null,
              },
            },
          }),
    },
    select: {
      id: true,
      name: true,
      activities: {
        where: {
          status: {
            not: "CANCELLED",
          },
        },
        select: {
          id: true,
          title: true,
          status: true,
        },
        orderBy: {
          title: "asc",
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  return NextResponse.json({
    logs,
    projects,
    canViewTeam,
    isAdmin: access.isAdmin,
  });
}

export async function POST(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) return access.response;

  const parsed = saveSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid work log.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const ownerId = data.ownerId ?? access.userId;

  if (ownerId !== access.userId && !access.isAdmin) {
    return NextResponse.json(
      { error: "You can only create or edit your own work log." },
      { status: 403 },
    );
  }

  if (data.allocations.reduce((sum, item) => sum + item.minutes, 0) > 1440) {
    return NextResponse.json(
      { error: "A daily work log cannot contain more than 24 hours." },
      { status: 400 },
    );
  }

  if (new Set(data.allocations.map((item) => item.id).filter(Boolean)).size !==
      data.allocations.filter((item) => item.id).length) {
    return NextResponse.json(
      { error: "An allocation was included more than once." },
      { status: 400 },
    );
  }

  const owner = await prisma.user.findFirst({
    where: {
      id: ownerId,
      accountStatus: "ACTIVE",
      organizationMemberships: {
        some: {
          organizationId: access.organizationId,
        },
      },
    },
    select: {
      id: true,
    },
  });

  if (!owner) {
    return NextResponse.json(
      { error: "The selected employee is not an active organization member." },
      { status: 400 },
    );
  }

  const projectIds = [...new Set(data.allocations.map((item) => item.projectId))];

  for (const projectId of projectIds) {
    const projectAccess = await getProjectAccess(request, projectId);

    if (!projectAccess.authorized) return projectAccess.response;

    if (!projectAccess.canWork && !access.isAdmin) {
      return NextResponse.json(
        { error: "You are not an active member of one of the selected Projects." },
        { status: 403 },
      );
    }
  }

  for (const allocation of data.allocations) {
    if (allocation.activityId) {
      const activity = await prisma.activity.findFirst({
        where: {
          id: allocation.activityId,
          projectId: allocation.projectId,
        },
        select: {
          id: true,
        },
      });

      if (!activity) {
        return NextResponse.json(
          { error: "An Activity does not belong to its selected Project." },
          { status: 400 },
        );
      }
    }
  }

  const logDate = dateValue(data.date);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.dailyWorkLog.findUnique({
      where: {
        userId_date: {
          userId: ownerId,
          date: logDate,
        },
      },
      include: {
        entries: {
          where: {
            archivedAt: null,
          },
        },
      },
    });

    if (existing) {
      if (
        data.expectedVersion === undefined ||
        existing.version !== data.expectedVersion
      ) {
        return { kind: "conflict" as const };
      }

      if (
        !access.isAdmin &&
        ownerId === access.userId &&
        !["DRAFT", "REVISION_REQUESTED"].includes(existing.status)
      ) {
        return { kind: "locked" as const };
      }
    }

    const existingEntries = existing?.entries ?? [];
    const existingIds = new Set(existingEntries.map((entry) => entry.id));

    for (const allocation of data.allocations) {
      if (allocation.id && !existingIds.has(allocation.id)) {
        return { kind: "invalid_entry" as const };
      }
    }

    const beforeData = existing
      ? {
          status: existing.status,
          version: existing.version,
          allocations: existingEntries.map((entry) => ({
            id: entry.id,
            projectId: entry.projectId,
            activityId: entry.activityId,
            minutes: entry.minutes,
            description: entry.description,
            status: entry.status,
          })),
        }
      : null;

    const nextStatus = data.submit ? "SUBMITTED" : "DRAFT";

    const log = existing
      ? await tx.dailyWorkLog.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
            submittedAt: data.submit ? new Date() : null,
            updatedById: access.userId,
            reviewedAt: null,
            reviewedById: null,
            reviewNote: null,
            version: { increment: 1 },
          },
        })
      : await tx.dailyWorkLog.create({
          data: {
            userId: ownerId,
            organizationId: access.organizationId,
            date: logDate,
            status: nextStatus,
            submittedAt: data.submit ? new Date() : null,
            updatedById: access.userId,
          },
        });

    const retainedIds = new Set(
      data.allocations
        .map((item) => item.id)
        .filter((id): id is string => Boolean(id)),
    );

    await tx.timeEntry.updateMany({
      where: {
        dailyWorkLogId: log.id,
        archivedAt: null,
        ...(retainedIds.size
          ? { id: { notIn: [...retainedIds] } }
          : {}),
      },
      data: {
        archivedAt: new Date(),
        editedById: access.userId,
      },
    });

  for (const allocation of data.allocations) {
  const updateEntryData = {
    projectId: allocation.projectId,
    activityId: allocation.activityId || null,
    date: logDate,
    minutes: allocation.minutes,
    description: allocation.description || null,
    status: nextStatus,
    editedById: access.userId,
    reviewedAt: null,
    reviewedById: null,
    reviewNote: null,
  } satisfies Prisma.TimeEntryUncheckedUpdateInput;

  if (allocation.id) {
    await tx.timeEntry.update({
      where: {
        id: allocation.id,
      },
      data: updateEntryData,
    });
  } else {
    const createEntryData = {
      ...updateEntryData,
      userId: ownerId,
      dailyWorkLogId: log.id,
    } satisfies Prisma.TimeEntryUncheckedCreateInput;

    await tx.timeEntry.create({
      data: createEntryData,
    });
  }
}

    const afterData = {
      status: log.status,
      version: log.version,
      allocations: data.allocations.map((item) => ({
        projectId: item.projectId,
        activityId: item.activityId ?? null,
        minutes: item.minutes,
        description: item.description ?? null,
        status: nextStatus,
      })),
    };

    await writeAuditLog(tx, {
      actorId: access.userId,
      actorRole: access.isAdmin ? "ADMIN" : "MEMBER",
      action: existing ? "DAILY_WORK_LOG_UPDATED" : "DAILY_WORK_LOG_CREATED",
      entityType: "DAILY_WORK_LOG",
      entityId: log.id,
      scopeType: "USER",
      scopeId: ownerId,
      beforeData: beforeData ?? undefined,
      afterData,
      metadata: {
        ownerId,
        editedById: access.userId,
        submitted: data.submit,
      },
    });

    return {
      kind: "success" as const,
      logId: log.id,
    };
  });

  if (result.kind === "conflict") {
    return NextResponse.json(
      { error: "This work log has changed. Reload it before saving.", code: "VERSION_CONFLICT" },
      { status: 409 },
    );
  }

  if (result.kind === "locked") {
    return NextResponse.json(
      { error: "This work log is already submitted and cannot be edited." },
      { status: 409 },
    );
  }

  if (result.kind === "invalid_entry") {
    return NextResponse.json(
      { error: "An allocation does not belong to this daily work log." },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { success: true, logId: result.logId },
    { status: 200 },
  );
}
