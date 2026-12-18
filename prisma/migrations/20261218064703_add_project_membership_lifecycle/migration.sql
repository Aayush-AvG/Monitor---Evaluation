-- AlterTable
ALTER TABLE "project_members" ADD COLUMN     "leftAt" TIMESTAMP(3),
ADD COLUMN     "removedById" TEXT;

-- CreateIndex
CREATE INDEX "project_members_projectId_leftAt_role_idx" ON "project_members"("projectId", "leftAt", "role");
