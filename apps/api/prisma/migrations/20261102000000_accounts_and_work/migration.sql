-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CITIZEN', 'MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR');

-- CreateEnum
CREATE TYPE "WorkStatus" AS ENUM ('OPEN', 'ASSIGNED', 'AWAITING_REVIEW', 'REWORK', 'REPAIRED');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "Decision" AS ENUM ('APPROVE', 'REJECT');

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "defectId" UUID,
ADD COLUMN     "reporterId" UUID,
ADD COLUMN     "requestId" UUID,
ADD COLUMN     "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Repair" ADD COLUMN     "contractorId" UUID,
ADD COLUMN     "defectId" UUID,
ADD COLUMN     "officerId" UUID,
ADD COLUMN     "status" "ClaimStatus" NOT NULL DEFAULT 'SUBMITTED',
ADD COLUMN     "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL DEFAULT 'submitted',
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CITIZEN',
    "city" VARCHAR(100),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "revokedAt" TIMESTAMPTZ,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contractor" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL DEFAULT 'submitted',
    "name" VARCHAR(120) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Contractor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Defect" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL,
    "siteId" UUID NOT NULL,
    "officerId" UUID,
    "contractorId" UUID,
    "category" TEXT NOT NULL,
    "status" "WorkStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Defect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inspection" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "defectId" UUID NOT NULL,
    "inspectorId" UUID NOT NULL,
    "scheduledAt" TIMESTAMPTZ NOT NULL,
    "inspectedAt" TIMESTAMPTZ,
    "findings" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verification" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "repairId" UUID NOT NULL,
    "reviewerId" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "decision" "Decision" NOT NULL,
    "notes" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Image" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "uploaderId" UUID NOT NULL,
    "reportId" UUID,
    "repairId" UUID,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "userId" UUID NOT NULL,
    "defectId" UUID,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMPTZ,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "actorId" UUID NOT NULL,
    "defectId" UUID,
    "action" TEXT NOT NULL,
    "targetId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_dataset_role_active_idx" ON "User"("dataset", "role", "active");

-- CreateIndex
CREATE UNIQUE INDEX "User_id_dataset_key" ON "User"("id", "dataset");

-- CreateIndex
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Contractor_dataset_active_idx" ON "Contractor"("dataset", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Contractor_id_dataset_key" ON "Contractor"("id", "dataset");

-- CreateIndex
CREATE UNIQUE INDEX "Contractor_dataset_name_city_key" ON "Contractor"("dataset", "name", "city");

-- CreateIndex
CREATE INDEX "Defect_siteId_createdAt_idx" ON "Defect"("siteId", "createdAt");

-- CreateIndex
CREATE INDEX "Defect_dataset_officerId_status_idx" ON "Defect"("dataset", "officerId", "status");

-- CreateIndex
CREATE INDEX "Defect_contractorId_idx" ON "Defect"("contractorId");

-- CreateIndex
CREATE UNIQUE INDEX "Defect_id_dataset_key" ON "Defect"("id", "dataset");

-- CreateIndex
CREATE UNIQUE INDEX "Defect_id_siteId_dataset_key" ON "Defect"("id", "siteId", "dataset");

-- CreateIndex
CREATE INDEX "Inspection_inspectorId_scheduledAt_idx" ON "Inspection"("inspectorId", "scheduledAt");

-- CreateIndex
CREATE INDEX "Inspection_defectId_idx" ON "Inspection"("defectId");

