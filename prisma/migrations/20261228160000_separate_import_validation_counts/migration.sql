ALTER TABLE "ImportJob" ADD COLUMN "validationRejectedRows" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ImportJob" ADD COLUMN "validationDuplicateRows" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ImportJob" ADD COLUMN "validationConflictRows" INTEGER NOT NULL DEFAULT 0;

UPDATE "ImportJob"
SET "validationRejectedRows" = (
      SELECT COUNT(*) FROM "ImportRowOutcome" o WHERE o."jobId"="ImportJob"."id" AND o."status" IN ('REJECTED','FAILED_FINAL')
    ),
    "validationDuplicateRows" = (
      SELECT COUNT(*) FROM "ImportRowOutcome" o WHERE o."jobId"="ImportJob"."id" AND o."status"='DUPLICATE_SKIPPED'
    ),
    "validationConflictRows" = (
      SELECT COUNT(*) FROM "ImportRowOutcome" o WHERE o."jobId"="ImportJob"."id" AND o."status"='CONFLICT'
    )
WHERE "validatedAt" IS NOT NULL;
