-- CreateTable
CREATE TABLE "AcademicEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "academicYearId" TEXT NOT NULL,
    "academicTermId" TEXT,
    "departmentId" TEXT,
    "targetAudience" TEXT NOT NULL DEFAULT 'CAMPUS_WIDE',
    "eventType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "isAllDay" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "cancellationReason" TEXT,
    "cancelledAt" DATETIME,
    "cancelledById" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AcademicEvent_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicEvent_academicTermId_fkey" FOREIGN KEY ("academicTermId") REFERENCES "AcademicTerm" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AcademicEvent_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicEvent_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AcademicEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicEvent_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AcademicEvent_academicYearId_idx" ON "AcademicEvent"("academicYearId");

-- CreateIndex
CREATE INDEX "AcademicEvent_academicTermId_idx" ON "AcademicEvent"("academicTermId");

-- CreateIndex
CREATE INDEX "AcademicEvent_departmentId_idx" ON "AcademicEvent"("departmentId");

-- CreateIndex
CREATE INDEX "AcademicEvent_status_startDate_endDate_idx" ON "AcademicEvent"("status", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "AcademicEvent_eventType_idx" ON "AcademicEvent"("eventType");
