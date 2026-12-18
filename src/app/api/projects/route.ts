import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Enter a valid calendar date.")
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
  leadIds: z.array(z.string().min(1)).min(1).max(200),
  employeeIds: z.array(z.string().min(1)).max(500).default([]),
}).superRefine((data, ctx) => {
  const fields = [
    ["districtIds", data.districtIds],
    ["leadIds", data.leadIds],
    ["employeeIds", data.employeeIds],
  ] as const;

  for (const [field, values] of fields) {
    if (new Set(values).size !== values.length) {
      ctx.addIssue({
        code: "custom",
        message: `Duplicate values are not allowed in ${field}.`,
        path: [field],
      });
    }
  }

  if (data.leadIds.some((id) => data.employeeIds.includes(id))) {
    ctx.addIssue({
      code: "custom",
      message: "A person cannot be both a Lead and an Employee on the same Project.",
      path: ["employeeIds"],
    });
  }
});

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

  if (!access.authorized) return access.response;

  const [projects, outputs, provinces, members] = await Promise.all([
    prisma.project.findMany({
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
       memberships: {
  where: { leftAt: null },
  select: { role: true },
},
        _count: {
          select: {
            activities: true,
            memberships: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),

    access.isAdmin
      ? prisma.output.findMany({
          where: {
            organizationId: access.organizationId,
            archivedAt: null,
            priority: { archivedAt: null },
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
        })
      : Promise.resolve([]),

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

    access.isAdmin
      ? prisma.user.findMany({
          where: {
            accountStatus: "ACTIVE",
            organizationMemberships: {
              some: {
                organizationId: access.organizationId,
              },
            },
          },
          select: {
            id: true,
            fullName: true,
            email: true,
          },
          orderBy: { fullName: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    projects,
    outputs,
    provinces,
    members,
    canManage: access.isAdmin,
    isAdmin: access.isAdmin,
  });
}

export async function POST(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) return access.response;

  if (!access.isAdmin) {
    return NextResponse.json(
      { error: "Only an Admin can create Projects." },
      { status: 403 },
    );
  }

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

  const [output, districts, users] = await Promise.all([
    prisma.output.findFirst({
      where: {
        id: data.outputId,
        organizationId: access.organizationId,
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

    prisma.user.findMany({
      where: {
        id: {
          in: [...data.leadIds, ...data.employeeIds],
        },
        accountStatus: "ACTIVE",
        organizationMemberships: {
          some: {
            organizationId: access.organizationId,
          },
        },
      },
      select: { id: true },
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

  const requestedUserIds = new Set([
    ...data.leadIds,
    ...data.employeeIds,
  ]);

  if (users.length !== requestedUserIds.size) {
    return NextResponse.json(
      {
        error: "One or more selected staff members are inactive or are not members of this organization.",
      },
      { status: 400 },
    );
  }

    try {
    let project = null;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        project = await prisma.$transaction(async (tx) => {
          const code = await generateProjectCode(
            tx,
            access.organizationId,
            data.name,
          );

          const created = await tx.project.create({
            data: {
              organizationId: access.organizationId,
              outputId: output.id,
              name: data.name,
              code,
              description: data.description || null,
              startDate: toDate(data.startDate),
              endDate: toDate(data.endDate),
              budgetAmount: data.budgetAmount || null,
              budgetCurrency: data.budgetCurrency,
              createdById: access.userId,

              districts: {
                create: data.districtIds.map((districtId) => ({
                  districtId,
                })),
              },

              memberships: {
                create: [
                  ...data.leadIds.map((userId) => ({
                    userId,
                    role: "LEAD" as const,
                  })),
                  ...data.employeeIds.map((userId) => ({
                    userId,
                    role: "EMPLOYEE" as const,
                  })),
                ],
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

         await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: "ADMIN",
  action: "PROJECT_CREATED",
  entityType: "PROJECT",
  entityId: created.id,
  scopeType: "OUTPUT",
  scopeId: output.id,
  afterData: {
    name: created.name,
    code: created.code,
    outputId: output.id,
    outputTitle: output.title,
    priorityTitle: output.priority.title,
    leadIds: data.leadIds,
    employeeIds: data.employeeIds,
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
  metadata: {
    organizationId: access.organizationId,
    projectCode: created.code,
  },
});

          return created;
        });

        break;
      } catch (error) {
        const isUniqueConflict =
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2002";

        if (!isUniqueConflict || attempt === 3) {
          throw error;
        }
      }
    }

    if (!project) {
      throw new Error("Unable to create Project after retrying.");
    }

    return NextResponse.json(
      { success: true, project },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Projects] Creation failed:", error);

    return NextResponse.json(
      {
        error: "Project creation failed. Please retry.",
      },
      { status: 500 },
    );
  }
}