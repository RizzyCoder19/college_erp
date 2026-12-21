-- Milestone F.2.1: Verified Student & Faculty Profile Photographs (PostgreSQL Equivalent)
-- Reference SQL for PostgreSQL cutover. Not executed by SQLite prisma migrate deploy.

ALTER TABLE "Student"
  ADD COLUMN IF NOT EXISTS "photoDocumentId" TEXT UNIQUE REFERENCES "StudentDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "StaffProfilePhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "staffId" TEXT NOT NULL REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageProvider" TEXT NOT NULL DEFAULT 'LOCAL_PRIVATE',
    "storageKey" TEXT NOT NULL UNIQUE,
    "checksum" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "version" INTEGER NOT NULL DEFAULT 1,
    "isArchived" BOOLEAN NOT NULL DEFAULT FALSE,
    "uploadedByUserId" TEXT NOT NULL REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "verifiedByUserId" TEXT REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "verifiedAt" TIMESTAMPTZ,
    "rejectionReason" TEXT,
    "replacedPhotoId" TEXT REFERENCES "StaffProfilePhoto"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_staffId_idx" ON "StaffProfilePhoto"("staffId");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_status_idx" ON "StaffProfilePhoto"("status");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_uploadedByUserId_idx" ON "StaffProfilePhoto"("uploadedByUserId");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_verifiedByUserId_idx" ON "StaffProfilePhoto"("verifiedByUserId");

ALTER TABLE "Staff"
  ADD COLUMN IF NOT EXISTS "photoDocumentId" TEXT UNIQUE REFERENCES "StaffProfilePhoto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
