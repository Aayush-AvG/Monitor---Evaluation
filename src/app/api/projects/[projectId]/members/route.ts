import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getProjectAccess } from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

const membershipSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["LEAD", "EMPLOYEE"]),
});

async function getAccess(request: NextRequest, projectId: string) {
  const access = await getProjectAccess(request, projectId);

  if (!access.authorized) return { response: access.response };

  if (!access.canLead) {
    return {
      response: NextResponse.json(
        { error: "Only an Admin or Project Lead can manage this team." },
        { status: 403 },
      ),
    };
  }

  return { access };
}

function actorRole(access: {
  isAdmin: boolean;
  membershipRole?: string | null;
}) {
  return access.isAdmin ? "ADMIN" : access.membershipRole ?? "LEAD";
}

export async function GET(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const result = await getAccess(request, projectId);

  if (result.response) return result.response;
  const access = result.access!;

  const [members, organizationUsers] = await Promise.all([
    prisma.projectMember.findMany({
      where: {
        projectId,
        leftAt: null,
        user: { accountStatus: "ACTIVE" },
      },
      select: {
        id: true,
        role: true,
        joinedAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: [{ role: "asc" }, { user: { fullName: "asc" } }],
    }),

    prisma.user.findMany({
      where: {
        accountStatus: "ACTIVE",
        organizationMemberships: {
          some: { organizationId: access.organizationId },
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
      },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const activeMemberIds = new Set(
    members.map((member) => member.user.id),
  );

  return NextResponse.json({
    members,
    candidates: organizationUsers.filter(
      (user) => !activeMemberIds.has(user.id),
    ),
  });
}

export async function POST(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const result = await getAccess(request, projectId);

  if (result.response) return result.response;
  const access = result.access!;

  const body = await request.json().catch(() => null);
  const parsed = membershipSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid user and Project role." },
      { status: 400 },
    );
  }

  const { userId, role } = parsed.data;

  const eligibleUser = await prisma.user.findFirst({
    where: {
      id: userId,
      accountStatus: "ACTIVE",
      organizationMemberships: {
        some: { organizationId: access.organizationId },
      },
    },
    select: { id: true, fullName: true, email: true },
  });

  if (!eligibleUser) {
    return NextResponse.json(
      { error: "The selected person is not an active member of this organization." },
      { status: 400 },
    );
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.projectMember.findUnique({
        where: {
          projectId_userId: { projectId, userId },
        },
      });

      if (existing && !existing.leftAt) {
        return { kind: "EXISTS" as const };
      }

      const member = existing
        ? await tx.projectMember.update({
            where: { id: existing.id },
            data: {
              role,
              joinedAt: new Date(),
              leftAt: null,
              removedById: null,
            },
            select: {
              id: true,
              role: true,
              joinedAt: true,
            },
          })
        : await tx.projectMember.create({
            data: { projectId, userId, role },
            select: {
              id: true,
              role: true,
              joinedAt: true,
            },
          });

      await writeAuditLog(tx, {
        actorId: access.userId,
        actorRole: actorRole(access),
        action: existing
          ? "PROJECT_MEMBER_REACTIVATED"
          : "PROJECT_MEMBER_ADDED",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        scopeType: "PROJECT",
        scopeId: projectId,
        beforeData: existing
          ? {
              role: existing.role,
              leftAt: existing.leftAt?.toISOString() ?? null,
            }
          : undefined,
        afterData: {
          userId,
          fullName: eligibleUser.fullName,
          email: eligibleUser.email,
          role: member.role,
          joinedAt: member.joinedAt.toISOString(),
        },
      });

      return { kind: "SUCCESS" as const, member };
    });

    if (outcome.kind === "EXISTS") {
      return NextResponse.json(
        { error: "This person is already an active member of the Project." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: true, member: outcome.member },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Project Members] Add failed:", error);
    return NextResponse.json(
      { error: "Unable to add this Project member." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const result = await getAccess(request, projectId);

  if (result.response) return result.response;
  const access = result.access!;

  const body = await request.json().catch(() => null);
  const parsed = membershipSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid user and Project role." },
      { status: 400 },
    );
  }

  const { userId, role } = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.projectMember.findFirst({
        where: { projectId, userId, leftAt: null },
        include: {
          user: {
            select: { fullName: true, email: true },
          },
        },
      });

      if (!existing) return { kind: "NOT_FOUND" as const };

      if (existing.role === role) {
        return { kind: "UNCHANGED" as const };
      }

      if (existing.role === "LEAD" && role === "EMPLOYEE") {
        const leadCount = await tx.projectMember.count({
          where: {
            projectId,
            role: "LEAD",
            leftAt: null,
          },
        });

        if (leadCount <= 1) return { kind: "LAST_LEAD" as const };
      }

      const updated = await tx.projectMember.update({
        where: { id: existing.id },
        data: { role },
      });

      await writeAuditLog(tx, {
        actorId: access.userId,
        actorRole: actorRole(access),
        action: "PROJECT_MEMBER_ROLE_CHANGED",
        entityType: "PROJECT_MEMBER",
        entityId: existing.id,
        scopeType: "PROJECT",
        scopeId: projectId,
        beforeData: {
          userId,
          fullName: existing.user.fullName,
          role: existing.role,
        },
        afterData: {
          userId,
          fullName: existing.user.fullName,
          role: updated.role,
        },
      });

      return { kind: "SUCCESS" as const, member: updated };
    });

    if (outcome.kind === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Active Project membership not found." },
        { status: 404 },
      );
    }

    if (outcome.kind === "LAST_LEAD") {
      return NextResponse.json(
        { error: "A Project must retain at least one active Lead." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      unchanged: outcome.kind === "UNCHANGED",
      member: outcome.kind === "SUCCESS" ? outcome.member : undefined,
    });
  } catch (error) {
    console.error("[MEN Project Members] Role update failed:", error);
    return NextResponse.json(
      { error: "Unable to change this member's role." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext,
) {
  const { projectId } = await params;
  const result = await getAccess(request, projectId);

  if (result.response) return result.response;
  const access = result.access!;

  const body = await request.json().catch(() => null);
  const parsed = z.object({ userId: z.string().min(1) }).safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide the member's user ID." },
      { status: 400 },
    );
  }

  const { userId } = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.projectMember.findFirst({
        where: { projectId, userId, leftAt: null },
        include: {
          user: {
            select: { fullName: true, email: true },
          },
        },
      });

      if (!existing) return { kind: "NOT_FOUND" as const };

      if (existing.role === "LEAD") {
        const leadCount = await tx.projectMember.count({
          where: {
            projectId,
            role: "LEAD",
            leftAt: null,
          },
        });

        if (leadCount <= 1) return { kind: "LAST_LEAD" as const };
      }

      const removedAt = new Date();

      await tx.projectMember.update({
        where: { id: existing.id },
        data: {
          leftAt: removedAt,
          removedById: access.userId,
        },
      });

      await writeAuditLog(tx, {
        actorId: access.userId,
        actorRole: actorRole(access),
        action: "PROJECT_MEMBER_REMOVED",
        entityType: "PROJECT_MEMBER",
        entityId: existing.id,
        scopeType: "PROJECT",
        scopeId: projectId,
        beforeData: {
          userId,
          fullName: existing.user.fullName,
          email: existing.user.email,
          role: existing.role,
        },
        afterData: {
          leftAt: removedAt.toISOString(),
          removedById: access.userId,
        },
      });

      return { kind: "SUCCESS" as const };
    });

    if (outcome.kind === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Active Project membership not found." },
        { status: 404 },
      );
    }

    if (outcome.kind === "LAST_LEAD") {
      return NextResponse.json(
        { error: "You cannot remove the last active Project Lead." },
        { status: 409 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[MEN Project Members] Removal failed:", error);
    return NextResponse.json(
      { error: "Unable to remove this Project member." },
      { status: 500 },
    );
  }
}