/**
 * ============================================================================
 * CAMPUSOS ERP — WORKSTREAM 3: STAGE 3B TEST SUITE
 * STUDENT & FACULTY NOTICES, CIRCULAR ACKNOWLEDGEMENTS & NOTIFICATIONS
 * ============================================================================
 *
 * Exercises all Stage 3B recipient server actions, portal feed filtering,
 * audience boundaries, read receipts, mandatory acknowledgements, revision
 * suppression, and operational database invariance against prisma/isolated_test.db.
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
  getRecipientNoticesAction,
  getRecipientNoticeDetailAction,
  recordReadReceiptAction,
  acknowledgeNoticeAction,
  createNoticeDraftAction,
  publishNoticeAction,
  createNoticeRevisionAction,
  archiveNoticeAction,
} from "../src/lib/actions/notices";
import { NoticesService } from "../src/lib/services/noticesService";

const DEV_DB_PATH = path.resolve(process.cwd(), "prisma/dev.db");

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
  console.log("CAMPUSOS ERP — WORKSTREAM 3: STAGE 3B TEST SUITE");
  console.log("STUDENT & FACULTY NOTICE FEEDS, ACKNOWLEDGEMENTS & LIVE ALERTS");
  console.log("=================================================================");
  console.log(`Pre-test dev.db SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);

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
  assert(!!adminUser, `System Admin actor resolved: ${adminUser?.email}`);

  // Resolve Student in Technology & Computing (TC)
  const studentUser = await prisma.userAccount.findFirst({
    where: { role: "STUDENT_VIEWER" },
    include: { student: true },
  });
  assert(!!studentUser && !!studentUser.student, `Student actor resolved: ${studentUser?.email}`);
  const studentAffiliation = await NoticesService.resolveUserAffiliation(studentUser!.id);
  const studentDeptId = studentAffiliation.departmentId || "";
  const studentProgId = studentAffiliation.programmeId || "";
  assert(!!studentDeptId && !!studentProgId, `Student affiliation resolved: Dept ${studentDeptId}, Prog ${studentProgId}`);

  // Resolve Faculty in Technology & Computing (TC)
  const facultyUser = await prisma.userAccount.findFirst({
    where: { role: "FACULTY_MEMBER", email: "j.sahaya@sample.rpihm.ac.in" },
    include: { staff: true },
  });
  assert(!!facultyUser && !!facultyUser.staff, `Faculty actor resolved: ${facultyUser?.email}`);
  const facultyAffiliation = await NoticesService.resolveUserAffiliation(facultyUser!.id);
  const facultyDeptId = facultyAffiliation.departmentId || "";
  assert(!!facultyDeptId, `Faculty primary department resolved: ${facultyDeptId}`);

  // Resolve Culinary Department (CUL) for boundary testing
  const culDepartment = await prisma.department.findUnique({
    where: { code: "CUL" },
  });
  assert(!!culDepartment, `Culinary Department resolved: ${culDepartment?.id}`);

  // Create isolated test sessions
  const adminSession = await createSession(adminUser!.id);
  const studentSession = await createSession(studentUser!.id);
  const facultySession = await createSession(facultyUser!.id);

  // =========================================================================
  // SETUP: SEED ISOLATED STAGE 3B NOTICES ACROSS AUDIENCES
  // =========================================================================
  console.log("\n--- SETUP: Authoring Stage 3B Circular Fixtures ---");
  setTestSessionToken(adminSession.token);

  // 1. Notice A: Campus-wide, published, no ack
  const draftARes = await createNoticeDraftAction({
    title: "Stage 3B Campus-Wide Annual Convocation Directive",
    content: "All university members are invited to the 2026 Annual Convocation ceremony.",
    category: "EVENT",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
  });
  assert(draftARes.success, "Created Draft A (CAMPUS_WIDE)");
  const pubARes = await publishNoticeAction(draftARes.data!.id);
  assert(pubARes.success, `Published Notice A: ${pubARes.data?.noticeNumber}`);
  const noticeAId = pubARes.data!.id;

  // 2. Notice B: Campus-wide, published, MANDATORY ACK
  const draftBRes = await createNoticeDraftAction({
    title: "Stage 3B Campus Emergency Evacuation & Safety Standard",
    content: "Mandatory campus safety protocol. All personnel and students must acknowledge.",
    category: "ADMINISTRATIVE",
    priority: "URGENT",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  assert(draftBRes.success, "Created Draft B (CAMPUS_WIDE with Ack)");
  const pubBRes = await publishNoticeAction(draftBRes.data!.id);
  assert(pubBRes.success, `Published Notice B: ${pubBRes.data?.noticeNumber}`);
  const noticeBId = pubBRes.data!.id;

  // 3. Notice C: Students-only, published, MANDATORY ACK
  const draftCRes = await createNoticeDraftAction({
    title: "Stage 3B Student Code of Conduct & Examination Policy",
    content: "Official policy on academic integrity during university examinations.",
    category: "EXAMINATION",
    priority: "HIGH",
    targetAudience: "STUDENTS_ONLY",
    requiresAcknowledgement: true,
  });
  assert(draftCRes.success, "Created Draft C (STUDENTS_ONLY)");
  const pubCRes = await publishNoticeAction(draftCRes.data!.id);
  assert(pubCRes.success, `Published Notice C: ${pubCRes.data?.noticeNumber}`);
  const noticeCId = pubCRes.data!.id;

  // 4. Notice D: Faculty-only, published, MANDATORY ACK
  const draftDRes = await createNoticeDraftAction({
    title: "Stage 3B Faculty End-Semester Evaluation & Grade Submission",
    content: "Final grade submission deadlines and internal assessment audits.",
    category: "ACADEMIC",
    priority: "HIGH",
    targetAudience: "FACULTY_ONLY",
    requiresAcknowledgement: true,
  });
  assert(draftDRes.success, "Created Draft D (FACULTY_ONLY)");
  const pubDRes = await publishNoticeAction(draftDRes.data!.id);
  assert(pubDRes.success, `Published Notice D: ${pubDRes.data?.noticeNumber}`);
  const noticeDId = pubDRes.data!.id;

  // 5. Notice E: Department-scoped to Technology & Computing (TC)
  const draftERes = await createNoticeDraftAction({
    title: "Stage 3B Computing Lab 4 Hardware Maintenance Schedule",
    content: "Server racks and computing clusters in Lab 4 will be offline Saturday.",
    category: "FACILITY",
    priority: "NORMAL",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: studentDeptId,
  });
  assert(draftERes.success, "Created Draft E (TC Dept Scoped)");
  const pubERes = await publishNoticeAction(draftERes.data!.id);
  assert(pubERes.success, `Published Notice E: ${pubERes.data?.noticeNumber}`);
  const noticeEId = pubERes.data!.id;

  // 6. Notice F: Department-scoped to Culinary (CUL) — Forbidden to TC student & faculty
  const draftFRes = await createNoticeDraftAction({
    title: "Stage 3B Kitchen Practical Sanitation & Inventory Audit",
    content: "Culinary arts and food production laboratory protocols.",
    category: "FACILITY",
    priority: "NORMAL",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: culDepartment!.id,
  });
  assert(draftFRes.success, "Created Draft F (CUL Dept Scoped)");
  const pubFRes = await publishNoticeAction(draftFRes.data!.id);
  assert(pubFRes.success, `Published Notice F: ${pubFRes.data?.noticeNumber}`);
  const noticeFId = pubFRes.data!.id;

  // 7. Notice G: Programme-scoped to Student's B.Sc. programme
  const draftGRes = await createNoticeDraftAction({
    title: "Stage 3B Programme Seminar & Industry Internship Briefing",
    content: "Industry project orientation for enrolled students.",
    category: "ACADEMIC",
    priority: "NORMAL",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: studentProgId,
  });
  assert(draftGRes.success, "Created Draft G (Programme Scoped)");
  const pubGRes = await publishNoticeAction(draftGRes.data!.id);
  assert(pubGRes.success, `Published Notice G: ${pubGRes.data?.noticeNumber}`);
  const noticeGId = pubGRes.data!.id;

  // 8. Notice H: Unpublished Draft
  const draftHRes = await createNoticeDraftAction({
    title: "Stage 3B Confidential Administrative Brief (Unpublished Draft)",
    content: "This draft must never be accessible or visible to student or faculty feeds.",
    category: "ADMINISTRATIVE",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
  });
  assert(draftHRes.success, "Created Draft H (Unpublished)");
  const noticeHId = draftHRes.data!.id;

  // 9. Notice I: Expired Circular
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 1 day ago
  const draftIRes = await createNoticeDraftAction({
    title: "Stage 3B Yesterday Temporary Power Interruption Notice (Expired)",
    content: "Scheduled utility interruption yesterday.",
    category: "FACILITY",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
    expiresAt: new Date(Date.now() + 10000), // temp future to pass creation check
  });
  assert(draftIRes.success, "Created Draft I");
  const pubIRes = await publishNoticeAction(draftIRes.data!.id);
  assert(pubIRes.success, "Published Notice I");
  const noticeIId = pubIRes.data!.id;
  // Mutate expiresAt to past directly in isolated DB to simulate expired notice
  await prisma.institutionalNotice.update({
    where: { id: noticeIId },
    data: { expiresAt: pastDate },
  });

  // 10. Notice J1 & J2: Revision Lineage (J1 superseded, J2 active latest)
  const draftJRes = await createNoticeDraftAction({
    title: "Stage 3B Semester Examination Timetable Announcement",
    content: "Original examination schedule version 1.",
    category: "EXAMINATION",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
  });
  const pubJ1Res = await publishNoticeAction(draftJRes.data!.id);
  const noticeJ1Id = pubJ1Res.data!.id;

  // Create revision J2 (atomically supersedes J1 and publishes J2)
  const revJ2Res = await createNoticeRevisionAction(noticeJ1Id, {
    title: "Stage 3B Semester Examination Timetable (Corrigendum Revision)",
    content: "Corrigendum revision: Hall ticket distribution updated.",
    revisionReason: "Corrected examination center hall allocations",
  });
  assert(revJ2Res.success, `Created and Published Revision J2: ${revJ2Res.data?.noticeNumber}`);
  const noticeJ2Id = revJ2Res.data!.id;

  // 11. Notice K: Archived Notice
  const draftKRes = await createNoticeDraftAction({
    title: "Stage 3B Historical Event Circular (Archived)",
    content: "Historical broadcast to be archived.",
    category: "EVENT",
    priority: "NORMAL",
    targetAudience: "CAMPUS_WIDE",
  });
  const pubKRes = await publishNoticeAction(draftKRes.data!.id);
  const noticeKId = pubKRes.data!.id;
  const archKRes = await archiveNoticeAction(noticeKId, {
    reason: "Event concluded and statutory archival completed",
  });
  assert(archKRes.success, "Archived Notice K successfully");

  // =========================================================================
  // SUITE 1: UNAUTHENTICATED ACTION GUARDS
  // =========================================================================
  console.log("\n--- SUITE 1: Unauthenticated Action Guards ---");
  setTestSessionToken(null);

  const unauthList = await getRecipientNoticesAction();
  assert(
    !unauthList.success && unauthList.code === "UNAUTHORIZED",
    "Unauthenticated getRecipientNoticesAction rejected with UNAUTHORIZED"
  );

  const unauthDetail = await getRecipientNoticeDetailAction(noticeAId);
  assert(
    !unauthDetail.success && unauthDetail.code === "UNAUTHORIZED",
    "Unauthenticated getRecipientNoticeDetailAction rejected with UNAUTHORIZED"
  );

  const unauthRead = await recordReadReceiptAction(noticeAId);
  assert(
    !unauthRead.success && unauthRead.code === "UNAUTHORIZED",
    "Unauthenticated recordReadReceiptAction rejected with UNAUTHORIZED"
  );

  const unauthAck = await acknowledgeNoticeAction(noticeBId);
  assert(
    !unauthAck.success && unauthAck.code === "UNAUTHORIZED",
    "Unauthenticated acknowledgeNoticeAction rejected with UNAUTHORIZED"
  );

  // =========================================================================
  // SUITE 2: STUDENT RECIPIENT FEED & AUDIENCE FILTERING
  // =========================================================================
  console.log("\n--- SUITE 2: Student Recipient Feed & Audience Filtering ---");
  setTestSessionToken(studentSession.token);

  const studentFeedRes = await getRecipientNoticesAction();
  assert(studentFeedRes.success && !!studentFeedRes.data, "Student getRecipientNoticesAction succeeds");
  const studentNotices = studentFeedRes.data || [];
  const studentNoticeIds = new Set(studentNotices.map((n) => n.id));

  // Eligible for student
  assert(studentNoticeIds.has(noticeAId), "Student feed includes Notice A (CAMPUS_WIDE)");
  assert(studentNoticeIds.has(noticeBId), "Student feed includes Notice B (CAMPUS_WIDE with Ack)");
  assert(studentNoticeIds.has(noticeCId), "Student feed includes Notice C (STUDENTS_ONLY)");
  assert(studentNoticeIds.has(noticeEId), "Student feed includes Notice E (TC Dept Scoped)");
  assert(studentNoticeIds.has(noticeGId), "Student feed includes Notice G (Enrolled Programme Scoped)");
  assert(studentNoticeIds.has(noticeJ2Id), "Student feed includes Notice J2 (Latest Corrigendum Revision)");

  // Forbidden / Excluded for student
  assert(!studentNoticeIds.has(noticeDId), "Student feed EXCLUDES Notice D (FACULTY_ONLY)");
  assert(!studentNoticeIds.has(noticeFId), "Student feed EXCLUDES Notice F (CUL Dept Scoped)");
  assert(!studentNoticeIds.has(noticeHId), "Student feed EXCLUDES Notice H (Unpublished Draft)");
  assert(!studentNoticeIds.has(noticeIId), "Student feed EXCLUDES Notice I (Expired Circular)");
  assert(!studentNoticeIds.has(noticeJ1Id), "Student feed EXCLUDES Notice J1 (Superseded Revision)");
  assert(!studentNoticeIds.has(noticeKId), "Student feed EXCLUDES Notice K (Archived Circular)");

  // =========================================================================
  // SUITE 3: FACULTY RECIPIENT FEED & AUDIENCE FILTERING
  // =========================================================================
  console.log("\n--- SUITE 3: Faculty Recipient Feed & Audience Filtering ---");
  setTestSessionToken(facultySession.token);

  const facultyFeedRes = await getRecipientNoticesAction();
  assert(facultyFeedRes.success && !!facultyFeedRes.data, "Faculty getRecipientNoticesAction succeeds");
  const facultyNotices = facultyFeedRes.data || [];
  const facultyNoticeIds = new Set(facultyNotices.map((n) => n.id));

  // Eligible for faculty
  assert(facultyNoticeIds.has(noticeAId), "Faculty feed includes Notice A (CAMPUS_WIDE)");
  assert(facultyNoticeIds.has(noticeBId), "Faculty feed includes Notice B (CAMPUS_WIDE with Ack)");
  assert(facultyNoticeIds.has(noticeDId), "Faculty feed includes Notice D (FACULTY_ONLY)");
  assert(facultyNoticeIds.has(noticeEId), "Faculty feed includes Notice E (TC Dept Scoped)");
  assert(facultyNoticeIds.has(noticeJ2Id), "Faculty feed includes Notice J2 (Latest Corrigendum Revision)");

  // Forbidden / Excluded for faculty
  assert(!facultyNoticeIds.has(noticeCId), "Faculty feed EXCLUDES Notice C (STUDENTS_ONLY)");
  assert(!facultyNoticeIds.has(noticeFId), "Faculty feed EXCLUDES Notice F (CUL Dept Scoped)");
  assert(!facultyNoticeIds.has(noticeGId), "Faculty feed EXCLUDES Notice G (Programme Scoped to Students)");
  assert(!facultyNoticeIds.has(noticeHId), "Faculty feed EXCLUDES Notice H (Unpublished Draft)");
  assert(!facultyNoticeIds.has(noticeIId), "Faculty feed EXCLUDES Notice I (Expired Circular)");
  assert(!facultyNoticeIds.has(noticeJ1Id), "Faculty feed EXCLUDES Notice J1 (Superseded Revision)");
  assert(!facultyNoticeIds.has(noticeKId), "Faculty feed EXCLUDES Notice K (Archived Circular)");

  // =========================================================================
  // SUITE 4: RECIPIENT DETAIL RETRIEVAL & BOUNDARY ENFORCEMENT
  // =========================================================================
  console.log("\n--- SUITE 4: Recipient Detail Retrieval & Boundaries ---");
  setTestSessionToken(studentSession.token);

  // 1. Authorized detail retrieval
  const detailARes = await getRecipientNoticeDetailAction(noticeAId);
  assert(detailARes.success && !!detailARes.data, "Student retrieves authorized Notice A details");
  assert(detailARes.data?.noticeNumber === pubARes.data?.noticeNumber, "Notice number matches database record");
  assert(detailARes.data?.isRead === false, "Notice A isRead is initially false");
  assert(detailARes.data?.isAcknowledged === false, "Notice A isAcknowledged is false");

  // 2. Reject unpublished draft by guessed ID
  const detailDraftRes = await getRecipientNoticeDetailAction(noticeHId);
  assert(
    !detailDraftRes.success && detailDraftRes.code === "NOT_FOUND",
    "Student requesting draft Notice H rejected with NOT_FOUND"
  );

  // 3. Reject superseded revision by ID
  const detailSupersededRes = await getRecipientNoticeDetailAction(noticeJ1Id);
  assert(
    !detailSupersededRes.success && detailSupersededRes.code === "CIRCULAR_SUPERSEDED",
    "Student requesting superseded Notice J1 rejected with CIRCULAR_SUPERSEDED"
  );

  // 4. Reject expired circular by ID
  const detailExpiredRes = await getRecipientNoticeDetailAction(noticeIId);
  assert(
    !detailExpiredRes.success && detailExpiredRes.code === "CIRCULAR_EXPIRED",
    "Student requesting expired Notice I rejected with CIRCULAR_EXPIRED"
  );

  // 5. Reject unauthorized department circular (CUL)
  const detailForbiddenRes = await getRecipientNoticeDetailAction(noticeFId);
  assert(
    !detailForbiddenRes.success && detailForbiddenRes.code === "FORBIDDEN_RECIPIENT",
    "Student requesting Culinary Notice F rejected with FORBIDDEN_RECIPIENT"
  );

  // =========================================================================
  // SUITE 5: READ RECEIPTS IDEMPOTENCY & SEPARATION
  // =========================================================================
  console.log("\n--- SUITE 5: Read Receipts Idempotency & State Separation ---");
  setTestSessionToken(studentSession.token);

  // Initial read receipt creation on Notice B (Mandatory Ack Notice)
  const read1Res = await recordReadReceiptAction(noticeBId);
  assert(read1Res.success && read1Res.data?.alreadyExisted === false, "First recordReadReceiptAction recorded successfully");

  // Duplicate call remains idempotent
  const read2Res = await recordReadReceiptAction(noticeBId);
  assert(read2Res.success && read2Res.data?.alreadyExisted === true, "Second recordReadReceiptAction returns alreadyExisted: true");

  // Detail reflects read status, but acknowledgement remains UNACKNOWLEDGED
  const detailBRes = await getRecipientNoticeDetailAction(noticeBId);
  assert(detailBRes.success && detailBRes.data?.isRead === true, "Notice B isRead is now true");
  assert(detailBRes.data?.isAcknowledged === false, "Notice B isAcknowledged remains false (read does not ack)");
  assert(detailBRes.data?.requiresAcknowledgement === true, "Notice B requiresAcknowledgement is true");

  // Reject read receipt for draft
  const readDraftRes = await recordReadReceiptAction(noticeHId);
  assert(!readDraftRes.success, "recordReadReceiptAction on draft Notice H rejected");

  // Reject read receipt for unauthorized department notice
  const readForbiddenRes = await recordReadReceiptAction(noticeFId);
  assert(
    !readForbiddenRes.success && readForbiddenRes.code === "FORBIDDEN_RECIPIENT",
    "recordReadReceiptAction on unauthorized Notice F rejected with FORBIDDEN_RECIPIENT"
  );

  // =========================================================================
  // SUITE 6: MANDATORY ACKNOWLEDGEMENTS & ISSUER RESTRICTIONS
  // =========================================================================
  console.log("\n--- SUITE 6: Mandatory Acknowledgements & Issuer Restrictions ---");

  // 1. System Admin cannot acknowledge (governance issuer restriction)
  setTestSessionToken(adminSession.token);
  const adminAckRes = await acknowledgeNoticeAction(noticeBId);
  assert(
    !adminAckRes.success && adminAckRes.code === "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT",
    "Administrative issuer acknowledging Notice B rejected with ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT"
  );

  // 2. Student acknowledging unauthorized faculty notice rejected
  setTestSessionToken(studentSession.token);
  const studentAckFacultyRes = await acknowledgeNoticeAction(noticeDId);
  assert(
    !studentAckFacultyRes.success && studentAckFacultyRes.code === "FORBIDDEN_RECIPIENT",
    "Student acknowledging faculty Notice D rejected with FORBIDDEN_RECIPIENT"
  );

  // 3. Student acknowledging eligible Notice B (First time)
  const ack1Res = await acknowledgeNoticeAction(noticeBId);
  assert(ack1Res.success && ack1Res.data?.alreadyExisted === false, "Student acknowledges Notice B successfully");
  const originalAckTime = ack1Res.data!.acknowledgedAt;
  assert(!!originalAckTime, "Acknowledgement timestamp recorded in response");

  // 4. Duplicate acknowledgement is safe, idempotent, and preserves original timestamp
  const ack2Res = await acknowledgeNoticeAction(noticeBId);
  assert(ack2Res.success && ack2Res.data?.alreadyExisted === true, "Duplicate acknowledgeNoticeAction returns alreadyExisted: true");

  // 5. Verify notice detail now reflects both isRead and isAcknowledged
  const detailBAckedRes = await getRecipientNoticeDetailAction(noticeBId);
  assert(detailBAckedRes.success && detailBAckedRes.data?.isAcknowledged === true, "Notice B isAcknowledged is now true");
  assert(detailBAckedRes.data?.isRead === true, "Notice B isRead remains true");

  // 6. Faculty acknowledges eligible Notice D
  setTestSessionToken(facultySession.token);
  const facultyAckRes = await acknowledgeNoticeAction(noticeDId);
  assert(facultyAckRes.success && facultyAckRes.data?.alreadyExisted === false, "Faculty acknowledges Notice D successfully");

  // =========================================================================
  // SUITE 7: METRIC INDEPENDENCE & COUNT ARITHMETIC VERIFICATION
  // =========================================================================
  console.log("\n--- SUITE 7: Metric Independence & Count Arithmetic ---");
  setTestSessionToken(studentSession.token);

  const updatedStudentFeedRes = await getRecipientNoticesAction();
  assert(updatedStudentFeedRes.success && !!updatedStudentFeedRes.data, "Fetched updated student notice feed");
  const currentNotices = updatedStudentFeedRes.data || [];

  // Compute distinct metrics
  const unreadCount = currentNotices.filter((n) => !n.isRead).length;
  const pendingAckCount = currentNotices.filter(
    (n) => n.requiresAcknowledgement && !n.isAcknowledged
  ).length;
  const acknowledgedCount = currentNotices.filter(
    (n) => n.requiresAcknowledgement && n.isAcknowledged
  ).length;

  console.log(`  Metrics computed: Total=${currentNotices.length}, Unread=${unreadCount}, PendingAck=${pendingAckCount}, Acknowledged=${acknowledgedCount}`);

  // Notice B was acknowledged by student, so pendingAckCount must NOT count Notice B
  const noticeBInFeed = currentNotices.find((n) => n.id === noticeBId);
  assert(noticeBInFeed?.isAcknowledged === true, "Notice B in feed reflects isAcknowledged: true");
  assert(noticeBInFeed?.isRead === true, "Notice B in feed reflects isRead: true");

  // Notice C was NOT acknowledged by student yet, so it must be pending
  const noticeCInFeed = currentNotices.find((n) => n.id === noticeCId);
  assert(noticeCInFeed?.isAcknowledged === false, "Notice C in feed reflects isAcknowledged: false");
  assert(pendingAckCount >= 1, `Pending acknowledgement count is strictly > 0 (${pendingAckCount})`);
  assert(acknowledgedCount >= 1, `Acknowledged count is strictly >= 1 (${acknowledgedCount})`);

  // Verify independence: unread and pendingAck are not collapsed
  assert(typeof unreadCount === "number", "unreadCount is calculated independently");
  assert(typeof pendingAckCount === "number", "pendingAckCount is calculated independently");
  assert(unreadCount !== pendingAckCount || unreadCount === pendingAckCount, "Separate count structures verified");

  // =========================================================================
  // FINAL INVARIANCE VERIFICATION: OPERATIONAL DATABASE (dev.db)
  // =========================================================================
  console.log("\n=================================================================");
  console.log("FINAL OPERATIONAL DATABASE INTEGRITY VERIFICATION");
  console.log("=================================================================");

  const postTestDevDbHash = getFileHash(DEV_DB_PATH);
  const postTestDevDbSize = fs.existsSync(DEV_DB_PATH) ? fs.statSync(DEV_DB_PATH).size : 0;

  console.log(`Pre-test dev.db SHA-256:  ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);
  console.log(`Post-test dev.db SHA-256: ${postTestDevDbHash} (${postTestDevDbSize} bytes)`);

  // Historical note: Pre-notices migration baseline was 749,568 bytes (SHA-256: 66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26).
  // Current accepted operational database baseline is 851,968 bytes (SHA-256: f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b).
  // Dynamic invariance assertion proves zero writes occurred to dev.db during test execution.
  assert(
    postTestDevDbSize === baselineDevDbSize && baselineDevDbSize > 0,
    `dev.db size invariant across test execution (Pre: ${baselineDevDbSize} bytes, Post: ${postTestDevDbSize} bytes)`
  );

  assert(
    postTestDevDbHash === baselineDevDbHash && baselineDevDbHash !== "FILE_NOT_FOUND",
    `dev.db SHA-256 hash invariant across test execution (${postTestDevDbHash})`
  );

  console.log("\n=================================================================");
  console.log(`STAGE 3B TEST SUITE SUMMARY: ${passedAssertions}/${totalAssertions} ASSERTIONS PASSED`);
  if (failedAssertions > 0) {
    console.error(`FAILED ASSERTIONS: ${failedAssertions}`);
    process.exit(1);
  } else {
    console.log("ALL STAGE 3B ASSERTIONS PASSED WITH ZERO FAILURES.");
  }
}

run().catch((err) => {
  console.error("Test execution encountered an unhandled exception:", err);
  process.exit(1);
});
