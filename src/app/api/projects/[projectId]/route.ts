import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

import { prisma } from "@/lib/prisma";
import { getProjectAccess } from "@/lib/strategy/access";

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

const updateProjectSchema = z.object({
   expectedVersion: z.number().int().min(1),
  status: z.enum([
    "PLANNING",
    "ACTIVE",
    "ON_HOLD",
    "COMPLETED",
    "CANCELLED",
  ]),
});

export async function GET(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const access = await getProjectAccess(request, projectId);

  if (!access.authorized) return access.response;

  if (!access.canView) {
    return NextResponse.json(
      { error: "You do not have access to this Project." },
      { status: 403 },
    );
  }

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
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
      code: true,
      description: true,
      status: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      updatedAt: true,
      budgetAmount: true,
      budgetCurrency: true,
      version: true,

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

      districts: {
        select: {
          district: {
            select: {
              id: true,
              name: true,
              province: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          district: { name: "asc" },
        },
      },

    memberships: {
  where: { leftAt: null },
  select: {
    id: true,
    role: true,
    joinedAt: true,
    user: {
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    },
  },
  orderBy: [
    { role: "asc" },
    { user: { fullName: "asc" } },
  ],
},

      activities: {
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          startDate: true,
          dueDate: true,
          updatedAt: true,
          assignedTo: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 8,
      },

      _count: {
        select: {
          activities: true,
        },
      },
    },
  });

  if (!project) {
     return NextResponse.json({
    project,
    permissions: {
      canView: access.canView,
      canLead: access.canLead,
      canWork: access.canWork,
      canManage: access.canLead,
      isAdmin: access.isAdmin,
    },
  });
  }

  return NextResponse.json({
    project,
    team: project.memberships,
    permissions: {
      canView: access.canView,
      canLead: access.canLead,
      canWork: access.canWork,
      canManage: access.canLead,
      isAdmin: access.isAdmin,
    },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const access = await getProjectAccess(request, projectId);

  if (!access.authorized) return access.response;

  if (!access.canLead) {
    return NextResponse.json(
      {
        error: "Only an Admin or a Lead assigned to this Project can update its status.",
      },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid Project status.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const existing = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId: access.organizationId,
      archivedAt: null,
    },
    select: {
      id: true,
      name: true,
      status: true,
      version: true,
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  if (existing.version !== parsed.data.expectedVersion) {
  return NextResponse.json(
    {
      error: "This Project has changed since you loaded it. Reload and try again.",
      code: "VERSION_CONFLICT",
      currentVersion: existing.version,
    },
    { status: 409 },
  );
}

  if (existing.status === parsed.data.status) {
    return NextResponse.json({
      success: true,
      unchanged: true,
      status: existing.status,
    });
  }

  try {
 const updated = await prisma.$transaction(async (tx) => {
  const result = await tx.project.updateMany({
    where: {
      id: existing.id,
      version: parsed.data.expectedVersion,
    },
    data: {
      status: parsed.data.status,
      version: { increment: 1 },
    },
  });

  if (result.count === 0) return null;

  const project = await tx.project.findUniqueOrThrow({
    where: { id: existing.id },
    select: {
      id: true,
      status: true,
      version: true,
      updatedAt: true,
    },
  });

await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: access.isAdmin
    ? "ADMIN"
    : access.membershipRole ?? "MEMBER",
  action: "PROJECT_STATUS_UPDATED",
  entityType: "PROJECT",
  entityId: project.id,
  scopeType: "PROJECT",
  scopeId: project.id,
  beforeData: {
    status: existing.status,
    version: existing.version,
  },
  afterData: {
    status: project.status,
    version: project.version,
  },
  metadata: {
    projectName: existing.name,
    outputId: access.outputId,
  },
});

  return project;
});

if (!updated) {
  return NextResponse.json(
    {
      error: "This Project was updated by someone else. Reload and try again.",
      code: "VERSION_CONFLICT",
    },
    { status: 409 },
  );
}

    return NextResponse.json({
      success: true,
      project: updated,
    });
  } catch (error) {
    console.error("[MEN Project] Status update failed:", error);

    return NextResponse.json(
      { error: "Unable to update Project status." },
      { status: 500 },
    );
  }
}