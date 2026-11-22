/**
 * ============================================================================
 * CAMPUSOS ERP — WORKSTREAM 1 TEST SUITE
 * INTERACTIVE FACULTY ATTENDANCE RECORDING & FINALIZATION WORKFLOW
 * ============================================================================
 *
 * Verifies:
 * 1. Unauthenticated request rejection (UNAUTHORIZED)
 * 2. Student role rejection from recording & viewing session details (FORBIDDEN)
 * 3. Cross-faculty assignment boundary enforcement (FORBIDDEN on unassigned class)
 * 4. Cross-cohort student tampering rejection (CROSS_COHORT_STUDENT_REJECTED)
 * 5. Duplicate student in submission sheet rejection (DUPLICATE_STUDENT_IN_SHEET)
 * 6. Time range validation (INVALID_TIME_RANGE when endTime <= startTime)
 * 7. Valid draft session recording (status DRAFT, atomic persistence, topic saved)
 * 8. Draft session updating (modifications replace draft records cleanly)
 * 9. Valid finalization and lock immutability (status FINALIZED, finalizedAt recorded)
 * 10. Student attendance rate recalculation on finalization
 * 11. Overwrite rejection on finalized sessions (SESSION_FINALIZED_LOCKED / DUPLICATE)
 * 12. Historical session details retrieval (scoping to faculty, summary metrics)
 * 13. Cross-faculty session details denial (Faculty B cannot view Faculty A's sheet)
 * 14. Administrative correction boundary:
 *     - Faculty cannot amend finalized records (FINALIZED_RECORD_LOCKED)
 *     - Authorized administrator can amend with reason, audit tracking, and rate recalculation
 * 15. Operational database (dev.db) SHA-256 invariance
 *
 * Strictly executes against prisma/isolated_test.db with synthetic fixtures.
 */

import path from "path";
import fs from "fs";
import crypto from "crypto";

const DEV_DB = path.resolve(process.cwd(), "prisma/dev.db");
const ISOLATED_DB = path.resolve(process.cwd(), "prisma/isolated_test.db");

const isolatedDatabaseUrl = `file:${ISOLATED_DB.replaceAll("\\", "/")}`;
if (process.env.DATABASE_URL !== isolatedDatabaseUrl) {
  throw new Error(`Refusing to run outside the isolated database: ${process.env.DATABASE_URL}`);
}
process.env.APP_ENV = "test";

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function setSuite(name: string) {
  console.log(`\n[${name}]`);
}

