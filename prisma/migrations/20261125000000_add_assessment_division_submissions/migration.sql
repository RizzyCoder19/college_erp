-- CreateTable: AssessmentDivisionSubmission
CREATE TABLE "AssessmentDivisionSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'MODERATED', 'APPROVED')),
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "submittedAt" DATETIME,
    "moderatedById" TEXT,
    "moderatedAt" DATETIME,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    "reopenedById" TEXT,
    "reopenedAt" DATETIME,
    "reopenReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AssessmentDivisionSubmission_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_reopenedById_fkey" FOREIGN KEY ("reopenedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: AssessmentDivisionLifecycleAudit
CREATE TABLE "AssessmentDivisionLifecycleAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "submissionId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "action" TEXT NOT NULL CHECK ("action" IN ('INIT_BATCH', 'SAVE_DRAFT', 'SUBMIT', 'MODERATE', 'APPROVE', 'REOPEN')),
    "performedById" TEXT NOT NULL,
    "performedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "metadata" TEXT,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssessmentDivisionSubmission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: AssessmentSubmissionIdempotency
CREATE TABLE "AssessmentSubmissionIdempotency" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "idempotencyKey" TEXT NOT NULL,
    "submissionId" TEXT,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "operationType" TEXT NOT NULL CHECK ("operationType" IN ('SAVE_DRAFT', 'SUBMIT_MARKS', 'MODERATE_MARKS', 'APPROVE_DIVISION', 'REOPEN_DIVISION')),
    "targetVersion" INTEGER NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "responseStatus" TEXT NOT NULL CHECK ("responseStatus" = 'SUCCESS'),
    "responseBody" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssessmentSubmissionIdempotency_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssessmentDivisionSubmission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: ExamResultAmendmentAudit
CREATE TABLE "ExamResultAmendmentAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resultSummaryId" TEXT NOT NULL,
    "previousVersion" INTEGER NOT NULL,
    "newVersion" INTEGER NOT NULL,
    "justification" TEXT NOT NULL,
    "documentaryReference" TEXT,
    "amendedById" TEXT NOT NULL,
    "amendedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamResultAmendmentAudit_resultSummaryId_fkey" FOREIGN KEY ("resultSummaryId") REFERENCES "ExamResultSummary" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ExamResultAmendmentAudit_amendedById_fkey" FOREIGN KEY ("amendedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Add calculationVersion to ExamResultSummary if not exists
ALTER TABLE "ExamResultSummary" ADD COLUMN "calculationVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateUniqueIndex: Compound uniqueness on componentId and divisionId
CREATE UNIQUE INDEX "AssessmentDivisionSubmission_componentId_divisionId_key" ON "AssessmentDivisionSubmission"("componentId", "divisionId");

-- CreateUniqueIndex: IdempotencyKey
CREATE UNIQUE INDEX "AssessmentSubmissionIdempotency_idempotencyKey_key" ON "AssessmentSubmissionIdempotency"("idempotencyKey");

-- CreateIndexes
CREATE INDEX "AssessmentDivisionSubmission_componentId_idx" ON "AssessmentDivisionSubmission"("componentId");
CREATE INDEX "AssessmentDivisionSubmission_divisionId_idx" ON "AssessmentDivisionSubmission"("divisionId");
CREATE INDEX "AssessmentDivisionSubmission_status_idx" ON "AssessmentDivisionSubmission"("status");

CREATE INDEX "AssessmentDivisionLifecycleAudit_submissionId_idx" ON "AssessmentDivisionLifecycleAudit"("submissionId");
CREATE INDEX "AssessmentDivisionLifecycleAudit_componentId_divisionId_idx" ON "AssessmentDivisionLifecycleAudit"("componentId", "divisionId");
CREATE INDEX "AssessmentDivisionLifecycleAudit_performedAt_idx" ON "AssessmentDivisionLifecycleAudit"("performedAt");

CREATE INDEX "AssessmentSubmissionIdempotency_submissionId_idx" ON "AssessmentSubmissionIdempotency"("submissionId");
CREATE INDEX "AssessmentSubmissionIdempotency_componentId_divisionId_idx" ON "AssessmentSubmissionIdempotency"("componentId", "divisionId");
CREATE INDEX "AssessmentSubmissionIdempotency_createdAt_idx" ON "AssessmentSubmissionIdempotency"("createdAt");

CREATE INDEX "ExamResultAmendmentAudit_resultSummaryId_idx" ON "ExamResultAmendmentAudit"("resultSummaryId");
CREATE INDEX "ExamResultAmendmentAudit_amendedById_idx" ON "ExamResultAmendmentAudit"("amendedById");

-- SQLite Immutability Triggers for AssessmentDivisionLifecycleAudit
CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_division_lifecycle_audit"
BEFORE UPDATE ON "AssessmentDivisionLifecycleAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be updated.');
END;

CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_division_lifecycle_audit"
BEFORE DELETE ON "AssessmentDivisionLifecycleAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be deleted.');
END;

-- SQLite Immutability Triggers for AssessmentRevisionAudit
CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_assessment_revision_audit"
BEFORE UPDATE ON "AssessmentRevisionAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be updated.');
END;

CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_assessment_revision_audit"
BEFORE DELETE ON "AssessmentRevisionAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be deleted.');
END;
