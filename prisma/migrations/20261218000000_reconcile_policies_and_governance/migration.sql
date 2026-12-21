-- Reconcile the 9 Academic Policy & Institutional Governance models (Milestones 2E.2 - 2E.4)
-- Uses IF NOT EXISTS so it is safe on both fresh databases and isolated databases where db push was used.

-- CreateTable
CREATE TABLE IF NOT EXISTS "AcademicPolicy" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isPrototype" BOOLEAN NOT NULL DEFAULT true,
    "academicYearId" TEXT,
    "effectiveFrom" DATETIME,
    "effectiveTo" DATETIME,
    "description" TEXT,
    "configJson" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" DATETIME,
    "ratifiedById" TEXT,
    "ratifiedAt" DATETIME,
    "submittedAt" DATETIME,
    "underReviewAt" DATETIME,
    "decisionRecordedAt" DATETIME,
    "governanceDecisionId" TEXT,
    "resolutionReference" TEXT,
    "supersededById" TEXT,
    "rationale" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AcademicPolicy_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AcademicPolicy_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicPolicy_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AcademicPolicy_ratifiedById_fkey" FOREIGN KEY ("ratifiedById") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AcademicPolicyAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "policyId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "snapshotJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcademicPolicyAudit_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "AcademicPolicy" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicPolicyAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceCouncil" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "chairpersonStaffId" TEXT,
    "secretaryStaffId" TEXT,
    "quorumRequired" INTEGER,
    "votingRule" TEXT NOT NULL DEFAULT 'UNCONFIGURED',
    "allowPrincipalRatification" BOOLEAN NOT NULL DEFAULT false,
    "isVerifiedCharter" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "councilId" TEXT NOT NULL,
    "staffId" TEXT,
    "memberName" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "councilRole" TEXT NOT NULL,
    "responsibilities" TEXT,
    "canVote" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "appointedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GovernanceMember_councilId_fkey" FOREIGN KEY ("councilId") REFERENCES "GovernanceCouncil" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GovernanceMember_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceMeeting" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "councilId" TEXT NOT NULL,
    "meetingCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "academicYearId" TEXT,
    "scheduledAt" DATETIME NOT NULL,
    "location" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "quorumMet" BOOLEAN NOT NULL DEFAULT false,
    "minutesSummary" TEXT,
    "convenedById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GovernanceMeeting_councilId_fkey" FOREIGN KEY ("councilId") REFERENCES "GovernanceCouncil" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GovernanceMeeting_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GovernanceMeeting_convenedById_fkey" FOREIGN KEY ("convenedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceMeetingAttendance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "meetingId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GovernanceMeetingAttendance_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "GovernanceMeeting" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GovernanceMeetingAttendance_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "GovernanceMember" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceAgendaItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "meetingId" TEXT NOT NULL,
    "itemOrder" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "paperReference" TEXT,
    "policyId" TEXT,
    "presenterName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GovernanceAgendaItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "GovernanceMeeting" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GovernanceAgendaItem_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "AcademicPolicy" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "councilId" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "agendaItemId" TEXT,
    "policyId" TEXT,
    "resolutionNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "decisionSummary" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "decisionDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveDate" DATETIME,
    "votesFor" INTEGER,
    "votesAgainst" INTEGER,
    "votesAbstain" INTEGER,
    "recordedById" TEXT NOT NULL,
    "authorizedById" TEXT,
    "isLocked" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GovernanceDecision_councilId_fkey" FOREIGN KEY ("councilId") REFERENCES "GovernanceCouncil" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GovernanceDecision_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "GovernanceMeeting" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GovernanceDecision_agendaItemId_fkey" FOREIGN KEY ("agendaItemId") REFERENCES "GovernanceAgendaItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GovernanceDecision_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "AcademicPolicy" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GovernanceDecision_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GovernanceDecision_authorizedById_fkey" FOREIGN KEY ("authorizedById") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GovernanceAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromState" TEXT,
    "toState" TEXT,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "justification" TEXT NOT NULL,
    "policyVersion" INTEGER,
    "meetingCode" TEXT,
    "resolutionReference" TEXT,
    "metadataJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GovernanceAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AcademicPolicy_category_status_idx" ON "AcademicPolicy"("category", "status");
CREATE INDEX IF NOT EXISTS "AcademicPolicy_academicYearId_idx" ON "AcademicPolicy"("academicYearId");
CREATE INDEX IF NOT EXISTS "AcademicPolicy_proposedById_idx" ON "AcademicPolicy"("proposedById");
CREATE UNIQUE INDEX IF NOT EXISTS "AcademicPolicy_code_version_key" ON "AcademicPolicy"("code", "version");

CREATE INDEX IF NOT EXISTS "AcademicPolicyAudit_policyId_idx" ON "AcademicPolicyAudit"("policyId");
CREATE INDEX IF NOT EXISTS "AcademicPolicyAudit_actorId_idx" ON "AcademicPolicyAudit"("actorId");

CREATE UNIQUE INDEX IF NOT EXISTS "GovernanceCouncil_code_key" ON "GovernanceCouncil"("code");

CREATE INDEX IF NOT EXISTS "GovernanceMember_councilId_idx" ON "GovernanceMember"("councilId");
CREATE INDEX IF NOT EXISTS "GovernanceMember_staffId_idx" ON "GovernanceMember"("staffId");

CREATE UNIQUE INDEX IF NOT EXISTS "GovernanceMeeting_meetingCode_key" ON "GovernanceMeeting"("meetingCode");
CREATE INDEX IF NOT EXISTS "GovernanceMeeting_councilId_idx" ON "GovernanceMeeting"("councilId");
CREATE INDEX IF NOT EXISTS "GovernanceMeeting_academicYearId_idx" ON "GovernanceMeeting"("academicYearId");
CREATE INDEX IF NOT EXISTS "GovernanceMeeting_status_idx" ON "GovernanceMeeting"("status");

CREATE INDEX IF NOT EXISTS "GovernanceMeetingAttendance_meetingId_idx" ON "GovernanceMeetingAttendance"("meetingId");
CREATE UNIQUE INDEX IF NOT EXISTS "GovernanceMeetingAttendance_meetingId_memberId_key" ON "GovernanceMeetingAttendance"("meetingId", "memberId");

CREATE INDEX IF NOT EXISTS "GovernanceAgendaItem_meetingId_idx" ON "GovernanceAgendaItem"("meetingId");
CREATE INDEX IF NOT EXISTS "GovernanceAgendaItem_policyId_idx" ON "GovernanceAgendaItem"("policyId");

CREATE UNIQUE INDEX IF NOT EXISTS "GovernanceDecision_resolutionNumber_key" ON "GovernanceDecision"("resolutionNumber");
CREATE INDEX IF NOT EXISTS "GovernanceDecision_councilId_idx" ON "GovernanceDecision"("councilId");
CREATE INDEX IF NOT EXISTS "GovernanceDecision_meetingId_idx" ON "GovernanceDecision"("meetingId");
CREATE INDEX IF NOT EXISTS "GovernanceDecision_policyId_idx" ON "GovernanceDecision"("policyId");

CREATE INDEX IF NOT EXISTS "GovernanceAuditLog_entityType_entityId_idx" ON "GovernanceAuditLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "GovernanceAuditLog_actorId_idx" ON "GovernanceAuditLog"("actorId");
CREATE INDEX IF NOT EXISTS "GovernanceAuditLog_createdAt_idx" ON "GovernanceAuditLog"("createdAt");
