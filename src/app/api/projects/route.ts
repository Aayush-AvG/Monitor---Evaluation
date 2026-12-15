import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

const createProjectSchema = z.object({
  outputId: z.string().min(1),
  name: z.string().trim().min(3).max(180),
  code: z.string().trim().max(50).nullable().optional(),
  description: z.string().trim().max(3000).nullable().optional(),
  startDate: dateSchema,
  endDate: dateSchema,
  districtIds: z.array(z.string().min(1)).min(1).max(77),
}).refine(
  (data) => new Set(data.districtIds).size === data.districtIds.length,
  {
    message: "Districts cannot be selected more than once.",
    path: ["districtIds"],
  },
);

function toDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const [projects, outputs, provinces] = await Promise.all([
    prisma.project.findMany({
      where: {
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
        _count: {
          select: {
            activities: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    }),

    prisma.output.findMany({
      where: {
        organizationId: access.organizationId,
        archivedAt: null,
        priority: {
          archivedAt: null,
        },
      },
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
      orderBy: {
        createdAt: "desc",
      },
    }),

    prisma.province.findMany({
      select: {
        id: true,
        name: true,
        districts: {
          select: {
            id: true,
            name: true,
          },
          orderBy: {
            name: "asc",
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    }),
  ]);

  return NextResponse.json({
    projects,
    outputs,
    provinces,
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
  const parsed = createProjectSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid project information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (
    data.startDate &&
    data.endDate &&
    data.endDate < data.startDate
  ) {
    return NextResponse.json(
      { error: "The project end date cannot be before its start date." },
      { status: 400 },
    );
  }

  const [output, districts] = await Promise.all([
    prisma.output.findFirst({
      where: {
        id: data.outputId,
        organizationId: access.organizationId,
        archivedAt: null,
        priority: {
          archivedAt: null,
        },
      },
      select: {
        id: true,
        title: true,
        priority: {
          select: {
            title: true,
          },
        },
      },
    }),

    prisma.district.findMany({
      where: {
        id: {
          in: data.districtIds,
        },
      },
      select: {
        id: true,
        name: true,
        province: {
          select: {
            name: true,
          },
        },
      },
    }),
  ]);

  if (!output) {
    return NextResponse.json(
      { error: "Selected output is unavailable." },
      { status: 400 },
    );
  }

  if (districts.length !== data.districtIds.length) {
    return NextResponse.json(
      { error: "One or more selected districts are unavailable." },
      { status: 400 },
    );
  }

  try {
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          organizationId: access.organizationId,
          outputId: output.id,
          name: data.name,
          code: data.code || null,
          description: data.description || null,
          startDate: toDate(data.startDate),
          endDate: toDate(data.endDate),
          createdById: access.userId,
          districts: {
            create: data.districtIds.map((districtId) => ({
              districtId,
            })),
          },
        },
        include: {
          districts: {
            select: {
              district: {
                select: {
                  id: true,
                  name: true,
                  province: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: access.userId,
          action: "PROJECT_CREATED",
          entityType: "PROJECT",
          entityId: created.id,
          afterData: {
            name: created.name,
            code: created.code,
            outputId: output.id,
            outputTitle: output.title,
            priorityTitle: output.priority.title,
            status: created.status,
            districts: districts.map((district) => ({
              id: district.id,
              name: district.name,
              province: district.province.name,
            })),
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        project,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Projects] Creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create project." },
      { status: 500 },
    );
  }
}