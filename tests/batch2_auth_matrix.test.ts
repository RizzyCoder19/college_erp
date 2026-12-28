/**
 * CampusOS Implementation Batch 2 — Authenticated 4-Role Authorization & Workflow Acceptance
 *
 * Run ONLY via scripts/run_g7_disposable_tests.mjs against a fresh disposable copy of prisma/dev.db.
 * Tests real Server Actions with real Session tokens (setTestSessionToken), verifying:
 * - Positive (allowed) & negative (denied) authorization for all 4 roles + anonymous + unlinked student
 * - Cross-programme, cross-academic-year, cross-division, and cross-student isolation
 * - Zero unauthorized DB writes on every denied mutation
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

async function run() {
  // 0. Fail-closed target verification before loading Prisma or writing anything
  assert.equal(process.env.APP_ENV, "test", "APP_ENV must be 'test'");
  const dbUrl = process.env.DATABASE_URL || "";
  assert.ok(dbUrl.startsWith("file:"), "DATABASE_URL must be a local file: SQLite URL");
  const targetPath = fs.realpathSync(dbUrl.slice("file:".length));
  const tmpRoot = fs.realpathSync(os.tmpdir());
  assert.ok(
    targetPath.toLowerCase().startsWith(tmpRoot.toLowerCase()),
    `Refused non-temp database target: ${targetPath}`
  );

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getExamSessionsAction,
    getExamSessionByIdAction,
    getComponentsForSessionAction,
    getExamRosterForComponentAction,
    validateSessionCompilationReadinessAction,
    getDivisionRosterAction,
    getDivisionSubmissionsForSessionAction,
    getStudentResultSummariesAction,
    recordStudentMarksAction,
  } = await import("../src/lib/actions/examinations");
  const {
    getCohortForSessionAction,
    getSessionDetailsAction,
    getAttendanceSessionsAction,
    getAttendanceSummaryAction,
    recordAttendanceSessionAction,
  } = await import("../src/lib/actions/attendance");
  const {
    getStudentProfilePhotoStateAction,
    verifyStudentProfilePhotoAction,
  } = await import("../src/lib/actions/profilePhotos");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { unifiedGlobalSearchAction } = await import("../src/lib/actions/search");

  const dbList = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(
    fs.realpathSync(dbList.find((d) => d.file)?.file || ""),
    targetPath,
    "Prisma connected to an unexpected database file!"
  );

  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  assert.equal(integrity[0]?.integrity_check, "ok", "SQLite integrity_check failed");

  console.log("=== Batch 2 Disposable DB Verified ===");
  console.log(`Target: ${targetPath}`);

  let passed = 0;
  let failed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed += 1;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.message : err);
    }
  }

  const randSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const id = (tag: string) => `b2-${tag}-${randSuffix}`;

  // 1. Seed deterministic test fixtures in the disposable copy
  const activeYears = await prisma.academicYear.findMany({
    where: { isCurrent: true, status: "ACTIVE" },
    take: 2,
  });
  assert.equal(activeYears.length, 1, "Expected exactly 1 active current AcademicYear in dev.db copy");
  const activeYear = activeYears[0];

  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `B2-${randSuffix}`,
      name: `Batch 2 Historical Year ${randSuffix}`,
      startDate: new Date("2020-06-01T00:00:00Z"),
      endDate: new Date("2021-05-31T23:59:59Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });

  // Reuse real BSCIT (HOD-allowed) and BSC-HS (HOD-excluded) programmes
  const allowedProg = await prisma.programme.findFirst({ where: { code: "BSCIT" } });
  const excludedProg = await prisma.programme.findFirst({ where: { code: "BSC-HS" } });
  assert.ok(allowedProg, "Expected BSCIT programme in disposable DB copy");
  assert.ok(excludedProg, "Expected BSC-HS programme in disposable DB copy");

  const allowedSem = await prisma.semester.findFirst({ where: { programmeId: allowedProg.id } });
  const excludedSem = await prisma.semester.findFirst({ where: { programmeId: excludedProg.id } });
  assert.ok(allowedSem, "Expected BSCIT semester in disposable DB copy");
  assert.ok(excludedSem, "Expected BSC-HS semester in disposable DB copy");

  const divA = await prisma.division.create({
    data: { id: id("div-a"), name: `B2A-${randSuffix}`, semesterId: allowedSem.id, maxCapacity: 60 },
  });
  const divB = await prisma.division.create({
    data: { id: id("div-b"), name: `B2B-${randSuffix}`, semesterId: allowedSem.id, maxCapacity: 60 },
  });
  const divHs = await prisma.division.create({
    data: { id: id("div-hs"), name: `B2H-${randSuffix}`, semesterId: excludedSem.id, maxCapacity: 60 },
  });

  const subAllowed = await prisma.subject.create({
    data: {
      id: id("sub-ok"),
      code: `B2S${randSuffix}`,
      title: `Batch 2 Allowed Subject ${randSuffix}`,
      semesterId: allowedSem.id,
      credits: 4,
    },
  });
  const subExcluded = await prisma.subject.create({
    data: {
      id: id("sub-hs"),
      code: `B2H${randSuffix}`,
      title: `Batch 2 Excluded Subject ${randSuffix}`,
      semesterId: excludedSem.id,
      credits: 4,
    },
  });

  const dept = await prisma.department.findFirst();
  assert.ok(dept, "Expected at least 1 Department in disposable DB copy");

  const fac1 = await prisma.staff.create({
    data: {
      id: id("fac-1"),
      employeeId: `B2F1-${randSuffix}`,
      fullName: "Batch 2 Faculty Assigned",
      email: `b2fac1-${randSuffix.toLowerCase()}@example.test`,
      phone: "9000000001",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const fac2 = await prisma.staff.create({
    data: {
      id: id("fac-2"),
      employeeId: `B2F2-${randSuffix}`,
      fullName: "Batch 2 Faculty Historical Only",
      email: `b2fac2-${randSuffix.toLowerCase()}@example.test`,
      phone: "9000000002",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2020-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  // fac1 assigned to subAllowed / divA / ACTIVE YEAR
  await prisma.teachingAssignment.create({
    data: {
      id: id("ta-1"),
      staffId: fac1.id,
      subjectId: subAllowed.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      weeklyHours: 4,
    },
  });
  // fac2 assigned to subAllowed / divA / HISTORICAL YEAR ONLY
  await prisma.teachingAssignment.create({
    data: {
      id: id("ta-2"),
      staffId: fac2.id,
      subjectId: subAllowed.id,
      divisionId: divA.id,
      academicYearId: histYear.id,
      weeklyHours: 4,
    },
  });

  const stuA = await prisma.student.create({
    data: {
      id: id("stu-a"),
      rollNumber: `B2RA-${randSuffix}`,
      prn: `B2PA-${randSuffix}`,
      fullName: "Batch 2 Student Div A",
      email: `b2stua-${randSuffix.toLowerCase()}@example.test`,
      phone: "9100000001",
      dob: new Date("2005-05-01T00:00:00Z"),
      gender: "MALE",
      status: "ACTIVE",
    },
  });
  const stuB = await prisma.student.create({
    data: {
      id: id("stu-b"),
      rollNumber: `B2RB-${randSuffix}`,
      prn: `B2PB-${randSuffix}`,
      fullName: "Batch 2 Student Div B",
      email: `b2stub-${randSuffix.toLowerCase()}@example.test`,
      phone: "9100000002",
      dob: new Date("2005-06-01T00:00:00Z"),
      gender: "FEMALE",
      status: "ACTIVE",
    },
  });
  const stuHs = await prisma.student.create({
    data: {
      id: id("stu-hs"),
      rollNumber: `B2RH-${randSuffix}`,
      prn: `B2PH-${randSuffix}`,
      fullName: "Batch 2 Student BSC-HS",
      email: `b2stuhs-${randSuffix.toLowerCase()}@example.test`,
      phone: "9100000003",
      dob: new Date("2005-07-01T00:00:00Z"),
      gender: "FEMALE",
      status: "ACTIVE",
    },
  });

  const enrA = await prisma.enrolment.create({
    data: {
      id: id("enr-a"),
      studentId: stuA.id,
      programmeId: allowedProg.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      status: "ENROLLED",
    },
  });
  const enrB = await prisma.enrolment.create({
    data: {
      id: id("enr-b"),
      studentId: stuB.id,
      programmeId: allowedProg.id,
      semesterId: allowedSem.id,
      divisionId: divB.id,
      academicYearId: activeYear.id,
      status: "ENROLLED",
    },
  });
  await prisma.enrolment.create({
    data: {
      id: id("enr-hs"),
      studentId: stuHs.id,
      programmeId: excludedProg.id,
      semesterId: excludedSem.id,
      divisionId: divHs.id,
      academicYearId: activeYear.id,
      status: "ENROLLED",
    },
  });

  // ExamSession & Component in activeYear for subAllowed
  const examSession = await prisma.examSession.create({
    data: {
      id: id("exam"),
      name: `Batch 2 Exam ${randSuffix}`,
      sessionCode: `B2EX-${randSuffix}`,
      academicYearId: activeYear.id,
      startDate: new Date("2026-10-01T00:00:00Z"),
      endDate: new Date("2026-10-15T00:00:00Z"),
      status: "ONGOING",
    },
  });
  const comp = await prisma.assessmentComponent.create({
    data: {
      id: id("comp"),
      examSessionId: examSession.id,
      subjectId: subAllowed.id,
      name: "Internal Theory",
      componentType: "INTERNAL",
      maxMarks: 50,
    },
  });

  // Create real UserAccounts & real Session tokens for all 4 roles + unlinked student
  const mkUser = async (
    tag: string,
    role: string,
    opts: { staffId?: string; studentId?: string } = {}
  ) => {
    const u = await prisma.userAccount.create({
      data: {
        id: id(`usr-${tag}`),
        email: `b2-${tag}-${randSuffix.toLowerCase()}@example.test`,
        fullName: `Batch 2 ${tag}`,
        passwordHash: "unused-test-hash",
        salt: "unused-test-salt",
        role,
        staffId: opts.staffId ?? null,
        studentId: opts.studentId ?? null,
        isActive: true,
      },
    });
    const { token } = await createSession(u.id);
    return { user: u, token };
  };

  const admin = await mkUser("admin", "SYSTEM_ADMIN");
  const hod = await mkUser("hod", "ACADEMIC_ADMIN");
  const faculty1 = await mkUser("fac1", "FACULTY_MEMBER", { staffId: fac1.id });
  const faculty2 = await mkUser("fac2", "FACULTY_MEMBER", { staffId: fac2.id });
  const studentA = await mkUser("stua", "STUDENT_VIEWER", { studentId: stuA.id });
  const unlinkedStudent = await mkUser("unlinked", "STUDENT_VIEWER");

  // AttendanceSession in activeYear for subAllowed / divA / fac1
  const attSession = await prisma.attendanceSession.create({
    data: {
      id: id("att"),
      sessionDate: new Date("2026-09-10T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      subjectId: subAllowed.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      facultyId: fac1.id,
      recordedById: admin.user.id,
      status: "FINALIZED",
    },
  });
  await prisma.attendanceRecord.create({
    data: {
      id: id("att-rec-a"),
      sessionId: attSession.id,
      studentId: stuA.id,
      enrolmentId: enrA.id,
      status: "PRESENT",
    },
  });

  // Student profile photo docs (in-scope vs out-of-scope)
  const photoAllowed = await prisma.studentDocument.create({
    data: {
      id: id("photo-ok"),
      studentId: stuA.id,
      category: "PHOTOGRAPH",
      originalFileName: "a.jpg",
      mimeType: "image/jpeg",
      fileSize: 1024,
      checksum: "0".repeat(64),
      storageKey: `b2/photo-a-${randSuffix}.jpg`,
      storageProvider: "local",
      status: "PENDING_VERIFICATION",
      uploadedByUserId: admin.user.id,
    },
  });
  const photoExcluded = await prisma.studentDocument.create({
    data: {
      id: id("photo-hs"),
      studentId: stuHs.id,
      category: "PHOTOGRAPH",
      originalFileName: "hs.jpg",
      mimeType: "image/jpeg",
      fileSize: 1024,
      checksum: "1".repeat(64),
      storageKey: `b2/photo-hs-${randSuffix}.jpg`,
      storageProvider: "local",
      status: "PENDING_VERIFICATION",
      uploadedByUserId: admin.user.id,
    },
  });

  // =========================================================================
  // A. EXAMINATION AUTHORIZATION (SEC-01)
  // =========================================================================
  console.log("\n--- A. Examination Authorization (SEC-01) ---");
  await check("Anonymous denied on getExamRosterForComponentAction", async () => {
    setTestSessionToken(null);
    const res = await getExamRosterForComponentAction(comp.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getExamSessionsAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getExamSessionsAction();
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getExamSessionByIdAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getExamSessionByIdAction(examSession.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getComponentsForSessionAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getComponentsForSessionAction(examSession.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getExamRosterForComponentAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getExamRosterForComponentAction(comp.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on validateSessionCompilationReadinessAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await validateSessionCompilationReadinessAction(examSession.id, allowedSem.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getDivisionRosterAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getDivisionRosterAction(comp.id, divA.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied on getDivisionSubmissionsForSessionAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getDivisionSubmissionsForSessionAction(examSession.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER allowed own getStudentResultSummariesAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getStudentResultSummariesAction({ studentId: stuB.id });
    assert.equal(res.success, true);
    // Must never return peer student B's rows
    const rows = (res.data || []) as Array<{ studentId?: string }>;
    assert.ok(rows.every((r) => r.studentId === stuA.id));
  });
  await check("FACULTY_MEMBER (assigned active year) allowed getExamRosterForComponentAction", async () => {
    setTestSessionToken(faculty1.token);
    const res = await getExamRosterForComponentAction(comp.id);
    assert.equal(res.success, true);
  });
  await check("FACULTY_MEMBER (historical year only) denied getExamRosterForComponentAction", async () => {
    setTestSessionToken(faculty2.token);
    const res = await getExamRosterForComponentAction(comp.id);
    assert.equal(res.success, false);
  });
  await check("SYSTEM_ADMIN allowed getExamRosterForComponentAction", async () => {
    setTestSessionToken(admin.token);
    const res = await getExamRosterForComponentAction(comp.id);
    assert.equal(res.success, true);
  });

  // =========================================================================
  // B. ATTENDANCE AUTHORIZATION (SEC-03 & SEC-05)
  // =========================================================================
  console.log("\n--- B. Attendance Authorization (SEC-03 & SEC-05) ---");
  await check("STUDENT_VIEWER denied getCohortForSessionAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getCohortForSessionAction(allowedSem.id, divA.id);
    assert.equal(res.success, false);
  });
  await check("STUDENT_VIEWER denied getSessionDetailsAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getSessionDetailsAction(attSession.id);
    assert.equal(res.success, false);
  });
  await check("Unlinked STUDENT_VIEWER fails closed on getAttendanceSessionsAction", async () => {
    setTestSessionToken(unlinkedStudent.token);
    const res = await getAttendanceSessionsAction({});
    assert.equal(res.success, false);
    assert.equal(res.code, "UNLINKED_STUDENT");
  });
  await check("Unlinked STUDENT_VIEWER fails closed on getAttendanceSummaryAction", async () => {
    setTestSessionToken(unlinkedStudent.token);
    const res = await getAttendanceSummaryAction({});
    assert.equal(res.success, false);
    assert.equal(res.code, "UNLINKED_STUDENT");
  });
  await check("Linked STUDENT_VIEWER allowed own getAttendanceSummaryAction", async () => {
    setTestSessionToken(studentA.token);
    const res = await getAttendanceSummaryAction({ studentId: stuB.id });
    assert.equal(res.success, true);
  });

  const attCountBefore = await prisma.attendanceSession.count();
  await check("FACULTY_MEMBER (fac2 historical year) denied spoofed facultyId bypass — 0 DB writes", async () => {
    setTestSessionToken(faculty2.token);
    const res = await recordAttendanceSessionAction({
      sessionDate: new Date("2026-09-12T00:00:00Z"),
      startTime: "10:00",
      endTime: "11:00",
      subjectId: subAllowed.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      facultyId: fac2.id,
      records: [{ studentId: stuA.id, enrolmentId: enrA.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.attendanceSession.count(), attCountBefore);
  });
  await check("FACULTY_MEMBER (fac1) denied unassigned divB even with own facultyId — 0 DB writes", async () => {
    setTestSessionToken(faculty1.token);
    const res = await recordAttendanceSessionAction({
      sessionDate: new Date("2026-09-12T00:00:00Z"),
      startTime: "11:00",
      endTime: "12:00",
      subjectId: subAllowed.id,
      semesterId: allowedSem.id,
      divisionId: divB.id,
      academicYearId: activeYear.id,
      facultyId: fac1.id,
      records: [{ studentId: stuB.id, enrolmentId: enrB.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.attendanceSession.count(), attCountBefore);
  });
  await check("FACULTY_MEMBER (fac1) denied subject/semester mismatch — 0 DB writes", async () => {
    setTestSessionToken(faculty1.token);
    const res = await recordAttendanceSessionAction({
      sessionDate: new Date("2026-09-12T00:00:00Z"),
      startTime: "12:00",
      endTime: "13:00",
      subjectId: subExcluded.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      facultyId: fac1.id,
      records: [{ studentId: stuA.id, enrolmentId: enrA.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.attendanceSession.count(), attCountBefore);
  });
  await check("FACULTY_MEMBER (fac1) ALLOWED assigned divA active year", async () => {
    setTestSessionToken(faculty1.token);
    const res = await recordAttendanceSessionAction({
      sessionDate: new Date("2026-09-12T00:00:00Z"),
      startTime: "14:00",
      endTime: "15:00",
      subjectId: subAllowed.id,
      semesterId: allowedSem.id,
      divisionId: divA.id,
      academicYearId: activeYear.id,
      facultyId: fac1.id,
      records: [{ studentId: stuA.id, enrolmentId: enrA.id, status: "PRESENT" }],
    });
    assert.equal(res.success, true);
    assert.equal(await prisma.attendanceSession.count(), attCountBefore + 1);
  });

  // =========================================================================
  // C. FACULTY MARKS AUTHORIZATION (SEC-06)
  // =========================================================================
  console.log("\n--- C. Faculty Marks Authorization (SEC-06) ---");
  const marksBefore = await prisma.studentAssessmentEntry.count();
  await check("STUDENT_VIEWER denied recordStudentMarksAction — 0 DB writes", async () => {
    setTestSessionToken(studentA.token);
    const res = await recordStudentMarksAction({
      componentId: comp.id,
      entries: [{ studentId: stuA.id, enrolmentId: enrA.id, marksObtained: 50, entryStatus: "ENTERED" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.studentAssessmentEntry.count(), marksBefore);
  });
  await check("FACULTY_MEMBER (fac2 historical year) denied marks entry — 0 DB writes", async () => {
    setTestSessionToken(faculty2.token);
    const res = await recordStudentMarksAction({
      componentId: comp.id,
      entries: [{ studentId: stuA.id, enrolmentId: enrA.id, marksObtained: 40, entryStatus: "ENTERED" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.studentAssessmentEntry.count(), marksBefore);
  });
  await check("FACULTY_MEMBER (fac1) denied unassigned divB marks entry — 0 DB writes", async () => {
    setTestSessionToken(faculty1.token);
    const res = await recordStudentMarksAction({
      componentId: comp.id,
      entries: [{ studentId: stuB.id, enrolmentId: enrB.id, marksObtained: 40, entryStatus: "ENTERED" }],
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.studentAssessmentEntry.count(), marksBefore);
  });
  await check("FACULTY_MEMBER (fac1) ALLOWED assigned divA active year marks entry", async () => {
    setTestSessionToken(faculty1.token);
    const res = await recordStudentMarksAction({
      componentId: comp.id,
      entries: [{ studentId: stuA.id, enrolmentId: enrA.id, marksObtained: 42, entryStatus: "ENTERED" }],
    });
    assert.equal(res.success, true);
    assert.equal(await prisma.studentAssessmentEntry.count(), marksBefore + 1);
  });

  // =========================================================================
  // D. STUDENT PROFILE-PHOTO SCOPE (SEC-08 / G.7.1)
  // =========================================================================
  console.log("\n--- D. Student Profile-Photo Scope (SEC-08) ---");
  await check("HOD (ACADEMIC_ADMIN) allowed in-scope BSCIT student photo state", async () => {
    setTestSessionToken(hod.token);
    const res = await getStudentProfilePhotoStateAction(stuA.id);
    assert.equal(res.success, true);
  });
  await check("HOD (ACADEMIC_ADMIN) DENIED out-of-scope BSC-HS student photo state", async () => {
    setTestSessionToken(hod.token);
    const res = await getStudentProfilePhotoStateAction(stuHs.id);
    assert.equal(res.success, false);
    assert.equal(res.code, "FORBIDDEN");
  });
  await check("HOD (ACADEMIC_ADMIN) DENIED verify out-of-scope BSC-HS photo — status unchanged", async () => {
    setTestSessionToken(hod.token);
    const res = await verifyStudentProfilePhotoAction(photoExcluded.id, "VERIFIED");
    assert.equal(res.success, false);
    const doc = await prisma.studentDocument.findUniqueOrThrow({ where: { id: photoExcluded.id } });
    assert.equal(doc.status, "PENDING_VERIFICATION");
  });
  await check("STUDENT_VIEWER allowed own photo state, denied peer photo state", async () => {
    setTestSessionToken(studentA.token);
    assert.equal((await getStudentProfilePhotoStateAction(stuA.id)).success, true);
    assert.equal((await getStudentProfilePhotoStateAction(stuB.id)).success, false);
  });
  await check("Unlinked STUDENT_VIEWER denied photo state", async () => {
    setTestSessionToken(unlinkedStudent.token);
    assert.equal((await getStudentProfilePhotoStateAction(stuA.id)).success, false);
  });
  await check("SYSTEM_ADMIN allowed out-of-scope photo state", async () => {
    setTestSessionToken(admin.token);
    assert.equal((await getStudentProfilePhotoStateAction(stuHs.id)).success, true);
    assert.equal(photoAllowed.status, "PENDING_VERIFICATION");
  });

  // =========================================================================
  // E. SEARCH & INVOICE YEAR REGRESSION
  // =========================================================================
  console.log("\n--- E. Search Isolation & Invoice Year Regression ---");
  await check("STUDENT_VIEWER cannot enumerate peer student B via global search", async () => {
    setTestSessionToken(studentA.token);
    const res = await unifiedGlobalSearchAction(stuB.prn);
    assert.equal(res.success, true);
    assert.equal(res.data?.students.length, 0);
  });
  await check("Invoice issuance rejects mismatched FeeStructure academicYearId — 0 DB writes", async () => {
    const invBefore = await prisma.studentFeeInvoice.count();
    const wrongFee = await prisma.feeStructure.create({
      data: {
        id: id("fee-wrong-yr"),
        name: `Batch 2 Wrong Year Fee ${randSuffix}`,
        programmeId: allowedProg.id,
        semesterNumber: allowedSem.semesterNumber,
        academicYearId: histYear.id,
        totalAmount: 1000,
        isActive: true,
      },
    });
    const res = await FeeRepository.generateStudentInvoice(
      {
        studentId: stuA.id,
        enrolmentId: enrA.id,
        feeStructureId: wrongFee.id,
        dueDate: new Date("2026-12-31T00:00:00Z"),
      },
      { id: admin.user.id, role: "SYSTEM_ADMIN" }
    );
    assert.equal(res.success, false);
    assert.equal(res.code, "STRUCTURE_ACADEMIC_YEAR_MISMATCH");
    assert.equal(await prisma.studentFeeInvoice.count(), invBefore);
  });

  setTestSessionToken(null);
  await prisma.$disconnect();

  console.log(`\n=== BATCH 2 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("[BATCH 2 FATAL]", err);
  process.exit(1);
});
