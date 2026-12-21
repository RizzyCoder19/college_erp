-- CreateTable
CREATE TABLE "InstitutionalDeletionRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "targetRecordId" TEXT NOT NULL,
    "targetRecordSummary" TEXT,
    "reason" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewerId" TEXT,
    "reviewedAt" DATETIME,
    "decisionNote" TEXT,
    "executionSuccess" BOOLEAN,
    "executionOutcome" TEXT,
    CONSTRAINT "InstitutionalDeletionRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalDeletionRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "InstitutionalDeletionRequest_targetRecordId_idx" ON "InstitutionalDeletionRequest"("targetRecordId");

-- CreateIndex
CREATE INDEX "InstitutionalDeletionRequest_status_idx" ON "InstitutionalDeletionRequest"("status");

-- CreateIndex
CREATE INDEX "InstitutionalDeletionRequest_requesterId_idx" ON "InstitutionalDeletionRequest"("requesterId");

-- CreateIndex
CREATE INDEX "InstitutionalDeletionRequest_reviewerId_idx" ON "InstitutionalDeletionRequest"("reviewerId");
