-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Dataset" AS ENUM ('live', 'demo');

-- CreateEnum
CREATE TYPE "Origin" AS ENUM ('seeded', 'submitted');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DUPLICATE', 'REJECTED');

-- CreateTable
CREATE TABLE "Site" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL,
    "city" TEXT NOT NULL,
    "road" TEXT NOT NULL,
    "landmark" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL,
    "siteId" UUID NOT NULL,
    "observedAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT NOT NULL,
    "photoKey" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Repair" (
    "id" UUID NOT NULL,
    "dataset" "Dataset" NOT NULL,
    "origin" "Origin" NOT NULL,
    "siteId" UUID NOT NULL,
    "completedAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT NOT NULL,
    "photoKey" TEXT,

    CONSTRAINT "Repair_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Site_dataset_city_latitude_longitude_idx" ON "Site"("dataset", "city", "latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "Site_id_dataset_key" ON "Site"("id", "dataset");

-- CreateIndex
CREATE INDEX "Report_siteId_observedAt_idx" ON "Report"("siteId", "observedAt");

-- CreateIndex
CREATE INDEX "Report_dataset_status_idx" ON "Report"("dataset", "status");

-- CreateIndex
CREATE INDEX "Repair_siteId_completedAt_idx" ON "Repair"("siteId", "completedAt");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_siteId_dataset_fkey" FOREIGN KEY ("siteId", "dataset") REFERENCES "Site"("id", "dataset") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repair" ADD CONSTRAINT "Repair_siteId_dataset_fkey" FOREIGN KEY ("siteId", "dataset") REFERENCES "Site"("id", "dataset") ON DELETE RESTRICT ON UPDATE CASCADE;