function assert(condition: boolean, description: string, details?: Record<string, unknown>) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  PASS: ${description}`);
  } else {
    failedAssertions++;
    console.error(`  FAIL: ${description}`);
    if (details) {
      console.error(`        Details:`, JSON.stringify(details));
    }
  }
}

async function main() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP: WORKSTREAM 1 TEST SUITE");
  console.log("INTERACTIVE FACULTY ATTENDANCE RECORDING & FINALIZATION WORKFLOW");
  console.log("=================================================================");

  // Baseline dev.db hash check
  const initialDevBuf = fs.readFileSync(DEV_DB);
  const initialHash = crypto.createHash("sha256").update(initialDevBuf).digest("hex");
  console.log(`Baseline dev.db SHA-256: ${initialHash} (${initialDevBuf.length} bytes)`);

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    recordFacultyAttendanceSessionAction,
    getFacultyAttendanceSessionDetailsAction,
  } = await import("../src/lib/actions/portalFaculty");
  const {
    amendAttendanceRecordAction,
  } = await import("../src/lib/actions/attendance");

  // =========================================================================
  // FIXTURE SETUP IN ISOLATED DATABASE
  // =========================================================================
  setSuite("FIXTURE SETUP: Isolated Test Data Preparation");

  const testEmails = [
    "att_faculty_a@rpihm.ac.in",
    "att_faculty_b@rpihm.ac.in",
    "att_student_1@rpihm.ac.in",
    "att_student_2@rpihm.ac.in",
    "att_student_other@rpihm.ac.in",
    "att_admin@rpihm.ac.in",
  ];

  // Clean prior runs idempotently
  await prisma.session.deleteMany({
    where: { user: { email: { in: testEmails } } },
  });
  await prisma.attendanceRecord.deleteMany({
    where: { student: { email: { in: testEmails } } },
  });
  await prisma.attendanceSession.deleteMany({
    where: { faculty: { email: { in: testEmails } } },
  });
  await prisma.teachingAssignment.deleteMany({
    where: { staff: { email: { in: testEmails } } },
  });
  await prisma.userAccount.deleteMany({
    where: { email: { in: testEmails } },
  });
  await prisma.staff.deleteMany({
    where: { email: { in: testEmails } },
  });
  await prisma.enrolment.deleteMany({
    where: { student: { email: { in: testEmails } } },
  });
  await prisma.student.deleteMany({
    where: { email: { in: testEmails } },
  });

  // Reference academic structure from isolated_test.db
  const department = await prisma.department.findFirstOrThrow();
  const programme = await prisma.programme.findFirstOrThrow();
  const semester = await prisma.semester.findFirstOrThrow({
    where: { programmeId: programme.id },
  });
  const divisionA = await prisma.division.findFirstOrThrow({
    where: { semesterId: semester.id },
  });
  const divisionB = await prisma.division.findFirst({
    where: { semesterId: semester.id, id: { not: divisionA.id } },
  }) || divisionA;
  const subjects = await prisma.subject.findMany({
    where: { semesterId: semester.id },
    take: 2,
  });
  const subject1 = subjects[0];
  const subject2 = subjects[1] || subjects[0];
  const academicYear = await prisma.academicYear.findFirstOrThrow();

  // Create Faculty Staff records
  const staffA = await prisma.staff.create({
    data: {
      employeeId: "ATT-FAC-A",
      fullName: "Prof. Attendance A",
      email: "att_faculty_a@rpihm.ac.in",
      phone: "+91 98200 11111",
      designation: "Assistant Professor",
      category: "TEACHING",
      status: "ACTIVE",
      departmentId: department.id,
      dateOfJoining: new Date("2024-01-15"),
      workloadHours: 16,
    },
  });

  const staffB = await prisma.staff.create({
    data: {
      employeeId: "ATT-FAC-B",
      fullName: "Prof. Attendance B",
      email: "att_faculty_b@rpihm.ac.in",
      phone: "+91 98200 22222",
      designation: "Lecturer",
      category: "TEACHING",
      status: "ACTIVE",
      departmentId: department.id,
      dateOfJoining: new Date("2024-01-15"),
      workloadHours: 16,
    },
  });

  // Teaching Assignments
  const assignmentA = await prisma.teachingAssignment.create({
    data: {
      staffId: staffA.id,
      subjectId: subject1.id,
      divisionId: divisionA.id,
      weeklyHours: 4,
    },
  });

  const assignmentB = await prisma.teachingAssignment.create({
    data: {
      staffId: staffB.id,
      subjectId: subject2.id,
      divisionId: divisionB.id,
      weeklyHours: 4,
    },
  });

  // Students in Division A
  const student1 = await prisma.student.create({
    data: {
      rollNumber: "ATT-001",
      prn: "PRN-ATT-001",
      fullName: "Student One (Div A)",
      email: "att_student_1@rpihm.ac.in",
      phone: "+91 98000 00001",
      gender: "MALE",
      dob: new Date("2005-05-15"),
      bloodGroup: "O_POS",
      guardianName: "Parent One",
      guardianRelationship: "Father",
      guardianPhone: "+91 98000 88881",
      status: "ACTIVE",
      currentSemester: semester.semesterNumber,
    },
  });

  const enrolment1 = await prisma.enrolment.create({
    data: {
      studentId: student1.id,
      academicYearId: academicYear.id,
      programmeId: programme.id,
      semesterId: semester.id,
      divisionId: divisionA.id,
      status: "ENROLLED",
    },
  });

  const student2 = await prisma.student.create({
    data: {
      rollNumber: "ATT-002",
      prn: "PRN-ATT-002",
      fullName: "Student Two (Div A)",
      email: "att_student_2@rpihm.ac.in",
      phone: "+91 98000 00002",
      gender: "FEMALE",
      dob: new Date("2005-06-20"),
      bloodGroup: "B_POS",
      guardianName: "Parent Two",
      guardianRelationship: "Mother",
      guardianPhone: "+91 98000 88882",
      status: "ACTIVE",
      currentSemester: semester.semesterNumber,
    },
  });

  const enrolment2 = await prisma.enrolment.create({
    data: {
      studentId: student2.id,
      academicYearId: academicYear.id,
      programmeId: programme.id,
      semesterId: semester.id,
      divisionId: divisionA.id,
      status: "ENROLLED",
    },
  });

  // Student in Other Division/Cohort (For cross-cohort rejection test)
  const studentOther = await prisma.student.create({
    data: {
      rollNumber: "ATT-999",
      prn: "PRN-ATT-999",
      fullName: "Student Other (Div B)",
      email: "att_student_other@rpihm.ac.in",
      phone: "+91 98000 00999",
      gender: "MALE",
      dob: new Date("2005-01-10"),
      bloodGroup: "A_POS",
      guardianName: "Parent Other",
      guardianRelationship: "Father",
      guardianPhone: "+91 98000 88889",
      status: "ACTIVE",
      currentSemester: semester.semesterNumber,
    },
  });

  // User Accounts
  const userFacultyA = await prisma.userAccount.create({
    data: {
      email: "att_faculty_a@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Prof. Attendance A",
      role: "FACULTY_MEMBER",
      staffId: staffA.id,
    },
  });

  const userFacultyB = await prisma.userAccount.create({
    data: {
      email: "att_faculty_b@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Prof. Attendance B",
      role: "FACULTY_MEMBER",
      staffId: staffB.id,
    },
  });

  const userStudent = await prisma.userAccount.create({
    data: {
      email: "att_student_1@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Student One",
      role: "STUDENT_VIEWER",
      studentId: student1.id,
    },
  });

  const userAdmin = await prisma.userAccount.create({
    data: {
      email: "att_admin@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Campus Academic Admin",
      role: "ACADEMIC_ADMIN",
    },
  });

  // Create active sessions
  const sessionFacultyA = await createSession(userFacultyA.id);
  const sessionFacultyB = await createSession(userFacultyB.id);
  const sessionStudent = await createSession(userStudent.id);
  const sessionAdmin = await createSession(userAdmin.id);

  assert(Boolean(sessionFacultyA.token && sessionFacultyB.token), "Isolated test fixtures initialized successfully");

  // =========================================================================
  // SUITE 1: UNAUTHENTICATED & ROLE ACCESS REJECTION
  // =========================================================================
  setSuite("SUITE 1: Unauthenticated & Role Access Rejection");

  setTestSessionToken(null);
  const unauthRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [{ studentId: student1.id, status: "PRESENT" }],
  });
  assert(!unauthRec.success && unauthRec.code === "UNAUTHORIZED", "Unauthenticated record attendance rejected with UNAUTHORIZED");

  const unauthDet = await getFacultyAttendanceSessionDetailsAction("dummy-session-id");
  assert(!unauthDet.success && unauthDet.code === "UNAUTHORIZED", "Unauthenticated session details rejected with UNAUTHORIZED");

  setTestSessionToken(sessionStudent.token);
  const studentRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [{ studentId: student1.id, status: "PRESENT" }],
  });
  assert(!studentRec.success && studentRec.code === "FORBIDDEN", "Student role rejected from recording attendance with FORBIDDEN");

  const studentDet = await getFacultyAttendanceSessionDetailsAction("dummy-session-id");
  assert(!studentDet.success && studentDet.code === "FORBIDDEN", "Student role rejected from viewing session details with FORBIDDEN");

  // =========================================================================
  // SUITE 2: CROSS-FACULTY OWNERSHIP & INPUT VALIDATION
  // =========================================================================
  setSuite("SUITE 2: Cross-Faculty Ownership & Input Validation");

  setTestSessionToken(sessionFacultyA.token);

  // Faculty A attempting to record attendance for Faculty B's assignment
  const crossFacultyRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentB.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [{ studentId: student1.id, status: "PRESENT" }],
  });
  assert(!crossFacultyRec.success && crossFacultyRec.code === "FORBIDDEN", "Cross-faculty assignment access strictly rejected with FORBIDDEN");

  // Invalid assignment identifier
  const invalidAssignRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: "nonexistent-assignment-id",
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [{ studentId: student1.id, status: "PRESENT" }],
  });
  assert(!invalidAssignRec.success && invalidAssignRec.code === "ASSIGNMENT_NOT_FOUND", "Nonexistent assignment rejected with ASSIGNMENT_NOT_FOUND");

  // Invalid time range (end time before start time)
  const invalidTimeRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "11:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [{ studentId: student1.id, status: "PRESENT" }],
  });
  assert(!invalidTimeRec.success && invalidTimeRec.code === "INVALID_TIME_RANGE", "Invalid time range (endTime <= startTime) rejected with INVALID_TIME_RANGE");

  // Duplicate student in sheet
  const dupStudentRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [
      { studentId: student1.id, status: "PRESENT" },
      { studentId: student1.id, status: "ABSENT" },
    ],
  });
  assert(!dupStudentRec.success && dupStudentRec.code === "DUPLICATE_STUDENT_IN_SHEET", "Duplicate student in same sheet rejected with DUPLICATE_STUDENT_IN_SHEET");

  // Cross-cohort student tampering (studentOther is in Div B, not Div A)
  const crossCohortRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [
      { studentId: student1.id, status: "PRESENT" },
      { studentId: studentOther.id, status: "PRESENT" },
    ],
  });
  assert(!crossCohortRec.success && crossCohortRec.code === "CROSS_COHORT_STUDENT_REJECTED", "Cross-cohort student inclusion rejected with CROSS_COHORT_STUDENT_REJECTED");

  // =========================================================================
  // SUITE 3: DRAFT ATTENDANCE RECORDING & UPDATING
  // =========================================================================
  setSuite("SUITE 3: Draft Attendance Recording & Updating");

  const draftRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    sessionType: "THEORY",
    status: "DRAFT",
    topicCovered: "Introduction to Algorithms - Draft Notes",
    records: [
      { studentId: student1.id, status: "PRESENT", remarks: "Punctual" },
      { studentId: student2.id, status: "ABSENT", remarks: "Unexcused" },
    ],
  });

  assert(Boolean(draftRec.success && draftRec.data), "Draft attendance session created successfully");
  assert(draftRec.data?.status === "DRAFT", "Session status is verified as DRAFT");
  assert(draftRec.data?.presentCount === 1, "Initial draft presentCount = 1");
  assert(draftRec.data?.totalCount === 2, "Initial draft totalCount = 2");

  const draftSessionId = draftRec.data?.sessionId;

  // Verify draft session persisted in DB
  const dbDraftSession = await prisma.attendanceSession.findUnique({
    where: { id: draftSessionId },
    include: { attendanceRecords: true },
  });
  assert(dbDraftSession?.status === "DRAFT", "Database record confirms status DRAFT");
  assert(dbDraftSession?.finalizedAt === null, "Draft session has finalizedAt === null");
  assert(dbDraftSession?.attendanceRecords.length === 2, "Database contains exactly 2 attendance records");

  // Update draft session (e.g. student2 arrived late, marked LATE)
  const updateDraftRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    sessionType: "THEORY",
    status: "DRAFT",
    topicCovered: "Introduction to Algorithms - Updated Draft Notes",
    records: [
      { studentId: student1.id, status: "PRESENT" },
      { studentId: student2.id, status: "LATE", remarks: "Arrived at 09:15" },
    ],
  });
  assert(Boolean(updateDraftRec.success && updateDraftRec.data), "Draft session updated successfully");
  assert(updateDraftRec.data?.sessionId === draftSessionId, "Draft update reused existing session ID without spawning duplicates");
  assert(updateDraftRec.data?.presentCount === 2, "Updated draft presentCount = 2 (PRESENT + LATE)");

  // =========================================================================
  // SUITE 4: FINALIZATION, IMMUTABILITY & RATE RECALCULATION
  // =========================================================================
  setSuite("SUITE 4: Finalization, Immutability & Rate Recalculation");

  // Submit as FINALIZED
  const finalizeRec = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    sessionType: "THEORY",
    status: "FINALIZED",
    topicCovered: "Asymptotic Notation and Proofs",
    records: [
      { studentId: student1.id, status: "PRESENT" },
      { studentId: student2.id, status: "ABSENT", remarks: "Verified medical absence" },
    ],
  });

  assert(Boolean(finalizeRec.success && finalizeRec.data), "Session finalized successfully");
  assert(finalizeRec.data?.status === "FINALIZED", "Session status is verified as FINALIZED");

  const finalizedSessionId = finalizeRec.data?.sessionId;
  const dbFinalized = await prisma.attendanceSession.findUnique({
    where: { id: finalizedSessionId },
    include: { attendanceRecords: true },
  });
  assert(dbFinalized?.status === "FINALIZED", "Database session status is strictly FINALIZED");
  assert(dbFinalized?.finalizedAt !== null, "Database finalizedAt is recorded with timestamp");

  // Verify attendance rate recalculated for students
  const s1 = await prisma.student.findUnique({ where: { id: student1.id } });
  const s2 = await prisma.student.findUnique({ where: { id: student2.id } });
  assert(s1?.attendanceRate === 100.0, "Student 1 attendance rate recalculated to 100% (1/1)", { rate: s1?.attendanceRate });
  assert(s2?.attendanceRate === 0.0, "Student 2 attendance rate recalculated to 0% (0/1)", { rate: s2?.attendanceRate });

  // ATTEMPT TO OVERWRITE FINALIZED SESSION
  // Faculty attempting to re-record or submit over this finalized session must be blocked
  const overwriteAttempt = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    sessionDate: "2026-11-18",
    startTime: "09:00",
    endTime: "10:00",
    sessionType: "THEORY",
    status: "FINALIZED",
    records: [
      { studentId: student1.id, status: "ABSENT" },
      { studentId: student2.id, status: "PRESENT" },
    ],
  });
  assert(!overwriteAttempt.success && (overwriteAttempt.code === "SESSION_FINALIZED_LOCKED" || overwriteAttempt.code === "DUPLICATE_ATTENDANCE_SESSION"), "Attempt to overwrite finalized session strictly blocked by finalization lock", { code: overwriteAttempt.code });

  // =========================================================================
  // SUITE 5: HISTORICAL SESSION DETAILS & CROSS-FACULTY ISOLATION
  // =========================================================================
  setSuite("SUITE 5: Historical Session Details & Cross-Faculty Isolation");

  // Faculty A views details of own finalized session
  const detailsRes = await getFacultyAttendanceSessionDetailsAction(finalizedSessionId!);
  assert(Boolean(detailsRes.success && detailsRes.data), "Faculty A successfully retrieved session details");
  assert(detailsRes.data?.status === "FINALIZED", "Details DTO reflects status FINALIZED");
  assert(detailsRes.data?.summary.total === 2, "Summary total count is 2");
  assert(detailsRes.data?.summary.present === 1, "Summary present count is 1");
  assert(detailsRes.data?.summary.absent === 1, "Summary absent count is 1");
  assert(detailsRes.data?.records.length === 2, "Details contains exactly 2 student roll-call records");
  assert(detailsRes.data?.records[0].rollNumber === "ATT-001", "Student roll number matches ATT-001");

  // Faculty B attempting to view Faculty A's session details
  setTestSessionToken(sessionFacultyB.token);
  const crossDetailsRes = await getFacultyAttendanceSessionDetailsAction(finalizedSessionId!);
  assert(!crossDetailsRes.success && crossDetailsRes.code === "FORBIDDEN", "Faculty B accessing Faculty A's session details rejected with FORBIDDEN");

  // =========================================================================
  // SUITE 6: AUDITABLE ADMINISTRATIVE CORRECTIONS
  // =========================================================================
  setSuite("SUITE 6: Auditable Administrative Corrections");

  const recordToAmend = dbFinalized!.attendanceRecords.find((r) => r.studentId === student2.id)!;

  // Faculty A attempts to directly amend finalized record
  setTestSessionToken(sessionFacultyA.token);
  const facultyAmendRes = await amendAttendanceRecordAction(
    recordToAmend.id,
    "EXCUSED",
    "Student brought doctor note"
  );
  assert(!facultyAmendRes.success && facultyAmendRes.code === "FINALIZED_RECORD_LOCKED", "Faculty direct amendment of finalized record rejected with FINALIZED_RECORD_LOCKED");

  // Academic Admin amends finalized record with valid justification
  setTestSessionToken(sessionAdmin.token);
  const adminAmendRes = await amendAttendanceRecordAction(
    recordToAmend.id,
    "EXCUSED",
    "Dean of Students approved medical leave on certificate #MED-9921"
  );
  assert(Boolean(adminAmendRes.success && adminAmendRes.data), "Academic Admin successfully amended finalized attendance record");

  // Verify amendment audit fields in database
  const dbAmendedRecord = await prisma.attendanceRecord.findUnique({
    where: { id: recordToAmend.id },
  });
  assert(dbAmendedRecord?.status === "EXCUSED", "Amended status is now EXCUSED");
  assert(dbAmendedRecord?.amendedById === userAdmin.id, "Audit field amendedById accurately links to Academic Admin");
  assert(dbAmendedRecord?.amendedAt !== null, "Audit field amendedAt records timestamp");
  assert(Boolean(dbAmendedRecord?.remarks?.includes("MED-9921")), "Amendment justification preserved in remarks");

  // Verify recalculated student attendance rate
  // Student 2 has 1 session with status EXCUSED (which is excluded from denominator, rate is null when 0 non-excused sessions)
  const s2Amended = await prisma.student.findUnique({ where: { id: student2.id } });
  assert(s2Amended?.attendanceRate === null, "Student 2 rate updated: EXCUSED sessions do not penalize denominator");

  // =========================================================================
  // SUITE 7: CLEANUP & OPERATIONAL DATABASE INVARIANCE
  // =========================================================================
  setSuite("SUITE 7: Cleanup & Operational Database Invariance");

  // Clean test fixtures from isolated_test.db
  await prisma.session.deleteMany({ where: { user: { email: { in: testEmails } } } });
  await prisma.attendanceRecord.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.attendanceSession.deleteMany({ where: { faculty: { email: { in: testEmails } } } });
  await prisma.teachingAssignment.deleteMany({ where: { staff: { email: { in: testEmails } } } });
  await prisma.userAccount.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.staff.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.enrolment.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.student.deleteMany({ where: { email: { in: testEmails } } });

  // Post-flight dev.db hash check
  const finalDevBuf = fs.readFileSync(DEV_DB);
  const finalHash = crypto.createHash("sha256").update(finalDevBuf).digest("hex");
  assert(finalDevBuf.length === initialDevBuf.length, `dev.db size invariant: ${finalDevBuf.length} bytes`);
  assert(finalHash === initialHash, "dev.db SHA-256 hash invariant before and after test execution");

  console.log("\n=================================================================");
  console.log(`WORKSTREAM 1 ATTENDANCE WORKFLOW TEST SUMMARY:`);
  console.log(`TOTAL ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED: ${passedAssertions}`);
  console.log(`FAILED: ${failedAssertions}`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("FATAL ERROR in test execution:", err);
  process.exit(1);
});
