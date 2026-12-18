import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

const frequencyValues = [
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUALLY",
  "ANNUALLY",
  "AD_HOC",
] as const;

const indicatorTypes = [
  "QUANTITATIVE",
  "QUALITATIVE",
] as const;

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

const indicatorSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).nullable().optional(),

  outputId: z.string().min(1),

  indicatorType: z.enum(indicatorTypes),
  unit: z.string().trim().min(1).max(80),

  baselineValue: z.number().finite().nullable().optional(),
  baselineDate: dateSchema.optional(),

  targetValue: z.number().finite().nullable().optional(),
  targetDate: dateSchema.optional(),

  measurementFrequency: z.enum(frequencyValues),

  dataSource: z.string().trim().max(2000).nullable().optional(),
  verificationMethod: z.string().trim().max(2000).nullable().optional(),

  responsibleUserId: z.string().nullable().optional(),
  dataEntryUserId: z.string().nullable().optional(),
  verifierUserId: z.string().nullable().optional(),
});

function toDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

async function validateOrganizationAssignments(
  organizationId: string,
  userIds: (string | null | undefined)[],
) {
  const ids = [...new Set(userIds.filter(
    (id): id is string => Boolean(id),
  ))];

  if (ids.length === 0) {
    return true;
  }

  const memberships = await prisma.organizationMember.findMany({
    where: {
      organizationId,
      userId: { in: ids },
      user: {
        accountStatus: "ACTIVE",
      },
    },
    select: {
      userId: true,
    },
  });

  return memberships.length === ids.length;
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  try {
    const [indicators, outputs, members] = await Promise.all([
      prisma.indicator.findMany({
        where: {
          organizationId: access.organizationId,
        },
        include: {
          output: {
            select: {
              id: true,
              title: true,
              status: true,
            },
          },
          responsibleUser: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          dataEntryUser: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          verifierUser: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: [
          { archivedAt: "asc" },
          { updatedAt: "desc" },
        ],
      }),

      prisma.output.findMany({
        where: {
          organizationId: access.organizationId,
          archivedAt: null,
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
        orderBy: {
          createdAt: "desc",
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
              email: true,
            },
          },
        },
        orderBy: {
          joinedAt: "asc",
        },
      }),
    ]);

    return NextResponse.json({
      indicators,
      outputs,
      members: members.map((membership) => membership.user),
      canManage: access.canManage,
    });
  } catch (error) {
    console.error("[MEN Indicators] Loading failed:", error);

    return NextResponse.json(
      { error: "Unable to load indicators." },
      { status: 500 },
    );
  }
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
  const parsed = indicatorSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid indicator information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  try {
    const output = await prisma.output.findFirst({
      where: {
        id: data.outputId,
        organizationId: access.organizationId,
        archivedAt: null,
      },
      select: { id: true },
    });

    if (!output) {
      return NextResponse.json(
        { error: "Selected output is unavailable." },
        { status: 400 },
      );
    }

    const assignmentsValid = await validateOrganizationAssignments(
      access.organizationId,
      [
        data.responsibleUserId,
        data.dataEntryUserId,
        data.verifierUserId,
      ],
    );

    if (!assignmentsValid) {
      return NextResponse.json(
        {
          error: "Assigned staff must be active members of your organization.",
        },
        { status: 400 },
      );
    }

    const indicator = await prisma.$transaction(async (tx) => {
      const created = await tx.indicator.create({
        data: {
          organizationId: access.organizationId,
          outputId: data.outputId,

          title: data.title,
          description: data.description || null,

          indicatorType: data.indicatorType,
          unit: data.unit,

          baselineValue: data.baselineValue ?? null,
          baselineDate: toDate(data.baselineDate),

          targetValue: data.targetValue ?? null,
          targetDate: toDate(data.targetDate),

          measurementFrequency: data.measurementFrequency,

          dataSource: data.dataSource || null,
          verificationMethod: data.verificationMethod || null,

          responsibleUserId: data.responsibleUserId || null,
          dataEntryUserId: data.dataEntryUserId || null,
          verifierUserId: data.verifierUserId || null,

          createdById: access.userId,
        },
      });

    await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: access.role,
  action: "INDICATOR_CREATED",
  entityType: "INDICATOR",
  entityId: created.id,
  scopeType: "OUTPUT",
  scopeId: created.outputId,
  afterData: {
    title: created.title,
    description: created.description,
    outputId: created.outputId,
    indicatorType: created.indicatorType,
    unit: created.unit,
    baselineValue: created.baselineValue?.toString() ?? null,
    targetValue: created.targetValue?.toString() ?? null,
    measurementFrequency: created.measurementFrequency,
  },
});

      return created;
    });

    return NextResponse.json(
      { success: true, indicator },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Indicators] Creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create indicator." },
      { status: 500 },
    );
  }
}