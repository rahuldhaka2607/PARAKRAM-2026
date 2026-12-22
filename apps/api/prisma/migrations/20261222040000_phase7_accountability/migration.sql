-- CreateEnum
CREATE TYPE "CitizenFeedbackOutcome" AS ENUM ('VISIBLE_IMPROVEMENT', 'DAMAGE_REMAINS', 'DAMAGE_RETURNED');

-- AlterTable
ALTER TABLE "Repair" ADD COLUMN "contractRef" VARCHAR(120),
ADD COLUMN "warrantyMonths" INTEGER,
ADD COLUMN "warrantyStartsAt" TIMESTAMPTZ,
ADD COLUMN "warrantyExpiresAt" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "Inspection" ADD COLUMN "intervalDays" INTEGER,
ADD COLUMN "inspectionKind" VARCHAR(32) NOT NULL DEFAULT 'CUSTOM',
ADD COLUMN "notes" VARCHAR(500);

-- AlterTable
ALTER TABLE "Verification" ADD COLUMN "citizenOutcome" "CitizenFeedbackOutcome",
ADD COLUMN "requestedReinspection" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "evidenceImageId" UUID;

-- CreateTable
CREATE TABLE "RepairDocument" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "repairId" UUID NOT NULL,
    "uploaderId" UUID NOT NULL,
    "docType" VARCHAR(40) NOT NULL DEFAULT 'OTHER',
    "fileName" VARCHAR(160) NOT NULL,
    "mimeType" VARCHAR(80) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepairDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RepairDocument_storageKey_key" ON "RepairDocument"("storageKey");

-- CreateIndex
CREATE INDEX "RepairDocument_repairId_idx" ON "RepairDocument"("repairId");

-- CreateIndex
CREATE INDEX "RepairDocument_dataset_uploaderId_idx" ON "RepairDocument"("dataset", "uploaderId");

-- AddForeignKey
ALTER TABLE "RepairDocument" ADD CONSTRAINT "RepairDocument_repairId_dataset_fkey" FOREIGN KEY ("repairId", "dataset") REFERENCES "Repair"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RepairDocument" ADD CONSTRAINT "RepairDocument_uploaderId_dataset_fkey" FOREIGN KEY ("uploaderId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;
