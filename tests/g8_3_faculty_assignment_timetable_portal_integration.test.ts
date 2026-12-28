/**
 * CampusOS G.8.3 — Faculty → TeachingAssignment → Timetable → Faculty Portal Integration
 *
 * Tests assignment ownership & year scoping, enrolled-count year isolation, timetable
 * current-vs-historical isolation, class roster year scoping & ownership, attendance
 * recording boundaries (other faculty, historical assignment, cancelled/mismatched slot,
 * cross-year student, duplicate finalized lock), session details ownership, and zero DB
 * writes on every rejected operation against a fresh disposable copy of prisma/dev.db.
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
  const {
    getFacultySelfTeachingAssignments,
    getFacultySelfTimetable,
    getFacultyClassRoster,
    getFacultyAttendanceSessions,
    recordFacultyAttendanceSessionAction,
    getFacultyAttendanceSessionDetailsAction,
  } = await import("../src/lib/actions/portalFaculty");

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
  const id = (s: string) => `g83-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `G83H-${tag}`,
      name: `G83 Historical AY ${tag}`,
      startDate: new Date("2024-06-01T00:00:00Z"),
      endDate: new Date("2025-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });

  const dept = await prisma.department.findFirstOrThrow();
  const prog = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const sem = await prisma.semester.findFirstOrThrow({ where: { programmeId: prog.id } });
  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `G83A-${tag}`, semesterId: sem.id, maxCapacity: 40 } });
  const divB = await prisma.division.create({ data: { id: id("div-b"), name: `G83B-${tag}`, semesterId: sem.id, maxCapacity: 40 } });
  const sub1 = await prisma.subject.create({ data: { id: id("sub-1"), code: `G83S1${tag}`, title: `G83 Sub1 ${tag}`, semesterId: sem.id, credits: 4 } });
  const sub2 = await prisma.subject.create({ data: { id: id("sub-2"), code: `G83S2${tag}`, title: `G83 Sub2 ${tag}`, semesterId: sem.id, credits: 4 } });

  const fac1 = await prisma.staff.create({
    data: {
      id: id("fac-1"),
      employeeId: `G83F1-${tag}`,
      fullName: `G83 Faculty One ${tag}`,
      email: `g83f1-${tag.toLowerCase()}@example.test`,
      phone: "9000000401",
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
      employeeId: `G83F2-${tag}`,
      fullName: `G83 Faculty Two ${tag}`,
      email: `g83f2-${tag.toLowerCase()}@example.test`,
      phone: "9000000402",
      designation: "Lecturer",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  // Active assignment for fac1 (divA, sub1)
  const ta1Active = await prisma.teachingAssignment.create({
    data: { id: id("ta1-act"), staffId: fac1.id, subjectId: sub1.id, divisionId: divA.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });
  // Historical assignment for fac1 (divA, sub1)
  const ta1Hist = await prisma.teachingAssignment.create({
    data: { id: id("ta1-hist"), staffId: fac1.id, subjectId: sub1.id, divisionId: divA.id, academicYearId: histYear.id, weeklyHours: 4 },
  });
  // Active assignment for fac2 (divB, sub2)
  const ta2Active = await prisma.teachingAssignment.create({
    data: { id: id("ta2-act"), staffId: fac2.id, subjectId: sub2.id, divisionId: divB.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });

  // Timetable entries
  const slotActive = await prisma.timetableEntry.create({
    data: {
      id: id("tt-act"),
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: ta1Active.id,
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      room: `A-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });
  const slotCancelled = await prisma.timetableEntry.create({
    data: {
      id: id("tt-canc"),
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: ta1Active.id,
      dayOfWeek: "WEDNESDAY",
      startTime: "10:00",
      endTime: "11:00",
      room: `C-${tag}`,
      sessionType: "THEORY",
      status: "CANCELLED",
    },
  });
  const slotHist = await prisma.timetableEntry.create({
    data: {
      id: id("tt-hist"),
      academicYearId: histYear.id,
      semesterId: sem.id,
      divisionId: divA.id,
      subjectId: sub1.id,
      teachingAssignmentId: ta1Hist.id,
      dayOfWeek: "THURSDAY",
      startTime: "11:00",
      endTime: "12:00",
      room: `H-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });
  const slotFac2 = await prisma.timetableEntry.create({
    data: {
      id: id("tt-f2"),
      academicYearId: activeYear.id,
      semesterId: sem.id,
      divisionId: divB.id,
      subjectId: sub2.id,
      teachingAssignmentId: ta2Active.id,
      dayOfWeek: "TUESDAY",
      startTime: "13:00",
      endTime: "14:00",
      room: `B-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });

  // Students: 1 active-year in divA, 1 historical-year in divA
  const stuAct = await prisma.student.create({
    data: {
      id: id("stu-act"),
      rollNumber: `G83-01-${tag}`,
      prn: `G83P1${tag}`,
      fullName: `G83 Active Student ${tag}`,
      email: `g83s1-${tag.toLowerCase()}@example.test`,
      phone: "9000000411",
      dob: new Date("2005-06-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const stuHist = await prisma.student.create({
    data: {
      id: id("stu-hist"),
      rollNumber: `G83-02-${tag}`,
      prn: `G83P2${tag}`,
      fullName: `G83 Hist Student ${tag}`,
      email: `g83s2-${tag.toLowerCase()}@example.test`,
      phone: "9000000412",
      dob: new Date("2004-06-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  await prisma.enrolment.create({
    data: { id: id("enr-act"), studentId: stuAct.id, academicYearId: activeYear.id, programmeId: prog.id, semesterId: sem.id, divisionId: divA.id, status: "ENROLLED" },
  });
  await prisma.enrolment.create({
    data: { id: id("enr-hist"), studentId: stuHist.id, academicYearId: histYear.id, programmeId: prog.id, semesterId: sem.id, divisionId: divA.id, status: "ENROLLED" },
  });

  // Users
  const uFac1 = await prisma.userAccount.create({
    data: { id: id("u-f1"), email: `g83uf1-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", fullName: "G83 Fac1", staffId: fac1.id, isActive: true },
  });
  const uFac2 = await prisma.userAccount.create({
    data: { id: id("u-f2"), email: `g83uf2-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", fullName: "G83 Fac2", staffId: fac2.id, isActive: true },
  });
  const uUnl = await prisma.userAccount.create({
    data: { id: id("u-unl"), email: `g83unl-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", fullName: "G83 Unlinked", isActive: true },
  });

  const tokFac1 = (await createSession(uFac1.id)).token;
  const tokFac2 = (await createSession(uFac2.id)).token;
  const tokUnl = (await createSession(uUnl.id)).token;

  console.log("\n--- G.8.3 TeachingAssignment & Enrolled Count Isolation ---");

  await check("1. Faculty Portal returns only own active-year assignments with year-scoped student count", async () => {
    setTestSessionToken(tokFac1);
    const res = await getFacultySelfTeachingAssignments(activeYear.code);
    assert.equal(res.success, true, res.error || "Expected assignments");
    assert.equal(res.data!.length, 1);
    assert.equal(res.data![0].id, ta1Active.id);
    assert.equal(res.data![0].enrolledStudentsCount, 1); // excludes historical student
  });

  await check("2. Omitted academicYearCode defaults to active year; explicit historical year returns only historical assignment & count", async () => {
    setTestSessionToken(tokFac1);
    const defRes = await getFacultySelfTeachingAssignments();
    assert.equal(defRes.success, true);
    assert.deepEqual(defRes.data!.map((a) => a.id), [ta1Active.id]);

    const histRes = await getFacultySelfTeachingAssignments(histYear.code);
    assert.equal(histRes.success, true);
    assert.deepEqual(histRes.data!.map((a) => a.id), [ta1Hist.id]);
    assert.equal(histRes.data![0].enrolledStudentsCount, 1); // only historical student
  });

  await check("3. Invalid academicYearCode rejected safely", async () => {
    setTestSessionToken(tokFac1);
    const res = await getFacultySelfTeachingAssignments(`INVALID-${tag}`);
    assert.equal(res.success, false);
    assert.equal(res.code, "INVALID_ACADEMIC_YEAR");
  });

  await check("4. Unlinked faculty account fails closed", async () => {
    setTestSessionToken(tokUnl);
    assert.equal((await getFacultySelfTeachingAssignments()).success, false);
    assert.equal((await getFacultySelfTimetable()).success, false);
  });

  console.log("\n--- G.8.3 Timetable Year & Ownership Isolation ---");

  await check("5. Current-year timetable does NOT leak historical-year slots or other faculty slots", async () => {
    setTestSessionToken(tokFac1);
    const curr = await getFacultySelfTimetable(activeYear.code);
    assert.equal(curr.success, true, curr.error || "Expected timetable");
    assert.deepEqual(curr.data!.map((e) => e.id), [slotActive.id]);

    const def = await getFacultySelfTimetable();
    assert.equal(def.success, true);
    assert.deepEqual(def.data!.map((e) => e.id), [slotActive.id]);
  });

  await check("6. Explicit historical-year timetable returns only historical slot", async () => {
    setTestSessionToken(tokFac1);
    const hist = await getFacultySelfTimetable(histYear.code);
    assert.equal(hist.success, true);
    assert.deepEqual(hist.data!.map((e) => e.id), [slotHist.id]);
  });

  console.log("\n--- G.8.3 Class Roster Year & Ownership Isolation ---");

  await check("7. Class roster returns only active-year enrolled students (no historical leak)", async () => {
    setTestSessionToken(tokFac1);
    const res = await getFacultyClassRoster(ta1Active.id);
    assert.equal(res.success, true, res.error || "Expected roster");
    assert.deepEqual(res.data!.students.map((s) => s.id), [stuAct.id]);
  });

  await check("8. Unauthorized faculty cannot read another faculty member's class roster", async () => {
    setTestSessionToken(tokFac1);
    const res = await getFacultyClassRoster(ta2Active.id);
    assert.equal(res.success, false);
    assert.equal(res.code, "FORBIDDEN");
  });

  console.log("\n--- G.8.3 Faculty Attendance Recording & Read Consistency ---");

  await check("9. Rejects recording attendance for another faculty member's assignment — 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const before = await prisma.attendanceSession.count();
    const res = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta2Active.id,
      timetableEntryId: slotFac2.id,
      sessionDate: "2026-12-22",
      startTime: "13:00",
      endTime: "14:00",
      status: "FINALIZED",
      records: [{ studentId: stuAct.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "FORBIDDEN");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("10. Rejects recording attendance against a historical-year assignment — 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const before = await prisma.attendanceSession.count();
    const res = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Hist.id,
      timetableEntryId: slotHist.id,
      sessionDate: "2024-10-10",
      startTime: "11:00",
      endTime: "12:00",
      status: "FINALIZED",
      records: [{ studentId: stuHist.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "HISTORICAL_YEAR_READ_ONLY");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("11. Rejects CANCELLED timetable slot — 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const before = await prisma.attendanceSession.count();
    const res = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Active.id,
      timetableEntryId: slotCancelled.id,
      sessionDate: "2026-12-23",
      startTime: "10:00",
      endTime: "11:00",
      status: "FINALIZED",
      records: [{ studentId: stuAct.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_SLOT_CANCELLED");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("12. Rejects mismatched timetable slot / teaching assignment — 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const before = await prisma.attendanceSession.count();
    const res = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Active.id,
      timetableEntryId: slotHist.id,
      sessionDate: "2026-12-24",
      startTime: "11:00",
      endTime: "12:00",
      status: "FINALIZED",
      records: [{ studentId: stuAct.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "TIMETABLE_ASSIGNMENT_MISMATCH");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  await check("13. Rejects historical-year enrolled student in active-year roster submission — 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const before = await prisma.attendanceSession.count();
    const res = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Active.id,
      timetableEntryId: slotActive.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuHist.id, status: "PRESENT" }],
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "CROSS_COHORT_STUDENT_REJECTED");
    assert.equal(await prisma.attendanceSession.count(), before);
  });

  let createdSessionId = "";

  await check("14. Valid attendance records & finalizes; duplicate finalized rejected with 0 DB writes", async () => {
    setTestSessionToken(tokFac1);
    const ok = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Active.id,
      timetableEntryId: slotActive.id,
      sessionDate: "2026-12-21", // Monday
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      topicCovered: "G.8.3 Integration Check",
      records: [{ studentId: stuAct.id, status: "PRESENT" }],
    });
    assert.equal(ok.success, true, ok.error || "Expected valid faculty attendance record");
    createdSessionId = ok.data!.sessionId;
    assert.equal(ok.data!.presentCount, 1);
    assert.equal(ok.data!.totalCount, 1);

    const beforeDup = await prisma.attendanceSession.count();
    const dup = await recordFacultyAttendanceSessionAction({
      teachingAssignmentId: ta1Active.id,
      timetableEntryId: slotActive.id,
      sessionDate: "2026-12-21",
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      records: [{ studentId: stuAct.id, status: "PRESENT" }],
    });
    assert.equal(dup.success, false);
    assert.equal(dup.code, "SESSION_FINALIZED_LOCKED");
    assert.equal(await prisma.attendanceSession.count(), beforeDup);
  });

  await check("15. Attendance session ledger & details reflect finalized session; other faculty denied details", async () => {
    setTestSessionToken(tokFac1);
    const list = await getFacultyAttendanceSessions(activeYear.code);
    assert.equal(list.success, true);
    assert.ok(list.data!.some((s) => s.id === createdSessionId));

    const det = await getFacultyAttendanceSessionDetailsAction(createdSessionId);
    assert.equal(det.success, true);
    assert.equal(det.data!.summary.present, 1);
    assert.equal(det.data!.summary.total, 1);

    setTestSessionToken(tokFac2);
    const denied = await getFacultyAttendanceSessionDetailsAction(createdSessionId);
    assert.equal(denied.success, false);
    assert.equal(denied.code, "FORBIDDEN");
  });

  setTestSessionToken(null);
  await prisma.$disconnect();
  console.log(`\n=== G.8.3 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
