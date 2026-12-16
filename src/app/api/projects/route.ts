import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import {
  getOutputAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

const createProjectSchema = z.object({
  outputId: z.string().min(1),
  name: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).nullable().optional(),
  startDate: dateSchema,
  endDate: dateSchema,
  budgetAmount: z
    .string()
    .regex(/^\d{1,12}(\.\d{1,2})?$/)
    .nullable()
    .optional(),
  budgetCurrency: z.enum(["NPR", "USD", "INR"]).default("NPR"),
  districtIds: z.array(z.string().min(1)).min(1).max(77),
}).refine(
  (data) => new Set(data.districtIds).size === data.districtIds.length,
  {
    message: "A district cannot be selected more than once.",
    path: ["districtIds"],
  },
);

function toDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function createCodeBase(name: string) {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (normalized || "PROJECT").slice(0, 42);
}

async function generateProjectCode(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  organizationId: string,
  projectName: string,
) {
  const base = createCodeBase(projectName);

  for (let number = 1; number <= 9999; number += 1) {
    const suffix = number === 1 ? "" : `-${number}`;
    const candidate = `${base.slice(0, 50 - suffix.length)}${suffix}`;

    const existing = await tx.project.findFirst({
      where: {
        organizationId,
        code: candidate,
      },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  throw new Error("Unable to generate a unique project code.");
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
      userId: access.isAdmin ? undefined : access.userId,
      revokedAt: null,
      startAt: { lte: now },
      OR: [{ endAt: null }, { endAt: { gt: now } }],
    },
    select: {
      outputId: true,
      role: true,
    },
  });

  const leadOutputIds = [
    ...new Set(
      assignments
        .filter((item) => item.role === "LEAD")
        .map((item) => item.outputId),
    ),
  ];

  const accessibleOutputIds = [
    ...new Set(assignments.map((item) => item.outputId)),
  ];

  const projectOutputIds = access.isAdmin
    ? undefined
    : accessibleOutputIds;

  const manageableOutputIds = access.isAdmin
    ? undefined
    : leadOutputIds;

  const [projects, outputs, provinces] = await Promise.all([
    prisma.project.findMany({
      where: {
        organizationId: access.organizationId,
        archivedAt: null,
        ...(projectOutputIds
          ? { outputId: { in: projectOutputIds } }
          : {}),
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
        budgetAmount: true,
        budgetCurrency: true,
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
            district: { name: "asc" },
          },
        },
        _count: {
          select: { activities: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),

    prisma.output.findMany({
      where: {
        organizationId: access.organizationId,
        archivedAt: null,
        priority: { archivedAt: null },
        ...(manageableOutputIds
          ? { id: { in: manageableOutputIds } }
          : {}),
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
      orderBy: { createdAt: "desc" },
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
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    projects,
    outputs,
    provinces,
    canManage: access.isAdmin || leadOutputIds.length > 0,
    isAdmin: access.isAdmin,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check the project information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (data.endDate && !data.startDate) {
    return NextResponse.json(
      { error: "Select a start date before setting an end date." },
      { status: 400 },
    );
  }

  if (
    data.startDate &&
    data.endDate &&
    data.endDate < data.startDate
  ) {
    return NextResponse.json(
      { error: "The end date cannot be before the start date." },
      { status: 400 },
    );
  }

  const outputAccess = await getOutputAccess(request, data.outputId);

  if (!outputAccess.authorized) {
    return outputAccess.response;
  }

  if (!outputAccess.canLead) {
    return NextResponse.json(
      {
        error:
          "Only an Admin or a Lead assigned to this Output can create a project under it.",
      },
      { status: 403 },
    );
  }

  const [output, districts] = await Promise.all([
    prisma.output.findFirst({
      where: {
        id: data.outputId,
        organizationId: outputAccess.organizationId,
        archivedAt: null,
        priority: { archivedAt: null },
      },
      select: {
        id: true,
        title: true,
        priority: {
          select: { title: true },
        },
      },
    }),

    prisma.district.findMany({
      where: {
        id: { in: data.districtIds },
      },
      select: {
        id: true,
        name: true,
        province: {
          select: { name: true },
        },
      },
    }),
  ]);

  if (!output) {
    return NextResponse.json(
      { error: "The selected Output is unavailable." },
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
      const code = await generateProjectCode(
        tx,
        outputAccess.organizationId,
        data.name,
      );

      const created = await tx.project.create({
        data: {
          organizationId: outputAccess.organizationId,
          outputId: output.id,
          name: data.name,
          code,
          description: data.description || null,
          startDate: toDate(data.startDate),
          endDate: toDate(data.endDate),
          budgetAmount: data.budgetAmount || null,
          budgetCurrency: data.budgetCurrency,
          createdById: outputAccess.userId,
          districts: {
            create: data.districtIds.map((districtId) => ({
              districtId,
            })),
          },
        },
        select: {
          id: true,
          name: true,
          code: true,
          budgetAmount: true,
          budgetCurrency: true,
          startDate: true,
          endDate: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: outputAccess.userId,
          action: "PROJECT_CREATED",
          entityType: "PROJECT",
          entityId: created.id,
          afterData: {
            name: created.name,
            code: created.code,
            outputId: output.id,
            outputTitle: output.title,
            priorityTitle: output.priority.title,
            budgetAmount: created.budgetAmount?.toString() ?? null,
            budgetCurrency: created.budgetCurrency,
            startDate: created.startDate?.toISOString() ?? null,
            endDate: created.endDate?.toISOString() ?? null,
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
      { success: true, project },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Projects] Creation failed:", error);

    return NextResponse.json(
      {
        error:
          "Project creation failed. If the project code was generated simultaneously by another request, please retry.",
      },
      { status: 500 },
    );
  }
}