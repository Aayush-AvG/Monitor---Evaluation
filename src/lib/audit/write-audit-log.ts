
import "server-only";

import type { Prisma } from "@/generated/prisma/client";

type AuditInput = {
  actorId: string;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  scopeType?: string | null;
  scopeId?: string | null;
  reason?: string | null;
  beforeData?: Prisma.InputJsonValue | null;
  afterData?: Prisma.InputJsonValue | null;
  metadata?: Prisma.InputJsonValue | null;
};

export async function writeAuditLog(
  tx: Prisma.TransactionClient,
  input: AuditInput,
) {
  return tx.auditLog.create({
    data: {
      actorId: input.actorId,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      scopeType: input.scopeType ?? null,
      scopeId: input.scopeId ?? null,
      reason: input.reason ?? null,
      beforeData: input.beforeData ?? undefined,
      afterData: input.afterData ?? undefined,
      metadata: input.metadata ?? undefined,
    },
  });
}
