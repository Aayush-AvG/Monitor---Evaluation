import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

type RouteContext = {
  params: Promise<{ outputId: string }>;
};

const assignmentSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["LEAD", "EMPLOYEE"]),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().max(500).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: RouteContext,
) {
  const access = await requireAdmin();

  if (!access.authorized) {
    return access.response;
  }

  const { outputId } = await params;

  const output = await prisma.output.findFirst({
    where: {
      id: outputId,
      organizationId: access.admin.organizationId,
    },
    select: {
      id: true,
      title: true,
    },
  });

  if (!output) {
    return NextResponse.json(
      { error: "Output not found." },
      { status: 404 },
    );
  }

  const [assignments, members] = await Promise.all([
    prisma.outputAssignment.findMany({
      where: {
        outputId,
        organizationId: access.admin.organizationId,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            accountStatus: true,
          },
        },
        assignedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        revokedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    }),

    prisma.organizationMember.findMany({
      where: {
        organizationId: access.admin.organizationId,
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
        user: {
          fullName: "asc",
        },
      },
    }),
  ]);

  const now = new Date();

  return NextResponse.json({
    output,
    assignments: assignments.map((assignment) => ({
      ...assignment,
      isEffective:
        assignment.revokedAt === null &&
        assignment.startAt <= now &&
        (assignment.endAt === null || assignment.endAt > now),
    })),
    members: members.map((member) => member.user),
  });
}

export async function POST(
  request: NextRequest,
  { params }: RouteContext,
) {
  const access = await requireAdmin();

  if (!access.authorized) {
    return access.response;
  }

  const { outputId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = assignmentSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid assignment information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const startAt = data.startAt
    ? new Date(data.startAt)
    : new Date();
  const endAt = data.endAt
    ? new Date(data.endAt)
    : null;

  if (endAt && endAt <= startAt) {
    return NextResponse.json(
      {
        error: "The assignment end date must be after its start date.",
      },
      { status: 400 },
    );
  }

  const [output, member] = await Promise.all([
    prisma.output.findFirst({
      where: {
        id: outputId,
        organizationId: access.admin.organizationId,
        archivedAt: null,
      },
      select: {
        id: true,
        title: true,
      },
    }),

    prisma.organizationMember.findFirst({
      where: {
        organizationId: access.admin.organizationId,
        userId: data.userId,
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
    }),
  ]);

  if (!output) {
    return NextResponse.json(
      { error: "Output not found or archived." },
      { status: 404 },
    );
  }

  if (!member) {
    return NextResponse.json(
      {
        error: "The selected person is not an active organization member.",
      },
      { status: 400 },
    );
  }

  const existing = await prisma.outputAssignment.findMany({
    where: {
      organizationId: access.admin.organizationId,
      outputId,
      userId: data.userId,
      role: data.role,
      revokedAt: null,
    },
    select: {
      startAt: true,
      endAt: true,
    },
  });

  const overlaps = existing.some((item) => {
    const existingEnd =
      item.endAt?.getTime() ?? Number.POSITIVE_INFINITY;

    const newEnd =
      endAt?.getTime() ?? Number.POSITIVE_INFINITY;

    return (
      item.startAt.getTime() < newEnd &&
      startAt.getTime() < existingEnd
    );
  });

  if (overlaps) {
    return NextResponse.json(
      {
        error:
          "This person already has an overlapping assignment with the same role on this Output.",
      },
      { status: 409 },
    );
  }

  try {
    const assignment = await prisma.$transaction(async (tx) => {
      const created = await tx.outputAssignment.create({
        data: {
          organizationId: access.admin.organizationId,
          outputId,
          userId: data.userId,
          role: data.role,
          startAt,
          endAt,
          assignmentReason: data.reason || null,
          assignedById: access.admin.id,
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: access.admin.id,
          action: "OUTPUT_ASSIGNMENT_CREATED",
          entityType: "OUTPUT_ASSIGNMENT",
          entityId: created.id,
          afterData: {
            outputId,
            outputTitle: output.title,
            userId: created.userId,
            userName: created.user.fullName,
            role: created.role,
            startAt: created.startAt.toISOString(),
            endAt: created.endAt?.toISOString() ?? null,
            reason: created.assignmentReason,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        assignment,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "[MEN Output Assignments] Create failed:",
      error,
    );

    return NextResponse.json(
      { error: "Unable to create Output assignment." },
      { status: 500 },
    );
  }
}