-- CreateIndex
CREATE INDEX "Verification_reviewerId_createdAt_idx" ON "Verification"("reviewerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Verification_repairId_reviewerId_key" ON "Verification"("repairId", "reviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "Image_storageKey_key" ON "Image"("storageKey");

-- CreateIndex
CREATE INDEX "Image_reportId_idx" ON "Image"("reportId");

-- CreateIndex
CREATE INDEX "Image_repairId_idx" ON "Image"("repairId");

-- CreateIndex
CREATE INDEX "Image_uploaderId_idx" ON "Image"("uploaderId");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_defectId_idx" ON "Notification"("defectId");

-- CreateIndex
CREATE INDEX "ActivityLog_dataset_createdAt_idx" ON "ActivityLog"("dataset", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_actorId_createdAt_idx" ON "ActivityLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_defectId_idx" ON "ActivityLog"("defectId");

-- CreateIndex
CREATE INDEX "Report_defectId_idx" ON "Report"("defectId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_id_dataset_key" ON "Report"("id", "dataset");

-- CreateIndex
CREATE UNIQUE INDEX "Report_reporterId_requestId_key" ON "Report"("reporterId", "requestId");

-- CreateIndex
CREATE INDEX "Repair_dataset_status_idx" ON "Repair"("dataset", "status");

-- CreateIndex
CREATE INDEX "Repair_contractorId_idx" ON "Repair"("contractorId");

-- CreateIndex
CREATE INDEX "Repair_defectId_idx" ON "Repair"("defectId");

-- CreateIndex
CREATE INDEX "Repair_officerId_idx" ON "Repair"("officerId");

-- CreateIndex
CREATE UNIQUE INDEX "Repair_id_dataset_key" ON "Repair"("id", "dataset");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_dataset_fkey" FOREIGN KEY ("userId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_siteId_dataset_fkey" FOREIGN KEY ("siteId", "dataset") REFERENCES "Site"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_officerId_dataset_fkey" FOREIGN KEY ("officerId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_contractorId_dataset_fkey" FOREIGN KEY ("contractorId", "dataset") REFERENCES "Contractor"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterId_dataset_fkey" FOREIGN KEY ("reporterId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_defectId_siteId_dataset_fkey" FOREIGN KEY ("defectId", "siteId", "dataset") REFERENCES "Defect"("id", "siteId", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Repair" ADD CONSTRAINT "Repair_defectId_siteId_dataset_fkey" FOREIGN KEY ("defectId", "siteId", "dataset") REFERENCES "Defect"("id", "siteId", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Repair" ADD CONSTRAINT "Repair_officerId_dataset_fkey" FOREIGN KEY ("officerId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Repair" ADD CONSTRAINT "Repair_contractorId_dataset_fkey" FOREIGN KEY ("contractorId", "dataset") REFERENCES "Contractor"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_defectId_dataset_fkey" FOREIGN KEY ("defectId", "dataset") REFERENCES "Defect"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_inspectorId_dataset_fkey" FOREIGN KEY ("inspectorId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Verification" ADD CONSTRAINT "Verification_repairId_dataset_fkey" FOREIGN KEY ("repairId", "dataset") REFERENCES "Repair"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Verification" ADD CONSTRAINT "Verification_reviewerId_dataset_fkey" FOREIGN KEY ("reviewerId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_uploaderId_dataset_fkey" FOREIGN KEY ("uploaderId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_reportId_dataset_fkey" FOREIGN KEY ("reportId", "dataset") REFERENCES "Report"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_repairId_dataset_fkey" FOREIGN KEY ("repairId", "dataset") REFERENCES "Repair"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_dataset_fkey" FOREIGN KEY ("userId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_defectId_dataset_fkey" FOREIGN KEY ("defectId", "dataset") REFERENCES "Defect"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_actorId_dataset_fkey" FOREIGN KEY ("actorId", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_defectId_dataset_fkey" FOREIGN KEY ("defectId", "dataset") REFERENCES "Defect"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Normalise identity at the boundary and guard provenance even for direct SQL writes.
ALTER TABLE "User" ADD CONSTRAINT "canonical_email" CHECK ("email" = lower(btrim("email"))),
  ADD CONSTRAINT "demo_identity" CHECK ("dataset" = 'demo' OR ("origin" = 'submitted' AND "email" NOT LIKE '%@roadwatch.test'));
ALTER TABLE "Image" ADD CONSTRAINT "one_evidence_parent" CHECK (num_nonnulls("reportId","repairId") = 1 AND "byteSize" > 0);
ALTER TABLE "Site" ADD CONSTRAINT "coordinates" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
CREATE UNIQUE INDEX "one_pending_claim" ON "Repair" ("defectId") WHERE "status" = 'SUBMITTED';
CREATE UNIQUE INDEX "one_inspector_decision" ON "Verification" ("repairId") WHERE "role" = 'INSPECTOR';
