-- CreateTable
CREATE TABLE "activity_assignments" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT,
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,

    CONSTRAINT "activity_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_assignments_userId_removedAt_idx" ON "activity_assignments"("userId", "removedAt");

-- CreateIndex
CREATE INDEX "activity_assignments_activityId_removedAt_isPrimary_idx" ON "activity_assignments"("activityId", "removedAt", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "activity_assignments_activityId_userId_key" ON "activity_assignments"("activityId", "userId");

-- AddForeignKey
ALTER TABLE "activity_assignments" ADD CONSTRAINT "activity_assignments_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_assignments" ADD CONSTRAINT "activity_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_assignments" ADD CONSTRAINT "activity_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_assignments" ADD CONSTRAINT "activity_assignments_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "activity_assignments" (
  "id",
  "activityId",
  "userId",
  "isPrimary",
  "assignedAt"
)
SELECT
  'aa_' || md5(a."id" || ':' || a."assignedToId"),
  a."id",
  a."assignedToId",
  TRUE,
  a."createdAt"
FROM "activities" a
WHERE a."assignedToId" IS NOT NULL
ON CONFLICT ("activityId", "userId") DO NOTHING;
