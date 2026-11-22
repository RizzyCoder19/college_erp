/**
 * ============================================================================
 * CAMPUSOS ERP — WORKSTREAM 3: STAGE 3A TEST SUITE
 * SECURE SERVER ACTIONS & ADMINISTRATIVE NOTICES WORKSPACE VERIFICATION
 * ============================================================================
 *
 * Exercises all Stage 3A server actions, authorization boundaries,
 * administrative circular lifecycles, and HOD authority scoping
 * against prisma/isolated_test.db.
 *
 * STRICT REQUIREMENT: OPERATIONAL DATABASE (dev.db) IS 100% UNTOUCHED & INVARIANT.
 */

import path from "path";
import fs from "fs";
import crypto from "crypto";
import prisma from "../src/lib/db";
import { createSession } from "../src/lib/auth/session";
import { setTestSessionToken } from "../src/lib/auth/guards";
import {
  getNoticeMetricsAction,
  listAdministrativeNoticesAction,
  getAdministrativeNoticeAction,
  createNoticeDraftAction,
  updateNoticeDraftAction,
  deleteNoticeDraftAction,
  publishNoticeAction,
  createNoticeRevisionAction,
  archiveNoticeAction,
  getNoticeAcknowledgementReportAction,
  getNoticeRevisionHistoryAction,
  listArchivedNoticesAction,
  getNoticeAudienceOptionsAction,
  recordReadReceiptAction,
  acknowledgeNoticeAction,
} from "../src/lib/actions/notices";

