
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getProjectAccess } from "@/lib/strategy/access";

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

const updateProjectSchema = z.object({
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

  if (!access.authorized) {
    return access.response;
  }

  if (!access.canView) {
    return NextResponse.json(
      { error: "You do not have access to this Project." },
      { status: 403 },
    );
  }

  const now = new Date();

  const [project, assignments] = await Promise.all([
    prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: access.organizationId,
        archivedAt: null,
        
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
            district: {
              name: "asc",
            },
          },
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
          orderBy: {
            updatedAt: "desc",
          },
          take: 8,
        },
        _count: {
          select: {
            activities: true,
          },
        },
      },
    }),

    prisma.outputAssignment.findMany({
      where: {
        organizationId: access.organizationId,
        outputId: access.outputId,
        revokedAt: null,
        startAt: { lte: now },
        OR: [
          { endAt: null },
          { endAt: { gt: now } },
        ],
      },
      select: {
        id: true,
        role: true,
        startAt: true,
        endAt: true,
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
    }),
  ]);

  if (!project) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    project,
    team: assignments,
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

  if (!access.authorized) {
    return access.response;
  }

  if (!access.canLead) {
    return NextResponse.json(
      { error: "Only an Admin or assigned Output Lead can update Project status." },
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
    
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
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
      const project = await tx.project.update({
        where: { id: existing.id },
        data: {
          status: parsed.data.status,
        },
        select: {
          id: true,
          status: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: access.userId,
          action: "PROJECT_STATUS_UPDATED",
          entityType: "PROJECT",
          entityId: project.id,
          beforeData: {
            status: existing.status,
          },
          afterData: {
            status: project.status,
          },
          metadata: {
            projectName: existing.name,
            outputId: access.outputId,
          },
        },
      });

      return project;
    });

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
