-- Milestone D.2: Atomic FinanceSequence & Immutable FinanceAuditLog

CREATE TABLE IF NOT EXISTS "FinanceSequence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "docType" TEXT NOT NULL,
    "academicYearCode" TEXT NOT NULL,
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "FinanceSequence_docType_academicYearCode_key"
ON "FinanceSequence"("docType", "academicYearCode");

CREATE TABLE IF NOT EXISTS "FinanceAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "justification" TEXT,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FinanceAuditLog_entityType_entityId_idx" ON "FinanceAuditLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "FinanceAuditLog_actorId_idx" ON "FinanceAuditLog"("actorId");
CREATE INDEX IF NOT EXISTS "FinanceAuditLog_action_idx" ON "FinanceAuditLog"("action");
CREATE INDEX IF NOT EXISTS "FinanceAuditLog_createdAt_idx" ON "FinanceAuditLog"("createdAt");
