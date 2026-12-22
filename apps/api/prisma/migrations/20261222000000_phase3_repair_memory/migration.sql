-- AlterEnum
ALTER TYPE "WorkStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';

-- CreateEnum
CREATE TYPE "RecurrenceStatus" AS ENUM ('NONE', 'PENDING_REVIEW', 'CONFIRMED', 'UNRELATED', 'REJECTED');

-- AlterTable
ALTER TABLE "Site" ADD COLUMN "direction" VARCHAR(80);

-- AlterTable
ALTER TABLE "Repair" ADD COLUMN "startedAt" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "ActivityLog" ADD COLUMN "details" TEXT;

-- AlterTable
ALTER TABLE "Report" ADD COLUMN "gpsAccuracy" DOUBLE PRECISION,
ADD COLUMN "direction" VARCHAR(80),
ADD COLUMN "possibleRecurrence" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "recurrenceStatus" "RecurrenceStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "linkedRepairId" UUID,
ADD COLUMN "duplicateOfId" UUID,
ADD COLUMN "reviewedById" UUID,
ADD COLUMN "reviewedAt" TIMESTAMPTZ,
ADD COLUMN "reviewNotes" TEXT;

-- CreateTable
CREATE TABLE "ReportSupport" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "reportId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "notes" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportSupport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Report_dataset_recurrenceStatus_idx" ON "Report"("dataset", "recurrenceStatus");

-- CreateIndex
CREATE INDEX "Report_linkedRepairId_idx" ON "Report"("linkedRepairId");

-- CreateIndex
CREATE INDEX "Report_duplicateOfId_idx" ON "Report"("duplicateOfId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportSupport_reportId_userId_key" ON "ReportSupport"("reportId", "userId");

-- CreateIndex
CREATE INDEX "ReportSupport_dataset_reportId_idx" ON "ReportSupport"("dataset", "reportId");

-- CreateIndex
CREATE INDEX "ReportSupport_userId_idx" ON "ReportSupport"("userId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_linkedRepairId_dataset_fkey" FOREIGN KEY ("linkedRepairId", "dataset") REFERENCES "Repair"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_duplicateOfId_dataset_fkey" FOREIGN KEY ("duplicateOfId", "dataset") REFERENCES "Report"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reviewedById_dataset_fkey" FOREIGN KEY ("reviewedById", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ReportSupport" ADD CONSTRAINT "ReportSupport_reportId_dataset_fkey" FOREIGN KEY ("reportId", "dataset") REFERENCES "Report"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ReportSupport" ADD CONSTRAINT "ReportSupport_userId_dataset_fkey" FOREIGN KEY ("userId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Guard duplicate linkage and GPS accuracy values at the SQL boundary.
ALTER TABLE "Report" ADD CONSTRAINT "no_self_duplicate" CHECK ("duplicateOfId" IS NULL OR "duplicateOfId" <> "id");
ALTER TABLE "Report" ADD CONSTRAINT "valid_gps_accuracy" CHECK ("gpsAccuracy" IS NULL OR "gpsAccuracy" >= 0);
