import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionActivityAccess } from "@/lib/activities/session-access";

type RouteContext = {
  params: Promise<{
    activityId: string;
    sessionId: string;
  }>;
};

const categories = [
  "COMMUNITY_MEMBER",
  "GOVERNMENT_REPRESENTATIVE",
  "ELECTED_REPRESENTATIVE",
  "NGO_CSO_REPRESENTATIVE",
  "STUDENT",
  "PROJECT_STAFF",
  "VOLUNTEER",
  "COMMUNITY_LEADER",
  "SERVICE_PROVIDER",
  "OTHER",
] as const;

const statuses = [
  "PRESENT",
  "PARTIALLY_ATTENDED",
  "ABSENT",
  "EXCUSED",
] as const;

const attendanceSchema = z.object({
  records: z.array(
    z.object({
      participantId: z.string().min(1).optional(),
      fullName: z.string().trim().min(1).max(180).optional(),
      category: z.enum(categories).nullable().optional(),
      affiliation: z.string().trim().max(250).nullable().optional(),
      originLocality: z.string().trim().max(250).nullable().optional(),
      status: z.enum(statuses),
      quantity: z.number().int().min(1).max(10000).default(1),
    }),
  ).max(5000),
});

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId, sessionId } = await context.params;

  const result = await getSessionActivityAccess(
    request,
    activityId,
  );

  if ("error" in result) return result.error;

  const session = await prisma.activitySession.findFirst({
    where: { id: sessionId, activityId },
    select: { id: true },
  });

  if (!session) {
    return NextResponse.json(
      { error: "Session not found." },
      { status: 404 },
    );
  }

  const records = await prisma.sessionAttendance.findMany({
    where: { sessionId },
    include: {
      participant: {
        select: {
          id: true,
          fullName: true,
          category: true,
          affiliation: true,
          originLocality: true,
        },
      },
      recordedBy: {
        select: { id: true, fullName: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ records });
}

export async function PUT(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId, sessionId } = await context.params;

  const result = await getSessionActivityAccess(
    request,
    activityId,
  );

  if ("error" in result) return result.error;

  if (!result.canManage) {
    return NextResponse.json(
      { error: "You cannot manage attendance for this Activity." },
      { status: 403 },
    );
  }

  const session = await prisma.activitySession.findFirst({
    where: { id: sessionId, activityId },
    select: { id: true },
  });

  if (!session) {
    return NextResponse.json(
      { error: "Session not found." },
      { status: 404 },
    );
  }

  const parsed = attendanceSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid attendance register.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const records = parsed.data.records;

  const participantIds = records
    .map((record) => record.participantId)
    .filter((id): id is string => Boolean(id));

  if (new Set(participantIds).size !== participantIds.length) {
    return NextResponse.json(
      { error: "A participant can only appear once in a session register." },
      { status: 400 },
    );
  }

  if (
    records.some(
      (record) =>
        (record.participantId || record.fullName) &&
        record.quantity !== 1,
    )
  ) {
    return NextResponse.json(
      { error: "Named participants must have a quantity of one." },
      { status: 400 },
    );
  }

  const existingParticipants = participantIds.length
    ? await prisma.participant.findMany({
        where: {
          id: { in: participantIds },
          organizationId: result.access.organizationId,
        },
        select: { id: true },
      })
    : [];

  if (existingParticipants.length !== participantIds.length) {
    return NextResponse.json(
      { error: "One or more selected participants are unavailable." },
      { status: 400 },
    );
  }

  const beforeRecords = await prisma.sessionAttendance.findMany({
    where: { sessionId },
    include: {
      participant: {
        select: { fullName: true },
      },
    },
  });

  const updatedRecords = await prisma.$transaction(async (tx) => {
    const resolvedRecords: Array<{
      participantId: string | null;
      category: (typeof categories)[number] | null;
      affiliation: string | null;
      originLocality: string | null;
      status: (typeof statuses)[number];
      quantity: number;
    }> = [];

    for (const record of records) {
      let participantId = record.participantId ?? null;

      if (!participantId && record.fullName) {
        const existing = await tx.participant.findFirst({
          where: {
            organizationId: result.access.organizationId,
            fullName: {
              equals: record.fullName,
              mode: "insensitive",
            },
          },
          select: { id: true },
        });

        const participant = existing
          ? await tx.participant.update({
              where: { id: existing.id },
              data: {
                category: record.category ?? null,
                affiliation: record.affiliation || null,
                originLocality: record.originLocality || null,
              },
            })
          : await tx.participant.create({
              data: {
                organizationId: result.access.organizationId,
                fullName: record.fullName,
                category: record.category ?? null,
                affiliation: record.affiliation || null,
                originLocality: record.originLocality || null,
                createdById: result.access.userId,
              },
            });

        participantId = participant.id;
      }

      resolvedRecords.push({
        participantId,
        category: record.category ?? null,
        affiliation: record.affiliation || null,
        originLocality: record.originLocality || null,
        status: record.status,
        quantity: record.quantity,
      });
    }

    const identifiedIds = resolvedRecords
      .map((record) => record.participantId)
      .filter((id): id is string => Boolean(id));

    await tx.sessionAttendance.deleteMany({
      where: {
        sessionId,
        participantId: null,
      },
    });

    await tx.sessionAttendance.deleteMany({
      where: {
        sessionId,
        ...(identifiedIds.length
          ? { participantId: { notIn: identifiedIds } }
          : {}),
        ...(identifiedIds.length
          ? {}
          : { participantId: { not: null } }),
      },
    });

   for (const record of resolvedRecords) {
  if (record.participantId) {
    // Named participants: use the compound unique selector.
    await tx.sessionAttendance.upsert({
      where: {
        sessionId_participantId: {
          sessionId,
          participantId: record.participantId,
        },
      },
      create: {
        sessionId,
        participantId: record.participantId,
        category: record.category,
        affiliation: record.affiliation,
        originLocality: record.originLocality,
        status: record.status,
        quantity: record.quantity,
        recordedById: result.access.userId,
        updatedById: result.access.userId,
      },
      update: {
        category: record.category,
        affiliation: record.affiliation,
        originLocality: record.originLocality,
        status: record.status,
        quantity: record.quantity,
        updatedById: result.access.userId,
      },
    });
  } else {
    // Anonymous aggregate entries: NULL cannot be used in
    // the compound unique selector, so create directly.
    await tx.sessionAttendance.create({
      data: {
        sessionId,
        participantId: null,
        category: record.category,
        affiliation: record.affiliation,
        originLocality: record.originLocality,
        status: record.status,
        quantity: record.quantity,
        recordedById: result.access.userId,
        updatedById: result.access.userId,
      },
    });
  }
}

    const after = await tx.sessionAttendance.findMany({
      where: { sessionId },
      include: {
        participant: {
          select: { fullName: true },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: result.access.userId,
        action: "SESSION_ATTENDANCE_UPDATED",
        entityType: "ACTIVITY_SESSION",
        entityId: sessionId,
        beforeData: {
          records: beforeRecords.map((record) => ({
            participant: record.participant?.fullName ?? "Anonymous",
            status: record.status,
            quantity: record.quantity,
          })),
        },
        afterData: {
          records: after.map((record) => ({
            participant: record.participant?.fullName ?? "Anonymous",
            status: record.status,
            quantity: record.quantity,
          })),
        },
      },
    });

    return after;
  });

  return NextResponse.json({
    success: true,
    records: updatedRecords,
  });
}