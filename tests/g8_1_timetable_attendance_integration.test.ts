/**
 * CampusOS G.8.1 — Timetable ↔ Teaching Assignment ↔ Attendance Relational Integrity
 *
 * Tests valid workflows, missing relationships, invalid hierarchy, duplicates,
 * cross-year mismatches, unauthorized access, downstream student visibility,
 * and zero DB writes on every rejected operation against a fresh disposable DB copy.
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
  const { createTimetableEntryAction } = await import("../src/lib/actions/timetable");
  const { recordAttendanceSessionAction, getAttendanceSummaryAction, getCohortForSessionAction } = await import("../src/lib/actions/attendance");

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
  const id = (s: string) => `g81-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `HIST-${tag}`,
      name: `Historical AY ${tag}`,
      startDate: new Date("2024-06-01T00:00:00Z"),
      endDate: new Date("2025-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });

  const dept = await prisma.department.findFirstOrThrow();
  const prog = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const sem = await prisma.semester.findFirstOrThrow({ where: { programmeId: prog.id } });
  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `G81A-${tag}`, semesterId: sem.id, maxCapacity: 60 } });
  const divB = await prisma.division.create({ data: { id: id("div-b"), name: `G81B-${tag}`, semesterId: sem.id, maxCapacity: 60 } });
  const sub1 = await prisma.subject.create({ data: { id: id("sub-1"), code: `G81S1${tag}`, title: `G81 Subject 1 ${tag}`, semesterId: sem.id, credits: 4 } });
  const sub2 = await prisma.subject.create({ data: { id: id("sub-2"), code: `G81S2${tag}`, title: `G81 Subject 2 ${tag}`, semesterId: sem.id, credits: 4 } });

  const fac1 = await prisma.staff.create({
    data: {
      id: id("fac-1"),
      employeeId: `G81F1-${tag}`,
      fullName: `G81 Faculty 1 ${tag}`,
      email: `g81fac1-${tag.toLowerCase()}@example.test`,
      phone: "9000000201",
      designation: "Lecturer",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const fac2 = await prisma.staff.create({
    data: {
      id: id("fac-2"),
      employeeId: `G81F2-${tag}`,
      fullName: `G81 Faculty 2 ${tag}`,
      email: `g81fac2-${tag.toLowerCase()}@example.test`,
      phone: "9000000202",
      designation: "Lecturer",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  const taActive = await prisma.teachingAssignment.create({
    data: { id: id("ta-act"), staffId: fac1.id, subjectId: sub1.id, divisionId: divA.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });
  const taHist = await prisma.teachingAssignment.create({
    data: { id: id("ta-hist"), staffId: fac2.id, subjectId: sub2.id, divisionId: divB.id, academicYearId: histYear.id, weeklyHours: 4 },
  });
  const histSlot = await prisma.timetableEntry.create({
    data: {
      id: id("tt-hist"),
      academicYearId: histYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      room: `R-G81-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });
  const cancelledSlot = await prisma.timetableEntry.create({
    data: {
      id: id("tt-canc"),
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "TUESDAY",
      startTime: "10:00",
      endTime: "11:00",
      room: `R-G81-${tag}`,
      sessionType: "THEORY",
      status: "CANCELLED",
    },
  });

  const stuActive = await prisma.student.create({
    data: {
      id: id("stu-act"),
      prn: `G81P1${tag}`,
      rollNumber: `G81-01-${tag}`,
      fullName: `G81 Active Student ${tag}`,
      gender: "FEMALE",
      dob: new Date("2005-03-10T00:00:00Z"),
      email: `g81s1-${tag.toLowerCase()}@example.test`,
      phone: "9000000211",
      status: "ACTIVE",
    },
  });
  const stuHist = await prisma.student.create({
    data: {
      id: id("stu-hist"),
      prn: `G81P2${tag}`,
      rollNumber: `G81-02-${tag}`,
      fullName: `G81 Hist Student ${tag}`,
      gender: "MALE",
      dob: new Date("2004-03-10T00:00:00Z"),
      email: `g81s2-${tag.toLowerCase()}@example.test`,
      phone: "9000000212",
      status: "ACTIVE",
    },
  });

  const enrActive = await prisma.enrolment.create({
    data: {
      id: id("enr-act"),
      studentId: stuActive.id,
      academicYearId: activeYear.id,
      programmeId: prog.id,
      semesterId: sem.id,
      divisionId: divA.id,
      status: "ENROLLED",
    },
  });
  const enrHist = await prisma.enrolment.create({
    data: {
      id: id("enr-hist"),
      studentId: stuHist.id,
      academicYearId: histYear.id,
      programmeId: prog.id,
      semesterId: sem.id,
      divisionId: divA.id,
      status: "ENROLLED",
    },
  });

  const adminUser = await prisma.userAccount.create({
    data: { id: id("u-adm"), email: `g81adm-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "SYSTEM_ADMIN", fullName: "G81 Admin", isActive: true },
  });
  const fac1User = await prisma.userAccount.create({
    data: { id: id("u-f1"), email: `g81uf1-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", fullName: "G81 Fac1", staffId: fac1.id, isActive: true },
  });
  const stuUser = await prisma.userAccount.create({
    data: { id: id("u-s1"), email: `g81us1-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", fullName: "G81 Stu1", studentId: stuActive.id, isActive: true },
  });

  const admTok = (await createSession(adminUser.id)).token;
  const fac1Tok = (await createSession(fac1User.id)).token;
  const stuTok = (await createSession(stuUser.id)).token;

  let activeSlotId = "";

  console.log("\n--- G.8.1 Timetable <-> TeachingAssignment Integration ---");

  await check("Rejects historical-year TeachingAssignment on active-year timetable — 0 DB writes", async () => {
    setTestSessionToken(admTok);
    const before = await prisma.timetableEntry.count();
    const res = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divB.id,
      subjectId: sub2.id,
      teachingAssignmentId: taHist.id,
      dayOfWeek: "WEDNESDAY",
      startTime: "11:00",
      endTime: "12:00",
      room: `R-G81-${tag}`,
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "ASSIGNMENT_YEAR_MISMATCH");
    assert.equal(await prisma.timetableEntry.count(), before);
  });

  await check("Rejects division-restricted TeachingAssignment scheduled cohort-wide — 0 DB writes", async () => {
    setTestSessionToken(admTok);
    const before = await prisma.timetableEntry.count();
    const res = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: null,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "THURSDAY",
      startTime: "09:00",
      endTime: "10:00",
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "ASSIGNMENT_DIVISION_MISMATCH");
    assert.equal(await prisma.timetableEntry.count(), before);
  });

  await check("Historical-year slot on Monday 09:00-10:00 does NOT falsely block active-year slot", async () => {
    setTestSessionToken(admTok);
    const res = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      room: `R-G81-${tag}`,
    });
    assert.equal(res.success, true, res.error || "Expected active-year slot to succeed");
    activeSlotId = (res.data as { id: string }).id;
  });

  await check("Rejects duplicate active-year timetable slot — 0 DB writes", async () => {
    setTestSessionToken(admTok);
    const before = await prisma.timetableEntry.count();
    const res = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "DUPLICATE_TIMETABLE_ALLOCATION");
    assert.equal(await prisma.timetableEntry.count(), before);
  });

  await check("Unauthorized FACULTY_MEMBER and STUDENT_VIEWER denied timetable create — 0 DB writes", async () => {
    const before = await prisma.timetableEntry.count();
    setTestSessionToken(fac1Tok);
    const r1 = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "FRIDAY",
      startTime: "14:00",
      endTime: "15:00",
    });
    assert.equal(r1.success, false);

    setTestSessionToken(stuTok);
    const r2 = await createTimetableEntryAction({
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: taActive.id,
      dayOfWeek: "FRIDAY",
      startTime: "14:00",
      endTime: "15:00",
    });
    assert.equal(r2.success, false);
    assert.equal(await prisma.timetableEntry.count(), before);
  });

  console.log("\n--- G.8.1 Timetable <-> Attendance <-> Student Summary Integration ---");

  await check("Rejects missing timetableEntryId — 0 DB writes", async () => {
    setTestSessionToken(fac1Tok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: `missing-${tag}`,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_ENTRY_NOT_FOUND");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("Rejects CANCELLED timetableEntryId — 0 DB writes", async () => {
    setTestSessionToken(fac1Tok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: cancelledSlot.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-22",
      startTime: "10:00",
      endTime: "11:00",
      status: "FINALIZED",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_ENTRY_CANCELLED");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("Rejects cross-year timetableEntryId — 0 DB writes", async () => {
    setTestSessionToken(fac1Tok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: histSlot.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_YEAR_MISMATCH");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("Rejects mismatched division/faculty against timetable slot — 0 DB writes", async () => {
    setTestSessionToken(admTok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: activeSlotId,
      semesterId: sem.id,
      divisionId: divB.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_ENTRY_MISMATCH");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("Rejects historical-year enrolled student in active-year session — 0 DB writes", async () => {
    setTestSessionToken(fac1Tok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: activeSlotId,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuHist.id, enrolmentId: enrHist.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "CROSS_COHORT_STUDENT_REJECTED");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("Rejects mismatched session weekday against timetable dayOfWeek — 0 DB writes", async () => {
    setTestSessionToken(fac1Tok);
    const before = await prisma.attendanceSession.count();
    const res = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: activeSlotId, // MONDAY
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-22", // Tuesday
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_DAY_MISMATCH");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("getCohortForSessionAction defaults to active year, preserves historical year, and rejects invalid year", async () => {
    setTestSessionToken(admTok);
    const activeRes = await getCohortForSessionAction(sem.id, divA.id);
    assert.equal(activeRes.success, true);
    const activeIds = (activeRes.data as Array<{ studentId: string }>).map((r) => r.studentId);
    assert.ok(activeIds.includes(stuActive.id));
    assert.ok(!activeIds.includes(stuHist.id));

    const histRes = await getCohortForSessionAction(sem.id, divA.id, histYear.id);
    assert.equal(histRes.success, true);
    const histIds = (histRes.data as Array<{ studentId: string }>).map((r) => r.studentId);
    assert.ok(histIds.includes(stuHist.id));
    assert.ok(!histIds.includes(stuActive.id));

    const badRes = await getCohortForSessionAction(sem.id, divA.id, `invalid-year-${tag}`);
    assert.equal(badRes.success, false);
    assert.equal(badRes.code, "INVALID_ACADEMIC_YEAR");
  });

  await check("Valid linked workflow succeeds, rejects duplicate session, and student summary reconciles", async () => {
    setTestSessionToken(fac1Tok);
    const rec = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: activeSlotId,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      topicCovered: "G.8.1 Integration Check",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(rec.success, true, rec.error || "Expected valid attendance session to succeed");

    // Duplicate finalized session on same slot+date rejected
    const beforeDup = await prisma.attendanceSession.count();
    const dup = await recordAttendanceSessionAction({
      academicYearId: activeYear.id,
      timetableEntryId: activeSlotId,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      facultyId: fac1.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuActive.id, enrolmentId: enrActive.id, status: "PRESENT" }],
    });
    assert.equal(dup.success, false);
    assert.equal(dup.code, "DUPLICATE_ATTENDANCE_SESSION");
    assert.equal(await prisma.attendanceSession.count(), beforeDup);

    // Downstream student portal summary visibility
    setTestSessionToken(stuTok);
    const sum = await getAttendanceSummaryAction({ academicYearId: activeYear.id });
    assert.equal(sum.success, true, sum.error || "Expected student attendance summary to load");
    const summaryData = sum.data as { totalConductedSessions: number; presentCount: number; attendanceRate: number };
    assert.equal(summaryData.totalConductedSessions, 1);
    assert.equal(summaryData.presentCount, 1);
    assert.equal(summaryData.attendanceRate, 100);
  });

  setTestSessionToken(null);
  await prisma.$disconnect();
  console.log(`\n=== G.8.1 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
