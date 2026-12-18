
import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

type BaseAccess = {
  authorized: true;
  userId: string;
  organizationId: string;
  role: "ADMIN" | "MEMBER";
  isAdmin: boolean;
  canManage: boolean;
};

export async function getStrategyAccess(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user?.id) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  await synchronizeAccountRestrictions(session.user.id);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      accountStatus: true,
      organizationMemberships: {
        orderBy: { joinedAt: "asc" },
        take: 1,
        select: {
          organizationId: true,
          role: true,
        },
      },
    },
  });

  if (!user || user.accountStatus !== "ACTIVE") {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Your account is not active." },
        { status: 403 },
      ),
    };
  }

  const membership = user.organizationMemberships[0];

  if (!membership) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Organization membership required." },
        { status: 403 },
      ),
    };
  }

  const isAdmin = membership.role === "ADMIN";

  return {
    authorized: true as const,
    userId: user.id,
    organizationId: membership.organizationId,
    role: membership.role,
    isAdmin,
    canManage: isAdmin,
  } satisfies BaseAccess;
}

/**
 * Output access remains assignment-based for strategy-level work.
 * It must not be used to authorize Project or Activity access.
 */
async function getOutputAccessForUser(
  base: BaseAccess,
  outputId: string,
) {
  if (base.isAdmin) {
    return {
      ...base,
      outputRole: "ADMIN" as const,
      canView: true,
      canLead: true,
      canWork: true,
    };
  }

  const now = new Date();

  const assignments = await prisma.outputAssignment.findMany({
    where: {
      organizationId: base.organizationId,
      outputId,
      userId: base.userId,
      revokedAt: null,
      startAt: { lte: now },
      OR: [
        { endAt: null },
        { endAt: { gt: now } },
      ],
    },
    select: {
      role: true,
    },
  });

  const isLead = assignments.some(
    (item) => item.role === "LEAD",
  );

  const isEmployee = assignments.some(
    (item) => item.role === "EMPLOYEE",
  );

  return {
    ...base,
    outputRole: isLead
      ? ("LEAD" as const)
      : isEmployee
        ? ("EMPLOYEE" as const)
        : null,
    canView: isLead || isEmployee,
    canLead: isLead,
    canWork: isLead || isEmployee,
  };
}

export async function getOutputAccess(
  request: Request,
  outputId: string,
) {
  const base = await getStrategyAccess(request);

  if (!base.authorized) {
    return base;
  }

  const output = await prisma.output.findFirst({
    where: {
      id: outputId,
      organizationId: base.organizationId,
      archivedAt: null,
      priority: { archivedAt: null },
    },
    select: {
      id: true,
    },
  });

  if (!output) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Output not found in your organization." },
        { status: 404 },
      ),
    };
  }

  return {
    ...(await getOutputAccessForUser(base, output.id)),
    outputId: output.id,
  };
}

/**
 * Project access is based on direct ProjectMember membership.
 *
 * ADMIN:
 *   Can view, lead, and work on every Project.
 *
 * LEAD:
 *   Can view, lead, and work on assigned Projects.
 *
 * EMPLOYEE:
 *   Can view and work on assigned Projects,
 *   but cannot manage Project-level work.
 *
 * No Project membership:
 *   No Project access, regardless of Output assignments.
 */
export async function getProjectAccess(
  request: Request,
  projectId: string,
) {
  const base = await getStrategyAccess(request);

  if (!base.authorized) {
    return base;
  }

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId: base.organizationId,
      archivedAt: null,
      output: {
        archivedAt: null,
        priority: { archivedAt: null },
      },
    },
    select: {
      id: true,
      outputId: true,
    memberships: {
  where: {
    userId: base.userId,
    leftAt: null,
  },
  select: {
    role: true,
  },
  take: 1,
},
    },
  });

  if (!project) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Project not found in your organization." },
        { status: 404 },
      ),
    };
  }

  const membershipRole =
    project.memberships[0]?.role ?? null;

  const canLead =
    base.isAdmin || membershipRole === "LEAD";

  const canWork =
    canLead || membershipRole === "EMPLOYEE";

  return {
    ...base,
    projectId: project.id,
    outputId: project.outputId,
    membershipRole,
    canView: canWork,
    canLead,
    canWork,
  };
}
