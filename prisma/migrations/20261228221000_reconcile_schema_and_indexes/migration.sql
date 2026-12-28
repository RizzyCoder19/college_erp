-- DropIndex
DROP INDEX "InstitutionalDeletionRequest_reviewerId_idx";

-- DropIndex
DROP INDEX "InstitutionalDeletionRequest_targetRecordId_idx";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AdmissionApplicant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "normalizedEmail" TEXT,
    "normalizedPhone" TEXT,
    "guardianName" TEXT,
    "guardianPhone" TEXT,
    "sourceChannel" TEXT NOT NULL DEFAULT 'WALK_IN',
    "convertedStudentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_AdmissionApplicant" ("convertedStudentId", "createdAt", "fullName", "guardianName", "guardianPhone", "id", "normalizedEmail", "normalizedPhone", "sourceChannel", "updatedAt") SELECT "convertedStudentId", "createdAt", "fullName", "guardianName", "guardianPhone", "id", "normalizedEmail", "normalizedPhone", "sourceChannel", "updatedAt" FROM "AdmissionApplicant";
DROP TABLE "AdmissionApplicant";
ALTER TABLE "new_AdmissionApplicant" RENAME TO "AdmissionApplicant";
CREATE UNIQUE INDEX "AdmissionApplicant_convertedStudentId_key" ON "AdmissionApplicant"("convertedStudentId");
CREATE INDEX "AdmissionApplicant_normalizedEmail_idx" ON "AdmissionApplicant"("normalizedEmail");
CREATE INDEX "AdmissionApplicant_normalizedPhone_idx" ON "AdmissionApplicant"("normalizedPhone");
CREATE TABLE "new_AdmissionApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "applicationNumber" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'ENQUIRY',
    "assignedCounsellorId" TEXT,
    "documentsVerified" BOOLEAN NOT NULL DEFAULT false,
    "followUpAt" DATETIME,
    "decisionNotes" TEXT,
    "convertedEnrolmentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AdmissionApplication_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "AdmissionApplicant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AdmissionApplication" ("academicYearId", "applicantId", "applicationNumber", "assignedCounsellorId", "convertedEnrolmentId", "createdAt", "decisionNotes", "documentsVerified", "followUpAt", "id", "programmeId", "stage", "updatedAt") SELECT "academicYearId", "applicantId", "applicationNumber", "assignedCounsellorId", "convertedEnrolmentId", "createdAt", "decisionNotes", "documentsVerified", "followUpAt", "id", "programmeId", "stage", "updatedAt" FROM "AdmissionApplication";
DROP TABLE "AdmissionApplication";
ALTER TABLE "new_AdmissionApplication" RENAME TO "AdmissionApplication";
CREATE UNIQUE INDEX "AdmissionApplication_applicationNumber_key" ON "AdmissionApplication"("applicationNumber");
CREATE UNIQUE INDEX "AdmissionApplication_convertedEnrolmentId_key" ON "AdmissionApplication"("convertedEnrolmentId");
CREATE INDEX "AdmissionApplication_stage_academicYearId_idx" ON "AdmissionApplication"("stage", "academicYearId");
CREATE INDEX "AdmissionApplication_programmeId_stage_idx" ON "AdmissionApplication"("programmeId", "stage");
CREATE UNIQUE INDEX "AdmissionApplication_applicantId_academicYearId_programmeId_key" ON "AdmissionApplication"("applicantId", "academicYearId", "programmeId");
CREATE TABLE "new_LeaveRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestNumber" TEXT NOT NULL,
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
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_LeaveRequest" ("academicYearId", "applicantType", "createdAt", "endDate", "id", "leaveCategory", "programmeId", "reason", "requestNumber", "requesterUserId", "reviewRemarks", "reviewedAt", "reviewedByUserId", "staffId", "startDate", "status", "studentId", "totalDays", "updatedAt") SELECT "academicYearId", "applicantType", "createdAt", "endDate", "id", "leaveCategory", "programmeId", "reason", "requestNumber", "requesterUserId", "reviewRemarks", "reviewedAt", "reviewedByUserId", "staffId", "startDate", "status", "studentId", "totalDays", "updatedAt" FROM "LeaveRequest";
DROP TABLE "LeaveRequest";
ALTER TABLE "new_LeaveRequest" RENAME TO "LeaveRequest";
CREATE UNIQUE INDEX "LeaveRequest_requestNumber_key" ON "LeaveRequest"("requestNumber");
CREATE INDEX "LeaveRequest_applicantType_status_idx" ON "LeaveRequest"("applicantType", "status");
CREATE INDEX "LeaveRequest_studentId_startDate_endDate_idx" ON "LeaveRequest"("studentId", "startDate", "endDate");
CREATE INDEX "LeaveRequest_staffId_startDate_endDate_idx" ON "LeaveRequest"("staffId", "startDate", "endDate");
CREATE INDEX "LeaveRequest_academicYearId_programmeId_idx" ON "LeaveRequest"("academicYearId", "programmeId");
CREATE TABLE "new_SupportTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketNumber" TEXT NOT NULL,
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
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SupportTicket" ("assignedToUserId", "category", "closedAt", "createdAt", "id", "priority", "programmeId", "reopenedCount", "requesterRole", "requesterUserId", "resolvedAt", "slaDueAt", "status", "subject", "ticketNumber", "updatedAt") SELECT "assignedToUserId", "category", "closedAt", "createdAt", "id", "priority", "programmeId", "reopenedCount", "requesterRole", "requesterUserId", "resolvedAt", "slaDueAt", "status", "subject", "ticketNumber", "updatedAt" FROM "SupportTicket";
DROP TABLE "SupportTicket";
ALTER TABLE "new_SupportTicket" RENAME TO "SupportTicket";
CREATE UNIQUE INDEX "SupportTicket_ticketNumber_key" ON "SupportTicket"("ticketNumber");
CREATE INDEX "SupportTicket_requesterUserId_status_idx" ON "SupportTicket"("requesterUserId", "status");
CREATE INDEX "SupportTicket_assignedToUserId_status_idx" ON "SupportTicket"("assignedToUserId", "status");
CREATE INDEX "SupportTicket_status_updatedAt_idx" ON "SupportTicket"("status", "updatedAt");
CREATE INDEX "SupportTicket_programmeId_idx" ON "SupportTicket"("programmeId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "InstitutionalDeletionRequest_entityType_targetRecordId_idx" ON "InstitutionalDeletionRequest"("entityType", "targetRecordId");

