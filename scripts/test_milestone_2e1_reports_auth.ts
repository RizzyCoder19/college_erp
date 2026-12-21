process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions += 1;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions += 1;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

let testAcademicYearId: string | null = null;
let prismaClientRef: { $disconnect: () => Promise<void>; academicYear: any } | null = null;

async function runReportsAuthTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaClientRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getAttendanceSummaryReportAction,
    getStudentAttendanceRegisterAction,
    getExamResultsReportAction,
  } = await import("../src/lib/actions/reports");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2E.1: REPORTS SERVER-ACTION AUTH HARDENING");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();

  // 1. Seed isolated academic structure across 2 departments, 2 divisions, 2 subjects
  const ay = await prisma.academicYear.create({
    data: {
      code: `AY-2E1-${ts}`,
      name: `Milestone 2E1 AY ${ts}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: false,
    },
  });
  testAcademicYearId = ay.id;

  const deptA = await prisma.department.create({
    data: { code: `DEP-2E1A-${ts}`, name: `Dept Alpha ${ts}` },
  });
  const deptB = await prisma.department.create({
    data: { code: `DEP-2E1B-${ts}`, name: `Dept Beta ${ts}` },
  });

  const progA = await prisma.programme.create({
    data: {
      code: `PRG-2E1A-${ts}`,
      name: `Programme Alpha ${ts}`,
      degreeLevel: "UNDERGRADUATE",
      departmentId: deptA.id,
      durationYears: 3,
    },
  });
  const progB = await prisma.programme.create({
    data: {
      code: `PRG-2E1B-${ts}`,
      name: `Programme Beta ${ts}`,
      degreeLevel: "UNDERGRADUATE",
      departmentId: deptB.id,
      durationYears: 3,
    },
  });

  const semA1 = await prisma.semester.create({
    data: { programmeId: progA.id, semesterNumber: 1, termType: "ODD" },
  });
  const semB1 = await prisma.semester.create({
    data: { programmeId: progB.id, semesterNumber: 1, termType: "ODD" },
  });

  const divA = await prisma.division.create({
    data: { name: `Div-2E1A-${ts}`, semesterId: semA1.id, maxCapacity: 60 },
  });
  const divB = await prisma.division.create({
    data: { name: `Div-2E1B-${ts}`, semesterId: semB1.id, maxCapacity: 60 },
  });

  const subjA = await prisma.subject.create({
    data: { code: `SUB-2E1A-${ts}`, title: "Subject Alpha", credits: 4, semesterId: semA1.id },
  });
  const subjB = await prisma.subject.create({
    data: { code: `SUB-2E1B-${ts}`, title: "Subject Beta", credits: 4, semesterId: semB1.id },
  });

  // 2. Seed Staff & Users
  const hodStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-HOD-2E1-${ts}`,
      fullName: "HOD Test 2E1",
      email: `hod_2e1_${ts}@campusos.internal`,
      phone: "9876540001",
      departmentId: deptA.id,
      designation: "HOD",
      category: "TEACHING",
      dateOfJoining: new Date("2024-06-01"),
    },
  });
  const facAStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-FAC-A-2E1-${ts}`,
      fullName: "Faculty Alpha 2E1",
      email: `fac_a_2e1_${ts}@campusos.internal`,
      phone: "9876540002",
      departmentId: deptA.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2024-06-01"),
    },
  });
  const facBStaff = await prisma.staff.create({
    data: {
      employeeId: `EMP-FAC-B-2E1-${ts}`,
      fullName: "Faculty Beta 2E1",
      email: `fac_b_2e1_${ts}@campusos.internal`,
      phone: "9876540003",
      departmentId: deptB.id,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2024-06-01"),
    },
  });

  // Assign facAStaff ONLY to subjA + divA
  await prisma.teachingAssignment.create({
    data: { staffId: facAStaff.id, subjectId: subjA.id, divisionId: divA.id },
  });

  // 3. Seed Students & Enrolments
  const stdA1 = await prisma.student.create({
    data: {
      rollNumber: `R2E1-A1-${ts}`,
      prn: `P2E1-A1-${ts}`,
      fullName: "Student Alpha One",
      email: `std_a1_2e1_${ts}@campusos.internal`,
      phone: "9876541001",
      dob: new Date("2005-01-01"),
      currentSemester: 1,
      status: "ACTIVE",
    },
  });
  const stdA2 = await prisma.student.create({
    data: {
      rollNumber: `R2E1-A2-${ts}`,
      prn: `P2E1-A2-${ts}`,
      fullName: "Student Alpha Two",
      email: `std_a2_2e1_${ts}@campusos.internal`,
      phone: "9876541002",
      dob: new Date("2005-01-02"),
      currentSemester: 1,
      status: "ACTIVE",
    },
  });
  const stdB1 = await prisma.student.create({
    data: {
      rollNumber: `R2E1-B1-${ts}`,
      prn: `P2E1-B1-${ts}`,
      fullName: "Student Beta One",
      email: `std_b1_2e1_${ts}@campusos.internal`,
      phone: "9876541003",
      dob: new Date("2005-01-03"),
      currentSemester: 1,
      status: "ACTIVE",
    },
  });

  const enrA1 = await prisma.enrolment.create({
    data: { studentId: stdA1.id, academicYearId: ay.id, programmeId: progA.id, semesterId: semA1.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const enrA2 = await prisma.enrolment.create({
    data: { studentId: stdA2.id, academicYearId: ay.id, programmeId: progA.id, semesterId: semA1.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const enrB1 = await prisma.enrolment.create({
    data: { studentId: stdB1.id, academicYearId: ay.id, programmeId: progB.id, semesterId: semB1.id, divisionId: divB.id, status: "ENROLLED" },
  });

  // 4. Seed UserAccounts & Sessions (needed for recordedById)
  const principalUser = await prisma.userAccount.create({
    data: { email: `prin_2e1_${ts}@campusos.internal`, fullName: "Principal 2E1", passwordHash: "x", salt: "salt", role: "SYSTEM_ADMIN", isActive: true },
  });
  const hodUser = await prisma.userAccount.create({
    data: { email: `hod_u_2e1_${ts}@campusos.internal`, fullName: "HOD 2E1", passwordHash: "x", salt: "salt", role: "ACADEMIC_ADMIN", staffId: hodStaff.id, isActive: true },
  });
  const facAUser = await prisma.userAccount.create({
    data: { email: `fac_u_2e1_${ts}@campusos.internal`, fullName: "Faculty A 2E1", passwordHash: "x", salt: "salt", role: "FACULTY_MEMBER", staffId: facAStaff.id, isActive: true },
  });
  const stdA1User = await prisma.userAccount.create({
    data: { email: `std_u_2e1_${ts}@campusos.internal`, fullName: "Student A1 2E1", passwordHash: "x", salt: "salt", role: "STUDENT_VIEWER", studentId: stdA1.id, isActive: true },
  });

  // 5. Seed Attendance Sessions & Records
  const sessA = await prisma.attendanceSession.create({
    data: {
      subjectId: subjA.id,
      facultyId: facAStaff.id,
      semesterId: semA1.id,
      divisionId: divA.id,
      sessionDate: new Date("2026-10-01"),
      startTime: "09:00",
      endTime: "10:00",
      sessionType: "THEORY",
      recordedById: facAUser.id,
    },
  });
  await prisma.attendanceRecord.createMany({
    data: [
      { sessionId: sessA.id, studentId: stdA1.id, enrolmentId: enrA1.id, status: "PRESENT" },
      { sessionId: sessA.id, studentId: stdA2.id, enrolmentId: enrA2.id, status: "ABSENT" },
    ],
  });

  const sessB = await prisma.attendanceSession.create({
    data: {
      subjectId: subjB.id,
      facultyId: facBStaff.id,
      semesterId: semB1.id,
      divisionId: divB.id,
      sessionDate: new Date("2026-10-01"),
      startTime: "10:00",
      endTime: "11:00",
      sessionType: "THEORY",
      recordedById: principalUser.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { sessionId: sessB.id, studentId: stdB1.id, enrolmentId: enrB1.id, status: "PRESENT" },
  });

  // 6. Seed Exam Session & Summaries (Published + Draft)
  const examSess = await prisma.examSession.create({
    data: {
      academicYearId: ay.id,
      name: `Exam 2E1 ${ts}`,
      sessionCode: `EX-2E1-${ts}`,
      sessionType: "REGULAR",
      status: "ACTIVE",
      startDate: new Date("2026-11-01"),
      endDate: new Date("2026-11-15"),
    },
  });

  // stdA1 has PUBLISHED + DRAFT
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSess.id,
      studentId: stdA1.id,
      enrolmentId: enrA1.id,
      semesterId: semA1.id,
      totalMaxMarks: 100,
      totalMarksObtained: 88,
      percentage: 88,
      sgpa: 9.0,
      letterGrade: "A+",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });
  // stdA2 has DRAFT (unpublished)
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSess.id,
      studentId: stdA2.id,
      enrolmentId: enrA2.id,
      semesterId: semA1.id,
      totalMaxMarks: 100,
      totalMarksObtained: 72,
      percentage: 72,
      sgpa: 7.5,
      letterGrade: "B+",
      resultStatus: "PASSED",
      approvalStatus: "DRAFT",
    },
  });
  // stdB1 has PUBLISHED
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSess.id,
      studentId: stdB1.id,
      enrolmentId: enrB1.id,
      semesterId: semB1.id,
      totalMaxMarks: 100,
      totalMarksObtained: 91,
      percentage: 91,
      sgpa: 9.5,
      letterGrade: "O",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // 7. Create Sessions
  const [prinSess, hodSess, facASess, stdA1Sess] = await Promise.all([
    createSession(principalUser.id),
    createSession(hodUser.id),
    createSession(facAUser.id),
    createSession(stdA1User.id),
  ]);

  // =========================================================================
  // TEST 1: Missing Session -> UNAUTHORIZED
  // =========================================================================
  console.log("TEST 1: Missing Session Enforcement");
  setTestSessionToken(null);
  const unauth1 = await getAttendanceSummaryReportAction();
  const unauth2 = await getStudentAttendanceRegisterAction();
  const unauth3 = await getExamResultsReportAction();
  assert(!unauth1.success && unauth1.code === "UNAUTHORIZED", "Summary rejects missing session (UNAUTHORIZED)");
  assert(!unauth2.success && unauth2.code === "UNAUTHORIZED", "Register rejects missing session (UNAUTHORIZED)");
  assert(!unauth3.success && unauth3.code === "UNAUTHORIZED", "Exam results rejects missing session (UNAUTHORIZED)");

  // =========================================================================
  // TEST 2: Principal (SYSTEM_ADMIN) Institution-Wide Access
  // =========================================================================
  console.log("\nTEST 2: Principal (SYSTEM_ADMIN) Institution-Wide Access");
  setTestSessionToken(prinSess.token);
  const prinSum = await getAttendanceSummaryReportAction({});
  const prinReg = await getStudentAttendanceRegisterAction({});
  const prinExam = await getExamResultsReportAction({ examSessionId: examSess.id });
  assert(prinSum.success && (prinSum.data?.length ?? 0) >= 2, "Principal sees institution-wide attendance summaries");
  assert(prinReg.success && (prinReg.data?.some((r) => r.studentId === stdB1.id) ?? false), "Principal sees students across all divisions");
  assert(prinExam.success && prinExam.data?.length === 3, "Principal sees all 3 exam results (both divisions, including DRAFT)");

  // =========================================================================
  // TEST 3: HOD (ACADEMIC_ADMIN) Institution-Wide Access (No Artificial Dept Lock)
  // =========================================================================
  console.log("\nTEST 3: HOD (ACADEMIC_ADMIN) Institution-Wide Access");
  setTestSessionToken(hodSess.token);
  const hodRegDivB = await getStudentAttendanceRegisterAction({ divisionId: divB.id });
  const hodExam = await getExamResultsReportAction({ examSessionId: examSess.id });
  assert(hodRegDivB.success && hodRegDivB.data?.length === 1 && hodRegDivB.data[0].studentId === stdB1.id, "HOD accesses cross-department Division B register");
  assert(hodExam.success && hodExam.data?.length === 3, "HOD accesses institution-wide exam results");

  // =========================================================================
  // TEST 4: Faculty Member — Assigned Scope & Denial of Unrelated Divisions
  // =========================================================================
  console.log("\nTEST 4: Faculty Member Scoping & Denial");
  setTestSessionToken(facASess.token);
  const facSum = await getAttendanceSummaryReportAction({});
  const facReg = await getStudentAttendanceRegisterAction({});
  const facExam = await getExamResultsReportAction({ examSessionId: examSess.id });
  assert(
    facSum.success &&
      facSum.data?.every((s) => s.subjectCode === subjA.code && s.divisionName === divA.name) === true &&
      facSum.data?.length === 1,
    "Faculty summary strictly scoped to assigned Subject Alpha / Div A"
  );
  assert(
    facReg.success &&
      facReg.data?.length === 2 &&
      facReg.data.every((r) => r.studentId === stdA1.id || r.studentId === stdA2.id) &&
      !facReg.data.some((r) => r.studentId === stdB1.id),
    "Faculty register includes only Div A students and excludes Div B"
  );
  assert(
    facExam.success &&
      facExam.data?.length === 1 &&
      facExam.data[0].rollNumber === stdA1.rollNumber &&
      facExam.data[0].approvalStatus === "PUBLISHED",
    "Faculty exam report returns only PUBLISHED results in assigned Div A (hides DRAFT and Div B)"
  );

  // Explicit unrelated division / semester / student denials
  const facDenyDivB1 = await getAttendanceSummaryReportAction({ divisionId: divB.id });
  const facDenyDivB2 = await getStudentAttendanceRegisterAction({ divisionId: divB.id });
  const facDenyDivB3 = await getExamResultsReportAction({ divisionId: divB.id });
  const facDenySemB = await getStudentAttendanceRegisterAction({ semesterId: semB1.id });
  const facDenyStdB = await getStudentAttendanceRegisterAction({ studentId: stdB1.id } as any);
  assert(!facDenyDivB1.success && facDenyDivB1.code === "FORBIDDEN", "Faculty denied summary for unrelated Div B (FORBIDDEN)");
  assert(!facDenyDivB2.success && facDenyDivB2.code === "FORBIDDEN", "Faculty denied register for unrelated Div B (FORBIDDEN)");
  assert(!facDenyDivB3.success && facDenyDivB3.code === "FORBIDDEN", "Faculty denied exam report for unrelated Div B (FORBIDDEN)");
  assert(!facDenySemB.success && facDenySemB.code === "FORBIDDEN", "Faculty denied register for unrelated Semester B (FORBIDDEN)");
  assert(!facDenyStdB.success && facDenyStdB.code === "FORBIDDEN", "Faculty denied manipulated studentId in Div B (FORBIDDEN)");

  // =========================================================================
  // TEST 5: Student Viewer — Self-Only Scope & Zero Aggregate/CSV Leakage
  // =========================================================================
  console.log("\nTEST 5: Student Viewer Self-Only Scope & Leakage Prevention");
  setTestSessionToken(stdA1Sess.token);
  const stdSum = await getAttendanceSummaryReportAction({});
  const stdReg = await getStudentAttendanceRegisterAction({});
  const stdExam = await getExamResultsReportAction({ examSessionId: examSess.id });

  assert(
    stdSum.success &&
      stdSum.data?.length === 1 &&
      stdSum.data[0].totalMarksCount === 1 &&
      stdSum.data[0].presentCount === 1 &&
      stdSum.data[0].absentCount === 0,
    "Student summary aggregate counts ONLY student's own mark (zero leakage of stdA2's ABSENT mark)"
  );
  assert(
    stdReg.success &&
      stdReg.data?.length === 1 &&
      stdReg.data[0].studentId === stdA1.id,
    "Student register returns ONLY own record (zero leakage of stdA2 or stdB1)"
  );
  assert(
    stdExam.success &&
      stdExam.data?.length === 1 &&
      stdExam.data[0].rollNumber === stdA1.rollNumber,
    "Student exam report returns ONLY own published record"
  );

  // Student denial for another student's ID, unrelated division, unrelated semester
  const stdDenyOther = await getStudentAttendanceRegisterAction({ studentId: stdA2.id } as any);
  const stdDenyOtherExam = await getExamResultsReportAction({ studentId: stdB1.id } as any);
  const stdDenyDivB = await getAttendanceSummaryReportAction({ divisionId: divB.id });
  const stdDenySemB = await getExamResultsReportAction({ semesterId: semB1.id });
  assert(!stdDenyOther.success && stdDenyOther.code === "FORBIDDEN", "Student denied register for another studentId (FORBIDDEN)");
  assert(!stdDenyOtherExam.success && stdDenyOtherExam.code === "FORBIDDEN", "Student denied exam report for another studentId (FORBIDDEN)");
  assert(!stdDenyDivB.success && stdDenyDivB.code === "FORBIDDEN", "Student denied summary for unrelated Div B (FORBIDDEN)");
  assert(!stdDenySemB.success && stdDenySemB.code === "FORBIDDEN", "Student denied exam report for unrelated Sem B (FORBIDDEN)");

  // =========================================================================
  // TEST 6: Malformed / Invalid / Empty Filters
  // =========================================================================
  console.log("\nTEST 6: Malformed, Invalid & Empty Filters");
  const badFilter1 = await getAttendanceSummaryReportAction(null as any);
  const badFilter2 = await getStudentAttendanceRegisterAction({ divisionId: 12345 } as any);
  const badFilter3 = await getExamResultsReportAction(["bad"] as any);
  const badDivId = await getStudentAttendanceRegisterAction({ divisionId: "non-existent-div-id" });
  assert(badFilter1.success === true, "Null filter safely normalized to empty filter within student scope");
  assert(!badFilter2.success && badFilter2.code === "VALIDATION_ERROR", "Non-string divisionId rejected with VALIDATION_ERROR");
  assert(!badFilter3.success && badFilter3.code === "VALIDATION_ERROR", "Array filter payload rejected with VALIDATION_ERROR");
  assert(!badDivId.success && badDivId.code === "FORBIDDEN", "Non-existent divisionId rejected for scoped student (FORBIDDEN)");

  // =========================================================================
  // TEST 7: Operational DB & Backup Hash Invariance
  // =========================================================================
  console.log("\nTEST 7: Operational DB & Backup Hash Invariance");
  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(finalDevHash === initialDevHash, "Operational prisma/dev.db SHA-256 invariant");
  assert(finalBakHash === initialBakHash, "Immutable backup SHA-256 invariant");

  console.log("\n=================================================================");
  console.log(`MILESTONE 2E.1 SECURITY SUITE: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("=================================================================\n");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runReportsAuthTests()
  .catch((err) => {
    console.error("Test execution failed with error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (testAcademicYearId && prismaClientRef) {
        await prismaClientRef.academicYear.update({
          where: { id: testAcademicYearId },
          data: { isCurrent: false },
        });
      }
    } catch (cleanupErr) {
      console.error("AcademicYear cleanup failed:", cleanupErr);
      process.exitCode = 1;
    } finally {
      if (prismaClientRef) {
        await prismaClientRef.$disconnect();
      }
    }
  });
