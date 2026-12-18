import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

type RouteContext = {
  params: Promise<{ indicatorId: string }>;
};

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

const updateSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().max(3000).nullable().optional(),

  outputId: z.string().min(1).optional(),

  indicatorType: z.enum(["QUANTITATIVE", "QUALITATIVE"]).optional(),
  unit: z.string().trim().min(1).max(80).optional(),

  baselineValue: z.number().finite().nullable().optional(),
  baselineDate: dateSchema.optional(),

  targetValue: z.number().finite().nullable().optional(),
  targetDate: dateSchema.optional(),

  measurementFrequency: z.enum([
    "WEEKLY",
    "MONTHLY",
    "QUARTERLY",
    "SEMI_ANNUALLY",
    "ANNUALLY",
    "AD_HOC",
  ]).optional(),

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

  if (ids.length === 0) return true;

  const memberships = await prisma.organizationMember.findMany({
    where: {
      organizationId,
      userId: { in: ids },
      user: { accountStatus: "ACTIVE" },
    },
    select: { userId: true },
  });

  return memberships.length === ids.length;
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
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

  const { indicatorId } = await params;
  const body = await request.json().catch(() => null);

  try {
    const existing = await prisma.indicator.findFirst({
      where: {
        id: indicatorId,
        organizationId: access.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Indicator not found." },
        { status: 404 },
      );
    }

    // Archive and restore are soft operations.
    const archiveParsed = z.object({
      archived: z.boolean(),
    }).strict().safeParse(body);

    if (archiveParsed.success) {
      const archivedAt = archiveParsed.data.archived
        ? new Date()
        : null;

      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.indicator.update({
          where: { id: indicatorId },
          data: { archivedAt },
        });

     await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: access.role,
  action: archiveParsed.data.archived
    ? "INDICATOR_ARCHIVED"
    : "INDICATOR_RESTORED",
  entityType: "INDICATOR",
  entityId: indicatorId,
  scopeType: "OUTPUT",
  scopeId: existing.outputId,
  beforeData: {
    archivedAt: existing.archivedAt?.toISOString() ?? null,
  },
  afterData: {
    archivedAt: result.archivedAt?.toISOString() ?? null,
  },
});

        return result;
      });

      return NextResponse.json({
        success: true,
        indicator: updated,
      });
    }

    const parsed = updateSchema.safeParse(body);

    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      return NextResponse.json(
        {
          error: "Invalid indicator update.",
          details: parsed.success
            ? undefined
            : parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = parsed.data;

    if (data.outputId) {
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

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.indicator.update({
        where: { id: indicatorId },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.description !== undefined && {
            description: data.description || null,
          }),
          ...(data.outputId !== undefined && {
            outputId: data.outputId,
          }),
          ...(data.indicatorType !== undefined && {
            indicatorType: data.indicatorType,
          }),
          ...(data.unit !== undefined && { unit: data.unit }),
          ...(data.baselineValue !== undefined && {
            baselineValue: data.baselineValue,
          }),
          ...(data.baselineDate !== undefined && {
            baselineDate: toDate(data.baselineDate),
          }),
          ...(data.targetValue !== undefined && {
            targetValue: data.targetValue,
          }),
          ...(data.targetDate !== undefined && {
            targetDate: toDate(data.targetDate),
          }),
          ...(data.measurementFrequency !== undefined && {
            measurementFrequency: data.measurementFrequency,
          }),
          ...(data.dataSource !== undefined && {
            dataSource: data.dataSource || null,
          }),
          ...(data.verificationMethod !== undefined && {
            verificationMethod: data.verificationMethod || null,
          }),
          ...(data.responsibleUserId !== undefined && {
            responsibleUserId: data.responsibleUserId || null,
          }),
          ...(data.dataEntryUserId !== undefined && {
            dataEntryUserId: data.dataEntryUserId || null,
          }),
          ...(data.verifierUserId !== undefined && {
            verifierUserId: data.verifierUserId || null,
          }),
        },
      });

await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: access.role,
  action: "INDICATOR_UPDATED",
  entityType: "INDICATOR",
  entityId: indicatorId,
  scopeType: "OUTPUT",
  scopeId: result.outputId,
  beforeData: {
    title: existing.title,
    description: existing.description,
    outputId: existing.outputId,
    indicatorType: existing.indicatorType,
    unit: existing.unit,
    baselineValue: existing.baselineValue?.toString() ?? null,
    targetValue: existing.targetValue?.toString() ?? null,
    measurementFrequency: existing.measurementFrequency,
  },
  afterData: {
    title: result.title,
    description: result.description,
    outputId: result.outputId,
    indicatorType: result.indicatorType,
    unit: result.unit,
    baselineValue: result.baselineValue?.toString() ?? null,
    targetValue: result.targetValue?.toString() ?? null,
    measurementFrequency: result.measurementFrequency,
  },
});
      return result;
    });

    return NextResponse.json({
      success: true,
      indicator: updated,
    });
  } catch (error) {
    console.error("[MEN Indicators] Update failed:", error);

    return NextResponse.json(
      { error: "Unable to update indicator." },
      { status: 500 },
    );
  }
}