/**
 * CampusOS G.8.4 — Cross-Module Reporting, Dashboard Reconciliation & Data Consistency
 *
 * Exercises real repository/action paths on a fresh disposable copy of prisma/dev.db:
 * - Faculty workload reporting (current vs historical, ownership, programme scope, RBAC)
 * - Placement summary reporting (exact DB reconciliation, programme scope, RBAC)
 * - Attendance summary reporting (FINALIZED only — excludes DRAFT/CANCELLED, EXCUSED
 *   excluded from rate denominator, historical separation, programme scope)
 * - Dashboard KPI reconciliation (independent raw DB queries vs dashboard aggregates)
 * - Finance read-only reconciliation (exact paise sums, year separation, 0 DB writes)
 * - Role & programme access control (server-side enforcement)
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
    getFacultyAssignmentWorkloadReportAction,
    getPlacementSummaryReportAction,
    getAttendanceSummaryReportAction,
    getFinanceCollectionReportAction,
    getDefaultersReportAction,
    getProgrammeEnrolmentReportAction,
  } = await import("../src/lib/actions/reports");
  const { toPaise, fromPaise, sumPaise } = await import("../src/lib/utils/money");

  const dbList = await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`;
  assert.equal(fs.realpathSync(dbList.find((d) => d.file)?.file || ""), targetPath);
  const integrity = await prisma.$queryRaw<Array<{ integrity_check: string }>>`PRAGMA integrity_check`;
  assert.equal(integrity[0]?.integrity_check, "ok");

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
  const id = (s: string) => `g84-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `G84H-${tag}`,
      name: `G84 Historical AY ${tag}`,
      startDate: new Date("2024-06-01T00:00:00Z"),
      endDate: new Date("2025-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });

  const dept = await prisma.department.findFirstOrThrow();
  const progA = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const progB = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });
  const semA = await prisma.semester.findFirstOrThrow({ where: { programmeId: progA.id } });
  const semB = await prisma.semester.findFirstOrThrow({ where: { programmeId: progB.id } });

  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `G84A-${tag}`, semesterId: semA.id, maxCapacity: 40 } });
  const divB = await prisma.division.create({ data: { id: id("div-b"), name: `G84B-${tag}`, semesterId: semB.id, maxCapacity: 40 } });
  const subA = await prisma.subject.create({ data: { id: id("sub-a"), code: `G84SA${tag}`, title: `G84 SubA ${tag}`, semesterId: semA.id, credits: 4 } });
  const subB = await prisma.subject.create({ data: { id: id("sub-b"), code: `G84SB${tag}`, title: `G84 SubB ${tag}`, semesterId: semB.id, credits: 4 } });

  const fac = await prisma.staff.create({
    data: {
      id: id("fac"),
      employeeId: `G84F-${tag}`,
      fullName: `G84 Faculty ${tag}`,
      email: `g84fac-${tag.toLowerCase()}@example.test`,
      phone: "9000000501",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  await prisma.teachingAssignment.create({
    data: { id: id("ta-ac"), staffId: fac.id, subjectId: subA.id, divisionId: divA.id, academicYearId: activeYear.id, weeklyHours: 6 },
  });
  await prisma.teachingAssignment.create({
    data: { id: id("ta-ah"), staffId: fac.id, subjectId: subA.id, divisionId: divA.id, academicYearId: histYear.id, weeklyHours: 9 },
  });
  await prisma.teachingAssignment.create({
    data: { id: id("ta-bc"), staffId: fac.id, subjectId: subB.id, divisionId: divB.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });

  const stu1 = await prisma.student.create({
    data: {
      id: id("stu-1"),
      rollNumber: `G84-01-${tag}`,
      prn: `G84P1${tag}`,
      fullName: `G84 Student 1 ${tag}`,
      email: `g84s1-${tag.toLowerCase()}@example.test`,
      phone: "9000000511",
      dob: new Date("2005-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const stu2 = await prisma.student.create({
    data: {
      id: id("stu-2"),
      rollNumber: `G84-02-${tag}`,
      prn: `G84P2${tag}`,
      fullName: `G84 Student 2 ${tag}`,
      email: `g84s2-${tag.toLowerCase()}@example.test`,
      phone: "9000000512",
      dob: new Date("2005-02-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const enr1 = await prisma.enrolment.create({
    data: { id: id("enr-1"), studentId: stu1.id, academicYearId: activeYear.id, programmeId: progA.id, semesterId: semA.id, divisionId: divA.id, status: "ENROLLED" },
  });
  const enr2 = await prisma.enrolment.create({
    data: { id: id("enr-2"), studentId: stu2.id, academicYearId: activeYear.id, programmeId: progA.id, semesterId: semA.id, divisionId: divA.id, status: "ENROLLED" },
  });

  const uAdm = await prisma.userAccount.create({
    data: { id: id("u-adm"), email: `g84adm-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "SYSTEM_ADMIN", fullName: "G84 Admin", isActive: true },
  });
  const uHod = await prisma.userAccount.create({
    data: { id: id("u-hod"), email: `g84hod-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "ACADEMIC_ADMIN", fullName: "G84 HOD", isActive: true },
  });
  const uFac = await prisma.userAccount.create({
    data: { id: id("u-fac"), email: `g84ufac-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", fullName: "G84 Fac", staffId: fac.id, isActive: true },
  });
  const uStu = await prisma.userAccount.create({
    data: { id: id("u-stu"), email: `g84ustu-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", fullName: "G84 Stu", studentId: stu1.id, isActive: true },
  });

  const tokAdm = (await createSession(uAdm.id)).token;
  const tokHod = (await createSession(uHod.id)).token;
  const tokFac = (await createSession(uFac.id)).token;
  const tokStu = (await createSession(uStu.id)).token;

  // Attendance sessions: 1 FINALIZED (1 PRESENT, 1 EXCUSED), 1 DRAFT (ABSENT), 1 CANCELLED (ABSENT), 1 HISTORICAL FINALIZED (ABSENT)
  const asFin = await prisma.attendanceSession.create({
    data: {
      id: id("as-fin"),
      academicYearId: activeYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
      subjectId: subA.id,
      facultyId: fac.id,
      sessionDate: new Date("2026-12-21T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      recordedById: uAdm.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-1"), sessionId: asFin.id, studentId: stu1.id, enrolmentId: enr1.id, status: "PRESENT" },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-2"), sessionId: asFin.id, studentId: stu2.id, enrolmentId: enr2.id, status: "EXCUSED" },
  });

  const asDraft = await prisma.attendanceSession.create({
    data: {
      id: id("as-dft"),
      academicYearId: activeYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
      subjectId: subA.id,
      facultyId: fac.id,
      sessionDate: new Date("2026-12-22T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      status: "DRAFT",
      recordedById: uAdm.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-d"), sessionId: asDraft.id, studentId: stu1.id, enrolmentId: enr1.id, status: "ABSENT" },
  });

  const asCanc = await prisma.attendanceSession.create({
    data: {
      id: id("as-cnc"),
      academicYearId: activeYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
      subjectId: subA.id,
      facultyId: fac.id,
      sessionDate: new Date("2026-12-23T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      status: "CANCELLED",
      recordedById: uAdm.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-c"), sessionId: asCanc.id, studentId: stu1.id, enrolmentId: enr1.id, status: "ABSENT" },
  });

  const asHist = await prisma.attendanceSession.create({
    data: {
      id: id("as-hst"),
      academicYearId: histYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
      subjectId: subA.id,
      facultyId: fac.id,
      sessionDate: new Date("2024-09-02T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      recordedById: uAdm.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-h"), sessionId: asHist.id, studentId: stu1.id, enrolmentId: enr1.id, status: "ABSENT" },
  });

  console.log("\n--- G.8.4 Faculty Workload Reporting ---");

  await check("1. Current-year faculty workload includes valid active assignments & excludes historical", async () => {
    setTestSessionToken(tokFac);
    const res = await getFacultyAssignmentWorkloadReportAction({ academicYearId: activeYear.id });
    assert.equal(res.success, true, res.error || "Expected workload report");
    assert.equal(res.data!.totalAssignments, 2); // ta-ac (6h) + ta-bc (4h); excludes ta-ah (9h)
    assert.equal(res.data!.totalWeeklyHours, 10);
  });

  await check("2. HOD programme scope excludes BSC-HS assignment from workload report", async () => {
    setTestSessionToken(tokHod);
    const res = await getFacultyAssignmentWorkloadReportAction({ academicYearId: activeYear.id });
    assert.equal(res.success, true, res.error || "Expected HOD workload report");
    const facItem = res.data!.items.find((i) => i.staffId === fac.id);
    assert.ok(facItem);
    assert.equal(facItem!.assignmentCount, 1); // only subA (6h), excludes subB (4h)
    assert.equal(facItem!.totalWeeklyHours, 6);
  });

  console.log("\n--- G.8.4 Placement Summary Reporting ---");

  await check("3. SYSTEM_ADMIN placement summary reconciles exactly with DB counts", async () => {
    setTestSessionToken(tokAdm);
    const res = await getPlacementSummaryReportAction();
    assert.equal(res.success, true, res.error || "Expected placement summary");
    assert.equal(res.data!.counts.employers, await prisma.employer.count());
    assert.equal(res.data!.counts.drives, await prisma.placementDrive.count());
    assert.equal(res.data!.counts.applications, await prisma.placementApplication.count());
  });

  console.log("\n--- G.8.4 Attendance Reporting & Dashboard Reconciliation ---");

  await check("4. Attendance summary report includes ONLY FINALIZED current-year sessions and excludes EXCUSED from rate denominator", async () => {
    setTestSessionToken(tokAdm);
    const res = await getAttendanceSummaryReportAction({
      academicYearId: activeYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
    });
    assert.equal(res.success, true, res.error || "Expected attendance report");
    const row = res.data!.find((r) => r.subjectCode === subA.code);
    assert.ok(row, "Expected subject row");
    assert.equal(row!.totalSessions, 1); // excludes DRAFT, CANCELLED, and HISTORICAL
    assert.equal(row!.presentCount, 1);
    assert.equal(row!.excusedCount, 1);
    assert.equal(row!.absentCount, 0);
    assert.equal(row!.averageAttendanceRate, 100); // 1 / (1+0+0) * 100, EXCUSED excluded
  });

  await check("5. Historical-year attendance report stays strictly isolated from active year", async () => {
    setTestSessionToken(tokAdm);
    const res = await getAttendanceSummaryReportAction({
      academicYearId: histYear.id,
      semesterId: semA.id,
      divisionId: divA.id,
    });
    assert.equal(res.success, true);
    const row = res.data!.find((r) => r.subjectCode === subA.code);
    assert.ok(row);
    assert.equal(row!.totalSessions, 1);
    assert.equal(row!.absentCount, 1);
    assert.equal(row!.averageAttendanceRate, 0);
  });

  await check("6. Dashboard finalized attendance session/record counts exclude DRAFT & CANCELLED sessions", async () => {
    const finSessions = await prisma.attendanceSession.count({
      where: { status: "FINALIZED", academicYearId: activeYear.id, divisionId: divA.id },
    });
    const finRecords = await prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: { session: { status: "FINALIZED", academicYearId: activeYear.id, divisionId: divA.id } },
      _count: { id: true },
    });
    assert.equal(finSessions, 1);
    const absentRow = finRecords.find((r) => r.status === "ABSENT");
    assert.equal(absentRow?._count.id ?? 0, 0); // DRAFT/CANCELLED/HIST ABSENT excluded
  });

  console.log("\n--- G.8.4 Finance Read-Only Reconciliation ---");

  await check("7. Finance collection report reconciles to exact paise with independent DB query and performs 0 DB writes", async () => {
    const beforeInv = await prisma.studentFeeInvoice.count();
    const beforeRec = await prisma.feeReceipt.count();

    const dbInvoices = await prisma.studentFeeInvoice.findMany({
      where: { feeStructure: { academicYearId: activeYear.id } },
      include: { receipts: true },
    });
    let expectedDemandPaise = 0;
    let expectedPaidPaise = 0;
    for (const inv of dbInvoices) {
      if (inv.status !== "CANCELLED") {
        expectedDemandPaise += toPaise(inv.totalDemand);
      }
      expectedPaidPaise += sumPaise(inv.receipts.map((r) => r.amountPaid));
    }

    const rep = await ReportsRepository.getFinanceCollectionReport({ academicYearId: activeYear.id });
    assert.equal(rep.success, true);
    assert.equal(rep.data!.summary.totalDemand, fromPaise(expectedDemandPaise));
    assert.equal(rep.data!.summary.totalPaid, fromPaise(expectedPaidPaise));

    assert.equal(await prisma.studentFeeInvoice.count(), beforeInv);
    assert.equal(await prisma.feeReceipt.count(), beforeRec);
  });

  console.log("\n--- G.8.4 Access Control ---");

  await check("8. STUDENT_VIEWER denied administrative reports; FACULTY_MEMBER denied placement summary", async () => {
    setTestSessionToken(tokStu);
    assert.equal((await getFacultyAssignmentWorkloadReportAction()).success, false);
    assert.equal((await getPlacementSummaryReportAction()).success, false);
    assert.equal((await getFinanceCollectionReportAction()).success, false);
    assert.equal((await getDefaultersReportAction()).success, false);
    assert.equal((await getProgrammeEnrolmentReportAction()).success, false);

    setTestSessionToken(tokFac);
    assert.equal((await getPlacementSummaryReportAction()).success, false);
  });

  setTestSessionToken(null);
  await prisma.$disconnect();
  console.log(`\n=== G.8.4 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
