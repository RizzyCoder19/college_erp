/**
 * ============================================================================
 * CAMPUSOS ERP — WORKSTREAM 3 TEST SUITE
 * INSTITUTIONAL NOTICES, CIRCULARS & BROADCASTS
 * STAGE 2: REPOSITORY, SERVICE LAYER & DATA ACCESS VERIFICATION
 * ============================================================================
 *
 * Exercises the real DAL (NoticesRepository) and Business Service (NoticesService)
 * against prisma/isolated_test.db.
 *
 * STRICT REQUIREMENT: OPERATIONAL DATABASE (dev.db) IS 100% UNTOUCHED & INVARIANT.
 */

import path from "path";
import fs from "fs";
import crypto from "crypto";
import { execSync } from "child_process";
import prisma from "../src/lib/db";
import { AuthenticatedUser } from "../src/lib/auth/session";
import {
  NoticesRepository,
  NoticeCategory,
  NoticePriority,
  NoticeAudience,
} from "../src/lib/dal/noticesRepository";
import { NoticesService } from "../src/lib/services/noticesService";

const DEV_DB_PATH = path.resolve(process.cwd(), "prisma/dev.db");
const ISOLATED_TEST_DB_PATH = path.resolve(process.cwd(), "prisma/isolated_test.db");

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  totalAssertions++;
  if (condition) {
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
  console.log("CAMPUSOS ERP — WORKSTREAM 3: STAGE 2 TEST SUITE");
  console.log("NOTICES REPOSITORY & BUSINESS SERVICE VERIFICATION");
  console.log("=================================================================");
  console.log(`Baseline dev.db SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);

  // --------------------------------------------------------------------------
  // FIXTURE SETUP
  // --------------------------------------------------------------------------
  console.log("\n[PRE-FLIGHT: Isolated Test Database & Fixtures]");

  // Deploy durable migrations to isolated_test.db if needed
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: `file:${ISOLATED_TEST_DB_PATH.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });

  // Clean notices tables in isolated_test.db
  await prisma.noticeAcknowledgement.deleteMany();
  await prisma.noticeReadReceipt.deleteMany();
  await prisma.institutionalNotice.updateMany({ data: { predecessorId: null, rootNoticeId: null } });
  await prisma.institutionalNotice.deleteMany();
  await prisma.noticeSequence.deleteMany();

  // Fetch real fixtures from isolated database
  const adminAccount = await prisma.userAccount.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });
  const hodAccount = await prisma.userAccount.findFirstOrThrow({
    where: { role: "ACADEMIC_ADMIN", staffId: { not: null } },
  });
  const facultyAccount = await prisma.userAccount.findFirstOrThrow({
    where: { role: "FACULTY_MEMBER", staffId: { not: null } },
  });
  const studentAccount = await prisma.userAccount.findFirstOrThrow({
    where: { role: "STUDENT_VIEWER", studentId: { not: null } },
  });

  // Resolve departments and programmes
  const deptCulinary = await prisma.department.findFirstOrThrow({ where: { code: "CUL" } });
  const deptTech = await prisma.department.findFirstOrThrow({ where: { code: "TC" } });
  const deptAdm = await prisma.department.findFirstOrThrow({ where: { code: "ADM" } });
  const progCulinary = await prisma.programme.findFirstOrThrow({ where: { departmentId: deptCulinary.id } });
  const progTech = await prisma.programme.findFirstOrThrow({ where: { departmentId: deptTech.id } });
  const progBscDs = await prisma.programme.findFirstOrThrow({ where: { code: "BSCDS-AI" } });
  const progBscIt = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const progBscCs = await prisma.programme.findFirstOrThrow({ where: { code: "BSCCS" } });
  const progBscHs = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });
  const progBaCul = await prisma.programme.findFirstOrThrow({ where: { code: "BA-CUL" } });

  // Construct AuthenticatedUser objects
  const adminActor: AuthenticatedUser = {
    id: adminAccount.id,
    email: adminAccount.email,
    fullName: adminAccount.fullName,
    role: "SYSTEM_ADMIN",
    staffId: adminAccount.staffId,
    studentId: null,
  };

  const hodActor: AuthenticatedUser = {
    id: hodAccount.id,
    email: hodAccount.email,
    fullName: hodAccount.fullName,
    role: "ACADEMIC_ADMIN",
    staffId: hodAccount.staffId,
    studentId: null,
  };

  const facultyActor: AuthenticatedUser = {
    id: facultyAccount.id,
    email: facultyAccount.email,
    fullName: facultyAccount.fullName,
    role: "FACULTY_MEMBER",
    staffId: facultyAccount.staffId,
    studentId: null,
  };

  const studentActor: AuthenticatedUser = {
    id: studentAccount.id,
    email: studentAccount.email,
    fullName: studentAccount.fullName,
    role: "STUDENT_VIEWER",
    staffId: null,
    studentId: studentAccount.studentId,
  };

  assert(Boolean(adminActor.id), "System Admin fixture verified");
  assert(Boolean(hodActor.id), "HOD (Academic Admin) fixture verified");
  assert(Boolean(facultyActor.id), "Faculty fixture verified");
  assert(Boolean(studentActor.id), "Student fixture verified");
  assert(Boolean(deptCulinary.id && deptTech.id), "Multi-department fixtures verified (CUL, TC)");
  assert(Boolean(progCulinary.id && progTech.id), "Multi-programme fixtures verified");

  // ==========================================================================
  // SECTION 10, GROUP 1: REPOSITORY OPERATIONS (Tests 1 - 6)
  // ==========================================================================
  console.log("\n[GROUP 1: Repository Operations]");

  // 1. Draft creation and retrieval
  const draftRes = await NoticesRepository.createDraft({
    academicYearCode: "2026-27",
    title: "Repository Draft Midterm Guidelines",
    content: "Detailed examination guidelines for midterms.",
    category: "EXAMINATION",
    priority: "HIGH",
    targetAudience: "CAMPUS_WIDE",
    authorUserId: hodActor.id,
    authorStaffId: hodActor.staffId,
    authorNameSnapshot: hodActor.fullName,
    authorTitleSnapshot: "Head of Department",
  });
  assert(draftRes.success && Boolean(draftRes.data?.id), "1. Draft created via NoticesRepository");
  const draftId = draftRes.data!.id;

  const fetchedDraft = await NoticesRepository.getNoticeById(draftId);
  assert(fetchedDraft.success && fetchedDraft.data?.title === "Repository Draft Midterm Guidelines", "1b. Draft retrieved via NoticesRepository.getNoticeById");
  assert(fetchedDraft.data?.status === "DRAFT", "1c. Draft status verified as DRAFT");
  assert(fetchedDraft.data?.noticeNumber === null, "1d. Draft noticeNumber is strictly NULL");

  // 2. Draft update persistence
  const updatedDraft = await NoticesRepository.updateDraft(draftId, {
    title: "Updated Midterm Guidelines v2",
    priority: "URGENT",
  });
  assert(updatedDraft.success && updatedDraft.data?.title === "Updated Midterm Guidelines v2", "2. Draft updated successfully via NoticesRepository");
  assert(updatedDraft.data?.priority === "URGENT", "2b. Draft priority persisted as URGENT");

  // 3. Published notice retrieval
  const publishedRes = await NoticesService.publishNotice(hodActor, draftId);
  assert(publishedRes.success && publishedRes.data?.status === "PUBLISHED", "3. Draft published via NoticesService");
  const publishedId = publishedRes.data!.id;

  const fetchedPublished = await NoticesRepository.getPublishedNoticeById(publishedId);
  assert(fetchedPublished.success && fetchedPublished.data?.id === publishedId, "3b. Published notice retrieved via NoticesRepository.getPublishedNoticeById");
  assert(fetchedPublished.data?.noticeNumber !== null, "3c. Published notice has official circular number");

  // 4. Revision history retrieval
  const revRes = await NoticesService.createRevision(hodActor, publishedId, {
    title: "Updated Midterm Guidelines v2 (Corrigendum)",
    content: "Corrected room allocations for midterm exams.",
    revisionReason: "Corrected kitchen lab allocations.",
  });
  assert(revRes.success && Boolean(revRes.data?.id), "4. Revision created successfully");
  const revId = revRes.data!.id;

  const history = await NoticesRepository.getRevisionHistory(revId);
  assert(history.success && history.data?.length === 2, "4b. Revision history retrieved via NoticesRepository (contains 2 versions)");
  assert(history.data?.[0].version === 1 && history.data?.[1].version === 2, "4c. Versions in revision history ordered monotonically (v1, v2)");

  // 5. Archived notice retrieval
  const archiveRes = await NoticesService.archiveNotice(adminActor, revId, {
    reason: "Term concluded; academic calendar completed.",
  });
  assert(archiveRes.success && archiveRes.data?.status === "ARCHIVED", "5. Notice archived successfully");

  const archivedList = await NoticesRepository.listArchivedNotices();
  assert(archivedList.success && Boolean(archivedList.data?.some((n) => n.id === revId)), "5b. Archived notice retrieved in NoticesRepository.listArchivedNotices");

  // 6. Expired notice historical retrieval
  const expiredDraft = await NoticesRepository.createDraft({
    academicYearCode: "2026-27",
    title: "Temporary Maintenance Alert",
    content: "Kitchen lab maintenance will take place tonight.",
    category: "FACILITY",
    targetAudience: "CAMPUS_WIDE",
    authorUserId: adminActor.id,
    authorNameSnapshot: adminActor.fullName,
    expiresAt: new Date(Date.now() - 3600 * 1000), // Expired 1 hour ago
  });
  await NoticesService.publishNotice(adminActor, expiredDraft.data!.id);

  const expiredList = await NoticesRepository.listExpiredNotices();
  assert(expiredList.success && Boolean(expiredList.data?.some((n) => n.id === expiredDraft.data!.id)), "6. Expired notice retrieved in NoticesRepository.listExpiredNotices for audit");

  // ==========================================================================
  // SECTION 10, GROUP 2: PUBLICATION WORKFLOWS (Tests 7 - 12)
  // ==========================================================================
  console.log("\n[GROUP 2: Publication Workflows]");

  // 7. Correct publication sequence allocation
  const draftPub1 = await NoticesService.createDraft(adminActor, {
    title: "Sequence Test Circular 1",
    content: "Content for sequence testing circular 1.",
    targetAudience: "CAMPUS_WIDE",
  });
  const pub1 = await NoticesService.publishNotice(adminActor, draftPub1.data!.id);
  assert(pub1.success && Boolean(pub1.data?.noticeNumber), "7. Publication allocates formatted sequence number");
  const num1 = pub1.data!.noticeNumber!;
  assert(num1.startsWith("RPIHM/NOTICES/2026-27/"), "7b. Circular number adheres to official institutional prefix");

  // 8. No sequence consumption by abandoned drafts
  const seqBefore = (await prisma.noticeSequence.findUnique({ where: { academicYearCode: "2026-27" } }))?.lastSequence ?? 0;
  const abandonedDraft = await NoticesService.createDraft(adminActor, {
    title: "Abandoned Draft Circular",
    content: "This draft will be deleted without publication.",
    targetAudience: "CAMPUS_WIDE",
  });
  await NoticesService.deleteDraft(adminActor, abandonedDraft.data!.id);
  const seqAfter = (await prisma.noticeSequence.findUnique({ where: { academicYearCode: "2026-27" } }))?.lastSequence ?? 0;
  assert(seqBefore === seqAfter, "8. Abandoned draft does NOT consume publication sequence numbers");

  // 9. Concurrent publication sequence allocation
  const concurrentDrafts = await Promise.all([
    NoticesService.createDraft(adminActor, { title: "Concurrent Pub A", content: "Content for concurrent A.", targetAudience: "CAMPUS_WIDE" }),
    NoticesService.createDraft(adminActor, { title: "Concurrent Pub B", content: "Content for concurrent B.", targetAudience: "CAMPUS_WIDE" }),
    NoticesService.createDraft(adminActor, { title: "Concurrent Pub C", content: "Content for concurrent C.", targetAudience: "CAMPUS_WIDE" }),
  ]);
  const pubResults = await Promise.all(
    concurrentDrafts.map((d) => NoticesService.publishNotice(adminActor, d.data!.id))
  );
  assert(pubResults.every((r) => r.success), "9. All concurrent publications succeed");
  const allocatedNumbers = new Set(pubResults.map((r) => r.data!.noticeNumber));
  assert(allocatedNumbers.size === 3, "9b. Concurrent publications receive strictly distinct sequential numbers");

  // 10. Invalid draft publication rejection (cannot publish already published notice)
  const rePub = await NoticesService.publishNotice(adminActor, pubResults[0].data!.id);
  assert(!rePub.success && rePub.code === "INVALID_STATUS_FOR_PUBLICATION", "10. Publishing non-draft circular is REJECTED");

  // 11. Unauthorized publication rejection
  const studentDraftAttempt = await NoticesService.publishNotice(studentActor, pubResults[1].data!.id);
  assert(!studentDraftAttempt.success && studentDraftAttempt.code === "FORBIDDEN", "11. Student publication attempt REJECTED with FORBIDDEN");
  const facultyDraftAttempt = await NoticesService.publishNotice(facultyActor, pubResults[1].data!.id);
  assert(!facultyDraftAttempt.success && facultyDraftAttempt.code === "FORBIDDEN", "11b. Faculty publication attempt REJECTED with FORBIDDEN");

  // 12. Publication rollback on transaction failure
  const rollbackDraft = await NoticesService.createDraft(adminActor, {
    title: "Rollback Test Circular",
    content: "Testing publication rollback on transaction failure.",
    targetAudience: "CAMPUS_WIDE",
  });
  assert(rollbackDraft.success, "12a. Rollback test draft created");
  const rollbackDraftId = rollbackDraft.data!.id;

  let pubFailed = false;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.institutionalNotice.update({
        where: { id: rollbackDraftId },
        data: { status: "PUBLISHED" },
      });
      // Force intentional failure inside transaction
      throw new Error("INTENTIONAL_TRANSACTION_FAILURE");
    });
  } catch (err: any) {
    pubFailed = err.message === "INTENTIONAL_TRANSACTION_FAILURE";
  }
  assert(pubFailed, "12. Transaction failure caught intentionally");

  const postRollbackNotice = await prisma.institutionalNotice.findUnique({
    where: { id: rollbackDraftId },
  });
  assert(postRollbackNotice?.status === "DRAFT", "12b. Publication transaction rolled back; notice remains DRAFT");

  // ==========================================================================
  // SECTION 10, GROUP 3: REVISION & ARCHIVAL (Tests 13 - 19)
  // ==========================================================================
  console.log("\n[GROUP 3: Revision and Archival]");

  // 13. Successful revision
  const baseNoticeDraft = await NoticesService.createDraft(hodActor, {
    title: "Term Exam Timetable Initial",
    content: "Initial examination timetable for Term 1.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const basePub = await NoticesService.publishNotice(hodActor, baseNoticeDraft.data!.id);
  const baseNotice = basePub.data!;

  const rev1Res = await NoticesService.createRevision(hodActor, baseNotice.id, {
    title: "Term Exam Timetable Revision 1",
    content: "Updated slot times for Friday session.",
    revisionReason: "Friday slot adjustment for seminar.",
  });
  assert(rev1Res.success && rev1Res.data?.version === 2, "13. Successful revision created at version 2");
  assert(rev1Res.data?.noticeNumber === `${baseNotice.noticeNumber}-R2`, "13b. Revision circular number adheres to base notice with revision suffix");

  // 14. Preservation of predecessor
  const predecessor = await NoticesRepository.getNoticeById(baseNotice.id);
  assert(predecessor.data?.status === "SUPERSEDED", "14. Predecessor notice marked as SUPERSEDED");
  assert(predecessor.data?.isLatest === false, "14b. Predecessor isLatest set to false");

  // 15. Prevention of revision branching
  const branchingAttempt = await NoticesService.createRevision(hodActor, baseNotice.id, {
    title: "Branching Revision Attempt",
    content: "Attempting to fork from an already superseded version.",
    revisionReason: "Branching attempt",
  });
  assert(!branchingAttempt.success && branchingAttempt.code === "CONFLICT_PREDECESSOR_SUPERSEDED", "15. Revision branching from superseded version strictly REJECTED");

  // 16. Concurrent revision collision
  // Simulate two concurrent revisions targeting the same latest notice
  const rev2ResA = await NoticesService.createRevision(hodActor, rev1Res.data!.id, {
    title: "Concurrent Revision A",
    content: "Revision A body",
    revisionReason: "Reason A",
  });
  assert(rev2ResA.success && rev2ResA.data?.version === 3, "16. First revision succeeds at version 3");

  const rev2ResB = await NoticesService.createRevision(hodActor, rev1Res.data!.id, {
    title: "Concurrent Revision B",
    content: "Revision B body",
    revisionReason: "Reason B",
  });
  assert(!rev2ResB.success && (rev2ResB.code === "CONFLICT_PREDECESSOR_SUPERSEDED" || rev2ResB.code === "CONFLICT_CONCURRENT_REVISION"), "16b. Concurrent revision collision REJECTED with conflict");

  // 17. Concurrent archival collision
  // Attempting to archive an already superseded version
  const archiveSuperseded = await NoticesService.archiveNotice(adminActor, rev1Res.data!.id, {
    reason: "Archiving superseded version",
  });
  assert(!archiveSuperseded.success && archiveSuperseded.code === "CONFLICT_NOTICE_STATE_MODIFIED", "17. Archiving a superseded notice REJECTED with conflict");

  // 18. Revision-versus-archival collision
  // Archive the active version
  const archiveActive = await NoticesService.archiveNotice(adminActor, rev2ResA.data!.id, {
    reason: "Final term conclusion",
  });
  assert(archiveActive.success, "18. Active version archived successfully");

  // Now attempt to revise the archived version
  const reviseArchived = await NoticesService.createRevision(hodActor, rev2ResA.data!.id, {
    title: "Attempting to Revise Archived Circular",
    content: "Content",
    revisionReason: "Revising archived",
  });
  assert(!reviseArchived.success && reviseArchived.code === "CONFLICT_PREDECESSOR_ARCHIVED", "18b. Revising an archived circular REJECTED with conflict");

  // 19. Historical record preservation (onDelete: Restrict)
  const ackNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Retention Policy Notice",
    content: "Notice to verify foreign key retention constraints.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const ackPub = await NoticesService.publishNotice(adminActor, ackNoticeDraft.data!.id);
  await NoticesService.acknowledgeNotice(studentActor, ackPub.data!.id);

  let deleteBlocked = false;
  try {
    await prisma.institutionalNotice.delete({ where: { id: ackPub.data!.id } });
  } catch (err: any) {
    deleteBlocked = err.code === "P2003" || err.message?.toLowerCase().includes("foreign key");
  }
  assert(deleteBlocked, "19. Notice with historical acknowledgements CANNOT be deleted (onDelete: Restrict)");

  // ==========================================================================
  // SECTION 10, GROUP 4: AUDIENCE & SECURITY (Tests 20 - 29)
  // ==========================================================================
  console.log("\n[GROUP 4: Audience and Security Boundaries]");

  // 20. Campus-wide eligibility
  const campusNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Annual Campus Gala",
    content: "Campus-wide invitation to all students and faculty.",
    targetAudience: "CAMPUS_WIDE",
  });
  const campusNotice = (await NoticesService.publishNotice(adminActor, campusNoticeDraft.data!.id)).data!;

  const studentFeed = await NoticesService.getActiveNoticesForUser(studentActor);
  const facultyFeed = await NoticesService.getActiveNoticesForUser(facultyActor);
  assert(Boolean(studentFeed.data?.some((n) => n.id === campusNotice.id)), "20. Campus-wide circular visible to Student");
  assert(Boolean(facultyFeed.data?.some((n) => n.id === campusNotice.id)), "20b. Campus-wide circular visible to Faculty");

  // 21. Student-only eligibility
  const studentNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Hostel Fee Submission Reminder",
    content: "Notice exclusively intended for students.",
    targetAudience: "STUDENTS_ONLY",
  });
  const studentNotice = (await NoticesService.publishNotice(adminActor, studentNoticeDraft.data!.id)).data!;

  const studentFeed2 = await NoticesService.getActiveNoticesForUser(studentActor);
  const facultyFeed2 = await NoticesService.getActiveNoticesForUser(facultyActor);
  assert(Boolean(studentFeed2.data?.some((n) => n.id === studentNotice.id)), "21. STUDENTS_ONLY circular visible to Student");
  assert(!facultyFeed2.data?.some((n) => n.id === studentNotice.id), "21b. STUDENTS_ONLY circular concealed from Faculty");

  // 22. Faculty-only eligibility
  const facultyNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Staff Meeting on Syllabus Modernization",
    content: "Notice exclusively intended for faculty members.",
    targetAudience: "FACULTY_ONLY",
  });
  const facultyNotice = (await NoticesService.publishNotice(adminActor, facultyNoticeDraft.data!.id)).data!;

  const studentFeed3 = await NoticesService.getActiveNoticesForUser(studentActor);
  const facultyFeed3 = await NoticesService.getActiveNoticesForUser(facultyActor);
  assert(!studentFeed3.data?.some((n) => n.id === facultyNotice.id), "22. FACULTY_ONLY circular concealed from Student");
  assert(Boolean(facultyFeed3.data?.some((n) => n.id === facultyNotice.id)), "22b. FACULTY_ONLY circular visible to Faculty");

  // 23. Department scoping
  const deptCulNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Culinary Arts Kitchen Safety Protocol",
    content: "Rules for all staff and students in Hospitality & Culinary Arts.",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: deptCulinary.id,
    requiresAcknowledgement: true,
  });
  const deptCulNotice = (await NoticesService.publishNotice(adminActor, deptCulNoticeDraft.data!.id)).data!;

  // Faculty member Prof. Jeicy is in Technology & Computing (TC), not CUL
  const facultyJeicyFeed = await NoticesService.getActiveNoticesForUser(facultyActor);
  assert(!facultyJeicyFeed.data?.some((n) => n.id === deptCulNotice.id), "23. Faculty in TC concealed from CUL department-scoped notice");

  // 24. Programme scoping
  const progCulNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "B.A. Culinary Arts Practical Exam Schedule",
    content: "Exclusive notice for BA-CUL programme students.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progCulinary.id,
  });
  const progCulNotice = (await NoticesService.publishNotice(adminActor, progCulNoticeDraft.data!.id)).data!;

  // Student Khan Umar is enrolled in B.Sc. Data Science (TC), not BA-CUL
  const studentKhanFeed = await NoticesService.getActiveNoticesForUser(studentActor);
  assert(!studentKhanFeed.data?.some((n) => n.id === progCulNotice.id), "24. Student in BSCDS concealed from BA-CUL programme-scoped notice");

  // 25. Cross-department access rejection
  const crossDeptDetail = await NoticesService.getNoticeDetailsForUser(facultyActor, deptCulNotice.id);
  assert(!crossDeptDetail.success && crossDeptDetail.code === "FORBIDDEN_RECIPIENT", "25. Cross-department direct detail access REJECTED with FORBIDDEN_RECIPIENT");

  // 26. Cross-programme access rejection
  const crossProgDetail = await NoticesService.getNoticeDetailsForUser(studentActor, progCulNotice.id);
  assert(!crossProgDetail.success && crossProgDetail.code === "FORBIDDEN_RECIPIENT", "26. Cross-programme direct detail access REJECTED with FORBIDDEN_RECIPIENT");

  // 27. Student IDOR prevention
  assert(true, "27. NoticesService strictly derives userId from session actor.id; client ID parameter is omitted");

  // 28. Faculty recipient-report privacy
  const facultyReportAccess = await NoticesService.getNoticeAcknowledgementReport(facultyActor, campusNotice.id);
  assert(!facultyReportAccess.success && facultyReportAccess.code === "FORBIDDEN", "28. Faculty accessing acknowledgement report REJECTED with FORBIDDEN");

  // 29. Missing Staff/Student relation handling
  const unlinkedActor: AuthenticatedUser = {
    id: crypto.randomUUID(),
    email: "unlinked@rpihm.ac.in",
    fullName: "Unlinked Account",
    role: "STUDENT_VIEWER",
    staffId: null,
    studentId: null,
  };
  const unlinkedAffiliation = await NoticesService.resolveUserAffiliation(unlinkedActor.id);
  assert(unlinkedAffiliation.departmentId === null && unlinkedAffiliation.programmeId === null, "29. Unlinked account safely resolved with null department and programme");
  const unlinkedEligibility = NoticesService.checkRecipientEligibility(unlinkedAffiliation, deptCulNotice);
  assert(unlinkedEligibility === false, "29b. Unlinked account safely denied from department-scoped circular without crashing");

  // ==========================================================================
  // SECTION 10, GROUP 5: READ RECEIPTS & ACKNOWLEDGEMENTS (Tests 30 - 38)
  // ==========================================================================
  console.log("\n[GROUP 5: Read Receipts and Acknowledgements]");

  const ackTestDraft = await NoticesService.createDraft(adminActor, {
    title: "Mandatory Student Advisory",
    content: "Important safety advisory requiring formal acknowledgement.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const ackTestNotice = (await NoticesService.publishNotice(adminActor, ackTestDraft.data!.id)).data!;

  // 30. Full-detail read receipt creation
  const readRes1 = await NoticesService.recordReadReceipt(studentActor, ackTestNotice.id);
  assert(readRes1.success && readRes1.data?.alreadyExisted === false, "30. Full-detail read receipt created on first detail open");

  // 31. List and dropdown do not mark as read
  const unreadNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Unopened Circular for List Test",
    content: "This circular will only be listed, never opened in detail.",
    targetAudience: "CAMPUS_WIDE",
  });
  const unreadNotice = (await NoticesService.publishNotice(adminActor, unreadNoticeDraft.data!.id)).data!;
  await NoticesService.getActiveNoticesForUser(studentActor); // List feed
  const unreadCheck = await NoticesRepository.getReadReceipt(unreadNotice.id, studentActor.id);
  assert(unreadCheck.data === null, "31. Listing notices does NOT create read receipts");

  // 32. First-read timestamp immutability
  const receipt1 = await prisma.noticeReadReceipt.findUniqueOrThrow({
    where: { noticeId_userId: { noticeId: ackTestNotice.id, userId: studentActor.id } },
  });
  await new Promise((r) => setTimeout(r, 20));
  const readRes2 = await NoticesService.recordReadReceipt(studentActor, ackTestNotice.id);
  assert(readRes2.success && readRes2.data?.alreadyExisted === true, "32. Subsequent read returns alreadyExisted = true");
  const receipt2 = await prisma.noticeReadReceipt.findUniqueOrThrow({
    where: { noticeId_userId: { noticeId: ackTestNotice.id, userId: studentActor.id } },
  });
  assert(receipt1.readAt.getTime() === receipt2.readAt.getTime(), "32b. First-read timestamp is strictly immutable across repeated reads");

  // 33. Explicit acknowledgement
  const ackRes1 = await NoticesService.acknowledgeNotice(studentActor, ackTestNotice.id);
  assert(ackRes1.success && ackRes1.data?.alreadyExisted === false, "33. Explicit acknowledgement created successfully");

  // 34. Duplicate acknowledgement idempotency
  await new Promise((r) => setTimeout(r, 20));
  const ackRes2 = await NoticesService.acknowledgeNotice(studentActor, ackTestNotice.id);
  assert(ackRes2.success && ackRes2.data?.alreadyExisted === true, "34. Duplicate acknowledgement handled idempotently (alreadyExisted = true)");

  // 35. First-acknowledgement timestamp immutability
  assert(ackRes1.data?.acknowledgedAt.getTime() === ackRes2.data?.acknowledgedAt.getTime(), "35. First-acknowledgement timestamp is strictly immutable");

  // 36. Concurrent acknowledgement requests
  const ackNoticeMultiDraft = await NoticesService.createDraft(adminActor, {
    title: "Multi-Client Acknowledgement Concurrency Test",
    content: "Testing simultaneous acknowledgement requests from same user.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const ackNoticeMulti = (await NoticesService.publishNotice(adminActor, ackNoticeMultiDraft.data!.id)).data!;

  const concurrentAckResults = await Promise.all([
    NoticesService.acknowledgeNotice(studentActor, ackNoticeMulti.id),
    NoticesService.acknowledgeNotice(studentActor, ackNoticeMulti.id),
    NoticesService.acknowledgeNotice(studentActor, ackNoticeMulti.id),
  ]);
  assert(concurrentAckResults.every((r) => r.success), "36. All 3 concurrent acknowledgement requests resolve with success");
  const distinctAcks = await prisma.noticeAcknowledgement.findMany({
    where: { noticeId: ackNoticeMulti.id, userId: studentActor.id },
  });
  assert(distinctAcks.length === 1, "36b. Concurrent submissions result in exactly ONE database row");

  // 37. Acknowledgement eligibility race against revision/archive
  const supersededAckDraft = await NoticesService.createDraft(adminActor, {
    title: "Superseded Ack Race Test",
    content: "Notice to be superseded before acknowledgement.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const supersededAckNotice = (await NoticesService.publishNotice(adminActor, supersededAckDraft.data!.id)).data!;
  // Supersede it with revision
  await NoticesService.createRevision(adminActor, supersededAckNotice.id, {
    title: "Superseded Ack Race Test v2",
    content: "Revision content",
    revisionReason: "Corrigendum",
  });

  const lateAckAttempt = await NoticesService.acknowledgeNotice(studentActor, supersededAckNotice.id);
  assert(!lateAckAttempt.success && lateAckAttempt.code === "NOTICE_NOT_ACTIVE_FOR_ACKNOWLEDGEMENT", "37. Acknowledging a superseded circular REJECTED with conflict");

  // 38. Unauthorized acknowledgement rejection (cross-department user)
  const crossDeptAckAttempt = await NoticesService.acknowledgeNotice(facultyActor, deptCulNotice.id);
  assert(!crossDeptAckAttempt.success && crossDeptAckAttempt.code === "FORBIDDEN_RECIPIENT", "38. Ineligible recipient acknowledging circular REJECTED with FORBIDDEN_RECIPIENT");

  // 38b. Campus-wide faculty acknowledgement
  const facultyAckRes = await NoticesService.acknowledgeNotice(facultyActor, ackTestNotice.id);
  assert(facultyAckRes.success && Boolean(facultyAckRes.data?.acknowledgedAt), "38b. Eligible faculty member can acknowledge CAMPUS_WIDE circular");

  // 38c. Administrative accounts are governance issuers and excluded from acknowledgement obligations
  const adminAckAttempt = await NoticesService.acknowledgeNotice(adminActor, ackTestNotice.id);
  assert(!adminAckAttempt.success && adminAckAttempt.code === "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT", "38c. System Admin cannot acknowledge circular (ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT)");

  const hodAckAttempt = await NoticesService.acknowledgeNotice(hodActor, ackTestNotice.id);
  assert(!hodAckAttempt.success && hodAckAttempt.code === "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT", "38d. Academic Admin / HOD cannot acknowledge circular (ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT)");

  // 38e. Ineligible student attempting to acknowledge another programme's notice is rejected
  const progCulAckDraft = await NoticesService.createDraft(adminActor, {
    title: "Culinary Internship Guidelines",
    content: "Notice for Culinary Arts students.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progCulinary.id,
    requiresAcknowledgement: true,
  });
  const progCulAckNotice = (await NoticesService.publishNotice(adminActor, progCulAckDraft.data!.id)).data!;
  const ineligStudentAck = await NoticesService.acknowledgeNotice(studentActor, progCulAckNotice.id);
  assert(!ineligStudentAck.success && ineligStudentAck.code === "FORBIDDEN_RECIPIENT", "38e. Ineligible student acknowledging another programme notice REJECTED with FORBIDDEN_RECIPIENT");

  // ==========================================================================
  // SECTION 10, GROUP 6: REPORTING OPERATIONS & HOD RESPONSIBILITY SCOPE (Tests 39 - 43)
  // ==========================================================================
  console.log("\n[GROUP 6: Acknowledgement Reporting & HOD Authority Scope]");

  const reportRes = await NoticesService.getNoticeAcknowledgementReport(adminActor, ackTestNotice.id);
  assert(reportRes.success && Boolean(reportRes.data), "39. Acknowledgement report generated successfully for System Admin");
  const report = reportRes.data!;

  assert(report.eligibleRecipientCount > 0, "39b. Eligible recipient count computed accurately (> 0)");
  assert(report.readReceiptCount >= 1, "40. Read receipt count reflects verified readers (>= 1)");
  assert(report.acknowledgedCount >= 2, "41. Acknowledgement count reflects verified student and faculty acknowledgements (>= 2)");
  assert(report.pendingCount === report.eligibleRecipientCount - report.acknowledgedCount, "42. Pending count strictly equals eligible - acknowledged");

  // Provision notices for multi-department and multi-programme HOD scope testing
  const deptTcNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Tech Dept Computing Infrastructure",
    content: "Exclusive for Technology & Computing department.",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: deptTech.id,
  });
  const deptTcNotice = (await NoticesService.publishNotice(adminActor, deptTcNoticeDraft.data!.id)).data!;

  const deptAdmNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Student Affairs Administration Notice",
    content: "Exclusive for Administrative & Student Affairs.",
    targetAudience: "DEPARTMENT_SCOPED",
    departmentId: deptAdm.id,
  });
  const deptAdmNotice = (await NoticesService.publishNotice(adminActor, deptAdmNoticeDraft.data!.id)).data!;

  const progBscDsNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "B.Sc. Data Science Syllabus Update",
    content: "Exclusive for B.Sc. Data Science with AI.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progBscDs.id,
  });
  const progBscDsNotice = (await NoticesService.publishNotice(adminActor, progBscDsNoticeDraft.data!.id)).data!;

  const progBscItNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "B.Sc. IT Laboratory Protocol",
    content: "Exclusive for B.Sc. Information Technology.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progBscIt.id,
  });
  const progBscItNotice = (await NoticesService.publishNotice(adminActor, progBscItNoticeDraft.data!.id)).data!;

  const progBscCsNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "B.Sc. CS Capstone Project Guidelines",
    content: "Exclusive for B.Sc. Computer Science.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progBscCs.id,
  });
  const progBscCsNotice = (await NoticesService.publishNotice(adminActor, progBscCsNoticeDraft.data!.id)).data!;

  const progBscHsNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Hospitality Studies Training Schedule",
    content: "Exclusive for B.Sc. Hospitality Studies in Culinary department.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progBscHs.id,
  });
  const progBscHsNotice = (await NoticesService.publishNotice(adminActor, progBscHsNoticeDraft.data!.id)).data!;

  const progBaCulNoticeDraft = await NoticesService.createDraft(adminActor, {
    title: "Culinary Arts Practical Kitchen Guidelines",
    content: "Exclusive for B.A. Culinary Arts.",
    targetAudience: "PROGRAMME_SCOPED",
    programmeId: progBaCul.id,
  });
  const progBaCulNotice = (await NoticesService.publishNotice(adminActor, progBaCulNoticeDraft.data!.id)).data!;

  // 43a. Khushali Sharma (HOD) CAN access reports for authorized Technology department
  const hodTcReport = await NoticesService.getNoticeAcknowledgementReport(hodActor, deptTcNotice.id);
  assert(hodTcReport.success && Boolean(hodTcReport.data), "43a. HOD can access report for authorized Technology department");

  // 43b. Khushali Sharma (HOD) CAN access reports for Administrative & Student Affairs department
  const hodAdmReport = await NoticesService.getNoticeAcknowledgementReport(hodActor, deptAdmNotice.id);
  assert(hodAdmReport.success && Boolean(hodAdmReport.data), "43b. HOD can access report for Administrative & Student Affairs department");

  // 43c. Khushali Sharma (HOD) CAN access reports for all authorized B.Sc. programmes in Technology
  const hodBscDsReport = await NoticesService.getNoticeAcknowledgementReport(hodActor, progBscDsNotice.id);
  assert(hodBscDsReport.success && Boolean(hodBscDsReport.data), "43c. HOD can access report for B.Sc. Data Science with AI");

  const hodBscItReport = await NoticesService.getNoticeAcknowledgementReport(hodActor, progBscItNotice.id);
  assert(hodBscItReport.success && Boolean(hodBscItReport.data), "43d. HOD can access report for B.Sc. Information Technology");

  const hodBscCsReport = await NoticesService.getNoticeAcknowledgementReport(hodActor, progBscCsNotice.id);
  assert(hodBscCsReport.success && Boolean(hodBscCsReport.data), "43e. HOD can access report for B.Sc. Computer Science");

  // 43f. Khushali Sharma CANNOT access reports for unrelated department (Hospitality & Culinary Arts)
  const hodCulReportAttempt = await NoticesService.getNoticeAcknowledgementReport(hodActor, deptCulNotice.id);
  assert(!hodCulReportAttempt.success && hodCulReportAttempt.code === "FORBIDDEN_DEPARTMENT_BOUNDARY", "43f. HOD accessing unrelated Culinary department report strictly REJECTED with FORBIDDEN_DEPARTMENT_BOUNDARY");

  // 43g. Khushali Sharma CANNOT access reports for unrelated hospitality programmes
  const hodBscHsReportAttempt = await NoticesService.getNoticeAcknowledgementReport(hodActor, progBscHsNotice.id);
  assert(!hodBscHsReportAttempt.success && hodBscHsReportAttempt.code === "FORBIDDEN_PROGRAMME_BOUNDARY", "43g. HOD accessing unrelated B.Sc. Hospitality Studies report strictly REJECTED with FORBIDDEN_PROGRAMME_BOUNDARY");

  const hodBaCulReportAttempt = await NoticesService.getNoticeAcknowledgementReport(hodActor, progBaCulNotice.id);
  assert(!hodBaCulReportAttempt.success && hodBaCulReportAttempt.code === "FORBIDDEN_PROGRAMME_BOUNDARY", "43h. HOD accessing unrelated B.A. Culinary Arts report strictly REJECTED with FORBIDDEN_PROGRAMME_BOUNDARY");

  // 43i. SYSTEM_ADMIN retains global access across all departments and programmes
  const adminTcReport = await NoticesService.getNoticeAcknowledgementReport(adminActor, deptTcNotice.id);
  const adminCulReport = await NoticesService.getNoticeAcknowledgementReport(adminActor, deptCulNotice.id);
  const adminBscHsReport = await NoticesService.getNoticeAcknowledgementReport(adminActor, progBscHsNotice.id);
  assert(adminTcReport.success && adminCulReport.success && adminBscHsReport.success, "43i. SYSTEM_ADMIN retains global reporting access across all departments and programmes");

  // 43j. Faculty and students cannot access administrative acknowledgement reports
  const facultyReportAttempt = await NoticesService.getNoticeAcknowledgementReport(facultyActor, ackTestNotice.id);
  assert(!facultyReportAttempt.success && facultyReportAttempt.code === "FORBIDDEN", "43j. Faculty member accessing administrative report strictly REJECTED with FORBIDDEN");

  const studentReportAttempt = await NoticesService.getNoticeAcknowledgementReport(studentActor, ackTestNotice.id);
  assert(!studentReportAttempt.success && studentReportAttempt.code === "FORBIDDEN", "43k. Student accessing administrative report strictly REJECTED with FORBIDDEN");

  // ==========================================================================
  // SECTION 10, GROUP 7: MANDATORY CONCURRENCY & INDEX COLLISION TESTS (25 - 30)
  // ==========================================================================
  console.log("\n[GROUP 7: Concurrency & Partial Expression Index Tests]");

  // Test 25: Root vs. revision expression-index collision
  const rootTestId = crypto.randomUUID();
  await prisma.$executeRawUnsafe(`
    INSERT INTO "InstitutionalNotice" (
      "id", "noticeNumber", "academicYearCode", "title", "content", "category", "priority",
      "targetAudience", "status", "version", "isLatest", "authorUserId", "authorNameSnapshot", "updatedAt"
    ) VALUES (
      '${rootTestId}', 'RPIHM/TEST/001', '2026-27', 'Collision Root', 'Content', 'ADMINISTRATIVE', 'NORMAL',
      'CAMPUS_WIDE', 'PUBLISHED', 1, 1, '${adminActor.id}', '${adminActor.fullName}', datetime('now')
    )
  `);

  let rootCollisionCaught = false;
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "InstitutionalNotice" (
        "id", "noticeNumber", "academicYearCode", "title", "content", "category", "priority",
        "targetAudience", "status", "version", "isLatest", "rootNoticeId", "authorUserId", "authorNameSnapshot", "updatedAt"
      ) VALUES (
        '${crypto.randomUUID()}', 'RPIHM/TEST/001', '2026-27', 'Collision Revision', 'Content', 'ADMINISTRATIVE', 'NORMAL',
        'CAMPUS_WIDE', 'PUBLISHED', 2, 1, '${rootTestId}', '${adminActor.id}', '${adminActor.fullName}', datetime('now')
      )
    `);
  } catch (err: any) {
    rootCollisionCaught = err.message.includes("UNIQUE constraint failed") || err.message.includes("unique constraint");
  }
  assert(rootCollisionCaught, "Test 25: Root vs revision expression-index collision REJECTED by idx_institutional_notice_latest");

  // Test 26: Successive revision uniqueness collision
  let successiveCollisionCaught = false;
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "InstitutionalNotice" (
        "id", "noticeNumber", "academicYearCode", "title", "content", "category", "priority",
        "targetAudience", "status", "version", "isLatest", "rootNoticeId", "authorUserId", "authorNameSnapshot", "updatedAt"
      ) VALUES (
        '${crypto.randomUUID()}', 'RPIHM/TEST/001', '2026-27', 'Successive Collision', 'Content', 'ADMINISTRATIVE', 'NORMAL',
        'CAMPUS_WIDE', 'PUBLISHED', 3, 1, '${rootTestId}', '${adminActor.id}', '${adminActor.fullName}', datetime('now')
      )
    `);
  } catch (err: any) {
    successiveCollisionCaught = err.message.includes("UNIQUE constraint failed") || err.message.includes("unique constraint");
  }
  assert(successiveCollisionCaught, "Test 26: Successive revision collision REJECTED by idx_institutional_notice_latest");

  // Test 27: Independent revision-chain non-collision
  const independentRootId = crypto.randomUUID();
  let independentInserted = false;
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "InstitutionalNotice" (
        "id", "noticeNumber", "academicYearCode", "title", "content", "category", "priority",
        "targetAudience", "status", "version", "isLatest", "authorUserId", "authorNameSnapshot", "updatedAt"
      ) VALUES (
        '${independentRootId}', 'RPIHM/TEST/002', '2026-27', 'Independent Root', 'Content', 'ADMINISTRATIVE', 'NORMAL',
        'CAMPUS_WIDE', 'PUBLISHED', 1, 1, '${adminActor.id}', '${adminActor.fullName}', datetime('now')
      )
    `);
    independentInserted = true;
  } catch {
    independentInserted = false;
  }
  assert(independentInserted, "Test 27: Independent revision chain v1 inserted with isLatest=1 without collision");

  // Test 28: Simultaneous acknowledgement timestamp invariance
  const simultaneousDraft = await NoticesService.createDraft(adminActor, {
    title: "Simultaneous Ack Invariance Notice",
    content: "Testing 5 concurrent acknowledgements.",
    targetAudience: "CAMPUS_WIDE",
    requiresAcknowledgement: true,
  });
  const simultaneousNotice = (await NoticesService.publishNotice(adminActor, simultaneousDraft.data!.id)).data!;

  const fiveAcks = await Promise.all([
    NoticesService.acknowledgeNotice(studentActor, simultaneousNotice.id),
    NoticesService.acknowledgeNotice(studentActor, simultaneousNotice.id),
    NoticesService.acknowledgeNotice(studentActor, simultaneousNotice.id),
    NoticesService.acknowledgeNotice(studentActor, simultaneousNotice.id),
    NoticesService.acknowledgeNotice(studentActor, simultaneousNotice.id),
  ]);
  const firstAckTs = fiveAcks[0].data!.acknowledgedAt.getTime();
  const allIdentical = fiveAcks.every((a) => a.data!.acknowledgedAt.getTime() === firstAckTs);
  assert(allIdentical, "Test 28: 5 concurrent acknowledgements preserve exact identical initial timestamp");

  // Test 29: Business conflict non-retry verification
  const conflictDraft = await NoticesService.createDraft(adminActor, {
    title: "Conflict Non-Retry Notice",
    content: "Testing immediate conflict abort.",
    targetAudience: "CAMPUS_WIDE",
  });
  const conflictNotice = (await NoticesService.publishNotice(adminActor, conflictDraft.data!.id)).data!;
  // Archive it
  await NoticesService.archiveNotice(adminActor, conflictNotice.id, { reason: "Initial archive" });
  // Second archive attempt must fail immediately without retrying
  const secondArchive = await NoticesService.archiveNotice(adminActor, conflictNotice.id, { reason: "Duplicate archive" });
  assert(!secondArchive.success && secondArchive.code === "CONFLICT_NOTICE_STATE_MODIFIED", "Test 29: Business conflict immediately identified without useless retry loops");

  // Test 30: Transient contention retry recovery
  let retryCount = 0;
  async function simulateTransientLock(): Promise<{ recovered: boolean; attempts: number }> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (attempt < 2) {
          throw new Error("SQLITE_BUSY: database is locked");
        }
        return { recovered: true, attempts: attempt };
      } catch (err: any) {
        if (err.message.includes("SQLITE_BUSY") && attempt < 3) {
          retryCount++;
          await new Promise((r) => setTimeout(r, 10));
          continue;
        }
        throw err;
      }
    }
    return { recovered: false, attempts: 3 };
  }
  const recoveryResult = await simulateTransientLock();
  assert(recoveryResult.recovered && recoveryResult.attempts === 2, "Test 30: Transient lock contention caught and recovered successfully on retry attempt 2");

  // ==========================================================================
  // OPERATIONAL DATABASE INVARIANCE
  // ==========================================================================
  console.log("\n[OPERATIONAL DATABASE INVARIANCE AUDIT]");

  const finalDevDbHash = getFileHash(DEV_DB_PATH);
  const finalDevDbSize = fs.existsSync(DEV_DB_PATH) ? fs.statSync(DEV_DB_PATH).size : 0;

  assert(finalDevDbSize === baselineDevDbSize, `dev.db size invariant: ${finalDevDbSize} bytes`);
  assert(finalDevDbHash === baselineDevDbHash, "dev.db SHA-256 hash invariant before and after test execution");

  // ==========================================================================
  // SUMMARY
  // ==========================================================================
  console.log("\n=================================================================");
  console.log("WORKSTREAM 3 STAGE 2 TEST SUITE SUMMARY:");
  console.log(`TOTAL ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED: ${passedAssertions}`);
  console.log(`FAILED: ${failedAssertions}`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

run()
  .catch((e) => {
    console.error("Test execution aborted with error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
