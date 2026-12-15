
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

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
  estimatedMinutes: z.number().int().min(1).max(100000).nullable().optional(),
});

function toDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const [activities, projects, memberRows] = await Promise.all([
    prisma.activity.findMany({
      where: {
        project: {
          organizationId: access.organizationId,
          archivedAt: null,
        },
      },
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
      orderBy: {
        createdAt: "desc",
      },
    }),

    prisma.project.findMany({
      where: {
        organizationId: access.organizationId,
        archivedAt: null,
      },
      select: {
        id: true,
        name: true,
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
      orderBy: {
        name: "asc",
      },
    }),

    prisma.organizationMember.findMany({
      where: {
        organizationId: access.organizationId,
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: {
        user: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        joinedAt: "asc",
      },
    }),
  ]);

  return NextResponse.json({
    activities,
    projects,
    members: memberRows.map((row) => row.user),
    canManage: access.canManage,
  });
}

export async function POST(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  if (!access.canManage) {
    return NextResponse.json(
      { error: "Administrator permission required." },
      { status: 403 },
    );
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
      { error: "The activity due date cannot be before its start date." },
      { status: 400 },
    );
  }

  const project = await prisma.project.findFirst({
    where: {
      id: data.projectId,
      organizationId: access.organizationId,
      archivedAt: null,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!project) {
    return NextResponse.json(
      { error: "Selected project is unavailable." },
      { status: 400 },
    );
  }

  if (data.assignedToId) {
    const member = await prisma.organizationMember.findFirst({
      where: {
        organizationId: access.organizationId,
        userId: data.assignedToId,
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: {
        id: true,
      },
    });

    if (!member) {
      return NextResponse.json(
        { error: "The selected assignee is not an active organization member." },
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
