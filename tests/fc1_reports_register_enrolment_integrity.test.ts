/**
 * CampusOS Functional Completion Batch FC-1
 * Verifies ReportsRepository.getStudentAttendanceRegister and getProgrammeEnrolmentReport:
 * 1. DRAFT and CANCELLED attendance sessions are excluded from getStudentAttendanceRegister.
 * 2. Cross-academic-year attendance records (same semesterId, different academicYearId) do not bleed in.
 * 3. EXCUSED records are excluded from the attendance percentage denominator (aligned with
 *    AttendanceRepository.getAttendanceSummary and ReportsRepository.getAttendanceSummaryReport).
 * 4. EXCUSED-only student has 0.0% and isEligibleForExams === false.
 * 5. getProgrammeEnrolmentReport respects academicYearId filtering and counts activeEnrolments
 *    strictly for enrolment.status === "ENROLLED" && student.status === "ACTIVE".
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";

async function run() {
  assert.equal(process.env.APP_ENV, "test", "APP_ENV must be 'test'");
  const dbUrl = process.env.DATABASE_URL || "";
  assert.ok(dbUrl.startsWith("file:"), "DATABASE_URL must be a local file: SQLite URL");
  const targetPath = fs.realpathSync(dbUrl.slice("file:".length));
  const tmpRoot = fs.realpathSync(os.tmpdir());
  assert.ok(targetPath.toLowerCase().startsWith(tmpRoot.toLowerCase()), "Must target OS temp DB");

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
  const {
    getStudentAttendanceRegisterAction,
    getProgrammeEnrolmentReportAction,
  } = await import("../src/lib/actions/reports");

  const dbList = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(dbList.find((d) => d.file)?.file || ""), targetPath);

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

  const tag = crypto.randomBytes(3).toString("hex").toUpperCase();
  const id = (s: string) => `fc1-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `FC1H-${tag}`,
      name: `FC1 Historical AY ${tag}`,
      startDate: new Date("2024-06-01T00:00:00Z"),
      endDate: new Date("2025-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });

  const dept = await prisma.department.findFirstOrThrow();
  const prog = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const sem = await prisma.semester.findFirstOrThrow({ where: { programmeId: prog.id } });
  const div = await prisma.division.create({
    data: { id: id("div"), name: `FC1-${tag}`, semesterId: sem.id, maxCapacity: 40 },
  });
  const sub = await prisma.subject.create({
    data: { id: id("sub"), code: `FC1S${tag}`, title: `FC1 Subject ${tag}`, semesterId: sem.id, credits: 4 },
  });
  const fac = await prisma.staff.create({
    data: {
      id: id("fac"),
      employeeId: `FC1F-${tag}`,
      fullName: `FC1 Faculty ${tag}`,
      email: `fc1fac-${tag.toLowerCase()}@example.test`,
      phone: "9000000601",
      departmentId: dept.id,
      designation: "Lecturer",
      category: "TEACHING",
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  const adminUser = await prisma.userAccount.create({
    data: {
      id: id("adm"),
      email: `fc1adm-${tag.toLowerCase()}@example.test`,
      fullName: `FC1 Admin ${tag}`,
      passwordHash: "unused",
      salt: "unused",
      role: "SYSTEM_ADMIN",
      isActive: true,
    },
  });
  const adminSess = await createSession(adminUser.id);
  setTestSessionToken(adminSess.token);

  // Student A: 1 PRESENT (FINALIZED, activeYear), 1 EXCUSED (FINALIZED, activeYear),
  // 1 ABSENT (DRAFT, activeYear), 1 ABSENT (CANCELLED, activeYear), 1 ABSENT (FINALIZED, histYear)
  const stuA = await prisma.student.create({
    data: {
      id: id("stua"),
      rollNumber: `FC1A-${tag}`,
      prn: `FC1PRNA${tag}`,
      fullName: `FC1 Student A ${tag}`,
      email: `fc1a-${tag.toLowerCase()}@example.test`,
      phone: "9000000611",
      dob: new Date("2005-01-01T00:00:00Z"),
      status: "ACTIVE",
      gender: "FEMALE",
    },
  });
  const enrA = await prisma.enrolment.create({
    data: {
      id: id("enra"),
      studentId: stuA.id,
      academicYearId: activeYear.id,
      programmeId: prog.id,
      semesterId: sem.id,
      divisionId: div.id,
      status: "ENROLLED",
    },
  });

  // Student B: 1 EXCUSED only (FINALIZED, activeYear)
  const stuB = await prisma.student.create({
    data: {
      id: id("stub"),
      rollNumber: `FC1B-${tag}`,
      prn: `FC1PRNB${tag}`,
      fullName: `FC1 Student B ${tag}`,
      email: `fc1b-${tag.toLowerCase()}@example.test`,
      phone: "9000000612",
      dob: new Date("2005-02-01T00:00:00Z"),
      status: "ACTIVE",
      gender: "MALE",
    },
  });
  const enrB = await prisma.enrolment.create({
    data: {
      id: id("enrb"),
      studentId: stuB.id,
      academicYearId: activeYear.id,
      programmeId: prog.id,
      semesterId: sem.id,
      divisionId: div.id,
      status: "ENROLLED",
    },
  });

  // Student C: historical PROMOTED enrolment in histYear (student.status still ACTIVE)
  const stuC = await prisma.student.create({
    data: {
      id: id("stuc"),
      rollNumber: `FC1C-${tag}`,
      prn: `FC1PRNC${tag}`,
      fullName: `FC1 Student C ${tag}`,
      email: `fc1c-${tag.toLowerCase()}@example.test`,
      phone: "9000000613",
      dob: new Date("2005-03-01T00:00:00Z"),
      status: "ACTIVE",
      gender: "MALE",
    },
  });
  await prisma.enrolment.create({
    data: {
      id: id("enrc"),
      studentId: stuC.id,
      academicYearId: histYear.id,
      programmeId: prog.id,
      semesterId: sem.id,
      divisionId: div.id,
      status: "PROMOTED",
    },
  });

  const makeSess = async (suffix: string, ayId: string, status: string, day: string) =>
    prisma.attendanceSession.create({
      data: {
        id: id(`sess-${suffix}`),
        academicYearId: ayId,
        semesterId: sem.id,
        divisionId: div.id,
        subjectId: sub.id,
        facultyId: fac.id,
        sessionDate: new Date(`${day}T00:00:00Z`),
        startTime: "09:00",
        endTime: "10:00",
        status,
        recordedById: adminUser.id,
      },
    });

  const sFin1 = await makeSess("f1", activeYear.id, "FINALIZED", "2026-10-01");
  const sFin2 = await makeSess("f2", activeYear.id, "FINALIZED", "2026-10-02");
  const sDraft = await makeSess("dr", activeYear.id, "DRAFT", "2026-10-03");
  const sCanc = await makeSess("cn", activeYear.id, "CANCELLED", "2026-10-04");
  const sHist = await makeSess("hi", histYear.id, "FINALIZED", "2024-10-01");

  await prisma.attendanceRecord.createMany({
    data: [
      { id: id("r1"), sessionId: sFin1.id, studentId: stuA.id, enrolmentId: enrA.id, status: "PRESENT" },
      { id: id("r2"), sessionId: sFin2.id, studentId: stuA.id, enrolmentId: enrA.id, status: "EXCUSED" },
      { id: id("r3"), sessionId: sDraft.id, studentId: stuA.id, enrolmentId: enrA.id, status: "ABSENT" },
      { id: id("r4"), sessionId: sCanc.id, studentId: stuA.id, enrolmentId: enrA.id, status: "ABSENT" },
      { id: id("r5"), sessionId: sHist.id, studentId: stuA.id, enrolmentId: enrA.id, status: "ABSENT" },
      { id: id("r6"), sessionId: sFin2.id, studentId: stuB.id, enrolmentId: enrB.id, status: "EXCUSED" },
    ],
  });

  await check("getStudentAttendanceRegister excludes DRAFT/CANCELLED & cross-year records and excludes EXCUSED from denominator", async () => {
    const res = await getStudentAttendanceRegisterAction({
      academicYearId: activeYear.id,
      divisionId: div.id,
    });
    assert.equal(res.success, true, res.error);
    const rowA = res.data!.find((r) => r.studentId === stuA.id);
    assert.ok(rowA, "Student A must appear in register");
    assert.equal(rowA.totalSessionsHeld, 2, "Only the 2 FINALIZED active-year sessions should count");
    assert.equal(rowA.sessionsAttended, 1);
    assert.equal(rowA.sessionsAbsent, 0, "DRAFT, CANCELLED, and historical ABSENT must be excluded");
    assert.equal(rowA.sessionsExcused, 1);
    assert.equal(rowA.attendancePercentage, 100.0, "1 PRESENT / (1 PRESENT + 0 ABSENT) = 100%");
    assert.equal(rowA.isEligibleForExams, true);
  });

  await check("getStudentAttendanceRegister marks EXCUSED-only student 0.0% and ineligible", async () => {
    const res = await ReportsRepository.getStudentAttendanceRegister({
      academicYearId: activeYear.id,
      divisionId: div.id,
    });
    assert.equal(res.success, true, res.error);
    const rowB = res.data!.find((r) => r.studentId === stuB.id);
    assert.ok(rowB, "Student B must appear in register");
    assert.equal(rowB.totalSessionsHeld, 1);
    assert.equal(rowB.sessionsAttended, 0);
    assert.equal(rowB.sessionsExcused, 1);
    assert.equal(rowB.attendancePercentage, 0);
    assert.equal(rowB.isEligibleForExams, false);
  });

  await check("getStudentAttendanceRegister matches getAttendanceSummaryReport rate for Student A", async () => {
    const summaryRes = await ReportsRepository.getAttendanceSummaryReport({
      academicYearId: activeYear.id,
      divisionId: div.id,
    });
    assert.equal(summaryRes.success, true);
    const row = summaryRes.data!.find((r) => r.subjectCode === sub.code);
    assert.ok(row, "Summary row for subject must exist");
    // Overall: 1 PRESENT, 0 ABSENT, 2 EXCUSED => 100.0%
    assert.equal(row.averageAttendanceRate, 100.0);
    assert.equal(row.excusedCount, 2);
  });

  await check("getProgrammeEnrolmentReport scopes by academicYearId and ignores PROMOTED in activeEnrolments", async () => {
    const histRes = await getProgrammeEnrolmentReportAction({ academicYearId: histYear.id });
    assert.equal(histRes.success, true, histRes.error);
    const histProg = histRes.data!.find((p) => p.programmeId === prog.id);
    assert.ok(histProg, "Programme must exist in historical report");
    assert.equal(histProg.totalEnrolled, 1, "Only Student C was enrolled in histYear");
    assert.equal(histProg.activeEnrolments, 0, "PROMOTED enrolment must not count as active");

    const activeRes = await getProgrammeEnrolmentReportAction({ academicYearId: activeYear.id });
    assert.equal(activeRes.success, true, activeRes.error);
    const activeProg = activeRes.data!.find((p) => p.programmeId === prog.id);
    assert.ok(activeProg);
    // All activeYear enrolments must be >= our 2 newly created ENROLLED students
    assert.ok(activeProg.activeEnrolments >= 2);
    // And Student C (PROMOTED in histYear only) must not increase activeRes vs activeEnrolments count
    const rawActiveCount = await prisma.enrolment.findMany({
      where: { programmeId: prog.id, academicYearId: activeYear.id, status: "ENROLLED", student: { status: "ACTIVE" } },
      distinct: ["studentId"],
      select: { studentId: true },
    });
    assert.equal(activeProg.activeEnrolments, rawActiveCount.length);
  });

  console.log(`\nFC-1 Summary: ${passed} PASSED, ${failed} FAILED`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FC-1 Fatal Error:", err);
  process.exit(1);
});
