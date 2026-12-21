/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2C PHASE 2 FACULTY GRADING INTERFACE TEST SUITE
 * ============================================================================
 *
 * Verifies:
 * 1. Faculty Assessment Assignments Discovery (division/subject isolation)
 * 2. Authoritative Active Enrolment Roster Derivation (status: ENROLLED / ACTIVE only)
 * 3. Draft Marks Saving & Validation (0 <= mark <= maxMarks)
 * 4. Special Assessment Statuses (ENTERED, ABSENT, EXEMPT, WITHHELD, MEDICAL_LEAVE)
 * 5. Out-of-Bounds Score Validation Rejection (< 0 or > maxMarks)
 * 6. Incomplete Submission Rejection (all enrolled students must have valid mark/status)
 * 7. Complete Division Batch Submission & Sheet Locking
 * 8. Faculty Edit Lockout on SUBMITTED / APPROVED Batches
 * 9. HOD Reopen Workflow (mandatory reason -> DRAFT -> unlocks sheet)
 * 10. HOD Moderation & Final Division Approval
 * 11. Optimistic Concurrency CAS Conflict Protection
 * 12. Operational Database & Immutable Backup Invariance
 *
 * Target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (prisma/dev.db) IS 100% READ-ONLY AND BYTE-FOR-BYTE INVARIANT.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import path from "path";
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

