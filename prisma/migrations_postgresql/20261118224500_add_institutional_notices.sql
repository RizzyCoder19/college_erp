-- PostgreSQL Migration Artifact: Workstream 3 Institutional Notices
-- File: prisma/migrations_postgresql/20261118224500_add_institutional_notices.sql

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoticeSequence" (
    "academicYearCode" TEXT NOT NULL,
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoticeSequence_pkey" PRIMARY KEY ("academicYearCode")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "InstitutionalNotice" (
    "id" TEXT NOT NULL,
    "noticeNumber" TEXT,
    "academicYearCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'ADMINISTRATIVE',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "targetAudience" TEXT NOT NULL DEFAULT 'CAMPUS_WIDE',
    "departmentId" TEXT,
    "programmeId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isLatest" BOOLEAN NOT NULL DEFAULT true,
    "rootNoticeId" TEXT,
    "predecessorId" TEXT,
    "revisionReason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "authorUserId" TEXT NOT NULL,
    "authorStaffId" TEXT,
    "authorNameSnapshot" TEXT NOT NULL,
    "authorTitleSnapshot" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedById" TEXT,
    "publisherNameSnapshot" TEXT,
    "publisherTitleSnapshot" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedById" TEXT,
    "archivalReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "requiresAcknowledgement" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstitutionalNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoticeAcknowledgement" (
    "id" TEXT NOT NULL,
    "noticeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedVersion" INTEGER NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeAcknowledgement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoticeReadReceipt" (
    "id" TEXT NOT NULL,
    "noticeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readVersion" INTEGER NOT NULL DEFAULT 1,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeReadReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstitutionalNotice_noticeNumber_key" ON "InstitutionalNotice"("noticeNumber");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstitutionalNotice_predecessorId_key" ON "InstitutionalNotice"("predecessorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstitutionalNotice_status_isLatest_targetAudience_idx" ON "InstitutionalNotice"("status", "isLatest", "targetAudience");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstitutionalNotice_rootNoticeId_idx" ON "InstitutionalNotice"("rootNoticeId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstitutionalNotice_departmentId_idx" ON "InstitutionalNotice"("departmentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstitutionalNotice_programmeId_idx" ON "InstitutionalNotice"("programmeId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstitutionalNotice_expiresAt_idx" ON "InstitutionalNotice"("expiresAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NoticeAcknowledgement_userId_idx" ON "NoticeAcknowledgement"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NoticeAcknowledgement_noticeId_idx" ON "NoticeAcknowledgement"("noticeId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "NoticeAcknowledgement_noticeId_userId_key" ON "NoticeAcknowledgement"("noticeId", "userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NoticeReadReceipt_userId_idx" ON "NoticeReadReceipt"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NoticeReadReceipt_noticeId_idx" ON "NoticeReadReceipt"("noticeId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "NoticeReadReceipt_noticeId_userId_key" ON "NoticeReadReceipt"("noticeId", "userId");

-- AddForeignKey
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_rootNoticeId_fkey" FOREIGN KEY ("rootNoticeId") REFERENCES "InstitutionalNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_predecessorId_fkey" FOREIGN KEY ("predecessorId") REFERENCES "InstitutionalNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_authorStaffId_fkey" FOREIGN KEY ("authorStaffId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionalNotice" ADD CONSTRAINT "InstitutionalNotice_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NoticeAcknowledgement" ADD CONSTRAINT "NoticeAcknowledgement_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "InstitutionalNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NoticeAcknowledgement" ADD CONSTRAINT "NoticeAcknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NoticeReadReceipt" ADD CONSTRAINT "NoticeReadReceipt_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "InstitutionalNotice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NoticeReadReceipt" ADD CONSTRAINT "NoticeReadReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Custom Partial Unique Expression Index for PostgreSQL
CREATE UNIQUE INDEX IF NOT EXISTS "idx_institutional_notice_latest"
ON "InstitutionalNotice"(COALESCE("rootNoticeId", "id"))
WHERE "isLatest" = true;
