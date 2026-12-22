-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterTable
ALTER TABLE "Defect" ADD COLUMN "severity" "Severity" NOT NULL DEFAULT 'MEDIUM';

-- AlterTable
ALTER TABLE "Report" ADD COLUMN "severity" "Severity";

-- CreateIndex
CREATE INDEX "Defect_dataset_severity_idx" ON "Defect"("dataset", "severity");
