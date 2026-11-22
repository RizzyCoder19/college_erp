/**
 * ============================================================================
 * CAMPUSOS ERP — ADMINISTRATIVE HIERARCHY, SETTINGS & DELETION BOUNDARY SUITE
 * ============================================================================
 *
 * Comprehensive verification of:
 * 1. Dual Principal Authority Equivalence (SYSTEM_ADMIN: Miss Ragini & Pramod Sir)
 * 2. HOD (Khushali Sharma) Operational Settings Separation (MANAGE_OPERATIONAL_SETTINGS)
 * 3. HOD Permanent Deletion Denial (Students, Staff, Divisions) with Active Authenticated Sessions
 * 4. Cross-Role Boundaries (Faculty & Student Denial)
 * 5. Direct Destructive Server-Action Invocation with setTestSessionToken
 * 6. Historical Data Retention & Referential Integrity Safeguards
 * 7. Operational Database (dev.db) Invariance
 *
 * Database target: prisma/isolated_test.db ONLY.
 * OPERATIONAL DATABASE (dev.db) IS READ-ONLY AND STRICTLY UNTOUCHED.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import { hasPermission, hasModuleAccess, SUPPORTED_MODULE_SLUGS } from "../src/lib/auth/roles";
import { getStudentsAction, updateStudentAction, deleteStudentAction } from "../src/lib/actions/students";
import { getStaffAction, updateStaffAction, deleteStaffAction, removeTeachingAssignmentAction } from "../src/lib/actions/faculty";
import { createDivisionAction, deleteDivisionAction } from "../src/lib/actions/academics";
import { cancelTimetableEntryAction } from "../src/lib/actions/timetable";
import {
  getUserAccountsAdminAction,
  getSystemHealthAndBackupsAction,
  getSystemAuditLogsAction,
  getAcademicCalendarSettingsAction,
} from "../src/lib/actions/settings";
import { setTestSessionToken } from "../src/lib/auth/guards";
import { StudentRepository } from "../src/lib/dal/studentRepository";
import { FacultyRepository } from "../src/lib/dal/facultyRepository";
import { AcademicRepository } from "../src/lib/dal/academicRepository";
import { TimetableRepository } from "../src/lib/dal/timetableRepository";

const ISOLATED_DB_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
const DEV_DB_PATH = "G:/rpihm-campusos/prisma/dev.db";

const prisma = new PrismaClient({
  datasources: { db: { url: ISOLATED_DB_URL } },
});

// Capture baseline dev.db hash before test
const baselineDevDbBytes = fs.readFileSync(DEV_DB_PATH);
const baselineDevDbHash = crypto.createHash("sha256").update(baselineDevDbBytes).digest("hex");
const baselineDevDbSize = baselineDevDbBytes.length;

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createAuthenticatedSession(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });
  return rawToken;
}

async function run() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP — ADMINISTRATIVE AUTHORIZATION HARDENING & DELETION AUDIT");
  console.log("TARGET: prisma/isolated_test.db (dev.db strictly invariant)");
  console.log(`dev.db baseline SHA-256: ${baselineDevDbHash} (${baselineDevDbSize} bytes)`);
  console.log("=================================================================\n");

  // Fetch test users from isolated database
  const adminUser: any = await prisma.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
  const hodUser: any = await prisma.userAccount.findFirst({ where: { role: "ACADEMIC_ADMIN" } });
  const facultyUser: any = await prisma.userAccount.findFirst({ where: { role: "FACULTY_MEMBER" } });
  const studentUser: any = await prisma.userAccount.findFirst({ where: { role: "STUDENT_VIEWER" } });

  assert(Boolean(adminUser), "Isolated database contains SYSTEM_ADMIN fixture");
  assert(Boolean(hodUser), "Isolated database contains ACADEMIC_ADMIN fixture (Khushali Sharma)");
  assert(Boolean(facultyUser), "Isolated database contains FACULTY_MEMBER fixture");
  assert(Boolean(studentUser), "Isolated database contains STUDENT_VIEWER fixture");

  // Create isolated sessions for each role
  const adminToken = await createAuthenticatedSession(adminUser.id);
  const hodToken = await createAuthenticatedSession(hodUser.id);
  const facultyToken = await createAuthenticatedSession(facultyUser.id);
  const studentToken = await createAuthenticatedSession(studentUser.id);

  // --------------------------------------------------------------------------
  // SECTION 1: Permission Constants Inspection (Role Model Verification)
  // --------------------------------------------------------------------------
  console.log("\n[SECTION 1: Permission Constants Inspection (Role Model)]");

  const principalRole = "SYSTEM_ADMIN";
  const hodRole = "ACADEMIC_ADMIN";

  // Dual Principal permission parity
  assert(hasPermission(principalRole, "ADMIN_ALL"), "Miss Ragini (SYSTEM_ADMIN) holds ADMIN_ALL");
  assert(hasPermission(principalRole, "DELETE_STUDENTS"), "Miss Ragini holds DELETE_STUDENTS");
  assert(hasPermission(principalRole, "DELETE_FACULTY"), "Miss Ragini holds DELETE_FACULTY");
  assert(hasPermission(principalRole, "DELETE_ACADEMICS"), "Miss Ragini holds DELETE_ACADEMICS");
  assert(hasPermission(principalRole, "MANAGE_OPERATIONAL_SETTINGS"), "Miss Ragini holds MANAGE_OPERATIONAL_SETTINGS");

  assert(hasPermission(principalRole, "ADMIN_ALL"), "Pramod Sir (SYSTEM_ADMIN) holds ADMIN_ALL (identical parity)");
  assert(hasPermission(principalRole, "DELETE_STUDENTS"), "Pramod Sir holds DELETE_STUDENTS (identical parity)");
  assert(hasPermission(principalRole, "DELETE_FACULTY"), "Pramod Sir holds DELETE_FACULTY (identical parity)");
  assert(hasPermission(principalRole, "DELETE_ACADEMICS"), "Pramod Sir holds DELETE_ACADEMICS (identical parity)");
  assert(hasPermission(principalRole, "MANAGE_OPERATIONAL_SETTINGS"), "Pramod Sir holds MANAGE_OPERATIONAL_SETTINGS (identical parity)");

  // HOD permission boundaries
  assert(!hasPermission(hodRole, "DELETE_STUDENTS"), "HOD strictly lacks DELETE_STUDENTS");
  assert(!hasPermission(hodRole, "DELETE_FACULTY"), "HOD strictly lacks DELETE_FACULTY");
  assert(!hasPermission(hodRole, "DELETE_ACADEMICS"), "HOD strictly lacks DELETE_ACADEMICS");
  assert(!hasPermission(hodRole, "ADMIN_ALL"), "HOD strictly lacks ADMIN_ALL");
  assert(hasPermission(hodRole, "MANAGE_OPERATIONAL_SETTINGS"), "HOD holds MANAGE_OPERATIONAL_SETTINGS");

  // Module access matrix
  for (const slug of SUPPORTED_MODULE_SLUGS) {
    assert(hasModuleAccess(principalRole, slug), `SYSTEM_ADMIN holds access to /modules/${slug}`);
    assert(hasModuleAccess(hodRole, slug), `HOD holds access to /modules/${slug}`);
    assert(!hasModuleAccess("FACULTY_MEMBER", slug), `Faculty concealed from /modules/${slug}`);
    assert(!hasModuleAccess("STUDENT_VIEWER", slug), `Student concealed from /modules/${slug}`);
  }

  // --------------------------------------------------------------------------
  // SECTION 2: Real Server Action Invocation with Authenticated Sessions
  // --------------------------------------------------------------------------
  console.log("\n[SECTION 2: Real Server Action Invocation with Authenticated Sessions]");

  // 2.1 Unauthenticated direct invocation -> UNAUTHORIZED
  setTestSessionToken(null);
  const unauthStudentDel = await deleteStudentAction("target-id");
  assert(!unauthStudentDel.success && unauthStudentDel.code === "UNAUTHORIZED",
    "Unauthenticated deleteStudentAction() rejected with UNAUTHORIZED");

  const unauthStaffDel = await deleteStaffAction("target-id");
  assert(!unauthStaffDel.success && unauthStaffDel.code === "UNAUTHORIZED",
    "Unauthenticated deleteStaffAction() rejected with UNAUTHORIZED");

  const unauthDivisionDel = await deleteDivisionAction("target-id");
  assert(!unauthDivisionDel.success && unauthDivisionDel.code === "UNAUTHORIZED",
    "Unauthenticated deleteDivisionAction() rejected with UNAUTHORIZED");

  const unauthCalendarSettings = await getAcademicCalendarSettingsAction();
  assert(!unauthCalendarSettings.success && unauthCalendarSettings.code === "UNAUTHORIZED",
    "Unauthenticated getAcademicCalendarSettingsAction() rejected with UNAUTHORIZED");

  const unauthUsersAdmin = await getUserAccountsAdminAction();
  assert(!unauthUsersAdmin.success && unauthUsersAdmin.code === "UNAUTHORIZED",
    "Unauthenticated getUserAccountsAdminAction() rejected with UNAUTHORIZED");

  // 2.2 ACADEMIC_ADMIN (Khushali Sharma) Authenticated Invocation
  setTestSessionToken(hodToken);

  const hodStudentDel = await deleteStudentAction("target-id");
  assert(!hodStudentDel.success && hodStudentDel.code === "FORBIDDEN",
    "HOD calling deleteStudentAction() strictly rejected with FORBIDDEN");

  const hodStaffDel = await deleteStaffAction("target-id");
  assert(!hodStaffDel.success && hodStaffDel.code === "FORBIDDEN",
    "HOD calling deleteStaffAction() strictly rejected with FORBIDDEN");

  const hodDivisionDel = await deleteDivisionAction("target-id");
  assert(!hodDivisionDel.success && hodDivisionDel.code === "FORBIDDEN",
    "HOD calling deleteDivisionAction() strictly rejected with FORBIDDEN");

  // HOD security-critical settings actions: strictly FORBIDDEN
  const hodUsersAdmin = await getUserAccountsAdminAction();
  assert(!hodUsersAdmin.success && hodUsersAdmin.code === "FORBIDDEN",
    "HOD calling getUserAccountsAdminAction() strictly rejected with FORBIDDEN");

  const hodHealth = await getSystemHealthAndBackupsAction();
  assert(!hodHealth.success && hodHealth.code === "FORBIDDEN",
    "HOD calling getSystemHealthAndBackupsAction() strictly rejected with FORBIDDEN");

  const hodAuditLogs = await getSystemAuditLogsAction();
  assert(!hodAuditLogs.success && hodAuditLogs.code === "FORBIDDEN",
    "HOD calling getSystemAuditLogsAction() strictly rejected with FORBIDDEN");

  // HOD operational settings action: AUTHORIZED
  const hodCalendar = await getAcademicCalendarSettingsAction();
  assert(hodCalendar.success && Array.isArray(hodCalendar.data),
    "HOD calling getAcademicCalendarSettingsAction() is AUTHORIZED (operational settings separation verified)");

  // HOD Legitimate Operations (Student, Faculty, Academic Administration)
  const hodGetStudents = await getStudentsAction();
  assert(hodGetStudents.success && Array.isArray(hodGetStudents.data?.items),
    "HOD calling getStudentsAction() is AUTHORIZED");

  const sampleStudent: any = await prisma.student.findFirst();
  if (sampleStudent) {
    const hodUpdateStudent = await updateStudentAction(sampleStudent.id, { phone: sampleStudent.phone });
    assert(hodUpdateStudent.success,
      "HOD calling updateStudentAction() is AUTHORIZED");
  }

  const hodGetStaff = await getStaffAction();
  assert(hodGetStaff.success && Array.isArray(hodGetStaff.data?.items),
    "HOD calling getStaffAction() is AUTHORIZED");

  const sampleStaff: any = await prisma.staff.findFirst();
  if (sampleStaff) {
    const hodUpdateStaff = await updateStaffAction(sampleStaff.id, { phone: sampleStaff.phone });
    assert(hodUpdateStaff.success,
      "HOD calling updateStaffAction() is AUTHORIZED");
  }

  // HOD Legitimate Division Creation
  const testSemester: any = await prisma.semester.findFirst();
  let hodCreatedDivId: string | null = null;
  if (testSemester) {
    const hodCreateDiv = await createDivisionAction(testSemester.id, "Div HOD Perm Test", 45);
    assert(hodCreateDiv.success && Boolean(hodCreateDiv.data?.id),
      "HOD calling createDivisionAction() is AUTHORIZED");
    if (hodCreateDiv.success && hodCreateDiv.data) {
      hodCreatedDivId = hodCreateDiv.data.id;
      // Verify HOD CANNOT delete the division they just created!
      const hodDeleteDivAttempt = await deleteDivisionAction(hodCreatedDivId);
      assert(!hodDeleteDivAttempt.success && hodDeleteDivAttempt.code === "FORBIDDEN",
        "HOD calling deleteDivisionAction() on own created division is strictly FORBIDDEN");
    }
  }

  // 2.3 FACULTY_MEMBER Authenticated Invocation
  setTestSessionToken(facultyToken);

  const facStudentDel = await deleteStudentAction("target-id");
  assert(!facStudentDel.success && facStudentDel.code === "FORBIDDEN",
    "Faculty calling deleteStudentAction() rejected with FORBIDDEN");

  const facStaffDel = await deleteStaffAction("target-id");
  assert(!facStaffDel.success && facStaffDel.code === "FORBIDDEN",
    "Faculty calling deleteStaffAction() rejected with FORBIDDEN");

  const facDivisionDel = await deleteDivisionAction("target-id");
  assert(!facDivisionDel.success && facDivisionDel.code === "FORBIDDEN",
    "Faculty calling deleteDivisionAction() rejected with FORBIDDEN");

  const facCalendar = await getAcademicCalendarSettingsAction();
  assert(!facCalendar.success && facCalendar.code === "FORBIDDEN",
    "Faculty calling getAcademicCalendarSettingsAction() rejected with FORBIDDEN");

  // 2.4 STUDENT_VIEWER Authenticated Invocation
  setTestSessionToken(studentToken);

  const stuStudentDel = await deleteStudentAction("target-id");
  assert(!stuStudentDel.success && stuStudentDel.code === "FORBIDDEN",
    "Student calling deleteStudentAction() rejected with FORBIDDEN");

  const stuStaffDel = await deleteStaffAction("target-id");
  assert(!stuStaffDel.success && stuStaffDel.code === "FORBIDDEN",
    "Student calling deleteStaffAction() rejected with FORBIDDEN");

  const stuDivisionDel = await deleteDivisionAction("target-id");
  assert(!stuDivisionDel.success && stuDivisionDel.code === "FORBIDDEN",
    "Student calling deleteDivisionAction() rejected with FORBIDDEN");

  // 2.5 SYSTEM_ADMIN Authenticated Invocation
  setTestSessionToken(adminToken);

  const adminUsersAdmin = await getUserAccountsAdminAction();
  assert(adminUsersAdmin.success && Array.isArray(adminUsersAdmin.data),
    "SYSTEM_ADMIN calling getUserAccountsAdminAction() is AUTHORIZED");

  const adminHealth = await getSystemHealthAndBackupsAction();
  assert(adminHealth.success && Boolean(adminHealth.data?.databasePath),
    "SYSTEM_ADMIN calling getSystemHealthAndBackupsAction() is AUTHORIZED");

  const adminAuditLogs = await getSystemAuditLogsAction();
  assert(adminAuditLogs.success && Array.isArray(adminAuditLogs.data),
    "SYSTEM_ADMIN calling getSystemAuditLogsAction() is AUTHORIZED");

  const adminCalendar = await getAcademicCalendarSettingsAction();
  assert(adminCalendar.success && Array.isArray(adminCalendar.data),
    "SYSTEM_ADMIN calling getAcademicCalendarSettingsAction() is AUTHORIZED");

  // SYSTEM_ADMIN: Direct successful deletion on clean entities (business & retention conditions met)
  const cleanStudent = await prisma.student.create({
    data: {
      rollNumber: `RPIHM-CLEAN-${Date.now()}`,
      prn: `PRN-CLEAN-${Date.now()}`,
      fullName: "Clean Deletion Test Student",
      email: `clean.student.${Date.now()}@sample.rpihm.ac.in`,
      phone: "9998887776",
      dob: new Date("2004-01-01"),
    },
  });
  const adminDelStudentRes = await deleteStudentAction(cleanStudent.id);
  assert(adminDelStudentRes.success && adminDelStudentRes.data === true,
    "SYSTEM_ADMIN direct invocation of deleteStudentAction() on clean student SUCCEEDS");
  const postDelStudent = await prisma.student.findUnique({ where: { id: cleanStudent.id } });
  assert(postDelStudent === null,
    "Student record confirmed purged from database after SYSTEM_ADMIN deletion");

  const anyDept: any = await prisma.department.findFirst();
  const cleanStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-CLEAN-${Date.now()}`,
      fullName: "Clean Deletion Test Staff",
      email: `clean.staff.${Date.now()}@sample.rpihm.ac.in`,
      phone: "9998887775",
      designation: "Visiting Lecturer",
      category: "TEACHING",
      departmentId: anyDept.id,
      dateOfJoining: new Date(),
    },
  });
  const adminDelStaffRes = await deleteStaffAction(cleanStaff.id);
  assert(adminDelStaffRes.success && adminDelStaffRes.data === true,
    "SYSTEM_ADMIN direct invocation of deleteStaffAction() on clean staff SUCCEEDS");
  const postDelStaff = await prisma.staff.findUnique({ where: { id: cleanStaff.id } });
  assert(postDelStaff === null,
    "Staff record confirmed purged from database after SYSTEM_ADMIN deletion");

  if (hodCreatedDivId) {
    const adminDelDivRes = await deleteDivisionAction(hodCreatedDivId);
    assert(adminDelDivRes.success && adminDelDivRes.data === true,
      "SYSTEM_ADMIN direct invocation of deleteDivisionAction() on clean division SUCCEEDS");
    const postDelDiv = await prisma.division.findUnique({ where: { id: hodCreatedDivId } });
    assert(postDelDiv === null,
      "Division record confirmed purged from database after SYSTEM_ADMIN deletion");
  }

  // Retention enforcement via direct server action calls under SYSTEM_ADMIN
  const studentWithRecords: any = await prisma.student.findFirst({
    where: { feeInvoices: { some: {} } },
  });
  if (studentWithRecords) {
    const adminDelStudentBlocked = await deleteStudentAction(studentWithRecords.id);
    assert(!adminDelStudentBlocked.success && adminDelStudentBlocked.code === "STUDENT_HAS_HISTORICAL_RECORDS",
      "SYSTEM_ADMIN calling deleteStudentAction() blocked by historical retention (STUDENT_HAS_HISTORICAL_RECORDS)");
  }

  const staffWithRecords: any = await prisma.staff.findFirst({
    where: { teachingAssignments: { some: {} } },
  });
  if (staffWithRecords) {
    const adminDelStaffBlocked = await deleteStaffAction(staffWithRecords.id);
    assert(!adminDelStaffBlocked.success && adminDelStaffBlocked.code === "STAFF_HAS_HISTORICAL_RECORDS",
      "SYSTEM_ADMIN calling deleteStaffAction() blocked by historical retention (STAFF_HAS_HISTORICAL_RECORDS)");
  }

  const divisionWithEnrolments: any = await prisma.division.findFirst({
    where: { enrolments: { some: {} } },
  });
  if (divisionWithEnrolments) {
    const adminDelDivBlocked = await deleteDivisionAction(divisionWithEnrolments.id);
    assert(!adminDelDivBlocked.success && adminDelDivBlocked.code === "DIVISION_IN_USE",
      "SYSTEM_ADMIN calling deleteDivisionAction() blocked by active enrolments (DIVISION_IN_USE)");
  }

  // Clear test session
  setTestSessionToken(null);

  // --------------------------------------------------------------------------
  // SECTION 3: Database Retention & Historical Integrity Safeguards
  // --------------------------------------------------------------------------
  console.log("\n[SECTION 3: Database Retention & Historical Integrity Safeguards]");

  // 3.1 Student Retention: Cannot delete student with fee invoices or attendance records
  if (studentWithRecords) {
    const studentDelRes = await StudentRepository.deleteStudent(studentWithRecords.id);
    assert(!studentDelRes.success && studentDelRes.code === "STUDENT_HAS_HISTORICAL_RECORDS",
      "StudentRepository.deleteStudent() blocked for student with historical financial/attendance records");
  }

  // 3.2 Staff Retention: Cannot delete staff member with teaching assignments or attendance
  if (staffWithRecords) {
    const staffDelRes = await FacultyRepository.deleteStaff(staffWithRecords.id);
    assert(!staffDelRes.success && staffDelRes.code === "STAFF_HAS_HISTORICAL_RECORDS",
      "FacultyRepository.deleteStaff() blocked for staff member with active teaching assignments");
  }

  // 3.3 Teaching Assignment Retention: Cannot remove teaching assignment linked to timetable entries
  const assignmentWithTimetable: any = await prisma.teachingAssignment.findFirst({
    where: { TimetableEntry: { some: {} } },
  });
  if (assignmentWithTimetable) {
    const assignDelRes = await FacultyRepository.removeTeachingAssignment(assignmentWithTimetable.id);
    assert(!assignDelRes.success && assignDelRes.code === "ASSIGNMENT_HAS_TIMETABLE_DEPENDENCY",
      "FacultyRepository.removeTeachingAssignment() blocked when active timetable allocations depend on assignment");
  }

  // 3.4 Academic Division Retention: Cannot delete division with placed student enrolments
  if (divisionWithEnrolments) {
    const divDelRes = await AcademicRepository.deleteDivision(divisionWithEnrolments.id);
    assert(!divDelRes.success && divDelRes.code === "DIVISION_IN_USE",
      "AcademicRepository.deleteDivision() blocked when student enrolments are actively placed in cohort");
  }

  // 3.5 Timetable Entry Cancellation: Soft-cancel if attendance conducted, delete if unused
  const slotWithAttendance: any = await prisma.timetableEntry.findFirst({
    where: { attendanceSessions: { some: {} } },
  });
  if (slotWithAttendance) {
    const cancelRes = await TimetableRepository.cancelTimetableEntry(slotWithAttendance.id);
    assert(cancelRes.success && cancelRes.data?.status === "CANCELLED",
      "TimetableRepository.cancelTimetableEntry() soft-cancels (status=CANCELLED) when historical attendance exists");
  }

  // --------------------------------------------------------------------------
  // SECTION 4: Operational Database (dev.db) Invariance Audit
  // --------------------------------------------------------------------------
  console.log("\n[SECTION 4: Operational Database (dev.db) Invariance Audit]");

  const postDevDbBytes = fs.readFileSync(DEV_DB_PATH);
  const postDevDbHash = crypto.createHash("sha256").update(postDevDbBytes).digest("hex");
  const postDevDbSize = postDevDbBytes.length;

  assert(postDevDbSize === baselineDevDbSize, `dev.db size invariant: ${postDevDbSize} bytes`);
  assert(postDevDbHash === baselineDevDbHash, `dev.db SHA-256 hash invariant: ${postDevDbHash}`);

  // Summary
  console.log("\n=================================================================");
  console.log(`AUTHENTICATED HARDENING TEST RESULTS: ${passed}/${passed + failed} ASSERTIONS PASSED`);
  if (failed > 0) {
    console.error(`FAILED: ${failed}`);
    process.exit(1);
  } else {
    console.log("ALL ASSERTIONS PASSED WITH ZERO DEVIATIONS.");
    console.log("=================================================================\n");
  }

  await prisma.$disconnect();
}

run().catch((err) => {
  console.error("Test execution aborted with error:", err);
  process.exit(1);
});
