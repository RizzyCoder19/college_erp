-- CreateTable
CREATE TABLE "ImportJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL CHECK ("entityType" IN ('STUDENT', 'FACULTY')),
    "status" TEXT NOT NULL DEFAULT 'UPLOADING' CHECK ("status" IN ('UPLOADING', 'UPLOADED', 'UPLOAD_FAILED', 'VALIDATING', 'PREVIEW_READY', 'VALIDATION_FAILED', 'AWAITING_APPROVAL', 'APPROVED', 'REJECTED', 'QUEUED', 'PROCESSING', 'RETRY_WAIT', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCEL_REQUESTED', 'CANCELLED', 'CANCELLED_PARTIAL', 'EXPIRED')),
    "requestedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "sourceFileName" TEXT NOT NULL,
    "sourceStorageKey" TEXT,
    "fileSha256" TEXT,
    "fileByteLength" INTEGER NOT NULL DEFAULT 0 CHECK ("fileByteLength" >= 0),
    "mappingJson" TEXT,
    "scopeSnapshotJson" TEXT NOT NULL,
    "validatorVersion" TEXT,
    "previewFingerprint" TEXT,
    "approvedFingerprint" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0 CHECK ("totalRows" >= 0),
    "readyRows" INTEGER NOT NULL DEFAULT 0 CHECK ("readyRows" >= 0),
    "rejectedRows" INTEGER NOT NULL DEFAULT 0 CHECK ("rejectedRows" >= 0),
    "processedRows" INTEGER NOT NULL DEFAULT 0 CHECK ("processedRows" >= 0),
    "insertedRows" INTEGER NOT NULL DEFAULT 0 CHECK ("insertedRows" >= 0),
    "duplicateRows" INTEGER NOT NULL DEFAULT 0 CHECK ("duplicateRows" >= 0),
    "conflictRows" INTEGER NOT NULL DEFAULT 0 CHECK ("conflictRows" >= 0),
    "nextRowNumber" INTEGER NOT NULL DEFAULT 1 CHECK ("nextRowNumber" >= 1),
    "chunkSize" INTEGER NOT NULL DEFAULT 100 CHECK ("chunkSize" BETWEEN 1 AND 250),
    "attemptCount" INTEGER NOT NULL DEFAULT 0 CHECK ("attemptCount" >= 0),
    "lastErrorCode" TEXT,
    "retryAfter" DATETIME,
    "leaseOwner" TEXT,
    "leaseExpiresAt" DATETIME,
    "ownershipVersion" INTEGER NOT NULL DEFAULT 0 CHECK ("ownershipVersion" >= 0),
    "cancelRequestedAt" DATETIME,
    "cancelledAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validatedAt" DATETIME,
    "approvedAt" DATETIME,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "expiresAt" DATETIME,
    CONSTRAINT "ImportJob_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ImportJob_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ImportJob_lease_pair_check" CHECK (("leaseOwner" IS NULL AND "leaseExpiresAt" IS NULL) OR ("leaseOwner" IS NOT NULL AND "leaseExpiresAt" IS NOT NULL))
);

-- CreateTable
CREATE TABLE "ImportRowOutcome" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL CHECK ("rowNumber" >= 1),
    "status" TEXT NOT NULL CHECK ("status" IN ('VALIDATED', 'REJECTED', 'DUPLICATE_SKIPPED', 'CONFLICT', 'COMMITTED', 'FAILED_RETRYABLE', 'FAILED_FINAL')),
    "errorCode" TEXT,
    "fieldPath" TEXT,
    "safeMessage" TEXT,
    "targetEntityType" TEXT,
    "targetEntityId" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ImportRowOutcome_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ImportJob" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImportChunk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "chunkNumber" INTEGER NOT NULL CHECK ("chunkNumber" >= 1),
    "firstRowNumber" INTEGER NOT NULL CHECK ("firstRowNumber" >= 1),
    "lastRowNumber" INTEGER NOT NULL CHECK ("lastRowNumber" >= "firstRowNumber"),
    "status" TEXT NOT NULL CHECK ("status" IN ('PROCESSING', 'COMMITTED', 'RETRY_WAIT', 'FAILED', 'CANCELLED')),
    "attemptCount" INTEGER NOT NULL DEFAULT 0 CHECK ("attemptCount" >= 0),
    "workerId" TEXT,
    "ownershipVersion" INTEGER NOT NULL DEFAULT 0 CHECK ("ownershipVersion" >= 0),
    "insertedCount" INTEGER NOT NULL DEFAULT 0 CHECK ("insertedCount" >= 0),
    "duplicateCount" INTEGER NOT NULL DEFAULT 0 CHECK ("duplicateCount" >= 0),
    "errorCount" INTEGER NOT NULL DEFAULT 0 CHECK ("errorCount" >= 0),
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "lastErrorCode" TEXT,
    CONSTRAINT "ImportChunk_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ImportJob" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ImportJob_idempotencyKey_key" ON "ImportJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ImportJob_status_createdAt_idx" ON "ImportJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ImportJob_requestedByUserId_createdAt_idx" ON "ImportJob"("requestedByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "ImportJob_status_leaseExpiresAt_idx" ON "ImportJob"("status", "leaseExpiresAt");

-- CreateIndex
CREATE INDEX "ImportRowOutcome_jobId_status_rowNumber_idx" ON "ImportRowOutcome"("jobId", "status", "rowNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ImportRowOutcome_jobId_rowNumber_key" ON "ImportRowOutcome"("jobId", "rowNumber");

-- CreateIndex
CREATE INDEX "ImportChunk_status_startedAt_idx" ON "ImportChunk"("status", "startedAt");

-- CreateIndex
CREATE INDEX "ImportChunk_jobId_status_idx" ON "ImportChunk"("jobId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ImportChunk_jobId_chunkNumber_key" ON "ImportChunk"("jobId", "chunkNumber");

