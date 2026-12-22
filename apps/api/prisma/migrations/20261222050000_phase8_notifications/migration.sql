-- Phase 8: Notification Centre categories and action links (non-destructive)
CREATE TYPE "NotificationCategory" AS ENUM (
  'COMPLAINT_UPDATE',
  'ASSIGNMENT_CHANGE',
  'REPAIR_COMPLETION',
  'INSPECTION_RESULT',
  'RECURRENCE_ALERT',
  'FOLLOW_UP_REMINDER',
  'WARRANTY_REVIEW',
  'SYSTEM'
);

ALTER TABLE "Notification"
  ADD COLUMN "category" "NotificationCategory" NOT NULL DEFAULT 'COMPLAINT_UPDATE',
  ADD COLUMN "actionUrl" VARCHAR(200);

CREATE INDEX "Notification_userId_category_readAt_idx"
  ON "Notification"("userId", "category", "readAt");
