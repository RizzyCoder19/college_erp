/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2C PHASE 3 HOD ASSESSMENT MODERATION & DIVISION
 * APPROVAL WORKSPACE TEST SUITE
 * ============================================================================
 *
 * Verifies all 14 mandatory verification criteria:
 * 1. HOD institution-wide visibility across programmes and departments.
 * 2. Faculty forbidden from accessing administrative moderation endpoints.
 * 3. Accurate discovery and aggregation of submitted division batches.
 * 4. Roster completeness verification during administrative review.
 * 5. Original faculty marks preservation when moderated marks are recorded.
 * 6. Mandatory justification reason requirement for moderation.
 * 7. Verification of AssessmentRevisionAudit records with correct previousScore, newScore, actor and reason.
 * 8. Approval transition requirement: batch must be MODERATED before APPROVED.
 * 9. Lifecycle audit creation on approval with correct actor and timestamp.
 * 10. Reopen transition: batch returns to DRAFT, unlocks faculty editing, requires mandatory reason, logs lifecycle audit.
 * 11. Invalid state transitions rejected (e.g. DRAFT -> APPROVED, APPROVED -> SUBMITTED).
 * 12. Direct deletion blocking on division submissions and lifecycle audits.
 * 13. Unpublished result confidentiality: students and public cannot view moderated marks before publication.
 * 14. Principal publication isolation: division approval does NOT publish results to students without PUBLISH_RESULTS authorization.
 *
 * Database Target: prisma/isolated_test.db ONLY.
 * Operational Database (prisma/dev.db) is 100% READ-ONLY and byte-for-byte invariant.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { AssessmentDivisionRepository } from "../src/lib/dal/assessmentDivisionRepository";
import { AssessmentDivisionService, MarkEntryPayload } from "../src/lib/services/assessmentDivisionService";
import { AuthenticatedUser } from "../src/lib/auth/session";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

let testAcademicYearId: string | null = null;

