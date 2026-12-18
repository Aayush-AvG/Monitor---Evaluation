
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getProjectAccess,
  getStrategyAccess,
} from "@/lib/strategy/access";
import { writeAuditLog } from "@/lib/audit/write-audit-log";

type RouteContext = {
  params: Promise<{ activityId: string }>;
};

const createEvidenceSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileUrl: z.string().trim().url().max(2048),
  mimeType: z.string().trim().max(150).nullable().optional(),
  fileSize: z.number().int().positive().nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
});

async function resolveActivity(
  request: NextRequest,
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
      title: true,
      assignedToId: true,
      projectId: true,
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

  const access = await getProjectAccess(request, activity.projectId);

  if (!access.authorized) {
    return { error: access.response };
  }

  const isAssignedEmployee =
    access.canWork && activity.assignedToId === access.userId;

  if (!access.isAdmin && !access.canLead && !isAssignedEmployee) {
    return {
      error: NextResponse.json(
        { error: "You do not have access to this activity." },
        { status: 403 },
      ),
    };
  }

  return { activity, access, isAssignedEmployee };
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await resolveActivity(request, activityId);

  if ("error" in result) return result.error;

  const evidence = await prisma.evidenceAsset.findMany({
    where: {
      targetType: "ACTIVITY",
      targetId: activityId,
    },
    include: {
      uploadedBy: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ evidence });
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await resolveActivity(request, activityId);

  if ("error" in result) return result.error;

  const parsed = createEvidenceSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid evidence details.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (!/^https?:\/\//i.test(data.fileUrl)) {
    return NextResponse.json(
      { error: "Evidence URL must use HTTP or HTTPS." },
      { status: 400 },
    );
  }

  const evidence = await prisma.$transaction(async (tx) => {
    const created = await tx.evidenceAsset.create({
      data: {
        targetType: "ACTIVITY",
        targetId: activityId,
        uploadedById: result.access.userId,
        fileName: data.fileName,
        fileUrl: data.fileUrl,
        mimeType: data.mimeType || null,
        fileSize: data.fileSize ?? null,
        description: data.description || null,
      },
      include: {
        uploadedBy: {
          select: { id: true, fullName: true },
        },
      },
    });

 await writeAuditLog(tx, {
  actorId: result.access.userId,
  actorRole: result.access.isAdmin
    ? "ADMIN"
    : result.access.membershipRole ?? "MEMBER",
  action: "ACTIVITY_EVIDENCE_ADDED",
  entityType: "EVIDENCE_ASSET",
  entityId: created.id,
  scopeType: "PROJECT",
  scopeId: result.activity.projectId,
  afterData: {
    evidenceId: created.id,
    targetType: created.targetType,
    targetId: created.targetId,
    fileName: created.fileName,
    mimeType: created.mimeType,
    fileSize: created.fileSize,
    description: created.description,
  },
  metadata: {
    activityId,
    activityTitle: result.activity.title,
  },
});

    return created;
  });

  return NextResponse.json({ evidence }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext,
) {
  const { activityId } = await context.params;
  const result = await resolveActivity(request, activityId);

  if ("error" in result) return result.error;

  const evidenceId = request.nextUrl.searchParams.get("evidenceId");

  if (!evidenceId) {
    return NextResponse.json(
      { error: "Evidence ID is required." },
      { status: 400 },
    );
  }

  const evidence = await prisma.evidenceAsset.findFirst({
    where: {
      id: evidenceId,
      targetType: "ACTIVITY",
      targetId: activityId,
    },
    select: {
      id: true,
      uploadedById: true,
      fileName: true,
      description: true,
    },
  });

  if (!evidence) {
    return NextResponse.json(
      { error: "Evidence record not found." },
      { status: 404 },
    );
  }

  const canDelete =
    result.access.isAdmin ||
    result.access.canLead ||
    evidence.uploadedById === result.access.userId;

  if (!canDelete) {
    return NextResponse.json(
      { error: "You cannot remove this evidence record." },
      { status: 403 },
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.evidenceAsset.delete({
      where: { id: evidence.id },
    });

  await writeAuditLog(tx, {
  actorId: result.access.userId,
  actorRole: result.access.isAdmin
    ? "ADMIN"
    : result.access.membershipRole ?? "MEMBER",
  action: "ACTIVITY_EVIDENCE_REMOVED",
  entityType: "EVIDENCE_ASSET",
  entityId: evidence.id,
  scopeType: "PROJECT",
  scopeId: result.activity.projectId,
  beforeData: {
    evidenceId: evidence.id,
    fileName: evidence.fileName,
    description: evidence.description,
  },
  metadata: {
    activityId,
    activityTitle: result.activity.title,
  },
});
  });

  return NextResponse.json({ success: true });
}
