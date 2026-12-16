
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

function isDateOnly(value: string | null) {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const searchParams = request.nextUrl.searchParams;
  const fromValue = searchParams.get("from");
  const toValue = searchParams.get("to");
  const requestedView = searchParams.get("view") === "team" ? "team" : "personal";

  if (!isDateOnly(fromValue) || !isDateOnly(toValue)) {
    return NextResponse.json(
      { error: "A valid calendar date range is required." },
      { status: 400 },
    );
  }

  const from = new Date(`${fromValue}T00:00:00.000Z`);
  const to = new Date(`${toValue}T23:59:59.999Z`);

  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from > to ||
    to.getTime() - from.getTime() > 70 * 24 * 60 * 60 * 1000
  ) {
    return NextResponse.json(
      { error: "The calendar date range is invalid." },
      { status: 400 },
    );
  }

  const assignments = access.isAdmin
    ? []
    : await prisma.outputAssignment.findMany({
        where: {
          organizationId: access.organizationId,
          userId: access.userId,
          revokedAt: null,
          startAt: { lte: new Date() },
          OR: [{ endAt: null }, { endAt: { gt: new Date() } }],
        },
        select: {
          outputId: true,
          role: true,
        },
      });

  const leadOutputIds = [
    ...new Set(
      assignments
        .filter((assignment) => assignment.role === "LEAD")
        .map((assignment) => assignment.outputId),
    ),
  ];

  const canViewTeam = access.isAdmin || leadOutputIds.length > 0;

  if (requestedView === "team" && !canViewTeam) {
    return NextResponse.json(
      { error: "You do not have permission to view a team calendar." },
      { status: 403 },
    );
  }

  
  const activityScope =
    requestedView === "personal"
      ? { assignedToId: access.userId }
      : access.isAdmin
        ? {}
        : {
            OR: [
              { project: { outputId: { in: leadOutputIds } } },
              { assignedToId: access.userId },
            ],
          };


  const activities = await prisma.activity.findMany({
    where: {
      project: {
        organizationId: access.organizationId,
        archivedAt: null,
        output: {
          archivedAt: null,
          priority: { archivedAt: null },
        },
      },
      AND: [
        {
          OR: [
            { startDate: null },
            { startDate: { lte: to } },
          ],
        },
        {
          OR: [
            { dueDate: null },
            { dueDate: { gte: from } },
          ],
        },
        {
          OR: [
            { startDate: { not: null } },
            { dueDate: { not: null } },
          ],
        },
      ],
      ...activityScope,
    },
    select: {
      id: true,
      title: true,
      status: true,
      startDate: true,
      dueDate: true,
      assignedToId: true,
      assignedTo: {
        select: {
          id: true,
          fullName: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
          output: {
            select: {
              title: true,
              priority: {
                select: {
                  title: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [
      { startDate: "asc" },
      { dueDate: "asc" },
      { title: "asc" },
    ],
  });

  return NextResponse.json({
    activities,
    view: requestedView,
    canViewTeam,
    isAdmin: access.isAdmin,
  });
}
