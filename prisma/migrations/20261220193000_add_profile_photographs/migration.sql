-- Milestone F.2.1: Verified Student & Faculty Profile Photographs (SQLite)
-- Adds nullable photoDocumentId pointers to Student & Staff (linked ONLY once verified)
-- and adds StaffProfilePhoto mirroring StudentDocument's status/version/audit contract.
-- Zero existing student or staff records are modified or deleted.

ALTER TABLE "Student" ADD COLUMN "photoDocumentId" TEXT REFERENCES "StudentDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "Student_photoDocumentId_key" ON "Student"("photoDocumentId");

CREATE TABLE IF NOT EXISTS "StaffProfilePhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "staffId" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageProvider" TEXT NOT NULL DEFAULT 'LOCAL_PRIVATE',
    "storageKey" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "version" INTEGER NOT NULL DEFAULT 1,
    "isArchived" BOOLEAN NOT NULL DEFAULT 0,
    "uploadedByUserId" TEXT NOT NULL,
    "verifiedByUserId" TEXT,
    "verifiedAt" DATETIME,
    "rejectionReason" TEXT,
    "replacedPhotoId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StaffProfilePhoto_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StaffProfilePhoto_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StaffProfilePhoto_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StaffProfilePhoto_replacedPhotoId_fkey" FOREIGN KEY ("replacedPhotoId") REFERENCES "StaffProfilePhoto" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "StaffProfilePhoto_storageKey_key" ON "StaffProfilePhoto"("storageKey");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_staffId_idx" ON "StaffProfilePhoto"("staffId");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_status_idx" ON "StaffProfilePhoto"("status");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_uploadedByUserId_idx" ON "StaffProfilePhoto"("uploadedByUserId");
CREATE INDEX IF NOT EXISTS "StaffProfilePhoto_verifiedByUserId_idx" ON "StaffProfilePhoto"("verifiedByUserId");

ALTER TABLE "Staff" ADD COLUMN "photoDocumentId" TEXT REFERENCES "StaffProfilePhoto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "Staff_photoDocumentId_key" ON "Staff"("photoDocumentId");
