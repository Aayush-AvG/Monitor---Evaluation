-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SyncStatus" ADD VALUE 'RETRYABLE';
ALTER TYPE "SyncStatus" ADD VALUE 'CONFLICT';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "actorRole" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "scopeId" TEXT,
ADD COLUMN     "scopeType" TEXT;

-- AlterTable
ALTER TABLE "sync_mutations" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "conflictData" JSONB,
ADD COLUMN     "expectedVersion" INTEGER,
ADD COLUMN     "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN     "resultData" JSONB;

-- CreateIndex
CREATE INDEX "sync_mutations_status_updatedAt_idx" ON "sync_mutations"("status", "updatedAt");
