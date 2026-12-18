import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

const createPrioritySchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).optional(),
});

export async function GET(request: NextRequest) {
  const access = await getStrategyAccess(request);

  if (!access.authorized) {
    return access.response;
  }

  const priorities = await prisma.priority.findMany({
    where: {
      organizationId: access.organizationId,
    },
    include: {
      outputs: {
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [
      { status: "asc" },
      { createdAt: "desc" },
    ],
  });

  return NextResponse.json({
    priorities,
    canManage: access.canManage,
  });
}

export async function POST(request: NextRequest) {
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

  const body = await request.json().catch(() => null);
  const parsed = createPrioritySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid priority information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  try {
    const priority = await prisma.$transaction(async (tx) => {
      const created = await tx.priority.create({
        data: {
          organizationId: access.organizationId,
          title: parsed.data.title,
          description: parsed.data.description || null,
          createdById: access.userId,
        },
      });

     await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: "ADMIN",
  action: "PRIORITY_CREATED",
  entityType: "PRIORITY",
  entityId: created.id,
  scopeType: "ORGANIZATION",
  scopeId: access.organizationId,
  afterData: {
    title: created.title,
    description: created.description,
    status: created.status,
  },
});

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        priority,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Strategy] Priority creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create priority." },
      { status: 500 },
    );
  }
}