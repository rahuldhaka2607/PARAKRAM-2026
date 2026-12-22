-- CreateEnum
CREATE TYPE "ImageAnalysisStatus" AS ENUM ('PENDING', 'COMPLETED', 'UNAVAILABLE', 'TIMEOUT', 'FAILED');

-- CreateEnum
CREATE TYPE "ReuseReviewStatus" AS ENUM ('NONE', 'PENDING_REVIEW', 'CONFIRMED_REUSE', 'DISMISSED');

-- AlterTable
ALTER TABLE "Report" ADD COLUMN "predictedCategory" VARCHAR(80),
ADD COLUMN "manualCategoryOverride" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Image" ADD COLUMN "originalSha256" VARCHAR(64),
ADD COLUMN "sha256" VARCHAR(64),
ADD COLUMN "dhash" VARCHAR(16),
ADD COLUMN "width" INTEGER,
ADD COLUMN "height" INTEGER,
ADD COLUMN "blurScore" DOUBLE PRECISION,
ADD COLUMN "brightness" DOUBLE PRECISION,
ADD COLUMN "contrast" DOUBLE PRECISION,
ADD COLUMN "overexposedRatio" DOUBLE PRECISION,
ADD COLUMN "underexposedRatio" DOUBLE PRECISION,
ADD COLUMN "usable" BOOLEAN,
ADD COLUMN "qualityStatus" VARCHAR(24),
ADD COLUMN "recommendations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "analysisStatus" "ImageAnalysisStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "analysisError" TEXT,
ADD COLUMN "analyzedAt" TIMESTAMPTZ,
ADD COLUMN "detectorLoaded" BOOLEAN,
ADD COLUMN "detectionStatus" VARCHAR(32),
ADD COLUMN "predictedCategory" VARCHAR(80),
ADD COLUMN "confidence" DOUBLE PRECISION,
ADD COLUMN "detections" JSONB,
ADD COLUMN "modelVersion" VARCHAR(120),
ADD COLUMN "reuseFlagged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "reuseReason" TEXT,
ADD COLUMN "matchedImageId" UUID,
ADD COLUMN "reuseSimilarityScore" INTEGER,
ADD COLUMN "reuseReviewStatus" "ReuseReviewStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "reuseReviewedById" UUID,
ADD COLUMN "reuseReviewedAt" TIMESTAMPTZ,
ADD COLUMN "reuseReviewNotes" TEXT;

-- CreateIndex
CREATE INDEX "Image_dataset_originalSha256_idx" ON "Image"("dataset", "originalSha256");

-- CreateIndex
CREATE INDEX "Image_dataset_sha256_idx" ON "Image"("dataset", "sha256");

-- CreateIndex
CREATE INDEX "Image_dataset_dhash_idx" ON "Image"("dataset", "dhash");

-- CreateIndex
CREATE INDEX "Image_dataset_reuseReviewStatus_idx" ON "Image"("dataset", "reuseReviewStatus");

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_reuseReviewedById_dataset_fkey" FOREIGN KEY ("reuseReviewedById", "dataset") REFERENCES "User"("id", "dataset") ON DELETE RESTRICT ON UPDATE RESTRICT;
