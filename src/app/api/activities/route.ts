
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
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

  const projectBaseWhere = {
    organizationId: access.organizationId,
    archivedAt: null,
    output: {
      archivedAt: null,
      priority: {
        archivedAt: null,
      },
    },
  };

  // Find this user's Project memberships.
  const ownMemberships = access.isAdmin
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

  const ownProjectIds = [
    ...new Set(ownMemberships.map((membership) => membership.projectId)),
  ];

  const leadProjectIds = [
    ...new Set(
      ownMemberships
        .filter((membership) => membership.role === "LEAD")
        .map((membership) => membership.projectId),
    ),
  ];

  // Admins see all Projects.
  // Leads see Projects they lead.
  const projects = await prisma.project.findMany({
    where: access.isAdmin
      ? projectBaseWhere
      : {
          ...projectBaseWhere,
          id: {
            in: leadProjectIds,
          },
        },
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
    orderBy: {
      name: "asc",
    },
  });

  const manageableProjectIds = projects.map((project) => project.id);

  const activityWhere = access.isAdmin
    ? {
        project: projectBaseWhere,
      }
    : {
        project: projectBaseWhere,
        OR: [
          ...(leadProjectIds.length > 0
            ? [{ projectId: { in: leadProjectIds } }]
            : []),
          ...(ownProjectIds.length > 0
            ? [
                {
  projectId: { in: ownProjectIds },
  OR: [
    { assignedToId: access.userId },
    {
      assignments: {
        some: {
          userId: access.userId,
          removedAt: null,
        },
      },
    },
  ],
},
              ]
            : []),
        ],
      };

  const [activities, memberRows] = await Promise.all([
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
      orderBy: {
        createdAt: "desc",
      },
    }),

    prisma.projectMember.findMany({
      where: {
        projectId: {
          in: manageableProjectIds,
        },
        leftAt: null,
        user: {
          accountStatus: "ACTIVE",
        },
      },
      select: {
        projectId: true,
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

  const members = memberRows.map((row) => ({
    id: row.user.id,
    fullName: row.user.fullName,
    projectId: row.projectId,
  }));

  return NextResponse.json({
    activities,
    projects,
    members,
    canManage: access.isAdmin || leadProjectIds.length > 0,
    isAdmin: access.isAdmin,
    canView: access.isAdmin || ownProjectIds.length > 0,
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
         "Only an Admin or a Lead assigned to this Project can create activities."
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
 
const projectMember = await prisma.projectMember.findFirst({
  where: {
    projectId: project.id, // In PATCH, use activity.projectId
    userId: data.assignedToId,
    leftAt: null,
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
        "The selected person must be an active member of this Project.",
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

      if (created.assignedToId) {
  await tx.activityAssignment.create({
    data: {
      activityId: created.id,
      userId: created.assignedToId,
      isPrimary: true,
      assignedById: access.userId,
    },
  });
}

     await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: projectAccess.isAdmin
    ? "ADMIN"
    : projectAccess.membershipRole ?? "MEMBER",
  action: "ACTIVITY_CREATED",
  entityType: "ACTIVITY",
  entityId: created.id,
  scopeType: "PROJECT",
  scopeId: project.id,
  afterData: {
    title: created.title,
    description: created.description,
    projectId: project.id,
    projectName: project.name,
    outputId: project.outputId,
    assignedToId: created.assignedToId,
    status: created.status,
    startDate: created.startDate?.toISOString() ?? null,
    dueDate: created.dueDate?.toISOString() ?? null,
    estimatedMinutes: created.estimatedMinutes,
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
