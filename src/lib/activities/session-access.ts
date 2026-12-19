import "server-only";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";

export async function getSessionActivityAccess(
  request: Request,
  activityId: string,
) {
  const base = await getStrategyAccess(request);

  if (!base.authorized) {
    return { error: base.response };
  }

  const activity = await prisma.activity.findFirst({
    where: {
      id: activityId,
      project: {
        organizationId: base.organizationId,
        archivedAt: null,
        output: {
          archivedAt: null,
          priority: { archivedAt: null },
        },
      },
    },
    select: {
      id: true,
      projectId: true,
      assignedToId: true,
      assignments: {
        where: { removedAt: null },
        select: { userId: true },
      },
    },
  });

  if (!activity) {
    return {
      error: NextResponse.json(
        { error: "Activity not found." },
        { status: 404 },
      ),
    };
  }

  const access = await getProjectAccess(
    request,
    activity.projectId,
  );

  if (!access.authorized) {
    return { error: access.response };
  }

  const isAssigned =
    activity.assignedToId === access.userId ||
    activity.assignments.some(
      (assignment) => assignment.userId === access.userId,
    );

  const canView =
    access.isAdmin || access.canLead || isAssigned;

  if (!canView) {
    return {
      error: NextResponse.json(
        { error: "You do not have access to this Activity." },
        { status: 403 },
      ),
    };
  }

  return {
    activity,
    access,
    canManage:
      access.isAdmin || access.canLead || isAssigned,
  };
}