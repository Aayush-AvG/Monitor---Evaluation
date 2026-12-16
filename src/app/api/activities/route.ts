
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

const createActivitySchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).nullable().optional(),
  assignedToId: z.string().nullable().optional(),
  startDate: dateSchema,
  dueDate: dateSchema,
  estimatedMinutes: z
    .number()
    .int()
    .min(1)
    .max(100000)
    .nullable()
    .optional(),
});

function toDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const now = new Date();

  const assignments = await prisma.outputAssignment.findMany({
    where: {
      organizationId: access.organizationId,
      revokedAt: null,
      startAt: { lte: now },
      OR: [{ endAt: null }, { endAt: { gt: now } }],
      ...(access.isAdmin ? {} : { userId: access.userId }),
    },
    select: {
      outputId: true,
      userId: true,
      role: true,
      user: {
        select: {
          id: true,
          fullName: true,
          accountStatus: true,
        },
      },
    },
  });

  const leadOutputIds = [
    ...new Set(
      assignments
        .filter((assignment) => assignment.role === "LEAD")
        .map((assignment) => assignment.outputId),
    ),
  ];

  const employeeOutputIds = [
    ...new Set(
      assignments
        .filter((assignment) => assignment.role === "EMPLOYEE")
        .map((assignment) => assignment.outputId),
    ),
  ];

  const accessibleOutputIds = [
    ...new Set([...leadOutputIds, ...employeeOutputIds]),
  ];

  const activityWhere = access.isAdmin
    ? {
        project: {
          organizationId: access.organizationId,
          archivedAt: null,
          output: {
            archivedAt: null,
            priority: { archivedAt: null },
          },
        },
      }
    : {
        OR: [
          ...(leadOutputIds.length > 0
            ? [
                {
                  project: {
                    outputId: { in: leadOutputIds },
                    organizationId: access.organizationId,
                    archivedAt: null,
                    output: {
                      archivedAt: null,
                      priority: { archivedAt: null },
                    },
                  },
                },
              ]
            : []),
          ...(employeeOutputIds.length > 0
            ? [
                {
                  project: {
                    outputId: { in: employeeOutputIds },
                    organizationId: access.organizationId,
                    archivedAt: null,
                    output: {
                      archivedAt: null,
                      priority: { archivedAt: null },
                    },
                  },
                  assignedToId: access.userId,
                },
              ]
            : []),
        ],
      };

  const projectWhere = access.isAdmin
    ? {
        organizationId: access.organizationId,
        archivedAt: null,
        output: {
          archivedAt: null,
          priority: { archivedAt: null },
        },
      }
    : {
        organizationId: access.organizationId,
        archivedAt: null,
        outputId: { in: leadOutputIds },
        output: {
          archivedAt: null,
          priority: { archivedAt: null },
        },
      };

  const memberOutputIds = access.isAdmin
    ? undefined
    : leadOutputIds;

  const [activities, projects, memberRows] = await Promise.all([
    prisma.activity.findMany({
      where: activityWhere,
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        startDate: true,
        dueDate: true,
        estimatedMinutes: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            name: true,
            outputId: true,
            output: {
              select: {
                title: true,
                priority: {
                  select: {
                    title: true,
                  },
                },
              },
            },
          },
        },
        assignedTo: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),

    prisma.project.findMany({
      where: projectWhere,
      select: {
        id: true,
        name: true,
        outputId: true,
        output: {
          select: {
            title: true,
            priority: {
              select: {
                title: true,
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),

    prisma.outputAssignment.findMany({
      where: {
        organizationId: access.organizationId,
        role: "EMPLOYEE",
        revokedAt: null,
        startAt: { lte: now },
        OR: [{ endAt: null }, { endAt: { gt: now } }],
        ...(memberOutputIds
          ? { outputId: { in: memberOutputIds } }
          : {}),
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: {
        outputId: true,
        user: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const uniqueMembers = new Map<
    string,
    { id: string; fullName: string; outputId: string }
  >();

  for (const row of memberRows) {
    const key = `${row.outputId}:${row.user.id}`;

    uniqueMembers.set(key, {
      id: row.user.id,
      fullName: row.user.fullName,
      outputId: row.outputId,
    });
  }

  return NextResponse.json({
    activities,
    projects,
    members: [...uniqueMembers.values()],
    canManage: access.isAdmin || leadOutputIds.length > 0,
    isAdmin: access.isAdmin,
    canView: access.isAdmin || accessibleOutputIds.length > 0,
  });
}

export async function POST(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const body = await request.json().catch(() => null);
  const parsed = createActivitySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid activity information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (
    data.startDate &&
    data.dueDate &&
    data.dueDate < data.startDate
  ) {
    return NextResponse.json(
      {
        error:
          "The activity due date cannot be before its start date.",
      },
      { status: 400 },
    );
  }

  const projectAccess = await getProjectAccess(
    request,
    data.projectId,
  );

  if (!projectAccess.authorized) {
    return projectAccess.response;
  }

  if (!projectAccess.canLead) {
    return NextResponse.json(
      {
        error:
          "Only an administrator or an active Lead assigned to this Output can create activities.",
      },
      { status: 403 },
    );
  }

  const project = await prisma.project.findFirst({
    where: {
      id: data.projectId,
      organizationId: access.organizationId,
      archivedAt: null,
      output: {
        archivedAt: null,
        priority: { archivedAt: null },
      },
    },
    select: {
      id: true,
      name: true,
      outputId: true,
    },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Selected project is unavailable." },
      { status: 400 },
    );
  }

  if (data.assignedToId) {
    const now = new Date();

    const assignment = await prisma.outputAssignment.findFirst({
      where: {
        organizationId: access.organizationId,
        outputId: project.outputId,
        userId: data.assignedToId,
        role: "EMPLOYEE",
        revokedAt: null,
        startAt: { lte: now },
        OR: [{ endAt: null }, { endAt: { gt: now } }],
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: { id: true },
    });

    if (!assignment) {
      return NextResponse.json(
        {
          error:
            "The selected employee must have an active Employee assignment on this project's Output.",
        },
        { status: 400 },
      );
    }
  }

  try {
    const activity = await prisma.$transaction(async (tx) => {
      const created = await tx.activity.create({
        data: {
          projectId: project.id,
          title: data.title,
          description: data.description || null,
          assignedToId: data.assignedToId || null,
          startDate: toDate(data.startDate),
          dueDate: toDate(data.dueDate),
          estimatedMinutes: data.estimatedMinutes ?? null,
          createdById: access.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: access.userId,
          action: "ACTIVITY_CREATED",
          entityType: "ACTIVITY",
          entityId: created.id,
          afterData: {
            title: created.title,
            projectId: project.id,
            projectName: project.name,
            outputId: project.outputId,
            assignedToId: created.assignedToId,
            status: created.status,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        activity,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Activities] Creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create activity." },
      { status: 500 },
    );
  }
}
