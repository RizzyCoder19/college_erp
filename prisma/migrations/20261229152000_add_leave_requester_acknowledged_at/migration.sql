-- Add requesterAcknowledgedAt to LeaveRequest and mark existing decisions as already seen
ALTER TABLE "LeaveRequest" ADD COLUMN "requesterAcknowledgedAt" DATETIME;

UPDATE "LeaveRequest"
SET "requesterAcknowledgedAt" = COALESCE("reviewedAt", "updatedAt", CURRENT_TIMESTAMP)
WHERE "status" IN ('APPROVED', 'REJECTED')
  AND "requesterAcknowledgedAt" IS NULL;
