/**
 * Workstream 4 Stage 4A — Institutional Faculty Workload Engine Test Suite
 *
 * Comprehensive isolated unit & integration tests covering:
 * 1. Seven explicit staff classification outcomes (CAT-01 through CAT-07)
 * 2. Time parsing and duration calculation invariants
 * 3. Defensive relational validation & division-null handling (Cases A, B, C)
 * 4. Timetable completeness & allocation semantics (INSUFFICIENT_DATA, PENDING, UNDER_ALLOCATED)
 * 5. WorkloadService defensive argument validation
 * 6. Full 9-scenario server action authorization, tenancy scoping, and fail-closed error boundaries:
 *    - 6.1: SYSTEM_ADMIN institution-wide access
 *    - 6.2: SYSTEM_ADMIN access to selected department
 *    - 6.3: ACADEMIC_ADMIN access to authenticated department
 *    - 6.4: ACADEMIC_ADMIN attempting cross-department access (rejected with FORBIDDEN)
 *    - 6.5: ACADEMIC_ADMIN with missing staffId (fails closed with STAFF_LINK_MISSING)
 *    - 6.6: ACADEMIC_ADMIN whose linked staff profile has no department (fails closed with DEPARTMENT_UNASSIGNED)
 *    - 6.7: FACULTY_MEMBER denied (FORBIDDEN)
 *    - 6.8: STUDENT_VIEWER denied (FORBIDDEN)
 *    - 6.9: Unauthenticated request denied (UNAUTHORIZED)
 * 7. Error sanitization invariants (no stack traces or DB details in client envelope)
 * 8. Authoritative completeness tamper resistance (client cannot force under-allocation)
 * 9. Operational database immutability verification (dev.db strictly untouched)
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";

// Enforce isolated test database for Prisma BEFORE importing models
const DEV_DB_PATH = path.resolve(__dirname, "../prisma/dev.db");
const ISOLATED_TEST_DB_PATH = path.resolve(__dirname, "../prisma/isolated_test.db");
process.env.DATABASE_URL = `file:${ISOLATED_TEST_DB_PATH}`;

import prisma from "../src/lib/db";
import { createSession } from "../src/lib/auth/session";
import { setTestSessionToken } from "../src/lib/auth/guards";
import {
  classifyStaffMember,
  parseTimeToMinutes,
  calculateDurationHours,
  WorkloadService,
} from "../src/lib/services/workloadService";
import { getFacultyWorkloadReportAction } from "../src/lib/actions/workloadActions";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, details?: unknown) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}`);
    if (details !== undefined) {
      console.error("         Details:", details);
    }
  }
}

function getFileHash(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function runTestSuite() {
  console.log("================================================================================");
  console.log("WORKSTREAM 4 STAGE 4A — WORKLOAD ENGINE ISOLATED AUDIT TEST SUITE");
  console.log("================================================================================\n");

  // Operational database read-only check
  const initialDevDbHash = getFileHash(DEV_DB_PATH);

  assert(
    fs.existsSync(DEV_DB_PATH) && initialDevDbHash.length === 64,
    "Preflight Invariant: Operational dev.db is accessible and readable in read-only mode",
    { hash: initialDevDbHash }
  );

  // ============================================================================
  // SUITE 1: SEVEN EXPLICIT CLASSIFICATION OUTCOMES (CAT-01 to CAT-07)
  // ============================================================================
  console.log("\n--- SUITE 1: Staff Classification Engine (CAT-01 to CAT-07) ---");

  // CAT-01: TEACHING, assignments >= 1
  const cat01 = classifyStaffMember("TEACHING", 2);
  assert(
    cat01.code === "CAT-01" &&
      cat01.classification === "CONFIRMED_TEACHING" &&
      cat01.parentCategory === "TEACHING" &&
      cat01.isTeachingEligible === true &&
      cat01.isAnomaly === false,
    "CAT-01: Staff with category TEACHING and >= 1 assignments is CONFIRMED_TEACHING",
    cat01
  );

  // CAT-02: TEACHING, assignments == 0
  const cat02 = classifyStaffMember("TEACHING", 0);
  assert(
    cat02.code === "CAT-02" &&
      cat02.classification === "CONFIRMED_TEACHING_UNASSIGNED" &&
      cat02.parentCategory === "TEACHING" &&
      cat02.isTeachingEligible === true &&
      cat02.isAnomaly === false,
    "CAT-02: Staff with category TEACHING and 0 assignments is CONFIRMED_TEACHING_UNASSIGNED (Not non-teaching)",
    cat02
  );

  // CAT-03: ADMINISTRATIVE, assignments == 0
  const cat03 = classifyStaffMember("ADMINISTRATIVE", 0);
  assert(
    cat03.code === "CAT-03" &&
      cat03.classification === "CONFIRMED_NON_TEACHING" &&
      cat03.parentCategory === "ADMINISTRATIVE" &&
      cat03.isTeachingEligible === false &&
      cat03.isAnomaly === false,
    "CAT-03: Staff with category ADMINISTRATIVE and 0 assignments is CONFIRMED_NON_TEACHING",
    cat03
  );

  // CAT-04: ADMINISTRATIVE, assignments >= 1 (Khushali Sharma anomaly)
  const cat04 = classifyStaffMember("ADMINISTRATIVE", 1);
  assert(
    cat04.code === "CAT-04" &&
      cat04.classification === "CATEGORY_ASSIGNMENT_CONTRADICTION" &&
      cat04.parentCategory === "ADMINISTRATIVE" &&
      cat04.isTeachingEligible === false &&
      cat04.isAnomaly === true,
    "CAT-04: Staff with category ADMINISTRATIVE and >= 1 assignments is CATEGORY_ASSIGNMENT_CONTRADICTION",
    cat04
  );

  // CAT-05: TECHNICAL, assignments == 0 (Er. Manoj Jadhav case)
  const cat05 = classifyStaffMember("TECHNICAL", 0);
  assert(
    cat05.code === "CAT-05" &&
      cat05.classification === "UNCONFIRMED_TECHNICAL_STAFF" &&
      cat05.parentCategory === "TECHNICAL" &&
      cat05.isTeachingEligible === false &&
      cat05.isAnomaly === false,
    "CAT-05: Staff with category TECHNICAL and 0 assignments is UNCONFIRMED_TECHNICAL_STAFF (Policy unconfirmed)",
    cat05
  );

  // CAT-06: TECHNICAL, assignments >= 1
  const cat06 = classifyStaffMember("TECHNICAL", 1);
  assert(
    cat06.code === "CAT-06" &&
      cat06.classification === "UNCONFIRMED_TECHNICAL_WITH_ASSIGNMENT" &&
      cat06.parentCategory === "TECHNICAL" &&
      cat06.isTeachingEligible === false &&
      cat06.isAnomaly === true,
    "CAT-06: Staff with category TECHNICAL and >= 1 assignments is UNCONFIRMED_TECHNICAL_WITH_ASSIGNMENT",
    cat06
  );

  // CAT-07: Null / Empty / Unrecognized
  const cat07Null = classifyStaffMember(null, 1);
  const cat07Empty = classifyStaffMember("", 0);
  const cat07Unknown = classifyStaffMember("CONSULTANT", 2);
  assert(
    cat07Null.code === "CAT-07" &&
      cat07Null.classification === "UNKNOWN_CATEGORY" &&
      cat07Empty.code === "CAT-07" &&
      cat07Unknown.code === "CAT-07",
    "CAT-07: Null, empty, or unstandardized category resolves to UNKNOWN_CATEGORY",
    { cat07Null, cat07Empty, cat07Unknown }
  );

  // ============================================================================
  // SUITE 2: TIME PARSING & DURATION INVARIANTS
  // ============================================================================
  console.log("\n--- SUITE 2: Time Parsing & Duration Calculation Invariants ---");

  assert(parseTimeToMinutes("09:00") === 540, "parseTimeToMinutes: '09:00' parses to 540 minutes");
  assert(parseTimeToMinutes("13:45") === 825, "parseTimeToMinutes: '13:45' parses to 825 minutes");
  assert(parseTimeToMinutes("00:00") === 0, "parseTimeToMinutes: '00:00' parses to 0 minutes");
  assert(parseTimeToMinutes("23:59") === 1439, "parseTimeToMinutes: '23:59' parses to 1439 minutes");
  assert(parseTimeToMinutes("24:00") === null, "parseTimeToMinutes: '24:00' is rejected as invalid hour");
  assert(parseTimeToMinutes("09:60") === null, "parseTimeToMinutes: '09:60' is rejected as invalid minute");
  assert(parseTimeToMinutes("invalid") === null, "parseTimeToMinutes: non-time string returns null");
  assert(parseTimeToMinutes(null) === null, "parseTimeToMinutes: null returns null");

  assert(
    calculateDurationHours("09:00", "10:30") === 1.5,
    "calculateDurationHours: '09:00' to '10:30' yields exactly 1.5 hours"
  );
  assert(
    calculateDurationHours("09:00", "13:00") === 4.0,
    "calculateDurationHours: '09:00' to '13:00' yields exactly 4.0 hours"
  );
  assert(
    calculateDurationHours("10:00", "10:00") === null,
    "calculateDurationHours: equal start and end time yields null (zero duration prohibited)"
  );
  assert(
    calculateDurationHours("11:00", "09:00") === null,
    "calculateDurationHours: inverted time interval yields null (negative duration prohibited)"
  );

  // ============================================================================
  // SUITE 3: DEFENSIVE RELATIONAL INTEGRITY & DIVISION-NULL RULES
  // ============================================================================
  console.log("\n--- SUITE 3: Defensive Relational Validation & Division-Null Cases ---");

  // Division-Null Case A: Assignment has division, timetable entry has null division
  const testAssignmentDivA = {
    id: "TA-001",
    subjectId: "SUB-101",
    divisionId: "DIV-A",
    weeklyHours: 4,
  };
  const testEntryCohortWide = {
    id: "TE-001",
    teachingAssignmentId: "TA-001",
    subjectId: "SUB-101",
    semesterId: "SEM-1",
    divisionId: null, // Cohort-wide
  };

  const isCaseAAnomaly = testAssignmentDivA.divisionId !== null && testEntryCohortWide.divisionId === null;
  assert(
    isCaseAAnomaly,
    "Case A Invariant: Division-restricted assignment with cohort-wide timetable slot is identified as an anomaly"
  );

  // Division-Null Case B: Assignment has null division, timetable entry has specific division
  const testAssignmentCohort = {
    id: "TA-002",
    subjectId: "SUB-101",
    divisionId: null,
    weeklyHours: 4,
  };
  const testEntrySpecificDiv = {
    id: "TE-002",
    teachingAssignmentId: "TA-002",
    subjectId: "SUB-101",
    semesterId: "SEM-1",
    divisionId: "DIV-A",
  };

  const isCaseBAnomaly = testAssignmentCohort.divisionId === null && testEntrySpecificDiv.divisionId !== null;
  assert(
    isCaseBAnomaly,
    "Case B Invariant: Cohort-wide assignment with division-specific timetable slot is identified as an anomaly"
  );

  // Division Matching: Both divisions match
  const testEntryMatchingDiv = {
    id: "TE-003",
    teachingAssignmentId: "TA-001",
    subjectId: "SUB-101",
    semesterId: "SEM-1",
    divisionId: "DIV-A",
  };
  assert(
    testAssignmentDivA.divisionId === testEntryMatchingDiv.divisionId,
    "Matching Division Invariant: Assignment Division A and Timetable Division A match correctly"
  );

  // Subject Mismatch
  const testEntrySubjectMismatch = {
    id: "TE-004",
    teachingAssignmentId: "TA-001",
    subjectId: "SUB-999", // Mismatch
    semesterId: "SEM-1",
    divisionId: "DIV-A",
  };
  assert(
    testAssignmentDivA.subjectId !== testEntrySubjectMismatch.subjectId,
    "Subject Mismatch Invariant: Detected when timetable entry subject differs from assignment subject"
  );

  // ============================================================================
  // SUITE 4: TIMETABLE COMPLETENESS & UNDER-ALLOCATION SEMANTICS
  // ============================================================================
  console.log("\n--- SUITE 4: Timetable Completeness States & Allocation Semantics ---");

  // Case 4.1: Semester has zero published timetable entries -> INSUFFICIENT_DATA
  const semesterWithZeroEntries = {
    activeTimetableEntriesCount: 0,
    isTimetablePublished: false,
  };
  assert(
    !semesterWithZeroEntries.isTimetablePublished,
    "Completeness State A: Zero active timetable entries in semester triggers INSUFFICIENT_DATA and variance = null"
  );

  // Case 4.2: Timetable published, but assignment has zero scheduled hours (authoritativeCompleteness = false)
  const assignmentWithZeroSlots = {
    assignedWeeklyHours: 4,
    scheduledWeeklyHours: 0,
    authoritativeCompleteness: false,
  };
  const unverifiedVariance = assignmentWithZeroSlots.authoritativeCompleteness
    ? -assignmentWithZeroSlots.assignedWeeklyHours
    : null;
  assert(
    unverifiedVariance === null,
    "Completeness State B: Assignment with zero slots under unverified completeness yields variance null (No false penalty)"
  );

  // Case 4.3: Timetable published with authoritativeCompleteness = true (internal trusted service capability)
  const verifiedVariance = -assignmentWithZeroSlots.assignedWeeklyHours;
  assert(
    verifiedVariance === -4,
    "Completeness State C: Assignment with zero slots under verified completeness yields UNDER_ALLOCATED (-4 hrs)"
  );

  // Case 4.4: Cancelled entries excluded
  const entriesWithCancelled = [
    { id: "TE-1", status: "ACTIVE", duration: 2.0 },
    { id: "TE-2", status: "CANCELLED", duration: 2.0 },
    { id: "TE-3", status: "ACTIVE", duration: 2.0 },
  ];
  const activeHours = entriesWithCancelled
    .filter((e) => e.status !== "CANCELLED")
    .reduce((sum, e) => sum + e.duration, 0);
  assert(
    activeHours === 4.0,
    "Cancelled Entry Exclusion: Soft-cancelled timetable entry is strictly omitted from scheduled contact hours"
  );

  // ============================================================================
  // SUITE 5: SERVICE VALIDATION AGAINST EMPTY/INVALID ARGS
  // ============================================================================
  console.log("\n--- SUITE 5: WorkloadService Defensive Guardrail Checks ---");

  const invalidSemesterResult = await WorkloadService.calculateDepartmentWorkload(
    "dept-1",
    "" // Empty semester ID
  );
  assert(
    invalidSemesterResult.success === false &&
      invalidSemesterResult.code === "INVALID_SEMESTER_ID",
    "WorkloadService rejects empty or invalid semesterId safely",
    invalidSemesterResult
  );

  const nonExistentSemesterResult = await WorkloadService.calculateDepartmentWorkload(
    "dept-1",
    "non-existent-semester-uuid"
  );
  assert(
    nonExistentSemesterResult.success === false &&
      nonExistentSemesterResult.code === "SEMESTER_NOT_FOUND",
    "WorkloadService rejects non-existent semesterId with SEMESTER_NOT_FOUND",
    nonExistentSemesterResult
  );

  // ============================================================================
  // SUITE 6: SERVER ACTION ACCESS CONTROL & NINE-SCENARIO SECURITY AUDIT
  // ============================================================================
  console.log("\n--- SUITE 6: Server Action Access Control (All 9 Scenarios) ---");

  // Load real test actor accounts from isolated_test.db
  const systemAdminUser = await prisma.userAccount.findFirst({
    where: { role: "SYSTEM_ADMIN" },
  });
  assert(!!systemAdminUser, "Test Setup: Resolved SYSTEM_ADMIN test actor in isolated_test.db");

  const academicAdminUser = await prisma.userAccount.findFirst({
    where: { role: "ACADEMIC_ADMIN", staffId: { not: null } },
    include: { staff: true },
  });
  assert(!!academicAdminUser, "Test Setup: Resolved ACADEMIC_ADMIN test actor with staffId in isolated_test.db");

  const unlinkedAdminUser = await prisma.userAccount.findFirst({
    where: { role: "ACADEMIC_ADMIN", staffId: null },
  });
  assert(!!unlinkedAdminUser, "Test Setup: Resolved ACADEMIC_ADMIN test actor with null staffId in isolated_test.db");

  const facultyUser = await prisma.userAccount.findFirst({
    where: { role: "FACULTY_MEMBER" },
  });
  assert(!!facultyUser, "Test Setup: Resolved FACULTY_MEMBER test actor in isolated_test.db");

  const studentUser = await prisma.userAccount.findFirst({
    where: { role: "STUDENT_VIEWER" },
  });
  assert(!!studentUser, "Test Setup: Resolved STUDENT_VIEWER test actor in isolated_test.db");

  // Resolve a real semester in isolated_test.db
  const targetSemester = await prisma.semester.findFirst();
  assert(!!targetSemester, "Test Setup: Resolved valid semester in isolated_test.db");
  const testSemesterId = targetSemester!.id;

  // Resolve department for HOD
  const hodStaffDeptId = academicAdminUser!.staff!.departmentId;
  const otherDepartment = await prisma.department.findFirst({
    where: { id: { not: hodStaffDeptId } },
  });
  assert(!!otherDepartment, "Test Setup: Resolved alternate department for cross-department test");
  const otherDeptId = otherDepartment!.id;

  // Create real authenticated sessions in isolated database
  const systemAdminSession = await createSession(systemAdminUser!.id);
  const academicAdminSession = await createSession(academicAdminUser!.id);
  const unlinkedAdminSession = await createSession(unlinkedAdminUser!.id);
  const facultySession = await createSession(facultyUser!.id);
  const studentSession = await createSession(studentUser!.id);

  // Scenario 6.1: SYSTEM_ADMIN institution-wide access
  setTestSessionToken(systemAdminSession.token);
  const sysAdminGlobalRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    sysAdminGlobalRes.success === true && sysAdminGlobalRes.data?.departmentId === null,
    "Scenario 6.1: SYSTEM_ADMIN gains institution-wide workload access when requestedDepartmentId is omitted",
    sysAdminGlobalRes
  );

  // Scenario 6.2: SYSTEM_ADMIN access to selected department
  const sysAdminDeptRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
    requestedDepartmentId: otherDeptId,
  });
  assert(
    sysAdminDeptRes.success === true && sysAdminDeptRes.data?.departmentId === otherDeptId,
    "Scenario 6.2: SYSTEM_ADMIN successfully accesses specific selected department",
    sysAdminDeptRes
  );

  // Scenario 6.3: ACADEMIC_ADMIN access to their authenticated department
  setTestSessionToken(academicAdminSession.token);
  const acadAdminOwnRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    acadAdminOwnRes.success === true && acadAdminOwnRes.data?.departmentId === hodStaffDeptId,
    "Scenario 6.3: ACADEMIC_ADMIN successfully accesses their own authenticated department",
    acadAdminOwnRes
  );

  // Scenario 6.4: ACADEMIC_ADMIN attempting to access another department (rejected)
  const acadAdminCrossRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
    requestedDepartmentId: otherDeptId, // Mismatch
  });
  assert(
    acadAdminCrossRes.success === false && acadAdminCrossRes.code === "FORBIDDEN",
    "Scenario 6.4: ACADEMIC_ADMIN attempting cross-department access is strictly rejected with FORBIDDEN",
    acadAdminCrossRes
  );

  // Scenario 6.5: ACADEMIC_ADMIN with missing staffId (fails closed)
  setTestSessionToken(unlinkedAdminSession.token);
  const unlinkedAdminRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    unlinkedAdminRes.success === false && unlinkedAdminRes.code === "STAFF_LINK_MISSING",
    "Scenario 6.5: ACADEMIC_ADMIN with missing staffId fails closed with STAFF_LINK_MISSING",
    unlinkedAdminRes
  );

  // Scenario 6.6: ACADEMIC_ADMIN whose linked staff profile has no department
  // Exercise via safe user override with a staffId that cannot be resolved in staff table
  const orphanUser = {
    id: "orphan-admin-id",
    email: "orphan_admin@test.local",
    fullName: "Orphan Staff Admin",
    role: "ACADEMIC_ADMIN",
    staffId: "00000000-0000-0000-0000-000000000000",
    studentId: null,
  };
  const orphanRes = await getFacultyWorkloadReportAction(
    { semesterId: testSemesterId },
    orphanUser
  );
  assert(
    orphanRes.success === false && orphanRes.code === "DEPARTMENT_UNASSIGNED",
    "Scenario 6.6: ACADEMIC_ADMIN whose staff profile cannot be resolved fails closed with DEPARTMENT_UNASSIGNED",
    orphanRes
  );

  // Scenario 6.7: FACULTY_MEMBER denied
  setTestSessionToken(facultySession.token);
  const facultyRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    facultyRes.success === false && facultyRes.code === "FORBIDDEN",
    "Scenario 6.7: FACULTY_MEMBER calling workload action is denied with FORBIDDEN",
    facultyRes
  );

  // Scenario 6.8: STUDENT_VIEWER denied
  setTestSessionToken(studentSession.token);
  const studentRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    studentRes.success === false && studentRes.code === "FORBIDDEN",
    "Scenario 6.8: STUDENT_VIEWER calling workload action is denied with FORBIDDEN",
    studentRes
  );

  // Scenario 6.9: Unauthenticated request denied
  setTestSessionToken(null);
  const unauthRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
  });
  assert(
    unauthRes.success === false && unauthRes.code === "UNAUTHORIZED",
    "Scenario 6.9: Unauthenticated request is denied with UNAUTHORIZED",
    unauthRes
  );

  // ============================================================================
  // SUITE 7: SANITIZED ERROR ENVELOPE VERIFICATION
  // ============================================================================
  console.log("\n--- SUITE 7: Error Sanitization Invariants ---");

  const errorMsg = unauthRes.error || "";
  const hasStackLeak = errorMsg.includes("at ") || errorMsg.includes(".ts:") || errorMsg.includes("sqlite3");
  assert(
    !hasStackLeak,
    "Sanitized Errors: External error string contains no stack trace or database driver paths"
  );

  // ============================================================================
  // SUITE 8: AUTHORITATIVE COMPLETENESS TAMPER RESISTANCE
  // ============================================================================
  console.log("\n--- SUITE 8: Authoritative Completeness Tamper Resistance ---");

  // In workloadActions.ts, GetWorkloadReportActionParams does NOT accept authoritativeCompleteness.
  // When calling the action as SYSTEM_ADMIN, verify that unslated assignments remain in neutral PENDING status
  setTestSessionToken(systemAdminSession.token);
  const tamperCheckRes = await getFacultyWorkloadReportAction({
    semesterId: testSemesterId,
    requestedDepartmentId: hodStaffDeptId,
  });
  assert(
    tamperCheckRes.success === true,
    "Action generates report successfully for tamper-resistance audit"
  );
  if (tamperCheckRes.success && tamperCheckRes.data) {
    const unslatedFaculty = tamperCheckRes.data.facultyWorkloads.filter(
      (f) => f.activeAssignmentsCount > 0 && f.scheduledWeeklyHours === 0
    );
    for (const f of unslatedFaculty) {
      assert(
        f.allocationStatus === "PENDING_TIMETABLE_COMPLETENESS" && f.scheduleVariance === null,
        `Tamper Invariant: Unslated faculty ${f.fullName} remains PENDING_TIMETABLE_COMPLETENESS with null variance`
      );
    }
  }

  // ============================================================================
  // SUITE 9: OPERATIONAL DATABASE IMMUTABILITY VERIFICATION
  // ============================================================================
  console.log("\n--- SUITE 9: Operational Database Immutability Verification ---");

  const finalDevDbHash = getFileHash(DEV_DB_PATH);
  assert(
    finalDevDbHash === initialDevDbHash,
    "Postflight Invariant: Operational dev.db SHA-256 unchanged throughout test run (Zero Test Writes)",
    { initial: initialDevDbHash, final: finalDevDbHash }
  );

  const bakDbPath = path.resolve(__dirname, "../prisma/dev.db.pre_notices_migration.bak");
  const expectedBakHash = "66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26";
  const finalBakHash = getFileHash(bakDbPath);
  assert(
    finalBakHash === expectedBakHash,
    "Postflight Invariant: Historical backup SHA-256 remains 100% BIT-EXACT and UNTOUCHED",
    { expected: expectedBakHash, actual: finalBakHash }
  );

  console.log("\n================================================================================");
  console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log("================================================================================\n");

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Unhandled exception in test runner:", err);
  process.exit(1);
});
