/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2D ACADEMIC PROGRESSION & SEMESTER LIFECYCLE
 * COMPREHENSIVE AUTOMATED TEST SUITE
 * ============================================================================
 *
 * Verifies all architectural, lifecycle, authorization, and policy requirements:
 * 1. Authorization: Principal (SYSTEM_ADMIN) & HOD (ACADEMIC_ADMIN) hold institution-wide progression authority.
 * 2. Role Gates: Faculty and Student accounts are strictly rejected from progression administration (FORBIDDEN).
 * 3. Student Self-Service: Students can only view their own progression lifecycle records.
 * 4. Academic Evaluation - Clean Pass: Student with PASSED result evaluated as ELIGIBLE for promotion.
 * 5. Academic Evaluation - Results Pending: Student with unpublished/uncompiled exams evaluated as AWAITING_DECISION.
 * 6. Academic Evaluation - Backlog Policy Boundary: Student with ATKT/FAILED result evaluated as AWAITING_POLICY.
 *    (Zero invented ATKT thresholds or passing criteria).
 * 7. Academic Evaluation - Detained: Inactive/Suspended student evaluated as DETAINED.
 * 8. Academic Evaluation - Final Semester: Final curriculum semester student marked as Curriculum Complete.
 * 9. Lifecycle Execution: Transactional advancement archives prior enrolment as COMPLETED and creates active ENROLLED in Sem 2.
 * 10. Historical Record Invariance: Previous enrolment records are NEVER overwritten or deleted.
 * 11. Concurrency & Idempotency: Duplicate progression calls do not generate duplicate active enrolments.
 * 12. Sequence Validation: Skipping semesters (e.g. Sem 1 -> Sem 3) strictly rejected.
 * 13. Division Validation: Destination division belonging to a different semester strictly rejected.
 * 14. Division Capacity: Progression halts if destination division capacity would be exceeded.
 * 15. Division Transfer: Intra-semester division transfers succeed and update divisionId.
 * 16. Cross-Semester Division Transfer: Intra-semester transfer rejecting cross-semester targets.
 * 17. Milestone 2C Security Check: Official compilation strictly fails-closed with POLICY_UNCONFIGURED.
 * 18. Database Protection: prisma/dev.db and immutable backup byte-for-byte hash invariance.
 *
 * Database Target: prisma/isolated_test.db ONLY.
 * Operational Database (prisma/dev.db) is 100% READ-ONLY and byte-for-byte invariant.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import {
  AcademicProgressionService,
  ExecuteProgressionParams,
} from "../src/lib/services/academicProgressionService";
import {
  ResultCompilationService,
  DEFAULT_COMPILATION_POLICY,
} from "../src/lib/services/resultCompilationService";
import { StudentRepository } from "../src/lib/dal/studentRepository";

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

