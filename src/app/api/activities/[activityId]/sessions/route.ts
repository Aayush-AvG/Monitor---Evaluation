import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionActivityAccess } from "@/lib/activities/session-access";

type RouteContext = {
  params: Promise<{ activityId: string }>;
};

const sessionSchema = z.object({
  title: z.string().trim().min(1).max(180),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  venue: z.string().trim().max(300).nullable().optional(),
  facilitator: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

function makeTime(date: string, time?: string | null) {
  return time
    ? new Date(`${date}T${time}:00.000Z`)
    : null;
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getSessionActivityAccess(
    request,
    activityId,
  );

  if ("error" in result) return result.error;

  const sessions = await prisma.activitySession.findMany({
    where: { activityId },
    include: {
      creator: {
        select: { id: true, fullName: true },
      },
      _count: {
        select: { attendanceRecords: true },
      },
    },
    orderBy: [
      { sessionDate: "desc" },
      { createdAt: "desc" },
    ],
  });

  return NextResponse.json({ sessions });
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await getSessionActivityAccess(
    request,
    activityId,
  );

  if ("error" in result) return result.error;

  if (!result.canManage) {
    return NextResponse.json(
      { error: "You cannot create sessions for this Activity." },
      { status: 403 },
    );
  }

  const parsed = sessionSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid session information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (
    data.startTime &&
    data.endTime &&
    data.endTime <= data.startTime
  ) {
    return NextResponse.json(
      { error: "The end time must be after the start time." },
      { status: 400 },
    );
  }

  const sessionDate = new Date(
    `${data.sessionDate}T00:00:00.000Z`,
  );

  if (Number.isNaN(sessionDate.getTime())) {
    return NextResponse.json(
      { error: "Invalid session date." },
      { status: 400 },
    );
  }

  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.activitySession.create({
      data: {
        activityId,
        title: data.title,
        sessionDate,
        startsAt: makeTime(data.sessionDate, data.startTime),
        endsAt: makeTime(data.sessionDate, data.endTime),
        venue: data.venue || null,
        facilitator: data.facilitator || null,
        notes: data.notes || null,
        createdById: result.access.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: result.access.userId,
        action: "ACTIVITY_SESSION_CREATED",
        entityType: "ACTIVITY_SESSION",
        entityId: created.id,
        afterData: {
          activityId,
          title: created.title,
          sessionDate: data.sessionDate,
          venue: created.venue,
        },
      },
    });

    return created;
  });

  return NextResponse.json(
    { success: true, session },
    { status: 201 },
  );
}