-- Milestone C: Academic Master-Data Lifecycle (ACTIVE, INACTIVE, ARCHIVED) & Persistent AcademicMasterAudit

ALTER TABLE "AcademicYear" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "AcademicYear" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "AcademicYear_status_idx" ON "AcademicYear"("status");

ALTER TABLE "Department" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Department" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Department_status_idx" ON "Department"("status");

ALTER TABLE "Programme" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Programme" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Programme_status_idx" ON "Programme"("status");

ALTER TABLE "Semester" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Semester" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Semester_status_idx" ON "Semester"("status");

ALTER TABLE "Subject" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Subject" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Subject_status_idx" ON "Subject"("status");

ALTER TABLE "Division" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Division" ADD COLUMN "archivedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Division_status_idx" ON "Division"("status");

CREATE TABLE IF NOT EXISTS "AcademicMasterAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityLabel" TEXT,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "correlationId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcademicMasterAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AcademicMasterAudit_entityType_entityId_idx" ON "AcademicMasterAudit"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "AcademicMasterAudit_actorId_idx" ON "AcademicMasterAudit"("actorId");
CREATE INDEX IF NOT EXISTS "AcademicMasterAudit_action_idx" ON "AcademicMasterAudit"("action");
CREATE INDEX IF NOT EXISTS "AcademicMasterAudit_createdAt_idx" ON "AcademicMasterAudit"("createdAt");