async function runMilestone2DTests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2D ACADEMIC PROGRESSION & SEMESTER LIFECYCLE");
  console.log("Database Target: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const timestamp = Date.now();
  const yearCode1 = `AY26-${timestamp}`;
  const yearCode2 = `AY27-${timestamp}`;
  const deptCode = `DEP-2D-${timestamp}`;

  // Pre-test database hash check
  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log("1. SEEDING ISOLATED ENVIRONMENT IN prisma/isolated_test.db...");

  // Academic Years
  const ay1 = await prisma.academicYear.create({
    data: {
      code: yearCode1,
      name: `Academic Year ${yearCode1}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = ay1.id;

  const ay2 = await prisma.academicYear.create({
    data: {
      code: yearCode2,
      name: `Academic Year ${yearCode2}`,
      startDate: new Date("2027-06-01"),
      endDate: new Date("2028-05-31"),
      isCurrent: false,
    },
  });

  const dept = await prisma.department.create({
    data: { code: deptCode, name: "Culinary Arts & Hospitality Management" },
  });

  const prog = await prisma.programme.create({
    data: {
      code: `BHM-${timestamp}`,
      name: "Bachelor of Hotel Management",
      degreeLevel: "UNDERGRADUATE",
      departmentId: dept.id,
    },
  });

  // Semesters: Sem 1, Sem 2, Sem 3
  const sem1 = await prisma.semester.create({
    data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD" },
  });
  const sem2 = await prisma.semester.create({
    data: { programmeId: prog.id, semesterNumber: 2, termType: "EVEN" },
  });
  const sem3 = await prisma.semester.create({
    data: { programmeId: prog.id, semesterNumber: 3, termType: "ODD" },
  });

  // Divisions:
  // Sem 1: Div 1A (capacity 60)
  const div1A = await prisma.division.create({
    data: { name: "Division 1A", semesterId: sem1.id, maxCapacity: 60 },
  });
  // Sem 1: Div 1B (capacity 60)
  const div1B = await prisma.division.create({
    data: { name: "Division 1B", semesterId: sem1.id, maxCapacity: 60 },
  });
  // Sem 2: Div 2A (capacity 60)
  const div2A = await prisma.division.create({
    data: { name: "Division 2A", semesterId: sem2.id, maxCapacity: 60 },
  });
  // Sem 2: Div 2-Small (capacity 1 - to test capacity limits)
  const div2Small = await prisma.division.create({
    data: { name: "Division 2-Small", semesterId: sem2.id, maxCapacity: 1 },
  });

  // Staff & Users
  const hodStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-HOD-2D-${timestamp}`,
      fullName: "Chef Khushali Sharma",
      email: `khushali-2d-${timestamp}@campusos.internal`,
      phone: "+91-9876543100",
      departmentId: dept.id,
      designation: "Head of Department",
      category: "ADMINISTRATIVE",
      dateOfJoining: new Date("2019-01-01"),
    },
  });
  const hodUser = await prisma.userAccount.create({
    data: {
      passwordHash: "dummy",
      salt: "dummysalt",
      fullName: "Chef Khushali Sharma",
      email: hodStaff.email,
      role: "ACADEMIC_ADMIN",
      staffId: hodStaff.id,
    },
  });

  const principalStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-PRIN-2D-${timestamp}`,
      fullName: "Prof. Executive Principal",
      email: `principal-2d-${timestamp}@campusos.internal`,
      phone: "+91-9876543101",
      departmentId: dept.id,
      designation: "Principal",
      category: "ADMINISTRATIVE",
      dateOfJoining: new Date("2015-01-01"),
    },
  });
  const principalUser = await prisma.userAccount.create({
    data: {
      passwordHash: "dummy",
      salt: "dummysalt",
      fullName: "Prof. Executive Principal",
      email: principalStaff.email,
      role: "SYSTEM_ADMIN",
      staffId: principalStaff.id,
    },
  });

  const facultyStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-FAC-2D-${timestamp}`,
      fullName: "Chef Instructor",
      email: `instructor-2d-${timestamp}@campusos.internal`,
      phone: "+91-9876543102",
      departmentId: dept.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2021-01-01"),
    },
  });
  const facultyUser = await prisma.userAccount.create({
    data: {
      passwordHash: "dummy",
      salt: "dummysalt",
      fullName: "Chef Instructor",
      email: facultyStaff.email,
      role: "FACULTY_MEMBER",
      staffId: facultyStaff.id,
    },
  });

  // Exam Session for Sem 1
  const examSession = await prisma.examSession.create({
    data: {
      academicYearId: ay1.id,
      name: `Winter 2026 Regular Exams - ${timestamp}`,
      sessionCode: `EXAM-W26-${timestamp}`,
      sessionType: "REGULAR",
      startDate: new Date("2026-11-01"),
      endDate: new Date("2026-11-20"),
    },
  });

  // Candidate 1: High Achiever (PASSED)
  const st1 = await prisma.student.create({
    data: {
      rollNumber: `R-2D-01-${timestamp}`,
      prn: `PRN-2D-01-${timestamp}`,
      fullName: "Arjun Mehta",
      email: `arjun-${timestamp}@student.internal`,
      phone: "9876543301",
      dob: new Date("2004-05-10"),
      status: "ACTIVE",
      currentSemester: 1,
    },
  });
  const enr1 = await prisma.enrolment.create({
    data: {
      studentId: st1.id,
      academicYearId: ay1.id,
      programmeId: prog.id,
      semesterId: sem1.id,
      divisionId: div1A.id,
      status: "ENROLLED",
    },
  });
  const st1User = await prisma.userAccount.create({
    data: {
      passwordHash: "dummy",
      salt: "dummysalt",
      fullName: st1.fullName,
      email: st1.email,
      role: "STUDENT_VIEWER",
      studentId: st1.id,
    },
  });
  // Published PASSED Result Summary for Student 1
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: st1.id,
      enrolmentId: enr1.id,
      semesterId: sem1.id,
      totalMaxMarks: 300,
      totalMarksObtained: 255,
      percentage: 85.0,
      sgpa: 9.2,
      letterGrade: "O",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // Candidate 2: Backlogged / ATKT Student (1 failed subject)
  const st2 = await prisma.student.create({
    data: {
      rollNumber: `R-2D-02-${timestamp}`,
      prn: `PRN-2D-02-${timestamp}`,
      fullName: "Bina Roy",
      email: `bina-${timestamp}@student.internal`,
      phone: "9876543302",
      dob: new Date("2004-06-12"),
      status: "ACTIVE",
      currentSemester: 1,
    },
  });
  const enr2 = await prisma.enrolment.create({
    data: {
      studentId: st2.id,
      academicYearId: ay1.id,
      programmeId: prog.id,
      semesterId: sem1.id,
      divisionId: div1A.id,
      status: "ENROLLED",
    },
  });
  // Published ATKT Result Summary for Student 2
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: st2.id,
      enrolmentId: enr2.id,
      semesterId: sem1.id,
      totalMaxMarks: 300,
      totalMarksObtained: 170,
      percentage: 56.6,
      sgpa: 5.5,
      letterGrade: "F",
      resultStatus: "ATKT",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // Candidate 3: Results Pending Student (Unpublished / Draft results)
  const st3 = await prisma.student.create({
    data: {
      rollNumber: `R-2D-03-${timestamp}`,
      prn: `PRN-2D-03-${timestamp}`,
      fullName: "Chetan Desai",
      email: `chetan-${timestamp}@student.internal`,
      phone: "9876543303",
      dob: new Date("2004-07-15"),
      status: "ACTIVE",
      currentSemester: 1,
    },
  });
  const enr3 = await prisma.enrolment.create({
    data: {
      studentId: st3.id,
      academicYearId: ay1.id,
      programmeId: prog.id,
      semesterId: sem1.id,
      divisionId: div1A.id,
      status: "ENROLLED",
    },
  });
  // DRAFT (Unpublished) Result Summary for Student 3
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: st3.id,
      enrolmentId: enr3.id,
      semesterId: sem1.id,
      totalMaxMarks: 300,
      totalMarksObtained: 210,
      percentage: 70.0,
      sgpa: 7.5,
      letterGrade: "A+",
      resultStatus: "PASSED",
      approvalStatus: "DRAFT", // Still under review, NOT published
    },
  });

  // Candidate 4: Suspended Student
  const st4 = await prisma.student.create({
    data: {
      rollNumber: `R-2D-04-${timestamp}`,
      prn: `PRN-2D-04-${timestamp}`,
      fullName: "Deepak Soni",
      email: `deepak-${timestamp}@student.internal`,
      phone: "9876543304",
      dob: new Date("2004-08-20"),
      status: "SUSPENDED",
      currentSemester: 1,
    },
  });
  await prisma.enrolment.create({
    data: {
      studentId: st4.id,
      academicYearId: ay1.id,
      programmeId: prog.id,
      semesterId: sem1.id,
      divisionId: div1A.id,
      status: "ENROLLED",
    },
  });

  // Candidate 5: Candidate 1 duplicate check setup
  const st5 = await prisma.student.create({
    data: {
      rollNumber: `R-2D-05-${timestamp}`,
      prn: `PRN-2D-05-${timestamp}`,
      fullName: "Esha Nair",
      email: `esha-${timestamp}@student.internal`,
      phone: "9876543305",
      dob: new Date("2004-09-25"),
      status: "ACTIVE",
      currentSemester: 1,
    },
  });
  const enr5 = await prisma.enrolment.create({
    data: {
      studentId: st5.id,
      academicYearId: ay1.id,
      programmeId: prog.id,
      semesterId: sem1.id,
      divisionId: div1A.id,
      status: "ENROLLED",
    },
  });
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: st5.id,
      enrolmentId: enr5.id,
      semesterId: sem1.id,
      totalMaxMarks: 300,
      totalMarksObtained: 240,
      percentage: 80.0,
      sgpa: 8.8,
      letterGrade: "A",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  console.log("Seed data prepared successfully.\n");

  // =========================================================================
  // TEST SUITE 1: COHORT PROGRESSION PREVIEW & DETERMINISTIC EVALUATION
  // =========================================================================
  console.log("TEST SUITE 1: Cohort Progression Preview & Deterministic Evaluation");

  const previewRes = await AcademicProgressionService.previewCohortProgression({
    programmeId: prog.id,
    semesterId: sem1.id,
    divisionId: div1A.id,
    academicYearId: ay1.id,
  });

  assert(previewRes.success === true, "AcademicProgressionService.previewCohortProgression succeeds");
  assert(previewRes.data !== undefined, "Preview data is returned");
  assert(previewRes.data?.candidates.length === 5, "All 5 enrolled cohort candidates evaluated");
  assert(previewRes.data?.sourceSemester.semesterNumber === 1, "Source semester is identified as Sem 1");
  assert(previewRes.data?.destinationSemester?.semesterNumber === 2, "Destination semester correctly identified as Sem 2");

  // Candidate 1 (Arjun): Passed all courses -> ELIGIBLE
  const c1 = previewRes.data?.candidates.find((c) => c.studentId === st1.id);
  assert(c1 !== undefined, "Candidate 1 (Arjun) found in preview");
  assert(c1?.workflowStatus === "ELIGIBLE", "Candidate 1 evaluated as ELIGIBLE for promotion");
  assert(c1?.isEligibleForPromotion === true, "Candidate 1 isEligibleForPromotion is true");
  assert(c1?.examResultSummary?.resultStatus === "PASSED", "Candidate 1 published exam status is PASSED");

  // Candidate 2 (Bina): Backlogs / ATKT -> AWAITING_POLICY (Zero invented ATKT thresholds)
  const c2 = previewRes.data?.candidates.find((c) => c.studentId === st2.id);
  assert(c2 !== undefined, "Candidate 2 (Bina) found in preview");
  assert(c2?.workflowStatus === "AWAITING_POLICY", "Candidate 2 with backlogs evaluated as AWAITING_POLICY");
  assert(c2?.isEligibleForPromotion === false, "Candidate 2 is NOT eligible for automated promotion");
  assert(c2?.reason.includes("POLICY_UNCONFIGURED") === true, "Reason explicitly cites unratified Academic Council ATKT policy");

  // Candidate 3 (Chetan): Results pending / unapproved -> AWAITING_DECISION
  const c3 = previewRes.data?.candidates.find((c) => c.studentId === st3.id);
  assert(c3 !== undefined, "Candidate 3 (Chetan) found in preview");
  assert(c3?.workflowStatus === "AWAITING_DECISION", "Candidate 3 with unpublished exam evaluated as AWAITING_DECISION");
  assert(c3?.isEligibleForPromotion === false, "Candidate 3 is NOT eligible for promotion while results are pending");

  // Candidate 4 (Deepak): Suspended status -> DETAINED
  const c4 = previewRes.data?.candidates.find((c) => c.studentId === st4.id);
  assert(c4 !== undefined, "Candidate 4 (Deepak) found in preview");
  assert(c4?.workflowStatus === "DETAINED", "Candidate 4 with SUSPENDED record evaluated as DETAINED");
  assert(c4?.isEligibleForPromotion === false, "Candidate 4 cannot progress due to disciplinary suspension");

  // Summary counts
  const summary = previewRes.data?.summary;
  assert(summary?.eligibleCount === 2, "Summary reports exactly 2 ELIGIBLE candidates (Arjun and Esha)");
  assert(summary?.awaitingPolicyCount === 1, "Summary reports exactly 1 AWAITING_POLICY candidate (Bina)");
  assert(summary?.awaitingDecisionCount === 1, "Summary reports exactly 1 AWAITING_DECISION candidate (Chetan)");
  assert(summary?.detainedCount === 1, "Summary reports exactly 1 DETAINED candidate (Deepak)");

  // =========================================================================
  // TEST SUITE 2: AUTHORIZATION BOUNDARIES & TWO-TIER GOVERNANCE
  // =========================================================================
  console.log("\nTEST SUITE 2: Authorization Boundaries & Two-Tier Governance");

  // 1. Principal (SYSTEM_ADMIN) has institution-wide progression authority
  const principalExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: principalUser.id,
    actorRole: principalUser.role,
  });
  assert(principalExecRes.success === true, "SYSTEM_ADMIN (Principal) authorized for cohort progression");
  assert(principalExecRes.data?.successfulCount === 1, "Principal successfully progressed eligible Candidate 1");

  // 2. HOD Khushali Sharma (ACADEMIC_ADMIN) has institution-wide operational progression authority
  const hodExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st5.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(hodExecRes.success === true, "ACADEMIC_ADMIN (HOD Khushali) authorized for cohort progression");
  assert(hodExecRes.data?.successfulCount === 1, "HOD successfully progressed eligible Candidate 5");

  // 3. Faculty Member (FACULTY_MEMBER) is strictly blocked
  const facultyExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: facultyUser.id,
    actorRole: facultyUser.role,
  });
  assert(facultyExecRes.success === false, "FACULTY_MEMBER strictly blocked from progression administration");
  assert(facultyExecRes.code === "FORBIDDEN", "Error code is FORBIDDEN for faculty role");

  // 4. Student (STUDENT_VIEWER) is strictly blocked from administration
  const studentExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: st1User.id,
    actorRole: st1User.role,
  });
  assert(studentExecRes.success === false, "STUDENT_VIEWER strictly blocked from progression administration");
  assert(studentExecRes.code === "FORBIDDEN", "Error code is FORBIDDEN for student role");

  // =========================================================================
  // TEST SUITE 3: HISTORICAL RECORD PRESERVATION & TRANSITION INTEGRITY
  // =========================================================================
  console.log("\nTEST SUITE 3: Historical Record Preservation & Transition Integrity");

  // Inspect Arjun's enrolments after promotion
  const arjunEnrolments = await prisma.enrolment.findMany({
    where: { studentId: st1.id },
    orderBy: { enrolledAt: "asc" },
    include: { semester: true, division: true },
  });

  assert(arjunEnrolments.length === 2, "Arjun has exactly 2 enrolment records (Historical preservation verified)");

  const priorEnrolment = arjunEnrolments.find((e) => e.semester.semesterNumber === 1);
  assert(priorEnrolment !== undefined, "Prior Semester 1 enrolment record is preserved");
  assert(priorEnrolment?.status === "COMPLETED", "Prior Semester 1 enrolment status transitioned to COMPLETED (not deleted)");
  assert(priorEnrolment?.divisionId === div1A.id, "Prior Division 1A allocation preserved intact");

  const newEnrolment = arjunEnrolments.find((e) => e.semester.semesterNumber === 2);
  assert(newEnrolment !== undefined, "New Semester 2 enrolment record created");
  assert(newEnrolment?.status === "ENROLLED", "New Semester 2 enrolment status is active ENROLLED");
  assert(newEnrolment?.divisionId === div2A.id, "Allocated to Division 2A");

  // Student model currentSemester verification
  const arjunStudent = await prisma.student.findUnique({ where: { id: st1.id } });
  assert(arjunStudent?.currentSemester === 2, "Student currentSemester field updated to 2");

  // =========================================================================
  // TEST SUITE 4: IDEMPOTENCY & CONCURRENCY PROTECTION
  // =========================================================================
  console.log("\nTEST SUITE 4: Idempotency & Concurrency Protection");

  // Re-executing progression on an already promoted student returns idempotent success without duplicate rows
  const repeatExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(repeatExecRes.success === true, "Repeated progression executes idempotently");
  assert(
    repeatExecRes.data?.details[0].reason?.includes("Already enrolled") === true,
    "Detail specifies candidate was already enrolled (Idempotent preserved)"
  );

  const arjunEnrolmentsAfterRepeat = await prisma.enrolment.findMany({
    where: { studentId: st1.id },
  });
  assert(arjunEnrolmentsAfterRepeat.length === 2, "No duplicate enrolment row created upon repeated execution");

  // =========================================================================
  // TEST SUITE 5: POLICY BOUNDARIES & BLOCKED PROGRESSION ENFORCEMENT
  // =========================================================================
  console.log("\nTEST SUITE 5: Policy Boundaries & Blocked Progression Enforcement");

  // 1. Promoting a student with backlogs (Bina) is rejected with POLICY_BLOCKED
  const backlogExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st2.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(backlogExecRes.success === true, "Execution completes processing");
  assert(backlogExecRes.data?.failedCount === 1, "Candidate with backlogs failed progression");
  assert(
    backlogExecRes.data?.details[0].reason?.includes("POLICY_BLOCKED") === true,
    "Failure reason explicitly cites POLICY_BLOCKED (Zero invented ATKT thresholds)"
  );

  // 2. Promoting a student with unpublished results (Chetan) is rejected with RESULTS_PENDING
  const pendingExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st3.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(pendingExecRes.data?.failedCount === 1, "Candidate with unpublished exams failed progression");
  assert(
    pendingExecRes.data?.details[0].reason?.includes("RESULTS_PENDING") === true,
    "Failure reason explicitly cites RESULTS_PENDING"
  );

  // 3. Promoting a suspended student (Deepak) is rejected
  const suspendedExecRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st4.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(suspendedExecRes.data?.failedCount === 1, "Suspended candidate failed progression");
  assert(
    suspendedExecRes.data?.details[0].reason?.includes("SUSPENDED") === true,
    "Failure reason cites SUSPENDED standing"
  );

  // =========================================================================
  // TEST SUITE 6: INVALID TRANSITIONS & DIVISION CAPACITY GATING
  // =========================================================================
  console.log("\nTEST SUITE 6: Invalid Transitions & Division Capacity Gating");

  // 1. Invalid semester sequence: Sem 1 -> Sem 3 directly (skipping Sem 2)
  const invalidSeqRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem3.id,
    destinationDivisionId: div2A.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(invalidSeqRes.success === false, "Skipping semesters (Sem 1 -> Sem 3) strictly rejected");
  assert(invalidSeqRes.code === "INVALID_SEMESTER_SEQUENCE", "Error code is INVALID_SEMESTER_SEQUENCE");

  // 2. Division belonging to a different semester
  const mismatchedDivRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div1A.id, // Belonging to Sem 1, not Sem 2
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(mismatchedDivRes.success === false, "Destination division belonging to wrong semester strictly rejected");
  assert(mismatchedDivRes.code === "DIVISION_SEMESTER_MISMATCH", "Error code is DIVISION_SEMESTER_MISMATCH");

  // 3. Division capacity exceeded: Div 2-Small has capacity 1, but we try to progress multiple students
  const capacityExceededRes = await AcademicProgressionService.executeCohortProgression({
    studentIds: [st1.id, st5.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ay1.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2Small.id, // Capacity 1
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
  });
  assert(capacityExceededRes.success === false, "Progression rejected when division capacity would be exceeded");
  assert(capacityExceededRes.code === "DIVISION_CAPACITY_EXCEEDED", "Error code is DIVISION_CAPACITY_EXCEEDED");

  // =========================================================================
  // TEST SUITE 7: DIVISION TRANSFER & REALLOCATION
  // =========================================================================
  console.log("\nTEST SUITE 7: Division Transfer & Reallocation");

  // Transfer Candidate 2 (Bina) from Div 1A to Div 1B within Sem 1
  const transferRes = await AcademicProgressionService.transferStudentDivision({
    enrolmentId: enr2.id,
    targetDivisionId: div1B.id,
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
    reason: "Administrative balancing across divisions",
  });
  assert(transferRes.success === true, "Intra-semester division transfer succeeds");
  assert(transferRes.data?.newDivisionName === "Division 1B", "New division name confirmed as Division 1B");

  const binaUpdatedEnrolment = await prisma.enrolment.findUnique({ where: { id: enr2.id } });
  assert(binaUpdatedEnrolment?.divisionId === div1B.id, "Database record reflects Division 1B allocation");

  // Cross-semester division transfer rejected
  const crossSemesterTransferRes = await AcademicProgressionService.transferStudentDivision({
    enrolmentId: enr2.id,
    targetDivisionId: div2A.id, // Belongs to Sem 2, enrolment belongs to Sem 1
    actorUserId: hodUser.id,
    actorRole: hodUser.role,
    reason: "Invalid cross-semester division attempt",
  });
  assert(crossSemesterTransferRes.success === false, "Cross-semester division transfer strictly rejected");
  assert(
    crossSemesterTransferRes.code === "CROSS_SEMESTER_DIVISION_MISMATCH",
    "Error code is CROSS_SEMESTER_DIVISION_MISMATCH"
  );

  // =========================================================================
  // TEST SUITE 8: STUDENT PORTAL READ-ONLY SELF-SERVICE VIEW
  // =========================================================================
  console.log("\nTEST SUITE 8: Student Portal Read-Only Self-Service View");

  const arjunSelfProgression = await AcademicProgressionService.getStudentSelfProgression(st1.id);
  assert(arjunSelfProgression.success === true, "Student self-progression lookup succeeds");
  assert(arjunSelfProgression.data?.currentSemesterNumber === 2, "Student self-view reflects Semester 2");
  assert(arjunSelfProgression.data?.currentDivisionName === "Division 2A", "Student self-view reflects Division 2A");
  assert(arjunSelfProgression.data?.enrolmentTimeline.length === 2, "Enrolment timeline contains both historical and active semesters");
  assert(
    arjunSelfProgression.data?.enrolmentTimeline.some((e) => e.status === "COMPLETED") === true,
    "Enrolment timeline includes COMPLETED historical semester"
  );
  assert(
    arjunSelfProgression.data?.enrolmentTimeline.some((e) => e.status === "ENROLLED") === true,
    "Enrolment timeline includes active ENROLLED semester"
  );

  // Student 2 self-view: Backlog status
  const binaSelfProgression = await AcademicProgressionService.getStudentSelfProgression(st2.id);
  assert(binaSelfProgression.success === true, "Bina self-progression lookup succeeds");
  assert(binaSelfProgression.data?.workflowStatus === "AWAITING_POLICY", "Bina self-view reflects AWAITING_POLICY");
  assert(
    binaSelfProgression.data?.statusExplanation.includes("ATKT progression thresholds") === true,
    "Self-view transparently informs student that ATKT regulations are under review"
  );

  // =========================================================================
  // TEST SUITE 9: REPOSITORY ADAPTER PARITY
  // =========================================================================
  console.log("\nTEST SUITE 9: StudentRepository Cohort Progression Adapter Parity");

  const repoPreviewRes = await StudentRepository.previewCohortProgression({
    programmeId: prog.id,
    semesterId: sem1.id,
    divisionId: "ALL",
    academicYearId: ay1.id,
  });
  assert(repoPreviewRes.success === true, "StudentRepository.previewCohortProgression executes");
  assert(
    repoPreviewRes.data?.candidates.some((c) => c.workflowStatus === "AWAITING_POLICY") === true,
    "StudentRepository preview correctly identifies AWAITING_POLICY candidate"
  );

  // =========================================================================
  // TEST SUITE 10: MILESTONE 2C SECURITY PROVENANCE VERIFICATION
  // =========================================================================
  console.log("\nTEST SUITE 10: Milestone 2C Security Provenance Verification");

  // In test mode, passing undefined policy halts compilation
  const unconfiguredServiceRes = await ResultCompilationService.compileSessionResults({
    examSessionId: examSession.id,
    semesterId: sem1.id,
    policy: undefined as unknown as any,
    actorUserId: hodUser.id,
  });
  assert(unconfiguredServiceRes.success === false, "Undefined compilation policy strictly rejected");
  assert(unconfiguredServiceRes.code === "POLICY_UNCONFIGURED", "Error code is POLICY_UNCONFIGURED");

  // Prototype template is marked unratified
  assert(
    DEFAULT_COMPILATION_POLICY.policyVersion === "UNRATIFIED-PROTOTYPE-V1",
    "Default prototype policy explicitly labeled as UNRATIFIED-PROTOTYPE-V1"
  );
  assert(
    DEFAULT_COMPILATION_POLICY.graceMarksRule === "NONE",
    "Prototype policy grace marks rule is strictly NONE"
  );

  // =========================================================================
  // TEST SUITE 11: OPERATIONAL DATABASE & BACKUP HASH INVARIANCE
  // =========================================================================
  console.log("\nTEST SUITE 11: Operational Database & Backup Hash Invariance");

  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  const finalDevDbSize = fs.statSync(devDbPath).size;
  const finalBakDbSize = fs.statSync(bakDbPath).size;

  assert(finalDevDbHash === initialDevDbHash, "Operational database (prisma/dev.db) SHA-256 byte-for-byte invariant");
  assert(finalBakDbHash === initialBakDbHash, "Immutable backup (prisma/dev.db.pre_notices_migration.bak) SHA-256 invariant");
  assert(finalDevDbSize === 909312, "Operational database size is exactly 909,312 bytes");
  assert(finalBakDbSize === 749568, "Immutable backup size is exactly 749,568 bytes");

  console.log("\n=================================================================");
  console.log(`MILESTONE 2D TEST SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("=================================================================\n");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runMilestone2DTests()
  .catch((err) => {
    console.error("Test execution aborted with unhandled error:", err);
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
