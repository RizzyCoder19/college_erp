-- Milestone G.3.2: Configurable Placements & Facilities Modules (SQLite)

-- CreateTable: Employer
CREATE TABLE IF NOT EXISTS "Employer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "industry" TEXT,
    "website" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "Employer_name_key" ON "Employer"("name");
CREATE INDEX IF NOT EXISTS "Employer_status_idx" ON "Employer"("status");

-- CreateTable: PlacementDrive
CREATE TABLE IF NOT EXISTS "PlacementDrive" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employerId" TEXT NOT NULL,
    "academicYearId" TEXT,
    "title" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "packageRange" TEXT,
    "applicationDeadline" DATETIME,
    "driveDate" DATETIME,
    "minCgpa" REAL,
    "maxBacklogs" INTEGER,
    "minAttendancePct" REAL,
    "eligibilityNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PlacementDrive_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "Employer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PlacementDrive_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "PlacementDrive_employerId_idx" ON "PlacementDrive"("employerId");
CREATE INDEX IF NOT EXISTS "PlacementDrive_academicYearId_idx" ON "PlacementDrive"("academicYearId");
CREATE INDEX IF NOT EXISTS "PlacementDrive_status_idx" ON "PlacementDrive"("status");

-- CreateTable: PlacementApplication
CREATE TABLE IF NOT EXISTS "PlacementApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "driveId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "stageNotes" TEXT,
    "outcomePackage" TEXT,
    "offerDate" DATETIME,
    "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PlacementApplication_driveId_fkey" FOREIGN KEY ("driveId") REFERENCES "PlacementDrive" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlacementApplication_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlacementApplication_driveId_studentId_key" ON "PlacementApplication"("driveId", "studentId");
CREATE INDEX IF NOT EXISTS "PlacementApplication_driveId_idx" ON "PlacementApplication"("driveId");
CREATE INDEX IF NOT EXISTS "PlacementApplication_studentId_idx" ON "PlacementApplication"("studentId");
CREATE INDEX IF NOT EXISTS "PlacementApplication_status_idx" ON "PlacementApplication"("status");

-- CreateTable: CampusResource
CREATE TABLE IF NOT EXISTS "CampusResource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'CLASSROOM',
    "location" TEXT,
    "capacity" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "CampusResource_code_key" ON "CampusResource"("code");
CREATE INDEX IF NOT EXISTS "CampusResource_category_idx" ON "CampusResource"("category");
CREATE INDEX IF NOT EXISTS "CampusResource_status_idx" ON "CampusResource"("status");

-- CreateTable: ResourceBooking
CREATE TABLE IF NOT EXISTS "ResourceBooking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceId" TEXT NOT NULL,
    "academicYearId" TEXT,
    "requestedByUserId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "startTime" DATETIME NOT NULL,
    "endTime" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approvedByUserId" TEXT,
    "decisionNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ResourceBooking_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "CampusResource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ResourceBooking_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ResourceBooking_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ResourceBooking_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ResourceBooking_resourceId_startTime_endTime_idx" ON "ResourceBooking"("resourceId", "startTime", "endTime");
CREATE INDEX IF NOT EXISTS "ResourceBooking_academicYearId_idx" ON "ResourceBooking"("academicYearId");
CREATE INDEX IF NOT EXISTS "ResourceBooking_status_idx" ON "ResourceBooking"("status");

-- CreateTable: ResourceMaintenance
CREATE TABLE IF NOT EXISTS "ResourceMaintenance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reportedByUserId" TEXT NOT NULL,
    "scheduledDate" DATETIME,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ResourceMaintenance_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "CampusResource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ResourceMaintenance_reportedByUserId_fkey" FOREIGN KEY ("reportedByUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ResourceMaintenance_resourceId_idx" ON "ResourceMaintenance"("resourceId");
CREATE INDEX IF NOT EXISTS "ResourceMaintenance_status_idx" ON "ResourceMaintenance"("status");
