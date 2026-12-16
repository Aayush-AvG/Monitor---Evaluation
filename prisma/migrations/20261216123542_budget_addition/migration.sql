/*
  Warnings:

  - A unique constraint covering the columns `[organizationId,code]` on the table `projects` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "budgetAmount" DECIMAL(14,2),
ADD COLUMN     "budgetCurrency" VARCHAR(3) NOT NULL DEFAULT 'NPR';

-- CreateIndex
CREATE UNIQUE INDEX "projects_organizationId_code_key" ON "projects"("organizationId", "code");
