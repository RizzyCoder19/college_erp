-- =============================================================================
-- PROPOSED V1 EXPANSION MIGRATION SQL (SQLite)
-- STATUS: PROPOSED ONLY — DO NOT APPLY TO prisma/dev.db WITHOUT OWNER APPROVAL
-- Additive-only migration: creates 8 new tables + indexes; alters 0 existing tables.
-- =============================================================================

-- A. Persistent Help & Support Ticketing
CREATE TABLE IF NOT EXISTS "SupportTicket" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ticketNumber" TEXT NOT NULL UNIQUE,
  "subject" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "requesterUserId" TEXT NOT NULL,
  "requesterRole" TEXT NOT NULL,
  "programmeId" TEXT,
  "assignedToUserId" TEXT,
  "slaDueAt" DATETIME,
  "resolvedAt" DATETIME,
  "closedAt" DATETIME,
  "reopenedCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "SupportTicket_requesterUserId_status_idx" ON "SupportTicket"("requesterUserId", "status");
CREATE INDEX IF NOT EXISTS "SupportTicket_assignedToUserId_status_idx" ON "SupportTicket"("assignedToUserId", "status");
CREATE INDEX IF NOT EXISTS "SupportTicket_status_updatedAt_idx" ON "SupportTicket"("status", "updatedAt");
CREATE INDEX IF NOT EXISTS "SupportTicket_programmeId_idx" ON "SupportTicket"("programmeId");

CREATE TABLE IF NOT EXISTS "SupportTicketMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ticketId" TEXT NOT NULL,
  "authorUserId" TEXT NOT NULL,
  "authorRole" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "isInternalNote" BOOLEAN NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupportTicketMessage_ticketId_createdAt_idx" ON "SupportTicketMessage"("ticketId", "createdAt");

CREATE TABLE IF NOT EXISTS "SupportTicketAudit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ticketId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "summary" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicketAudit_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupportTicketAudit_ticketId_createdAt_idx" ON "SupportTicketAudit"("ticketId", "createdAt");

-- B. Admissions Funnel
CREATE TABLE IF NOT EXISTS "AdmissionApplicant" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "fullName" TEXT NOT NULL,
  "normalizedEmail" TEXT,
  "normalizedPhone" TEXT,
  "guardianName" TEXT,
  "guardianPhone" TEXT,
  "sourceChannel" TEXT NOT NULL DEFAULT 'WALK_IN',
  "convertedStudentId" TEXT UNIQUE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "AdmissionApplicant_normalizedEmail_idx" ON "AdmissionApplicant"("normalizedEmail");
CREATE INDEX IF NOT EXISTS "AdmissionApplicant_normalizedPhone_idx" ON "AdmissionApplicant"("normalizedPhone");

CREATE TABLE IF NOT EXISTS "AdmissionApplication" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationNumber" TEXT NOT NULL UNIQUE,
  "applicantId" TEXT NOT NULL,
  "academicYearId" TEXT NOT NULL,
  "programmeId" TEXT NOT NULL,
  "stage" TEXT NOT NULL DEFAULT 'ENQUIRY',
  "assignedCounsellorId" TEXT,
  "documentsVerified" BOOLEAN NOT NULL DEFAULT 0,
  "followUpAt" DATETIME,
  "decisionNotes" TEXT,
  "convertedEnrolmentId" TEXT UNIQUE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdmissionApplication_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "AdmissionApplicant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AdmissionApplication_applicantId_academicYearId_programmeId_key" ON "AdmissionApplication"("applicantId", "academicYearId", "programmeId");
CREATE INDEX IF NOT EXISTS "AdmissionApplication_stage_academicYearId_idx" ON "AdmissionApplication"("stage", "academicYearId");
CREATE INDEX IF NOT EXISTS "AdmissionApplication_programmeId_stage_idx" ON "AdmissionApplication"("programmeId", "stage");

CREATE TABLE IF NOT EXISTS "AdmissionActivity" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "activityType" TEXT NOT NULL,
  "fromStage" TEXT,
  "toStage" TEXT,
  "summary" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdmissionActivity_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "AdmissionApplication" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AdmissionActivity_applicationId_createdAt_idx" ON "AdmissionActivity"("applicationId", "createdAt");

-- C. Student & Faculty Leave Management
CREATE TABLE IF NOT EXISTS "LeaveRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "requestNumber" TEXT NOT NULL UNIQUE,
  "applicantType" TEXT NOT NULL,
  "studentId" TEXT,
  "staffId" TEXT,
  "requesterUserId" TEXT NOT NULL,
  "academicYearId" TEXT NOT NULL,
  "programmeId" TEXT,
  "leaveCategory" TEXT NOT NULL,
  "startDate" DATETIME NOT NULL,
  "endDate" DATETIME NOT NULL,
  "totalDays" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedByUserId" TEXT,
  "reviewedAt" DATETIME,
  "reviewRemarks" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "LeaveRequest_applicantType_status_idx" ON "LeaveRequest"("applicantType", "status");
CREATE INDEX IF NOT EXISTS "LeaveRequest_studentId_startDate_endDate_idx" ON "LeaveRequest"("studentId", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS "LeaveRequest_staffId_startDate_endDate_idx" ON "LeaveRequest"("staffId", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS "LeaveRequest_academicYearId_programmeId_idx" ON "LeaveRequest"("academicYearId", "programmeId");

CREATE TABLE IF NOT EXISTS "LeaveDecisionAudit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "leaveRequestId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "remarks" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeaveDecisionAudit_leaveRequestId_fkey" FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "LeaveDecisionAudit_leaveRequestId_createdAt_idx" ON "LeaveDecisionAudit"("leaveRequestId", "createdAt");
