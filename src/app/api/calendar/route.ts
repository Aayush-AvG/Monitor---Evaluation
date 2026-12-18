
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
  const requestedView =
    searchParams.get("view") === "team" ? "team" : "personal";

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

  const projectBaseWhere = {
    organizationId: access.organizationId,
    archivedAt: null,
    output: {
      archivedAt: null,
      priority: {
        archivedAt: null,
      },
    },
  };

  const leadMemberships = access.isAdmin
    ? []
    : await prisma.projectMember.findMany({
        where: {
          userId: access.userId,
          role: "LEAD",
          leftAt: null,
          project: projectBaseWhere,
        },
        select: {
          projectId: true,
        },
      });

  const leadProjectIds = [
    ...new Set(leadMemberships.map((membership) => membership.projectId)),
  ];

  const canViewTeam = access.isAdmin || leadProjectIds.length > 0;

  if (requestedView === "team" && !canViewTeam) {
    return NextResponse.json(
      { error: "You do not have permission to view a team calendar." },
      { status: 403 },
    );
  }

  const activityScope =
    requestedView === "personal"
      ? {
          assignedToId: access.userId,
          project: {
            memberships: {
              some: {
                userId: access.userId,
                leftAt: null,
              },
            },
          },
        }
      : access.isAdmin
        ? {}
        : {
            OR: [
              {
                projectId: {
                  in: leadProjectIds,
                },
              },
              {
                assignedToId: access.userId,
                project: {
                  memberships: {
                    some: {
                      userId: access.userId,
                      leftAt: null,
                    },
                  },
                },
              },
            ],
          };

  const activities = await prisma.activity.findMany({
    where: {
      project: projectBaseWhere,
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
