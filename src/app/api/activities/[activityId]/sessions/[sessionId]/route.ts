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

const updateSchema = z.object({
  expectedVersion: z.number().int().min(1),
  title: z.string().trim().min(1).max(180).optional(),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  venue: z.string().trim().max(300).nullable().optional(),
  facilitator: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(["PLANNED", "COMPLETED", "CANCELLED"]).optional(),
});

export async function PATCH(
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
      { error: "You cannot modify this session." },
      { status: 403 },
    );
  }

  const parsed = updateSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid session update.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  const existing = await prisma.activitySession.findFirst({
    where: { id: sessionId, activityId },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Session not found." },
      { status: 404 },
    );
  }

  if (existing.version !== data.expectedVersion) {
    return NextResponse.json(
      {
        error: "This session was changed by someone else. Refresh and try again.",
        code: "VERSION_CONFLICT",
        currentVersion: existing.version,
      },
      { status: 409 },
    );
  }

  const dateString =
    data.sessionDate ??
    existing.sessionDate.toISOString().slice(0, 10);

  const startTime =
    data.startTime !== undefined
      ? data.startTime
      : existing.startsAt?.toISOString().slice(11, 16) ?? null;

  const endTime =
    data.endTime !== undefined
      ? data.endTime
      : existing.endsAt?.toISOString().slice(11, 16) ?? null;

  if (startTime && endTime && endTime <= startTime) {
    return NextResponse.json(
      { error: "The end time must be after the start time." },
      { status: 400 },
    );
  }

  const updateData: Record<string, unknown> = {
    version: { increment: 1 },
    updatedById: result.access.userId,
  };

  if (data.title !== undefined) updateData.title = data.title;
  if (data.sessionDate !== undefined) {
    updateData.sessionDate = new Date(
      `${data.sessionDate}T00:00:00.000Z`,
    );
  }

  if (data.startTime !== undefined || data.sessionDate !== undefined) {
    updateData.startsAt = startTime
      ? new Date(`${dateString}T${startTime}:00.000Z`)
      : null;
  }

  if (data.endTime !== undefined || data.sessionDate !== undefined) {
    updateData.endsAt = endTime
      ? new Date(`${dateString}T${endTime}:00.000Z`)
      : null;
  }

  if (data.venue !== undefined) updateData.venue = data.venue || null;
  if (data.facilitator !== undefined) {
    updateData.facilitator = data.facilitator || null;
  }
  if (data.notes !== undefined) updateData.notes = data.notes || null;
  if (data.status !== undefined) updateData.status = data.status;

  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.activitySession.updateMany({
      where: {
        id: sessionId,
        activityId,
        version: data.expectedVersion,
      },
      data: updateData,
    });

    if (changed.count !== 1) {
      throw new Error("SESSION_VERSION_CONFLICT");
    }

    const session = await tx.activitySession.findUniqueOrThrow({
      where: { id: sessionId },
    });

    await tx.auditLog.create({
      data: {
        actorId: result.access.userId,
        action: "ACTIVITY_SESSION_UPDATED",
        entityType: "ACTIVITY_SESSION",
        entityId: sessionId,
        beforeData: {
          title: existing.title,
          sessionDate: existing.sessionDate.toISOString(),
          status: existing.status,
          venue: existing.venue,
        },
        afterData: {
          title: session.title,
          sessionDate: session.sessionDate.toISOString(),
          status: session.status,
          venue: session.venue,
        },
      },
    });

    return session;
  }).catch((error) => {
    if (
      error instanceof Error &&
      error.message === "SESSION_VERSION_CONFLICT"
    ) {
      return null;
    }
    throw error;
  });

  if (!updated) {
    return NextResponse.json(
      {
        error: "This session was changed by someone else. Refresh and try again.",
        code: "VERSION_CONFLICT",
      },
      { status: 409 },
    );
  }

  return NextResponse.json({ session: updated });
}