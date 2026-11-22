-- CreateTable
CREATE TABLE "NoticeSequence" (
    "academicYearCode" TEXT NOT NULL PRIMARY KEY,
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "InstitutionalNotice" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "publishedAt" DATETIME,
    "publishedById" TEXT,
    "publisherNameSnapshot" TEXT,
    "publisherTitleSnapshot" TEXT,
    "archivedAt" DATETIME,
    "archivedById" TEXT,
    "archivalReason" TEXT,
    "expiresAt" DATETIME,
    "requiresAcknowledgement" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InstitutionalNotice_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_rootNoticeId_fkey" FOREIGN KEY ("rootNoticeId") REFERENCES "InstitutionalNotice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_predecessorId_fkey" FOREIGN KEY ("predecessorId") REFERENCES "InstitutionalNotice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_authorStaffId_fkey" FOREIGN KEY ("authorStaffId") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InstitutionalNotice_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NoticeAcknowledgement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "noticeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedVersion" INTEGER NOT NULL,
    "acknowledgedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoticeAcknowledgement_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "InstitutionalNotice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "NoticeAcknowledgement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NoticeReadReceipt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "noticeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readVersion" INTEGER NOT NULL DEFAULT 1,
    "readAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoticeReadReceipt_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "InstitutionalNotice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "NoticeReadReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalNotice_noticeNumber_key" ON "InstitutionalNotice"("noticeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalNotice_predecessorId_key" ON "InstitutionalNotice"("predecessorId");

-- CreateIndex
CREATE INDEX "InstitutionalNotice_status_isLatest_targetAudience_idx" ON "InstitutionalNotice"("status", "isLatest", "targetAudience");

-- CreateIndex
CREATE INDEX "InstitutionalNotice_rootNoticeId_idx" ON "InstitutionalNotice"("rootNoticeId");

-- CreateIndex
CREATE INDEX "InstitutionalNotice_departmentId_idx" ON "InstitutionalNotice"("departmentId");

-- CreateIndex
CREATE INDEX "InstitutionalNotice_programmeId_idx" ON "InstitutionalNotice"("programmeId");

-- CreateIndex
CREATE INDEX "InstitutionalNotice_expiresAt_idx" ON "InstitutionalNotice"("expiresAt");

-- CreateIndex
CREATE INDEX "NoticeAcknowledgement_userId_idx" ON "NoticeAcknowledgement"("userId");

-- CreateIndex
CREATE INDEX "NoticeAcknowledgement_noticeId_idx" ON "NoticeAcknowledgement"("noticeId");

-- CreateIndex
CREATE UNIQUE INDEX "NoticeAcknowledgement_noticeId_userId_key" ON "NoticeAcknowledgement"("noticeId", "userId");

-- CreateIndex
CREATE INDEX "NoticeReadReceipt_userId_idx" ON "NoticeReadReceipt"("userId");

-- CreateIndex
CREATE INDEX "NoticeReadReceipt_noticeId_idx" ON "NoticeReadReceipt"("noticeId");

-- CreateIndex
CREATE UNIQUE INDEX "NoticeReadReceipt_noticeId_userId_key" ON "NoticeReadReceipt"("noticeId", "userId");

-- Custom expression-based partial unique index ensuring at most one latest version per notice root chain
CREATE UNIQUE INDEX "idx_institutional_notice_latest"
ON "InstitutionalNotice"(COALESCE("rootNoticeId", "id"))
WHERE "isLatest" = 1;
