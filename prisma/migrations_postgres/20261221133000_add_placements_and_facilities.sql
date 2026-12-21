-- Milestone G.3.2: Configurable Placements & Facilities Modules (PostgreSQL Reference SQL)
-- NOT YET RUNTIME-VERIFIED against a live PostgreSQL instance (pending G.2-B).

CREATE TABLE IF NOT EXISTS "Employer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL UNIQUE,
    "industry" TEXT,
    "website" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "Employer_status_idx" ON "Employer"("status");

CREATE TABLE IF NOT EXISTS "PlacementDrive" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employerId" TEXT NOT NULL REFERENCES "Employer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "packageRange" TEXT,
    "applicationDeadline" TIMESTAMP(3),
    "driveDate" TIMESTAMP(3),
    "minCgpa" DOUBLE PRECISION,
    "maxBacklogs" INTEGER,
    "minAttendancePct" DOUBLE PRECISION,
    "eligibilityNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "PlacementDrive_employerId_idx" ON "PlacementDrive"("employerId");
CREATE INDEX IF NOT EXISTS "PlacementDrive_academicYearId_idx" ON "PlacementDrive"("academicYearId");
CREATE INDEX IF NOT EXISTS "PlacementDrive_status_idx" ON "PlacementDrive"("status");

CREATE TABLE IF NOT EXISTS "PlacementApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "driveId" TEXT NOT NULL REFERENCES "PlacementDrive"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "stageNotes" TEXT,
    "outcomePackage" TEXT,
    "offerDate" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlacementApplication_driveId_studentId_key" UNIQUE ("driveId", "studentId")
);
CREATE INDEX IF NOT EXISTS "PlacementApplication_driveId_idx" ON "PlacementApplication"("driveId");
CREATE INDEX IF NOT EXISTS "PlacementApplication_studentId_idx" ON "PlacementApplication"("studentId");
CREATE INDEX IF NOT EXISTS "PlacementApplication_status_idx" ON "PlacementApplication"("status");

CREATE TABLE IF NOT EXISTS "CampusResource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL UNIQUE,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'CLASSROOM',
    "location" TEXT,
    "capacity" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "CampusResource_category_idx" ON "CampusResource"("category");
CREATE INDEX IF NOT EXISTS "CampusResource_status_idx" ON "CampusResource"("status");

CREATE TABLE IF NOT EXISTS "ResourceBooking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceId" TEXT NOT NULL REFERENCES "CampusResource"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "requestedByUserId" TEXT NOT NULL REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "purpose" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approvedByUserId" TEXT REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "decisionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "ResourceBooking_resourceId_startTime_endTime_idx" ON "ResourceBooking"("resourceId", "startTime", "endTime");
CREATE INDEX IF NOT EXISTS "ResourceBooking_academicYearId_idx" ON "ResourceBooking"("academicYearId");
CREATE INDEX IF NOT EXISTS "ResourceBooking_status_idx" ON "ResourceBooking"("status");

CREATE TABLE IF NOT EXISTS "ResourceMaintenance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceId" TEXT NOT NULL REFERENCES "CampusResource"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reportedByUserId" TEXT NOT NULL REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "scheduledDate" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "ResourceMaintenance_resourceId_idx" ON "ResourceMaintenance"("resourceId");
CREATE INDEX IF NOT EXISTS "ResourceMaintenance_status_idx" ON "ResourceMaintenance"("status");