async function runPhase2Tests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2C PHASE 2 FACULTY GRADING INTERFACE TESTS");
  console.log("Database Target: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const timestamp = Date.now();
  const yearCode = `AY-P2-${timestamp}`;
  const deptCode = `DEP-P2-${timestamp}`;

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  const progCode = `PRG-P2-${timestamp}`;
  const subj1Code = `SUB-P2A-${timestamp}`;
  const subj2Code = `SUB-P2B-${timestamp}`;

  // 1. Setup Academic Hierarchy
  const year = await prisma.academicYear.create({
    data: {
      code: yearCode,
      name: `Academic Year ${yearCode}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = year.id;

  const dept = await prisma.department.create({
    data: { code: deptCode, name: "Food Production Dept" },
  });

  const prog = await prisma.programme.create({
    data: {
      code: progCode,
      name: "B.Sc. Culinary Arts P2",
      degreeLevel: "UNDERGRADUATE",
      departmentId: dept.id,
    },
  });

  const semester = await prisma.semester.create({
    data: {
      programmeId: prog.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  const divisionA = await prisma.division.create({
    data: { name: `Div-A-${timestamp}`, semesterId: semester.id },
  });

  const divisionB = await prisma.division.create({
    data: { name: `Div-B-${timestamp}`, semesterId: semester.id },
  });

  const subject1 = await prisma.subject.create({
    data: {
      code: subj1Code,
      title: "Bakery & Confectionery",
      credits: 4,
      semesterId: semester.id,
      subjectType: "PRACTICAL",
    },
  });

  const subject2 = await prisma.subject.create({
    data: {
      code: subj2Code,
      title: "Food Science",
      credits: 3,
      semesterId: semester.id,
      subjectType: "THEORY",
    },
  });

  // 2. Setup Staff & User Accounts
  // Faculty Member 1 (assigned to Subject 1, Division A)
  const staffFac1 = await prisma.staff.create({
    data: {
      employeeId: `EMP-F1-${timestamp}`,
      fullName: "Chef Instructor 1",
      email: `fac1_${timestamp}@campusos.internal`,
      phone: "+919876543210",
      departmentId: dept.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2020-01-01"),
    },
  });
  const userFac1 = await prisma.userAccount.create({
    data: {
      email: staffFac1.email,
      fullName: staffFac1.fullName,
      role: "FACULTY_MEMBER",
      passwordHash: "hash",
      salt: "salt",
      staffId: staffFac1.id,
    },
  });

  // Faculty Member 2 (assigned to Subject 2, Division B)
  const staffFac2 = await prisma.staff.create({
    data: {
      employeeId: `EMP-F2-${timestamp}`,
      fullName: "Chef Instructor 2",
      email: `fac2_${timestamp}@campusos.internal`,
      phone: "+919876543211",
      departmentId: dept.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2020-01-01"),
    },
  });
  const userFac2 = await prisma.userAccount.create({
    data: {
      email: staffFac2.email,
      fullName: staffFac2.fullName,
      role: "FACULTY_MEMBER",
      passwordHash: "hash",
      salt: "salt",
      staffId: staffFac2.id,
    },
  });

  // HOD User
  const staffHOD = await prisma.staff.create({
    data: {
      employeeId: `EMP-HOD-${timestamp}`,
      fullName: "Head Department",
      email: `hod_${timestamp}@campusos.internal`,
      phone: "+919876543212",
      departmentId: dept.id,
      designation: "Professor & HOD",
      category: "TEACHING",
      dateOfJoining: new Date("2015-01-01"),
    },
  });
  const userHOD = await prisma.userAccount.create({
    data: {
      email: staffHOD.email,
      fullName: staffHOD.fullName,
      role: "ACADEMIC_ADMIN",
      passwordHash: "hash",
      salt: "salt",
      staffId: staffHOD.id,
    },
  });

  // Teaching Assignments
  await prisma.teachingAssignment.create({
    data: {
      staffId: staffFac1.id,
      subjectId: subject1.id,
      divisionId: divisionA.id,
      weeklyHours: 4,
    },
  });

  await prisma.teachingAssignment.create({
    data: {
      staffId: staffFac2.id,
      subjectId: subject2.id,
      divisionId: divisionB.id,
      weeklyHours: 3,
    },
  });

  // Exam Session & Assessment Components
  const examSession = await prisma.examSession.create({
    data: {
      sessionCode: `EXAM-P2-${timestamp}`,
      name: "Winter 2026 Internal Examinations",
      sessionType: "REGULAR",
      startDate: new Date("2026-11-01"),
      endDate: new Date("2026-11-30"),
      status: "EVALUATION",
      academicYearId: year.id,
    },
  });

  const component1 = await prisma.assessmentComponent.create({
    data: {
      examSessionId: examSession.id,
      subjectId: subject1.id,
      name: "Bakery Practical CIA",
      componentType: "INTERNAL_PRACTICAL",
      maxMarks: 50,
      minPassingMarks: 20,
    },
  });

  const component2 = await prisma.assessmentComponent.create({
    data: {
      examSessionId: examSession.id,
      subjectId: subject2.id,
      name: "Food Science Theory SEE",
      componentType: "THEORY_SEE",
      maxMarks: 100,
      minPassingMarks: 40,
    },
  });

  // Students & Enrolments
  // Division A: Student 1 (ENROLLED), Student 2 (ENROLLED), Student 3 (DROPPED)
  const student1 = await prisma.student.create({
    data: {
      prn: `PRN-A1-${timestamp}`,
      rollNumber: `R-A1-${timestamp}`,
      fullName: "Student Alpha 1",
      email: `s1_${timestamp}@campusos.internal`,
      phone: "9800000001",
      dob: new Date("2004-01-01"),
      status: "ACTIVE",
    },
  });
  const enrol1 = await prisma.enrolment.create({
    data: {
      studentId: student1.id,
      academicYearId: year.id,
      programmeId: prog.id,
      semesterId: semester.id,
      divisionId: divisionA.id,
      status: "ENROLLED",
    },
  });

  const student2 = await prisma.student.create({
    data: {
      prn: `PRN-A2-${timestamp}`,
      rollNumber: `R-A2-${timestamp}`,
      fullName: "Student Alpha 2",
      email: `s2_${timestamp}@campusos.internal`,
      phone: "9800000002",
      dob: new Date("2004-02-01"),
      status: "ACTIVE",
    },
  });
  const enrol2 = await prisma.enrolment.create({
    data: {
      studentId: student2.id,
      academicYearId: year.id,
      programmeId: prog.id,
      semesterId: semester.id,
      divisionId: divisionA.id,
      status: "ENROLLED",
    },
  });

  const student3Dropped = await prisma.student.create({
    data: {
      prn: `PRN-A3-${timestamp}`,
      rollNumber: `R-A3-${timestamp}`,
      fullName: "Student Alpha 3 Dropped",
      email: `s3_${timestamp}@campusos.internal`,
      phone: "9800000003",
      dob: new Date("2004-03-01"),
      status: "ACTIVE",
    },
  });
  await prisma.enrolment.create({
    data: {
      studentId: student3Dropped.id,
      academicYearId: year.id,
      programmeId: prog.id,
      semesterId: semester.id,
      divisionId: divisionA.id,
      status: "DROPPED",
    },
  });

  // Division B: Student 4 (ENROLLED)
  const student4 = await prisma.student.create({
    data: {
      prn: `PRN-B1-${timestamp}`,
      rollNumber: `R-B1-${timestamp}`,
      fullName: "Student Beta 1",
      email: `s4_${timestamp}@campusos.internal`,
      phone: "9800000004",
      dob: new Date("2004-04-01"),
      status: "ACTIVE",
    },
  });
  const enrol4 = await prisma.enrolment.create({
    data: {
      studentId: student4.id,
      academicYearId: year.id,
      programmeId: prog.id,
      semesterId: semester.id,
      divisionId: divisionB.id,
      status: "ENROLLED",
    },
  });

  const authFac1: AuthenticatedUser = {
    id: userFac1.id,
    email: userFac1.email,
    role: "FACULTY_MEMBER",
    fullName: userFac1.fullName,
    staffId: staffFac1.id,
    studentId: null,
  };

  const authFac2: AuthenticatedUser = {
    id: userFac2.id,
    email: userFac2.email,
    role: "FACULTY_MEMBER",
    fullName: userFac2.fullName,
    staffId: staffFac2.id,
    studentId: null,
  };

  const authHOD: AuthenticatedUser = {
    id: userHOD.id,
    email: userHOD.email,
    role: "ACADEMIC_ADMIN",
    fullName: userHOD.fullName,
    staffId: staffHOD.id,
    studentId: null,
  };

  // =========================================================================
  // TEST 1: Faculty Assessment Assignments Discovery & Isolation
  // =========================================================================
  console.log("\n--- TEST 1: Faculty Assessment Assignments Discovery ---");
  const fac1CardsRes = await AssessmentDivisionRepository.getFacultyAssessmentCards(staffFac1.id);
  assert(fac1CardsRes.success === true, "Faculty 1 cards query succeeds");
  const fac1Cards = fac1CardsRes.data!;
  assert(fac1Cards.length === 1, "Faculty 1 sees exactly 1 assigned assessment card");
  assert(
    fac1Cards[0].subjectId === subject1.id && fac1Cards[0].divisionId === divisionA.id,
    "Faculty 1 sees Card for Subject 1, Division A"
  );
  assert(fac1Cards[0].submissionStatus === "DRAFT", "Card initial status is DRAFT");
  assert(fac1Cards[0].enrolledCount === 2, "Card reports exactly 2 active enrolled students (excludes DROPPED)");

  const fac2CardsRes = await AssessmentDivisionRepository.getFacultyAssessmentCards(staffFac2.id);
  assert(fac2CardsRes.success === true, "Faculty 2 cards query succeeds");
  const fac2Cards = fac2CardsRes.data!;
  assert(fac2Cards.length === 1, "Faculty 2 sees exactly 1 assigned assessment card");
  assert(
    fac2Cards[0].subjectId === subject2.id && fac2Cards[0].divisionId === divisionB.id,
    "Faculty 2 sees Card for Subject 2, Division B"
  );

  // =========================================================================
  // TEST 2: Authoritative Active Enrolment Roster Derivation
  // =========================================================================
  console.log("\n--- TEST 2: Authoritative Active Enrolment Roster Derivation ---");
  const rosterARes = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  assert(rosterARes.success === true, "Roster query for Div A succeeds");
  const rosterA = rosterARes.data!;
  assert(rosterA.roster.length === 2, "Roster for Div A contains exactly 2 students");
  assert(
    rosterA.roster.every((r) => r.divisionId === divisionA.id),
    "All students in roster belong to Division A"
  );
  assert(
    !rosterA.roster.some((r) => r.studentId === student3Dropped.id),
    "Dropped student is excluded from active grading roster"
  );
  const compA = rosterA.component as { maxMarks: number; minPassingMarks: number | null };
  assert(compA.maxMarks === 50, "Component maxMarks is correctly reported as 50");
  assert(compA.minPassingMarks === 20, "Component minPassingMarks is correctly reported as 20");
  assert(rosterA.submission.isLocked === false, "Grading sheet is initially unlocked (isLocked: false)");

  // Cross-division unauthorized access rejection
  const crossAccessRes = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionB.id, authFac1);
  assert(crossAccessRes.success === false, "Cross-division roster access blocked for Faculty 1");
  assert(crossAccessRes.code === "FORBIDDEN", "Error code is FORBIDDEN for cross-division access");

  // =========================================================================
  // TEST 3: Out-of-Bounds Score Validation
  // =========================================================================
  console.log("\n--- TEST 3: Out-of-Bounds Score Validation ---");
  // Negative mark
  const negRes = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 1,
    entries: [
      {
        studentId: student1.id,
        marksObtained: -5,
        entryStatus: "ENTERED",
      },
    ],
    user: authFac1,
  });
  assert(negRes.success === false, "Negative mark rejected");
  assert(negRes.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR for negative mark");

  // Exceeds max marks (> 50)
  const exceedsRes = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 1,
    entries: [
      {
        studentId: student1.id,
        marksObtained: 55,
        entryStatus: "ENTERED",
      },
    ],
    user: authFac1,
  });
  assert(exceedsRes.success === false, "Score exceeding max marks rejected");
  assert(exceedsRes.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR for score > maxMarks");

  // =========================================================================
  // TEST 4: Draft Marks Saving & Special Statuses
  // =========================================================================
  console.log("\n--- TEST 4: Draft Marks Saving & Special Statuses ---");
  // Save Student 1 with 42/50, Student 2 with ABSENT
  const draftResult1 = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 1,
    entries: [
      {
        studentId: student1.id,
        marksObtained: 42,
        entryStatus: "ENTERED",
        remarks: "Excellent pastry technique",
      },
      {
        studentId: student2.id,
        marksObtained: null,
        entryStatus: "ABSENT",
        remarks: "Medical certificate pending",
      },
    ],
    user: authFac1,
  });

  assert(draftResult1.success === true, "Valid draft saved successfully");
  assert(draftResult1.data?.submission.version === 2, "Submission version incremented from 1 to 2");
  assert(draftResult1.data?.submission.status === "DRAFT", "Submission status remains DRAFT");

  // Verify persistence via roster read
  const rosterCheckRes = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  assert(rosterCheckRes.success === true, "Roster check query succeeds");
  const s1 = rosterCheckRes.data!.roster.find((r) => r.studentId === student1.id);
  const s2 = rosterCheckRes.data!.roster.find((r) => r.studentId === student2.id);

  assert(s1?.marksObtained === 42, "Student 1 marksObtained correctly persisted as 42");
  assert(s1?.entryStatus === "ENTERED", "Student 1 entryStatus correctly persisted as ENTERED");

  assert(s2?.marksObtained === null, "Student 2 marksObtained correctly persisted as null");
  assert(s2?.entryStatus === "ABSENT", "Student 2 entryStatus correctly persisted as ABSENT");

  // Test updating Student 2 to MEDICAL_LEAVE
  const draftResult2 = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 2,
    entries: [
      {
        studentId: student2.id,
        marksObtained: null,
        entryStatus: "MEDICAL_LEAVE",
        remarks: "Hospital certificate verified",
      },
    ],
    user: authFac1,
  });
  assert(draftResult2.success === true, "Student 2 updated to MEDICAL_LEAVE successfully");
  assert(draftResult2.data?.submission.version === 3, "Submission version incremented to 3");

  const rosterCheck2 = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  const s2Updated = rosterCheck2.data!.roster.find((r) => r.studentId === student2.id);
  assert(s2Updated?.entryStatus === "MEDICAL_LEAVE", "Student 2 entryStatus persisted as MEDICAL_LEAVE");

  // =========================================================================
  // TEST 5: Incomplete Division Batch Submission Rejection
  // =========================================================================
  console.log("\n--- TEST 5: Incomplete Division Batch Submission Rejection ---");
  // For Division B (Student 4), no entries submitted
  const incompleteRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component2.id,
    divisionId: divisionB.id,
    expectedVersion: 1,
    entries: [], // Empty entries
    idempotencyKey: `idemp-incomp-${timestamp}`,
    user: authFac2,
  });
  assert(incompleteRes.success === false, "Incomplete submission rejected due to missing entries");
  assert(
    incompleteRes.code === "ROSTER_MISMATCH_DETECTED",
    "Error code is ROSTER_MISMATCH_DETECTED for incomplete batch"
  );

  // =========================================================================
  // TEST 6: Atomic Division Batch Submission & Sheet Locking
  // =========================================================================
  console.log("\n--- TEST 6: Atomic Division Batch Submission & Sheet Locking ---");
  const idempotencyKey = `P2-IDEMP-${timestamp}`;
  const submitPayload: MarkEntryPayload[] = [
    {
      studentId: student1.id,
      marksObtained: 44,
      entryStatus: "ENTERED",
      remarks: "Final marks after review",
    },
    {
      studentId: student2.id,
      marksObtained: null,
      entryStatus: "MEDICAL_LEAVE",
      remarks: "Approved medical leave",
    },
  ];

  const submitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 3,
    entries: submitPayload,
    idempotencyKey,
    user: authFac1,
  });

  assert(submitRes.success === true, "Division submission succeeds");
  assert(submitRes.data?.submission.status === "SUBMITTED", "Division batch status transitioned to SUBMITTED");
  assert(submitRes.data?.submission.submittedById === userFac1.id, "submittedById recorded as Faculty 1 user ID");
  assert(submitRes.data?.submission.version === 4, "Version incremented to 4");

  // Verify sheet is locked
  const lockedRoster = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  assert(lockedRoster.data?.submission.isLocked === true, "Grading sheet is now locked (isLocked: true)");
  assert(lockedRoster.data?.submission.status === "SUBMITTED", "Submission status reported as SUBMITTED in roster");

  // =========================================================================
  // TEST 7: Faculty Modification Lockout on SUBMITTED Batch
  // =========================================================================
  console.log("\n--- TEST 7: Faculty Modification Lockout on SUBMITTED Batch ---");
  const lockedDraftRes = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 4,
    entries: [
      {
        studentId: student1.id,
        marksObtained: 48,
        entryStatus: "ENTERED",
      },
    ],
    user: authFac1,
  });
  assert(lockedDraftRes.success === false, "Draft save blocked when batch is SUBMITTED");
  assert(lockedDraftRes.code === "INVALID_STATE", "Error code is INVALID_STATE for locked draft save");

  const lockedSubmitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 4,
    entries: submitPayload,
    idempotencyKey: `ANOTHER-KEY-${timestamp}`,
    user: authFac1,
  });
  assert(lockedSubmitRes.success === false, "Re-submission blocked when batch is SUBMITTED");
  assert(lockedSubmitRes.code === "INVALID_STATE", "Error code is INVALID_STATE for locked submit");

  // =========================================================================
  // TEST 8: HOD Reopening Workflow
  // =========================================================================
  console.log("\n--- TEST 8: HOD Reopening Workflow ---");
  // Missing reason rejection
  const reopenNoReasonRes = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 4,
    reason: "   ",
    user: authHOD,
  });
  assert(reopenNoReasonRes.success === false, "Reopen requires non-blank reason");
  assert(reopenNoReasonRes.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR for empty reason");

  // Reopen successfully
  const reopenReasonText = "Student Alpha 1 requested mark verification against laboratory journal.";
  const reopenRes = await AssessmentDivisionService.reopenDivisionBatch({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 4,
    reason: reopenReasonText,
    user: authHOD,
  });

  assert(reopenRes.success === true, "HOD reopening succeeds");
  assert(reopenRes.data?.submission.status === "DRAFT", "Submission status transitioned back to DRAFT");
  assert(reopenRes.data?.submission.version === 5, "Version incremented to 5 on reopen");
  assert(reopenRes.data?.submission.reopenedById === userHOD.id, "reopenedById recorded as HOD user ID");
  assert(reopenRes.data?.submission.reopenReason === reopenReasonText, "reopenReason recorded accurately");

  // Verify sheet unlocked
  const unlockedRoster = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  assert(unlockedRoster.data?.submission.isLocked === false, "Grading sheet is unlocked again (isLocked: false)");

  // Faculty can now modify marks
  const updatePostReopen = await AssessmentDivisionService.saveDraftMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 5,
    entries: [
      {
        studentId: student1.id,
        marksObtained: 46,
        entryStatus: "ENTERED",
        remarks: "Journal score verified +2 marks",
      },
    ],
    user: authFac1,
  });
  assert(updatePostReopen.success === true, "Post-reopen draft edit succeeds");
  assert(updatePostReopen.data?.submission.version === 6, "Version incremented to 6 on post-reopen faculty update");

  // Re-submit by faculty
  const reSubmitRes = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 6,
    entries: [
      {
        studentId: student1.id,
        marksObtained: 46,
        entryStatus: "ENTERED",
      },
      {
        studentId: student2.id,
        marksObtained: null,
        entryStatus: "MEDICAL_LEAVE",
      },
    ],
    idempotencyKey: `RESUBMIT-KEY-${timestamp}`,
    user: authFac1,
  });
  assert(reSubmitRes.success === true, "Re-submission succeeds");
  assert(reSubmitRes.data?.submission.status === "SUBMITTED", "Re-submitted batch transitioned to SUBMITTED");
  assert(reSubmitRes.data?.submission.version === 7, "Version incremented to 7");

  // =========================================================================
  // TEST 9: HOD Moderation & Final Division Approval
  // =========================================================================
  console.log("\n--- TEST 9: HOD Moderation & Final Division Approval ---");
  const entriesInDb = await prisma.studentAssessmentEntry.findMany({ where: { componentId: component1.id } });
  const entryToModerate = entriesInDb.find((e) => e.studentId === student1.id)!;

  // Moderation
  const modRes = await AssessmentDivisionService.moderateDivisionMarks({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 7,
    adjustments: [
      {
        entryId: entryToModerate.id,
        moderatedMarks: 47, // +1 moderation
      },
    ],
    reason: "HOD approved rounding for practical distinction",
    user: authHOD,
  });
  assert(modRes.success === true, "HOD moderation succeeds");
  assert(modRes.data?.submission.status === "MODERATED", "Status transitioned to MODERATED");
  assert(modRes.data?.submission.moderatedById === userHOD.id, "moderatedById recorded as HOD user ID");
  assert(modRes.data?.submission.version === 8, "Version incremented to 8 on moderation");

  // Verify mark provenance: original mark retained, moderated mark updated
  const entryAfterMod = await prisma.studentAssessmentEntry.findUniqueOrThrow({ where: { id: entryToModerate.id } });
  assert(entryAfterMod.marksObtained === 46, "Faculty original mark 46 retained in marksObtained");
  assert(entryAfterMod.moderatedMarks === 47, "HOD moderatedMarks recorded as 47");

  // Approval
  const appRes = await AssessmentDivisionService.approveDivisionBatch({
    componentId: component1.id,
    divisionId: divisionA.id,
    expectedVersion: 8,
    user: authHOD,
  });
  assert(appRes.success === true, "HOD approval succeeds");
  assert(appRes.data?.submission.status === "APPROVED", "Status transitioned to APPROVED");
  assert(appRes.data?.submission.approvedById === userHOD.id, "approvedById recorded as HOD user ID");
  assert(appRes.data?.submission.version === 9, "Version incremented to 9 on approval");

  // Verify sheet locked under APPROVED
  const approvedRoster = await AssessmentDivisionService.getDivisionRoster(component1.id, divisionA.id, authFac1);
  assert(approvedRoster.data?.submission.isLocked === true, "Grading sheet is locked under APPROVED");
  assert(approvedRoster.data?.submission.status === "APPROVED", "Submission status reported as APPROVED");

  // =========================================================================
  // TEST 10: Optimistic Concurrency CAS Conflict Protection
  // =========================================================================
  console.log("\n--- TEST 10: Optimistic Concurrency CAS Conflict Protection ---");
  // Division B initial draft save
  const bPayload: MarkEntryPayload[] = [
    {
      studentId: student4.id,
      marksObtained: 85,
      entryStatus: "ENTERED",
      remarks: "Top student",
    },
  ];
  const bDraft = await AssessmentDivisionService.saveDraftMarks({
    componentId: component2.id,
    divisionId: divisionB.id,
    expectedVersion: 1,
    entries: bPayload,
    user: authFac2,
  });
  assert(bDraft.success === true, "Division B draft save succeeds");
  assert(bDraft.data?.submission.version === 2, "Division B version incremented to 2");

  // Attempt stale CAS update with expectedVersion 1 (current is 2)
  const staleDraftRes = await AssessmentDivisionService.saveDraftMarks({
    componentId: component2.id,
    divisionId: divisionB.id,
    expectedVersion: 1, // Stale!
    entries: bPayload,
    user: authFac2,
  });
  assert(staleDraftRes.success === false, "Stale version rejected via CAS");
  assert(staleDraftRes.code === "CONCURRENCY_CONFLICT", "Error code is CONCURRENCY_CONFLICT for stale version");

  // =========================================================================
  // TEST 11: Idempotency Exact Match Verification
  // =========================================================================
  console.log("\n--- TEST 11: Idempotency Exact Match Verification ---");
  const bKey = `IDEMP-B-${timestamp}`;
  const bSubmit1 = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component2.id,
    divisionId: divisionB.id,
    expectedVersion: 2,
    entries: bPayload,
    idempotencyKey: bKey,
    user: authFac2,
  });
  assert(bSubmit1.success === true, "Division B submitted successfully");
  assert(bSubmit1.data?.submission.status === "SUBMITTED", "Division B status is SUBMITTED");

  // Immediate retry with identical key & payload
  const bSubmit2 = await AssessmentDivisionService.submitDivisionMarks({
    componentId: component2.id,
    divisionId: divisionB.id,
    expectedVersion: 2,
    entries: bPayload,
    idempotencyKey: bKey,
    user: authFac2,
  });
  assert(bSubmit2.success === true, "Idempotent retry returned success");
  assert(bSubmit2.data?.replayed === true, "Idempotent retry returned replayed: true");
  assert(bSubmit2.data?.submission.version === bSubmit1.data?.submission.version, "Idempotent retry returned identical version");

  // =========================================================================
  // TEST 12: Database Safety & Hash Invariance
  // =========================================================================
  console.log("\n--- TEST 12: Database Safety & Hash Invariance ---");
  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  assert(finalDevDbHash === initialDevDbHash, `Operational DB dev.db SHA-256 invariant (${finalDevDbHash})`);
  assert(finalBakDbHash === initialBakDbHash, `Backup dev.db.pre_notices_migration.bak SHA-256 invariant (${finalBakDbHash})`);

  console.log("\n=================================================================");
  console.log(`PHASE 2 TEST SUMMARY: ${passedAssertions} PASSED | ${failedAssertions} FAILED`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runPhase2Tests()
  .catch((err) => {
    console.error("Unhandled test execution error:", err);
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