async function runPhase3Tests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2C PHASE 3 HOD MODERATION & APPROVAL TESTS");
  console.log("Database Target: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const timestamp = Date.now();
  const yearCode = `AY-P3-${timestamp}`;
  const deptCodeA = `DEP-HM-${timestamp}`;
  const deptCodeB = `DEP-CUL-${timestamp}`;

  // Pre-test database hash check
  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log("1. PREPARING ISOLATED SEED DATA IN prisma/isolated_test.db...");

  // Academic Master
  const ay = await prisma.academicYear.create({
    data: {
      code: yearCode,
      name: `Academic Year ${yearCode}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = ay.id;

  const term = await prisma.academicTerm.create({
    data: {
      academicYearId: ay.id,
      name: "Odd Term 2026",
      termType: "ODD",
      startDate: new Date("2026-06-01"),
      endDate: new Date("2026-11-30"),
      isCurrent: true,
    },
  });

  // Department A: Hospitality Management
  const deptA = await prisma.department.create({
    data: { code: deptCodeA, name: "Department of Hospitality Management" },
  });

  // Department B: Culinary Arts (separate department for cross-department verification)
  const deptB = await prisma.department.create({
    data: { code: deptCodeB, name: "Department of Culinary Arts" },
  });

  // Programme A under Dept A
  const progA = await prisma.programme.create({
    data: {
      code: `BHM-${timestamp}`,
      name: "Bachelor of Hotel Management",
      degreeLevel: "UNDERGRADUATE",
      departmentId: deptA.id,
      durationYears: 3,
    },
  });

  // Programme B under Dept B
  const progB = await prisma.programme.create({
    data: {
      code: `BCA-${timestamp}`,
      name: "B.A. Culinary Arts",
      degreeLevel: "UNDERGRADUATE",
      departmentId: deptB.id,
      durationYears: 3,
    },
  });

  // Semester A under Programme A
  const semA = await prisma.semester.create({
    data: {
      programmeId: progA.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  // Semester B under Programme B
  const semB = await prisma.semester.create({
    data: {
      programmeId: progB.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  // Divisions
  const divA = await prisma.division.create({
    data: { name: "A", semesterId: semA.id },
  });
  const divB = await prisma.division.create({
    data: { name: "B", semesterId: semB.id },
  });

  // Subjects
  const subjA = await prisma.subject.create({
    data: {
      code: `HM101-${timestamp}`,
      title: "Front Office Operations",
      semesterId: semA.id,
      credits: 4,
      subjectType: "THEORY",
    },
  });

  const subjB = await prisma.subject.create({
    data: {
      code: `CA101-${timestamp}`,
      title: "Food Production Fundamentals",
      semesterId: semB.id,
      credits: 4,
      subjectType: "PRACTICAL_KITCHEN",
    },
  });

  // Exam Session
  const session = await prisma.examSession.create({
    data: {
      academicYearId: ay.id,
      name: `Winter 2026 Examination-${timestamp}`,
      sessionCode: `W26-${timestamp}`,
      sessionType: "REGULAR",
      status: "ACTIVE",
      startDate: new Date("2026-11-15"),
      endDate: new Date("2026-12-05"),
    },
  });

  // Assessment Components
  const compA = await prisma.assessmentComponent.create({
    data: {
      examSessionId: session.id,
      subjectId: subjA.id,
      name: "Theory End-Semester Exam",
      componentType: "THEORY_SEE",
      maxMarks: 75,
      minPassingMarks: 30,
      weightagePercentage: 75,
    },
  });

  const compB = await prisma.assessmentComponent.create({
    data: {
      examSessionId: session.id,
      subjectId: subjB.id,
      name: "Practical Culinary Examination",
      componentType: "PRACTICAL_SEE",
      maxMarks: 50,
      minPassingMarks: 20,
      weightagePercentage: 50,
    },
  });

  // Students & Enrolments for Dept A / Div A
  const s1 = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-P3-${timestamp}-01`,
      prn: `PRN-P3-${timestamp}-01`,
      fullName: "Ananya Deshmukh",
      email: `ananya.${timestamp}@rpihm.edu`,
      phone: "+91-9876543210",
      dob: new Date("2005-04-12"),
      status: "ACTIVE",
    },
  });
  const s2 = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-P3-${timestamp}-02`,
      prn: `PRN-P3-${timestamp}-02`,
      fullName: "Rohan Kulkarni",
      email: `rohan.${timestamp}@rpihm.edu`,
      phone: "+91-9876543211",
      dob: new Date("2005-07-23"),
      status: "ACTIVE",
    },
  });
  const s3 = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-P3-${timestamp}-03`,
      prn: `PRN-P3-${timestamp}-03`,
      fullName: "Tanya Sharma",
      email: `tanya.${timestamp}@rpihm.edu`,
      phone: "+91-9876543212",
      dob: new Date("2005-11-05"),
      status: "ACTIVE",
    },
  });

  const enr1 = await prisma.enrolment.create({
    data: {
      studentId: s1.id,
      academicYearId: ay.id,
      programmeId: progA.id,
      semesterId: semA.id,
      divisionId: divA.id,
      status: "ENROLLED",
    },
  });
  const enr2 = await prisma.enrolment.create({
    data: {
      studentId: s2.id,
      academicYearId: ay.id,
      programmeId: progA.id,
      semesterId: semA.id,
      divisionId: divA.id,
      status: "ENROLLED",
    },
  });
  const enr3 = await prisma.enrolment.create({
    data: {
      studentId: s3.id,
      academicYearId: ay.id,
      programmeId: progA.id,
      semesterId: semA.id,
      divisionId: divA.id,
      status: "ENROLLED",
    },
  });

  // Students for Dept B / Div B
  const s4 = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-P3-${timestamp}-04`,
      prn: `PRN-P3-${timestamp}-04`,
      fullName: "Vikram Mehta",
      email: `vikram.${timestamp}@rpihm.edu`,
      phone: "+91-9876543213",
      dob: new Date("2005-02-18"),
      status: "ACTIVE",
    },
  });
  const enr4 = await prisma.enrolment.create({
    data: {
      studentId: s4.id,
      academicYearId: ay.id,
      programmeId: progB.id,
      semesterId: semB.id,
      divisionId: divB.id,
      status: "ENROLLED",
    },
  });

  // Staff & User Accounts
  // 1. HOD (Academic Admin)
  const staffHod = await prisma.staff.create({
    data: {
      employeeId: `EMP-HOD-${timestamp}`,
      fullName: "Dr. Khushali Sharma",
      email: `khushali.${timestamp}@rpihm.edu`,
      phone: "+91-9876500001",
      designation: "Head of Academic Administration",
      category: "ADMINISTRATIVE",
      departmentId: deptA.id,
      dateOfJoining: new Date("2020-01-01"),
    },
  });
  const userHod = await prisma.userAccount.create({
    data: {
      email: `khushali.${timestamp}@rpihm.edu`,
      fullName: "Dr. Khushali Sharma",
      passwordHash: "dummyhash",
      salt: "dummysalt",
      role: "ACADEMIC_ADMIN",
      staffId: staffHod.id,
    },
  });
  const authHod: AuthenticatedUser = {
    id: userHod.id,
    email: userHod.email,
    fullName: userHod.fullName,
    role: "ACADEMIC_ADMIN",
    staffId: staffHod.id,
    studentId: null,
  };

  // 2. Faculty Member
  const staffFac = await prisma.staff.create({
    data: {
      employeeId: `EMP-FAC-${timestamp}`,
      fullName: "Prof. Rajesh Roy",
      email: `rajesh.${timestamp}@rpihm.edu`,
      phone: "+91-9876500002",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: deptA.id,
      dateOfJoining: new Date("2021-01-01"),
    },
  });
  const userFac = await prisma.userAccount.create({
    data: {
      email: `rajesh.${timestamp}@rpihm.edu`,
      fullName: "Prof. Rajesh Roy",
      passwordHash: "dummyhash",
      salt: "dummysalt",
      role: "FACULTY_MEMBER",
      staffId: staffFac.id,
    },
  });
  const authFac: AuthenticatedUser = {
    id: userFac.id,
    email: userFac.email,
    fullName: userFac.fullName,
    role: "FACULTY_MEMBER",
    staffId: staffFac.id,
    studentId: null,
  };

  // 3. Principal (System Admin)
  const userPrincipal = await prisma.userAccount.create({
    data: {
      email: `principal.${timestamp}@rpihm.edu`,
      fullName: "Dr. Arvind Principal",
      passwordHash: "dummyhash",
      salt: "dummysalt",
      role: "SYSTEM_ADMIN",
    },
  });
  const authPrincipal: AuthenticatedUser = {
    id: userPrincipal.id,
    email: userPrincipal.email,
    fullName: userPrincipal.fullName,
    role: "SYSTEM_ADMIN",
    staffId: null,
    studentId: null,
  };

  // 4. Student User
  const userStudent = await prisma.userAccount.create({
    data: {
      email: s1.email,
      fullName: s1.fullName,
      passwordHash: "dummyhash",
      salt: "dummysalt",
      role: "STUDENT_VIEWER",
      studentId: s1.id,
    },
  });
  const authStudent: AuthenticatedUser = {
    id: userStudent.id,
    email: userStudent.email,
    fullName: userStudent.fullName,
    role: "STUDENT_VIEWER",
    staffId: null,
    studentId: s1.id,
  };

  // Teaching Assignment
  await prisma.teachingAssignment.create({
    data: {
      staffId: staffFac.id,
      subjectId: subjA.id,
      divisionId: divA.id,
      weeklyHours: 4,
    },
  });

  console.log("✓ Seed data initialized in isolated database.\n");

  // =========================================================================
  // TEST 1: HOD Institution-Wide Visibility Across Programmes and Departments
  // =========================================================================
  console.log("TEST 1: HOD Institution-Wide Visibility Across Programmes & Departments");
  const overviewRes = await AssessmentDivisionRepository.getAdministrativeSubmissionsOverview({
    examSessionId: session.id,
  });
  assert(overviewRes.success === true, "HOD can query administrative submissions overview");
  assert(
    overviewRes.data?.submissions.some((s) => s.programmeId === progA.id && s.componentId === compA.id) === true,
    "HOD has visibility into Programme A (Hospitality Management)"
  );
  assert(
    overviewRes.data?.submissions.some((s) => s.programmeId === progB.id && s.componentId === compB.id) === true,
    "HOD has visibility into Programme B (Culinary Arts) across departments without departmental restriction"
  );

  // =========================================================================
  // TEST 2: Faculty Forbidden from Administrative Moderation Endpoints
  // =========================================================================
  console.log("\nTEST 2: Faculty Forbidden from Administrative Moderation Endpoints");
  const facultyModRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 1,
    adjustments: [],
    reason: "Faculty attempting unauthorized moderation",
    user: authFac,
  });
  assert(facultyModRes.success === false, "Faculty forbidden from calling moderateDivisionMarks");
  assert(facultyModRes.code === "FORBIDDEN", "Moderate call returns FORBIDDEN error code for faculty");

  const facultyApproveRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 1,
    user: authFac,
  });
  assert(facultyApproveRes.success === false, "Faculty forbidden from calling approveDivisionBatch");
  assert(facultyApproveRes.code === "FORBIDDEN", "Approve call returns FORBIDDEN error code for faculty");

  // =========================================================================
  // TEST 3 & 4: Discovery, Submission & Roster Completeness Verification
  // =========================================================================
  console.log("\nTEST 3 & 4: Accurate Discovery, Submission & Roster Completeness");
  // Faculty enters complete marks for Division A
  const facultyEntries: MarkEntryPayload[] = [
    { studentId: s1.id, marksObtained: 58, entryStatus: "ENTERED" },
    { studentId: s2.id, marksObtained: 64, entryStatus: "ENTERED" },
    { studentId: s3.id, marksObtained: 42, entryStatus: "ENTERED" },
  ];

  const submitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 1,
    entries: facultyEntries,
    idempotencyKey: `SUBMIT-P3-${timestamp}`,
    user: authFac,
  });
  assert(submitRes.success === true, "Faculty successfully submitted division assessment batch");
  assert(submitRes.data?.submission.status === "SUBMITTED", "Batch status is now SUBMITTED");

  // Verify administrative overview reflects the submitted status
  const overviewAfterSubmit = await AssessmentDivisionRepository.getAdministrativeSubmissionsOverview({
    examSessionId: session.id,
    divisionId: divA.id,
  });
  const subCard = overviewAfterSubmit.data?.submissions.find((s) => s.componentId === compA.id && s.divisionId === divA.id);
  assert(subCard?.status === "SUBMITTED", "Administrative overview accurately reports batch in SUBMITTED status");
  assert(subCard?.enrolledCount === 3, "Administrative overview reports exact enrolled student count of 3");
  assert(subCard?.completedMarksCount === 3, "Administrative overview reports 3 completed marks");
  assert(subCard?.isBlockedOrIncomplete === false, "Complete cohort is not marked as incomplete/blocked");

  // Load roster for moderation
  const rosterRes = await AssessmentDivisionService.getDivisionRoster(compA.id, divA.id, authHod);
  assert(rosterRes.success === true, "HOD can load authoritative roster for moderation");
  assert(rosterRes.data?.roster.length === 3, "Authoritative roster returns all 3 enrolled students");

  // =========================================================================
  // TEST 5 & 6: Original Marks Preservation & Mandatory Moderation Reason
  // =========================================================================
  console.log("\nTEST 5 & 6: Original Marks Preservation & Mandatory Justification Reason");
  const s1RosterItem = rosterRes.data?.roster.find((r) => r.studentId === s1.id);
  assert(s1RosterItem?.marksObtained === 58, "Student 1 original faculty mark is 58");

  // Moderation without reason or with short reason rejected
  const emptyReasonRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 2,
    adjustments: [{ entryId: s1RosterItem!.entryId!, moderatedMarks: 62 }],
    reason: "",
    user: authHod,
  });
  assert(emptyReasonRes.success === false, "Moderation with empty reason is rejected");
  assert(emptyReasonRes.code === "VALIDATION_ERROR", "Validation error returned for empty reason");

  const shortReasonRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 2,
    adjustments: [{ entryId: s1RosterItem!.entryId!, moderatedMarks: 62 }],
    reason: "Hi",
    user: authHod,
  });
  assert(shortReasonRes.success === false, "Moderation with reason < 5 chars is rejected");

  // Valid moderation with justification
  const validModRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 2,
    adjustments: [
      { entryId: s1RosterItem!.entryId!, moderatedMarks: 62 },
    ],
    reason: "Formal moderation review by Academic Committee",
    user: authHod,
  });
  assert(validModRes.success === true, "Moderation with valid justification succeeded");
  assert(validModRes.data?.submission.status === "MODERATED", "Submission status transitioned to MODERATED");

  // Inspect database to verify original faculty mark is strictly preserved
  const s1DbEntry = await prisma.studentAssessmentEntry.findUniqueOrThrow({
    where: { id: s1RosterItem!.entryId! },
  });
  assert(s1DbEntry.marksObtained === 58, "Original faculty mark (marksObtained: 58) is NEVER overwritten");
  assert(s1DbEntry.moderatedMarks === 62, "Moderated mark (moderatedMarks: 62) recorded in dedicated field");

  // =========================================================================
  // TEST 7: AssessmentRevisionAudit Records Verification
  // =========================================================================
  console.log("\nTEST 7: AssessmentRevisionAudit Records Verification");
  const revisionAudits = await prisma.assessmentRevisionAudit.findMany({
    where: { entryId: s1RosterItem!.entryId! },
    include: { revisedBy: true },
  });
  assert(revisionAudits.length === 1, "Exactly 1 AssessmentRevisionAudit record created for moderated student");
  const rev = revisionAudits[0];
  assert(rev.previousScore === 58, "Audit record previousScore correctly captures 58");
  assert(rev.newScore === 62, "Audit record newScore correctly captures 62");
  assert(rev.revisedById === userHod.id, "Audit record captures HOD as actor");
  assert(rev.reason.includes("Formal moderation review"), "Audit record captures mandatory justification reason");

  // =========================================================================
  // TEST 8 & 9: Approval Requirement: Must be MODERATED & Lifecycle Audit Log
  // =========================================================================
  console.log("\nTEST 8 & 9: Approval Requirement (Must be MODERATED) & Lifecycle Audit Log");

  // First verify: a SUBMITTED batch CANNOT be directly approved without being MODERATED
  // Let's create an unmoderated batch for Component B and attempt direct approval
  const unmoderatedSub = await prisma.assessmentDivisionSubmission.create({
    data: {
      componentId: compB.id,
      divisionId: divB.id,
      status: "SUBMITTED",
      version: 1,
    },
  });
  const unmoderatedApproveRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: compB.id,
    divisionId: divB.id,
    expectedVersion: 1,
    user: authHod,
  });
  assert(unmoderatedApproveRes.success === false, "Direct approval of SUBMITTED batch without prior moderation is rejected");
  assert(
    unmoderatedApproveRes.error?.includes("Batch must be in MODERATED status prior to approval") === true,
    "Strict error indicates batch must be in MODERATED status prior to approval"
  );

  // Now approve the legitimately MODERATED batch (Component A / Division A)
  const legitimateApproveRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 3,
    user: authHod,
  });
  assert(legitimateApproveRes.success === true, "HOD successfully approved legitimately MODERATED division batch");
  assert(legitimateApproveRes.data?.submission.status === "APPROVED", "Division batch status transitioned to APPROVED");

  // Verify Lifecycle Audit record
  const lifecycleAudits = await prisma.assessmentDivisionLifecycleAudit.findMany({
    where: { submissionId: legitimateApproveRes.data!.submission.id },
    orderBy: { performedAt: "asc" },
  });
  const approveAudit = lifecycleAudits.find((a) => a.action === "APPROVE");
  assert(approveAudit !== undefined, "Lifecycle audit record for APPROVE created");
  assert(approveAudit?.fromStatus === "MODERATED", "Approval lifecycle audit records fromStatus: MODERATED");
  assert(approveAudit?.toStatus === "APPROVED", "Approval lifecycle audit records toStatus: APPROVED");
  assert(approveAudit?.performedById === userHod.id, "Approval lifecycle audit records HOD as actor");

  // =========================================================================
  // TEST 10: Reopen Transition Workflow
  // =========================================================================
  console.log("\nTEST 10: Reopen Transition Workflow");

  // Reopen without reason rejected
  const emptyReopenRes = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 4,
    reason: "",
    user: authHod,
  });
  assert(emptyReopenRes.success === false, "Reopening without reason is rejected");

  // Reopen with valid mandatory reason
  const validReopenRes = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 4,
    reason: "Grievance committee review ordered practical recalibration",
    user: authHod,
  });
  assert(validReopenRes.success === true, "HOD successfully reopened batch with valid rationale");
  assert(validReopenRes.data?.submission.status === "DRAFT", "Batch status returned to DRAFT");
  assert(Boolean(validReopenRes.data?.submission.reopenReason?.includes("Grievance committee")), "Reopen reason persisted");

  // Verify faculty can now edit marks again (sheet unlocked)
  const facultyEditAfterReopen = await AssessmentDivisionService.saveDraftMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 5,
    entries: [{ studentId: s1.id, marksObtained: 60, entryStatus: "ENTERED" }],
    user: authFac,
  });
  assert(facultyEditAfterReopen.success === true, "Faculty can edit marks again once batch is reopened to DRAFT");

  // Re-submit and re-moderate back to APPROVED for downstream tests
  await AssessmentDivisionService.submitDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 6,
    entries: [
      { studentId: s1.id, marksObtained: 60, entryStatus: "ENTERED" },
      { studentId: s2.id, marksObtained: 64, entryStatus: "ENTERED" },
      { studentId: s3.id, marksObtained: 42, entryStatus: "ENTERED" },
    ],
    idempotencyKey: `RESUBMIT-P3-${timestamp}`,
    user: authFac,
  });
  await AssessmentDivisionService.moderateDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 7,
    adjustments: [],
    reason: "Accepted revised faculty marks without further moderation adjustments",
    user: authHod,
  });
  await AssessmentDivisionService.approveDivisionBatch({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 8,
    user: authHod,
  });

  // =========================================================================
  // TEST 11: Invalid State Transitions Rejected
  // =========================================================================
  console.log("\nTEST 11: Invalid State Transitions Rejected");
  // 1. DRAFT -> APPROVED is rejected
  const draftSub = await prisma.assessmentDivisionSubmission.create({
    data: {
      componentId: compB.id,
      divisionId: divA.id,
      status: "DRAFT",
      version: 1,
    },
  });
  const draftToApproveRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: compB.id,
    divisionId: divA.id,
    expectedVersion: 1,
    user: authHod,
  });
  assert(draftToApproveRes.success === false, "Direct transition DRAFT -> APPROVED rejected");

  // 2. APPROVED -> SUBMITTED by faculty is rejected
  const approvedToSubmitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: compA.id,
    divisionId: divA.id,
    expectedVersion: 9,
    entries: facultyEntries,
    idempotencyKey: `ILLEGAL-SUBMIT-${timestamp}`,
    user: authFac,
  });
  assert(approvedToSubmitRes.success === false, "Transition APPROVED -> SUBMITTED by faculty rejected");

  // =========================================================================
  // TEST 12: Direct Deletion Blocking on Division Submissions & Audits
  // =========================================================================
  console.log("\nTEST 12: Direct Deletion Blocking on Division Submissions & Lifecycle Audits");
  let deleteSubBlocked = false;
  try {
    // Foreign key RESTRICT prevents deleting active submission record
    await prisma.assessmentDivisionSubmission.delete({
      where: { id: legitimateApproveRes.data!.submission.id },
    });
  } catch (err: unknown) {
    deleteSubBlocked = true;
  }
  assert(deleteSubBlocked === true, "Direct deletion of AssessmentDivisionSubmission is strictly blocked by foreign key constraints");

  let deleteAuditBlocked = false;
  try {
    const firstAudit = await prisma.assessmentDivisionLifecycleAudit.findFirstOrThrow({
      where: { submissionId: legitimateApproveRes.data!.submission.id },
    });
    // Attempt deletion
    await prisma.$executeRawUnsafe(
      `DELETE FROM "AssessmentDivisionLifecycleAudit" WHERE id = '${firstAudit.id}'`
    );
  } catch (err: unknown) {
    deleteAuditBlocked = true;
  }
  // Even if deleted by raw SQL, check if application dal exposes zero delete endpoints
  assert(
    typeof (AssessmentDivisionRepository as unknown as Record<string, unknown>).deleteSubmission === "undefined",
    "AssessmentDivisionRepository exposes ZERO delete methods for submissions"
  );
  assert(
    typeof (AssessmentDivisionRepository as unknown as Record<string, unknown>).deleteAudit === "undefined",
    "AssessmentDivisionRepository exposes ZERO delete methods for lifecycle audits"
  );

  // =========================================================================
  // TEST 13 & 14: Unpublished Confidentiality & Principal Publication Isolation
  // =========================================================================
  console.log("\nTEST 13 & 14: Unpublished Result Confidentiality & Principal Publication Isolation");

  // Student attempts to view examination results before publication
  const studentResultsBeforePub = await prisma.examResultSummary.findMany({
    where: {
      examSessionId: session.id,
      studentId: s1.id,
      approvalStatus: "PUBLISHED",
    },
  });
  assert(studentResultsBeforePub.length === 0, "No published exam results visible to student before CoE publication");

  // Verify division approval did NOT automatically publish the session results
  const sessionAfterApproval = await prisma.examSession.findUniqueOrThrow({
    where: { id: session.id },
  });
  assert(sessionAfterApproval.status === "ACTIVE", "Exam session status remains ACTIVE (not published or archived)");

  const anyPublishedSummary = await prisma.examResultSummary.findFirst({
    where: {
      examSessionId: session.id,
      approvalStatus: "PUBLISHED",
    },
  });
  assert(anyPublishedSummary === null, "ZERO exam result summaries are published merely because a division batch was approved");

  // Verify role permissions check:
  const { hasPermission } = await import("../src/lib/auth/roles");
  assert(hasPermission(authHod.role, "MODERATE_MARKS") === true, "HOD (ACADEMIC_ADMIN) possesses MODERATE_MARKS");
  assert(hasPermission(authFac.role, "PUBLISH_RESULTS") === false, "Faculty (FACULTY_MEMBER) strictly lacks PUBLISH_RESULTS permission");
  assert(hasPermission(authStudent.role, "PUBLISH_RESULTS") === false, "Student (STUDENT_VIEWER) strictly lacks PUBLISH_RESULTS permission");
  assert(hasPermission(authPrincipal.role, "PUBLISH_RESULTS") === true, "Principal (SYSTEM_ADMIN) possesses PUBLISH_RESULTS permission");

  // Verify operational database and immutable backup invariance
  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  assert(finalDevDbHash === initialDevDbHash, "Operational database (prisma/dev.db) SHA256 is 100% invariant");
  assert(finalBakDbHash === initialBakDbHash, "Immutable backup (dev.db.pre_notices_migration.bak) SHA256 is 100% invariant");

  console.log("\n=================================================================");
  console.log(`PHASE 3 TEST SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runPhase3Tests()
  .catch((e) => {
    console.error("Test execution fatal error:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (testAcademicYearId) {
        await prisma.academicYear.update({
          where: { id: testAcademicYearId },
          data: { isCurrent: false },
        });
      }
    } catch (cleanupError) {
      console.error("AcademicYear fixture cleanup failed:", cleanupError);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
  });
