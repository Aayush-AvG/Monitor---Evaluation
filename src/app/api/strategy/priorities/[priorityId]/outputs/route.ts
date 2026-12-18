import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { prisma } from "@/lib/prisma";
import { getStrategyAccess } from "@/lib/strategy/access";

type RouteContext = {
  params: Promise<{
    priorityId: string;
  }>;
};

const createOutputSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: RouteContext,
) {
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

  const { priorityId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = createOutputSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid output information.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  try {
    const output = await prisma.$transaction(async (tx) => {
      const priority = await tx.priority.findFirst({
        where: {
          id: priorityId,
          organizationId: access.organizationId,
        },
        select: {
          id: true,
          title: true,
        },
      });

      if (!priority) {
        return null;
      }

      const created = await tx.output.create({
        data: {
          organizationId: access.organizationId,
          priorityId: priority.id,
          title: parsed.data.title,
          description: parsed.data.description || null,
          createdById: access.userId,
        },
      });

  await writeAuditLog(tx, {
  actorId: access.userId,
  actorRole: "ADMIN",
  action: "OUTPUT_CREATED",
  entityType: "OUTPUT",
  entityId: created.id,
  scopeType: "PRIORITY",
  scopeId: priority.id,
  afterData: {
    title: created.title,
    description: created.description,
    priorityId: priority.id,
    priorityTitle: priority.title,
    status: created.status,
  },
  metadata: {
    organizationId: access.organizationId,
  },
});

      return created;
    });

    if (!output) {
      return NextResponse.json(
        { error: "Priority not found in your organization." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        output,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[MEN Strategy] Output creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create output." },
      { status: 500 },
    );
  }
}