const DEV_DB_PATH = path.resolve(process.cwd(), "prisma/dev.db");
const ISOLATED_TEST_DB_PATH = path.resolve(process.cwd(), "prisma/isolated_test.db");

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: unknown, message: string) {
  totalAssertions++;
  if (Boolean(condition)) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function getFileHash(filePath: string): string {
  if (!fs.existsSync(filePath)) return "FILE_NOT_FOUND";
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

const baselineDevDbHash = getFileHash(DEV_DB_PATH);
const baselineDevDbSize = fs.existsSync(DEV_DB_PATH) ? fs.statSync(DEV_DB_PATH).size : 0;

async function run() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP — WORKSTREAM 3: STAGE 3A TEST SUITE");
  console.log("SECURE SERVER ACTIONS & ADMINISTRATIVE WORKSPACE VERIFICATION");
  console.log("=================================================================");
  console.log(`Pre-test dev.db SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);

  // Verify running against isolated database
  const currentDbUrl = process.env.DATABASE_URL || "";
  assert(
    currentDbUrl.includes("isolated_test.db"),
    `Target database is strictly isolated_test.db (DATABASE_URL: ${currentDbUrl})`
  );

  // 1. Resolve test actor accounts
  const adminUser = await prisma.userAccount.findFirst({
    where: { role: "SYSTEM_ADMIN" },
    include: { staff: true },
  });
  assert(!!adminUser, `System Admin test actor resolved: ${adminUser?.email}`);

  const hodUser = await prisma.userAccount.findFirst({
    where: { role: "ACADEMIC_ADMIN", email: "k.sharma@sample.rpihm.ac.in" },
    include: { staff: true },
  });
  assert(!!hodUser, `HOD Academic Admin test actor resolved: ${hodUser?.email}`);

  const facultyUser = await prisma.userAccount.findFirst({
    where: { role: "FACULTY_MEMBER", email: "j.sahaya@sample.rpihm.ac.in" },
    include: { staff: true },
  });
  assert(!!facultyUser, `Faculty test actor resolved: ${facultyUser?.email}`);

  const studentUser = await prisma.userAccount.findFirst({
    where: { role: "STUDENT_VIEWER" },
    include: { student: true },
  });
  assert(!!studentUser, `Student test actor resolved: ${studentUser?.email}`);

  // Create real test sessions in isolated database
  const adminSession = await createSession(adminUser!.id);
  const hodSession = await createSession(hodUser!.id);
  const facultySession = await createSession(facultyUser!.id);
  const studentSession = await createSession(studentUser!.id);

  // =========================================================================
  // SUITE 1: SERVER ACTION AUTHORIZATION BOUNDARIES & ROLE ENFORCEMENT
  // =========================================================================
  console.log("\n--- SUITE 1: Server Action Authorization Boundaries ---");

  // 1. Unauthenticated invocation rejection
  setTestSessionToken(null);
  const unauthMetrics = await getNoticeMetricsAction();
  assert(
    !unauthMetrics.success && unauthMetrics.code === "UNAUTHORIZED",
    "Unauthenticated getNoticeMetricsAction rejected with UNAUTHORIZED"
  );

  const unauthList = await listAdministrativeNoticesAction();
  assert(
    !unauthList.success && unauthList.code === "UNAUTHORIZED",
    "Unauthenticated listAdministrativeNoticesAction rejected with UNAUTHORIZED"
  );

  const unauthDraft = await createNoticeDraftAction({
    title: "Unauthorized Title",
    content: "Unauthorized Content Text Here",
  });
  assert(
    !unauthDraft.success && unauthDraft.code === "UNAUTHORIZED",
    "Unauthenticated createNoticeDraftAction rejected with UNAUTHORIZED"
  );

  // 2. Student role denial
  setTestSessionToken(studentSession.token);
  const studentMetrics = await getNoticeMetricsAction();
  assert(
    !studentMetrics.success && studentMetrics.code === "FORBIDDEN",
    "Student role getNoticeMetricsAction rejected with FORBIDDEN"
  );

  const studentList = await listAdministrativeNoticesAction();
  assert(
    !studentList.success && studentList.code === "FORBIDDEN",
    "Student role listAdministrativeNoticesAction rejected with FORBIDDEN"
  );

  const studentCreate = await createNoticeDraftAction({
    title: "Student Draft Attempt",
    content: "Content by unauthorized student",
  });
  assert(
    !studentCreate.success && studentCreate.code === "FORBIDDEN",
    "Student role createNoticeDraftAction rejected with FORBIDDEN"
  );

  // 3. Faculty role denial
  setTestSessionToken(facultySession.token);
  const facultyMetrics = await getNoticeMetricsAction();
  assert(
    !facultyMetrics.success && facultyMetrics.code === "FORBIDDEN",
    "Faculty role getNoticeMetricsAction rejected with FORBIDDEN"
  );

  const facultyCreate = await createNoticeDraftAction({
    title: "Faculty Draft Attempt",
    content: "Content by faculty member lacking MANAGE_ACADEMICS",
  });
  assert(
    !facultyCreate.success && facultyCreate.code === "FORBIDDEN",
    "Faculty role createNoticeDraftAction rejected with FORBIDDEN"
  );

  // 4. Authorized roles succeed
  setTestSessionToken(adminSession.token);
  const adminMetrics = await getNoticeMetricsAction();
  assert(
    adminMetrics.success && typeof adminMetrics.data?.totalPublished === "number",
    `System Admin getNoticeMetricsAction succeeded (Published: ${adminMetrics.data?.totalPublished}, Drafts: ${adminMetrics.data?.totalDrafts})`
  );

  setTestSessionToken(hodSession.token);
  const hodMetrics = await getNoticeMetricsAction();
  assert(
    hodMetrics.success && typeof hodMetrics.data?.totalDrafts === "number",
    `Academic Admin (HOD) getNoticeMetricsAction succeeded`
  );

  // =========================================================================
  // SUITE 2: DYNAMIC AUDIENCE SELECTION OPTIONS
  // =========================================================================
  console.log("\n--- SUITE 2: Dynamic Audience Options ---");

  setTestSessionToken(adminSession.token);
  const audienceRes = await getNoticeAudienceOptionsAction();
  assert(audienceRes.success, "getNoticeAudienceOptionsAction succeeded");
  assert(
    Array.isArray(audienceRes.data?.departments) && audienceRes.data!.departments.length > 0,
    `Audience options contains ${audienceRes.data?.departments.length} real departments`
  );
  assert(
    Array.isArray(audienceRes.data?.programmes) && audienceRes.data!.programmes.length > 0,
    `Audience options contains ${audienceRes.data?.programmes.length} real programmes`
  );

  // =========================================================================
  // SUITE 3: ADMINISTRATIVE NOTICE DRAFT LIFECYCLE (CREATE, EDIT, DELETE)
  // =========================================================================
  console.log("\n--- SUITE 3: Notice Draft Lifecycle (Create, Update, Delete) ---");

  // Input validation: short title
  const shortTitleRes = await createNoticeDraftAction({
    title: "AB",
    content: "Valid length notice content text goes here",
  });
  assert(!shortTitleRes.success && shortTitleRes.code === "INVALID_TITLE", "Draft rejected if title < 3 chars");

  // Input validation: short content
  const shortContentRes = await createNoticeDraftAction({
    title: "Valid Title Here",
    content: "Too short",
  });
  assert(!shortContentRes.success && shortContentRes.code === "INVALID_CONTENT", "Draft rejected if content < 10 chars");

  // Valid draft creation by System Admin
  const draftRes = await createNoticeDraftAction({
    title: "Stage 3A Campus Safety Protocol & Laboratory Access",
    content: "All students and faculty must review the updated laboratory hygiene protocols before entering Block A.",
    category: "FACILITY",
    priority: "HIGH",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  assert(draftRes.success, "System Admin created valid draft notice");
  assert(draftRes.data?.status === "DRAFT", "New notice is in DRAFT status");
  assert(draftRes.data?.version === 1, "New notice draft starts at version 1");
  assert(draftRes.data?.isLatest === true, "New notice draft has isLatest = true");
  assert(draftRes.data?.noticeNumber === null, "New notice draft has noticeNumber = null (not yet allocated)");

  const createdDraftId = draftRes.data!.id;

  // Retrieve administrative notice by ID
  const getNoticeRes = await getAdministrativeNoticeAction(createdDraftId);
  assert(getNoticeRes.success && getNoticeRes.data?.id === createdDraftId, "getAdministrativeNoticeAction retrieved draft");

  // Update draft
  const updateRes = await updateNoticeDraftAction(createdDraftId, {
    title: "Stage 3A Campus Safety Protocol & Laboratory Access (Updated)",
    priority: "URGENT",
  });
  assert(updateRes.success, "updateNoticeDraftAction successfully updated draft");
  assert(updateRes.data?.title.includes("(Updated)"), "Updated title reflected in database");
  assert(updateRes.data?.priority === "URGENT", "Updated priority is URGENT");

  // Create temporary draft to test deleteNoticeDraftAction
  const tempDraftRes = await createNoticeDraftAction({
    title: "Temporary Draft To Be Deleted",
    content: "This draft notice will be safely deleted before publication.",
  });
  assert(tempDraftRes.success, "Created temporary draft for deletion test");
  const tempDraftId = tempDraftRes.data!.id;

  const deleteDraftRes = await deleteNoticeDraftAction(tempDraftId);
  assert(deleteDraftRes.success && deleteDraftRes.data?.deleted === true, "deleteNoticeDraftAction deleted unpublished draft");

  const verifyDeleted = await getAdministrativeNoticeAction(tempDraftId);
  assert(!verifyDeleted.success || !verifyDeleted.data, "Deleted draft is no longer in database");

  // =========================================================================
  // SUITE 4: ATOMIC CIRCULAR PUBLICATION & IMMUTABILITY
  // =========================================================================
  console.log("\n--- SUITE 4: Publication, Sequence Allocation & Immutability ---");

  const publishRes = await publishNoticeAction(createdDraftId);
  assert(publishRes.success, "publishNoticeAction successfully published draft");
  assert(publishRes.data?.status === "PUBLISHED", "Notice status is now PUBLISHED");
  assert(
    !!publishRes.data?.noticeNumber && publishRes.data.noticeNumber.startsWith("RPIHM/NOTICES/"),
    `Official sequential circular number assigned: ${publishRes.data?.noticeNumber}`
  );
  assert(publishRes.data?.publishedAt !== null, "Notice has frozen publishedAt timestamp");
  assert(publishRes.data?.publisherNameSnapshot === adminUser?.fullName, "Publisher name snapshot frozen");

  // Immutability: direct editing of published notice is strictly rejected
  const mutatePublishedRes = await updateNoticeDraftAction(createdDraftId, {
    title: "Illegal Modification of Published Notice",
  });
  assert(
    !mutatePublishedRes.success && mutatePublishedRes.code === "IMMUTABLE_PUBLISHED_NOTICE",
    "Direct editing of published circular rejected (IMMUTABLE_PUBLISHED_NOTICE)"
  );

  // Deletion of published notice is strictly rejected
  const deletePublishedRes = await deleteNoticeDraftAction(createdDraftId);
  assert(
    !deletePublishedRes.success && deletePublishedRes.code === "CANNOT_DELETE_PUBLISHED_NOTICE",
    "Deletion of published circular rejected (CANNOT_DELETE_PUBLISHED_NOTICE)"
  );

  // =========================================================================
  // SUITE 5: OFFICIAL CORRIGENDUM REVISION (-R2) & SUPERSESSION
  // =========================================================================
  console.log("\n--- SUITE 5: Corrigendum Revision (-R2) & Supersession ---");

  // Fails without revision reason
  const noReasonRev = await createNoticeRevisionAction(createdDraftId, {
    title: "Revised Safety Protocol",
    content: "Updated safety protocol content text.",
    revisionReason: "",
  });
  assert(!noReasonRev.success && noReasonRev.code === "INVALID_REVISION_REASON", "Revision rejected without justification reason");

  // Valid revision
  const revRes = await createNoticeRevisionAction(createdDraftId, {
    title: "Stage 3A Campus Safety Protocol & Laboratory Access (Corrigendum 1)",
    content: "All students and faculty must review the updated laboratory hygiene protocols before entering Block A. Venue updated to Lab 3.",
    revisionReason: "Relocated laboratory orientation to Lab 3 due to electrical maintenance",
  });
  assert(revRes.success, "createNoticeRevisionAction created corrigendum revision");
  assert(revRes.data?.version === 2, "New revision version is 2");
  assert(revRes.data?.isLatest === true, "New revision has isLatest = true");
  assert(
    revRes.data?.noticeNumber?.endsWith("-R2"),
    `Revision assigned explicit revision notice number: ${revRes.data?.noticeNumber}`
  );

  // Verify predecessor is now SUPERSEDED and isLatest = false
  const predecessorRes = await getAdministrativeNoticeAction(createdDraftId);
  assert(predecessorRes.success, "Retrieved predecessor notice");
  assert(predecessorRes.data?.status === "SUPERSEDED", "Predecessor status atomically set to SUPERSEDED");
  assert(predecessorRes.data?.isLatest === false, "Predecessor isLatest set to false");

  // Revision history chain retrieval
  const historyRes = await getNoticeRevisionHistoryAction(createdDraftId);
  assert(historyRes.success && Array.isArray(historyRes.data), "getNoticeRevisionHistoryAction succeeded");
  assert(historyRes.data?.length === 2, `Revision history chain contains exactly 2 versions (v1 and v2)`);
  assert(historyRes.data?.[0].version === 1 && historyRes.data?.[1].version === 2, "Revision chain is ordered chronologically by version");

  // Cannot revise superseded notice
  const reviseSupersededRes = await createNoticeRevisionAction(createdDraftId, {
    title: "Illegal Branch From Superseded Notice",
    content: "Trying to branch from v1 instead of active latest v2",
    revisionReason: "Illegal branch attempt",
  });
  assert(!reviseSupersededRes.success, "Cannot create revision from superseded predecessor");

  // =========================================================================
  // SUITE 6: ARCHIVAL WITH JUSTIFICATION & LEDGER AUDIT
  // =========================================================================
  console.log("\n--- SUITE 6: Notice Archival & Statutory Preservation ---");

  const activeRevisionId = revRes.data!.id;

  // Fails without reason
  const noReasonArchive = await archiveNoticeAction(activeRevisionId, { reason: "123" });
  assert(!noReasonArchive.success && noReasonArchive.code === "INVALID_ARCHIVAL_REASON", "Archival rejected if reason < 5 chars");

  // Valid archival
  const archiveRes = await archiveNoticeAction(activeRevisionId, {
    reason: "Laboratory safety guidelines superseded by New Academic Year Manual",
  });
  assert(archiveRes.success, "archiveNoticeAction archived active circular");
  assert(archiveRes.data?.status === "ARCHIVED", "Notice status is now ARCHIVED");
  assert(archiveRes.data?.archivalReason?.includes("New Academic Year Manual"), "Archival reason preserved in record");
  assert(archiveRes.data?.archivedAt !== null, "Archived notice has archivedAt timestamp");

  // Cannot archive already archived notice
  const reArchiveRes = await archiveNoticeAction(activeRevisionId, {
    reason: "Second attempt to archive already archived notice",
  });
  assert(!reArchiveRes.success, "Cannot re-archive an already archived notice");

  // List archived notices
  const archivedListRes = await listArchivedNoticesAction();
  assert(archivedListRes.success && Array.isArray(archivedListRes.data), "listArchivedNoticesAction succeeded");
  assert(
    archivedListRes.data?.some((n) => n.id === activeRevisionId),
    "Archived notice appears in archived notices audit register"
  );

  // =========================================================================
  // SUITE 7: ADMINISTRATIVE NOTICES LISTING & FILTERING
  // =========================================================================
  console.log("\n--- SUITE 7: Administrative Workspace Register & Filtering ---");

  // List all latest notices
  const allNotices = await listAdministrativeNoticesAction({ status: "ALL" });
  assert(allNotices.success && Array.isArray(allNotices.data), "listAdministrativeNoticesAction(status: ALL) succeeded");

  // List published only
  const publishedNotices = await listAdministrativeNoticesAction({ status: "PUBLISHED" });
  assert(
    publishedNotices.success && publishedNotices.data!.every((n) => n.status === "PUBLISHED" && n.isLatest),
    "listAdministrativeNoticesAction(status: PUBLISHED) returns only active published circulars"
  );

  // Search keyword filtering
  const searchRes = await listAdministrativeNoticesAction({
    search: "Safety Protocol",
  });
  assert(
    searchRes.success && searchRes.data!.some((n) => n.title.includes("Safety Protocol")),
    "listAdministrativeNoticesAction search query matched relevant notices"
  );

  // =========================================================================
  // SUITE 8: ACKNOWLEDGEMENT REPORT & HOD OVERSIGHT SCOPING
  // =========================================================================
  console.log("\n--- SUITE 8: Acknowledgement Reporting & HOD Scoping ---");

  // Create published notice scoped to Technology department (TC)
  const techDept = await prisma.department.findFirst({
    where: { OR: [{ code: "TC" }, { name: { contains: "Technology" } }] },
  });
  assert(!!techDept, `Found Technology department: ${techDept?.code}`);

  const culDept = await prisma.department.findFirst({
    where: { OR: [{ code: "CUL" }, { name: { contains: "Culinary" } }] },
  });
  assert(!!culDept, `Found Culinary department: ${culDept?.code}`);

  // Draft & publish notice for Technology department
  const techNoticeDraft = await createNoticeDraftAction({
    title: "Technology Department Hardware Lab Access Rules",
    content: "All students and faculty in the Technology department must observe electrical safety procedures.",
    category: "ACADEMIC",
    priority: "HIGH",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: techDept!.id,
    requiresAcknowledgement: true,
  });
  const techNotice = await publishNoticeAction(techNoticeDraft.data!.id);
  assert(techNotice.success, "Published department-scoped notice for Technology");

  // Draft & publish notice for Culinary department
  const culNoticeDraft = await createNoticeDraftAction({
    title: "Culinary Department Commercial Kitchen Rules",
    content: "All staff and students entering commercial culinary kitchens must wear prescribed hygiene headwear.",
    category: "FACILITY",
    priority: "NORMAL",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: culDept!.id,
    requiresAcknowledgement: true,
  });
  const culNotice = await publishNoticeAction(culNoticeDraft.data!.id);
  assert(culNotice.success, "Published department-scoped notice for Culinary");

  // 1. System Admin has global reporting access across all notices
  setTestSessionToken(adminSession.token);
  const adminTechReport = await getNoticeAcknowledgementReportAction(techNotice.data!.id);
  assert(adminTechReport.success, "System Admin accessed Technology department ack report");

  const adminCulReport = await getNoticeAcknowledgementReportAction(culNotice.data!.id);
  assert(adminCulReport.success, "System Admin accessed Culinary department ack report (global authority)");

  // 2. HOD Khushali Sharma (Technology & Student Affairs) has authority over Technology notice
  setTestSessionToken(hodSession.token);
  const hodTechReport = await getNoticeAcknowledgementReportAction(techNotice.data!.id);
  assert(hodTechReport.success, "HOD Khushali Sharma accessed Technology department ack report");

  // 3. HOD Khushali Sharma is strictly rejected from Culinary department notice
  const hodCulReport = await getNoticeAcknowledgementReportAction(culNotice.data!.id);
  assert(
    !hodCulReport.success && hodCulReport.code === "FORBIDDEN_DEPARTMENT_BOUNDARY",
    "HOD Khushali Sharma strictly rejected from Culinary department ack report (FORBIDDEN_DEPARTMENT_BOUNDARY)"
  );

  // 4. Verify denominator and pending calculations in Ack Report
  assert(
    typeof adminTechReport.data?.eligibleRecipientCount === "number",
    `Eligible recipient count: ${adminTechReport.data?.eligibleRecipientCount}`
  );
  assert(
    adminTechReport.data?.pendingCount ===
      adminTechReport.data!.eligibleRecipientCount - adminTechReport.data!.acknowledgedCount,
    `Pending count matches exact formula: pending (${adminTechReport.data?.pendingCount}) = eligible (${adminTechReport.data?.eligibleRecipientCount}) - acknowledged (${adminTechReport.data?.acknowledgedCount})`
  );

  // 5. Verify administrators are excluded from circular acknowledgement obligations
  setTestSessionToken(adminSession.token);
  const adminAckAttempt = await acknowledgeNoticeAction(techNotice.data!.id);
  assert(
    !adminAckAttempt.success && adminAckAttempt.code === "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT",
    "Administrator acknowledgeNoticeAction rejected (ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT)"
  );

  // =========================================================================
  // SUITE 9: DEV.DB INTEGRITY & INVARIANCE
  // =========================================================================
  console.log("\n--- SUITE 9: Post-Flight Operational Database Integrity ---");

  const postDevDbHash = getFileHash(DEV_DB_PATH);
  const postDevDbSize = fs.existsSync(DEV_DB_PATH) ? fs.statSync(DEV_DB_PATH).size : 0;

  assert(
    postDevDbHash === baselineDevDbHash && postDevDbSize === baselineDevDbSize,
    `Operational dev.db is 100% untouched and invariant: ${postDevDbHash} (${postDevDbSize} bytes)`
  );

  // Reset test session token
  setTestSessionToken(null);

  // Summary
  console.log("\n=================================================================");
  console.log(`STAGE 3A TEST SUITE SUMMARY: ${passedAssertions}/${totalAssertions} assertions passed`);
  if (failedAssertions > 0) {
    console.error(`FAILED: ${failedAssertions} assertion(s) failed`);
    process.exit(1);
  } else {
    console.log("ALL STAGE 3A TEST ASSERTIONS PASSED (100% SUCCESS)");
    console.log("=================================================================\n");
  }
}

run().catch((err) => {
  console.error("Test runner encountered unhandled error:", err);
  process.exit(1);
});
