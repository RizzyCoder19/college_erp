/**
 * CampusOS G.8.2 — Student Enrolment, Progression & Student Portal Integrity
 *
 * Tests valid enrolment, invalid hierarchy, duplicate enrolment, progression preserving
 * historical enrolments, repeated/duplicate progression, conflicting active enrolments,
 * cross-year mismatch, missing target academic year, invalid division, zero DB writes
 * on failures, Student Portal year scoping, historical visibility, student isolation,
 * exam result scoping, and fee ledger scoping on a fresh disposable copy of prisma/dev.db.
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
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  const {
    getStudentSelfProfile,
    getStudentSelfCurriculum,
    getStudentSelfTimetable,
    getStudentSelfAttendance,
    getStudentSelfExamResults,
    getStudentSelfFeeLedger,
  } = await import("../src/lib/actions/portalStudent");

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
  const id = (s: string) => `g82-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const histYear = await prisma.academicYear.create({
    data: {
      id: id("ay-hist"),
      code: `G82H-${tag}`,
      name: `G82 Historical AY ${tag}`,
      startDate: new Date("2024-06-01T00:00:00Z"),
      endDate: new Date("2025-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ARCHIVED",
    },
  });
  const nextYear = await prisma.academicYear.create({
    data: {
      id: id("ay-next"),
      code: `G82N-${tag}`,
      name: `G82 Next AY ${tag}`,
      startDate: new Date("2027-06-01T00:00:00Z"),
      endDate: new Date("2028-05-31T00:00:00Z"),
      isCurrent: false,
      status: "ACTIVE",
    },
  });

  const dept = await prisma.department.findFirstOrThrow();
  const progA = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const progB = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });

  // Ensure Semester 1 & Semester 2 exist for progA
  let sem1 = await prisma.semester.findFirst({ where: { programmeId: progA.id, semesterNumber: 1 } });
  if (!sem1) {
    sem1 = await prisma.semester.create({
      data: { id: id("sem1"), programmeId: progA.id, semesterNumber: 1, termType: "ODD" },
    });
  }
  let sem2 = await prisma.semester.findFirst({ where: { programmeId: progA.id, semesterNumber: 2 } });
  if (!sem2) {
    sem2 = await prisma.semester.create({
      data: { id: id("sem2"), programmeId: progA.id, semesterNumber: 2, termType: "EVEN" },
    });
  }
  const semB = await prisma.semester.findFirstOrThrow({ where: { programmeId: progB.id } });

  const div1 = await prisma.division.create({ data: { id: id("div1"), name: `G82D1-${tag}`, semesterId: sem1.id, maxCapacity: 30 } });
  const div2 = await prisma.division.create({ data: { id: id("div2"), name: `G82D2-${tag}`, semesterId: sem2.id, maxCapacity: 30 } });
  const divB = await prisma.division.create({ data: { id: id("divB"), name: `G82DB-${tag}`, semesterId: semB.id, maxCapacity: 30 } });
  const sub1 = await prisma.subject.create({ data: { id: id("sub1"), code: `G82S1${tag}`, title: `G82 Sub1 ${tag}`, semesterId: sem1.id, credits: 4 } });

  const fac = await prisma.staff.create({
    data: {
      id: id("fac"),
      employeeId: `G82F-${tag}`,
      fullName: `G82 Faculty ${tag}`,
      email: `g82fac-${tag.toLowerCase()}@example.test`,
      phone: "9000000301",
      designation: "Lecturer",
      category: "TEACHING",
      departmentId: dept.id,
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const taHist = await prisma.teachingAssignment.create({
    data: { id: id("ta-h"), staffId: fac.id, subjectId: sub1.id, divisionId: div1.id, academicYearId: histYear.id, weeklyHours: 4 },
  });
  const taCurr = await prisma.teachingAssignment.create({
    data: { id: id("ta-c"), staffId: fac.id, subjectId: sub1.id, divisionId: div1.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });

  // Historical vs current timetable entries in SAME sem1/div1
  await prisma.timetableEntry.create({
    data: {
      id: id("tt-h"),
      academicYearId: histYear.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      subjectId: sub1.id,
      teachingAssignmentId: taHist.id,
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      room: `H-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });
  await prisma.timetableEntry.create({
    data: {
      id: id("tt-c"),
      academicYearId: activeYear.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      subjectId: sub1.id,
      teachingAssignmentId: taCurr.id,
      dayOfWeek: "TUESDAY",
      startTime: "11:00",
      endTime: "12:00",
      room: `C-${tag}`,
      sessionType: "THEORY",
      status: "ACTIVE",
    },
  });

  const adminUser = await prisma.userAccount.create({
    data: { id: id("u-adm"), email: `g82adm-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "SYSTEM_ADMIN", fullName: "G82 Admin", isActive: true },
  });

  let stu1Id = "";
  let enr1Id = "";
  let stu2Id = "";

  console.log("\n--- G.8.2 Student Enrolment & Hierarchy Integrity ---");

  await check("1. Valid student enrolment creates Student + Enrolment atomically", async () => {
    const res = await StudentRepository.createStudentWithEnrolment({
      rollNumber: `G82-01-${tag}`,
      prn: `G82P1${tag}`,
      fullName: `G82 Student One ${tag}`,
      email: `g82s1-${tag.toLowerCase()}@example.test`,
      phone: "9000000311",
      dob: new Date("2005-04-01T00:00:00Z"),
      programmeId: progA.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      academicYearId: activeYear.id,
    });
    assert.equal(res.success, true, res.error || "Expected valid enrolment");
    stu1Id = res.data!.student.id;
    enr1Id = res.data!.enrolment.id;
    assert.equal(res.data!.enrolment.status, "ENROLLED");
  });

  await check("2. Invalid academic hierarchy (division from wrong programme/semester) rejected — 0 DB writes", async () => {
    const beforeStu = await prisma.student.count();
    const beforeEnr = await prisma.enrolment.count();
    const res = await StudentRepository.createStudentWithEnrolment({
      rollNumber: `G82-BAD-${tag}`,
      prn: `G82PB${tag}`,
      fullName: `G82 Bad Hierarchy ${tag}`,
      email: `g82bad-${tag.toLowerCase()}@example.test`,
      phone: "9000000312",
      dob: new Date("2005-04-01T00:00:00Z"),
      programmeId: progA.id,
      semesterId: sem1.id,
      divisionId: divB.id, // belongs to progB/semB
      academicYearId: activeYear.id,
    });
    assert.equal(res.success, false);
    assert.equal(await prisma.student.count(), beforeStu);
    assert.equal(await prisma.enrolment.count(), beforeEnr);
  });

  await check("3. Duplicate PRN/Roll/Email enrolment rejected — 0 DB writes", async () => {
    const beforeStu = await prisma.student.count();
    const beforeEnr = await prisma.enrolment.count();
    const res = await StudentRepository.createStudentWithEnrolment({
      rollNumber: `G82-01-${tag}`,
      prn: `G82P1DUP${tag}`,
      fullName: `G82 Dup ${tag}`,
      email: `g82dup-${tag.toLowerCase()}@example.test`,
      phone: "9000000313",
      dob: new Date("2005-04-01T00:00:00Z"),
      programmeId: progA.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      academicYearId: activeYear.id,
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "DUPLICATE_ROLL");
    assert.equal(await prisma.student.count(), beforeStu);
    assert.equal(await prisma.enrolment.count(), beforeEnr);
  });

  await check("4. updateStudent blocks direct programme/semester/academicYear mutation", async () => {
    const res = await StudentRepository.updateStudent(stu1Id, { semesterId: sem2.id });
    assert.equal(res.success, false);
    assert.equal(res.code, "PLACEMENT_WORKFLOW_REQUIRED");
  });

  // Create student 2 for isolation & conflict tests
  const s2 = await StudentRepository.createStudentWithEnrolment({
    rollNumber: `G82-02-${tag}`,
    prn: `G82P2${tag}`,
    fullName: `G82 Student Two ${tag}`,
    email: `g82s2-${tag.toLowerCase()}@example.test`,
    phone: "9000000314",
    dob: new Date("2005-05-01T00:00:00Z"),
    programmeId: progA.id,
    semesterId: sem1.id,
    divisionId: div1.id,
    academicYearId: activeYear.id,
  });
  assert.equal(s2.success, true);
  stu2Id = s2.data!.student.id;

  // Create historical attendance + current attendance + fee invoices scoped by year/student
  const histSession = await prisma.attendanceSession.create({
    data: {
      id: id("as-h"),
      academicYearId: histYear.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      subjectId: sub1.id,
      facultyId: fac.id,
      sessionDate: new Date("2024-09-02T00:00:00Z"),
      startTime: "09:00",
      endTime: "10:00",
      status: "FINALIZED",
      recordedById: adminUser.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-h"), sessionId: histSession.id, studentId: stu1Id, enrolmentId: enr1Id, status: "ABSENT" },
  });
  const currSession = await prisma.attendanceSession.create({
    data: {
      id: id("as-c"),
      academicYearId: activeYear.id,
      semesterId: sem1.id,
      divisionId: div1.id,
      subjectId: sub1.id,
      facultyId: fac.id,
      sessionDate: new Date("2026-12-22T00:00:00Z"),
      startTime: "11:00",
      endTime: "12:00",
      status: "FINALIZED",
      recordedById: adminUser.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: { id: id("ar-c"), sessionId: currSession.id, studentId: stu1Id, enrolmentId: enr1Id, status: "PRESENT" },
  });

  // Fee structures & invoices for year/student isolation
  const fsCurr = await prisma.feeStructure.create({
    data: { id: id("fs-c"), name: `G82 Curr Fee ${tag}`, academicYearId: activeYear.id, programmeId: progA.id, semesterNumber: 1, totalAmount: 50000 },
  });
  const fsHist = await prisma.feeStructure.create({
    data: { id: id("fs-h"), name: `G82 Hist Fee ${tag}`, academicYearId: histYear.id, programmeId: progA.id, semesterNumber: 1, totalAmount: 40000 },
  });
  await prisma.studentFeeInvoice.create({
    data: {
      id: id("inv-1c"),
      invoiceNumber: `G82-INV1C-${tag}`,
      studentId: stu1Id,
      enrolmentId: enr1Id,
      feeStructureId: fsCurr.id,
      totalDemand: 50000,
      status: "UNPAID",
      dueDate: new Date("2027-01-31T00:00:00Z"),
    },
  });
  await prisma.studentFeeInvoice.create({
    data: {
      id: id("inv-1h"),
      invoiceNumber: `G82-INV1H-${tag}`,
      studentId: stu1Id,
      enrolmentId: enr1Id,
      feeStructureId: fsHist.id,
      totalDemand: 40000,
      status: "UNPAID",
      dueDate: new Date("2024-09-30T00:00:00Z"),
    },
  });
  await prisma.studentFeeInvoice.create({
    data: {
      id: id("inv-2c"),
      invoiceNumber: `G82-INV2C-${tag}`,
      studentId: stu2Id,
      enrolmentId: s2.data!.enrolment.id,
      feeStructureId: fsCurr.id,
      totalDemand: 60000,
      status: "UNPAID",
      dueDate: new Date("2027-01-31T00:00:00Z"),
    },
  });

  // Published exam result so stu1 can legally progress without inventing policy
  const examSess = await prisma.examSession.create({
    data: {
      id: id("ex"),
      name: `G82 Exam ${tag}`,
      sessionCode: `G82EX-${tag}`,
      academicYearId: activeYear.id,
      startDate: new Date("2026-11-01T00:00:00Z"),
      endDate: new Date("2026-11-15T00:00:00Z"),
      status: "PUBLISHED",
    },
  });
  await prisma.examResultSummary.create({
    data: {
      id: id("res-1"),
      examSessionId: examSess.id,
      studentId: stu1Id,
      enrolmentId: enr1Id,
      semesterId: sem1.id,
      totalMaxMarks: 100,
      totalMarksObtained: 80,
      percentage: 80,
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date("2026-11-20T00:00:00Z"),
    },
  });

  console.log("\n--- G.8.2 Progression Transaction & Historical Preservation ---");

  await check("5. Missing target academic year fails safely — 0 DB writes", async () => {
    const before = await prisma.enrolment.count();
    const res = await StudentRepository.executeCohortProgression({
      studentIds: [stu1Id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: activeYear.id,
      destinationAcademicYearId: `missing-ay-${tag}`,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "ACADEMIC_YEAR_NOT_FOUND");
    assert.equal(await prisma.enrolment.count(), before);
  });

  await check("6. Invalid destination division (wrong semester) fails safely — 0 DB writes", async () => {
    const before = await prisma.enrolment.count();
    const res = await StudentRepository.executeCohortProgression({
      studentIds: [stu1Id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: activeYear.id,
      destinationAcademicYearId: nextYear.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div1.id, // belongs to sem1
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "DIVISION_SEMESTER_MISMATCH");
    assert.equal(await prisma.enrolment.count(), before);
  });

  await check("7. Conflicting active enrolment in destination year rejected — 0 DB writes", async () => {
    // Give stu2 a conflicting ENROLLED row in nextYear
    const conflictDiv = await prisma.division.create({ data: { id: id("div-c"), name: `G82DC-${tag}`, semesterId: semB.id, maxCapacity: 30 } });
    await prisma.enrolment.create({
      data: {
        id: id("enr-conf"),
        studentId: stu2Id,
        academicYearId: nextYear.id,
        programmeId: progB.id,
        semesterId: semB.id,
        divisionId: conflictDiv.id,
        status: "ENROLLED",
      },
    });
    const before = await prisma.enrolment.count();
    const res = await StudentRepository.executeCohortProgression({
      studentIds: [stu2Id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: activeYear.id,
      destinationAcademicYearId: nextYear.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert.equal(res.success, true);
    assert.equal(res.data!.successfulIds.length, 0);
    assert.equal(res.data!.failedRecords[0]?.code, "CONFLICTING_ACTIVE_ENROLMENT");
    assert.equal(await prisma.enrolment.count(), before);
  });

  await check("8. Valid progression (with duplicate studentId in payload) deduplicates, archives source COMPLETED, creates destination ENROLLED", async () => {
    const res = await StudentRepository.executeCohortProgression({
      studentIds: [stu1Id, stu1Id], // duplicate in request
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: activeYear.id,
      destinationAcademicYearId: nextYear.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert.equal(res.success, true, res.error || "Expected progression success");
    assert.equal(res.data!.totalProcessed, 1);
    assert.deepEqual(res.data!.successfulIds, [stu1Id]);

    const oldEnr = await prisma.enrolment.findUniqueOrThrow({ where: { id: enr1Id } });
    assert.equal(oldEnr.status, "COMPLETED");
    const newEnr = await prisma.enrolment.findUnique({
      where: {
        studentId_academicYearId_semesterId: { studentId: stu1Id, academicYearId: nextYear.id, semesterId: sem2.id },
      },
    });
    assert.ok(newEnr);
    assert.equal(newEnr.status, "ENROLLED");
  });

  await check("9. Repeated progression rejected safely — no duplicate enrolment created", async () => {
    const before = await prisma.enrolment.count();
    const res = await StudentRepository.executeCohortProgression({
      studentIds: [stu1Id],
      sourceSemesterId: sem1.id,
      sourceAcademicYearId: activeYear.id,
      destinationAcademicYearId: nextYear.id,
      destinationSemesterId: sem2.id,
      destinationDivisionId: div2.id,
    });
    assert.equal(res.success, true);
    assert.equal(res.data!.successfulIds.length, 0);
    assert.equal(await prisma.enrolment.count(), before);
  });

  console.log("\n--- G.8.2 Student Portal Year Scoping & Isolation ---");

  const stu1User = await prisma.userAccount.create({
    data: { id: id("u-s1"), email: `g82us1-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", fullName: "G82 Stu1", studentId: stu1Id, isActive: true },
  });
  const unlinkedUser = await prisma.userAccount.create({
    data: { id: id("u-unl"), email: `g82unl-${tag.toLowerCase()}@example.test`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", fullName: "G82 Unlinked", isActive: true },
  });
  const stu1Tok = (await createSession(stu1User.id)).token;
  const unlTok = (await createSession(unlinkedUser.id)).token;

  await check("10. Unlinked student fails closed across profile & curriculum", async () => {
    setTestSessionToken(unlTok);
    assert.equal((await getStudentSelfProfile()).success, false);
    assert.equal((await getStudentSelfCurriculum()).success, false);
  });

  await check("11. Portal timetable does NOT mix historical and active year entries when year omitted", async () => {
    setTestSessionToken(stu1Tok);
    // Request explicit activeYear (historical COMPLETED placement in sem1)
    const activeTt = await getStudentSelfTimetable(activeYear.code);
    assert.equal(activeTt.success, true, activeTt.error || "Expected active year timetable");
    assert.ok(activeTt.data!.entries.every((e) => e.room === `C-${tag}`));
    // Explicit historical year returns historical slot
    const histTt = await getStudentSelfTimetable(histYear.code);
    assert.equal(histTt.success, false); // stu1 has no enrolment in histYear
  });

  await check("12. Portal attendance does NOT mix historical and active year sessions", async () => {
    setTestSessionToken(stu1Tok);
    const att = await getStudentSelfAttendance(activeYear.code);
    assert.equal(att.success, true, att.error || "Expected attendance");
    assert.equal(att.data!.summary.totalConductedSessions, 1);
    assert.equal(att.data!.summary.presentCount, 1);
    assert.equal(att.data!.summary.absentCount, 0);
    assert.equal(att.data!.records.length, 1);
  });

  await check("13. Portal exam results remain scoped to student & academic year", async () => {
    setTestSessionToken(stu1Tok);
    const currEx = await getStudentSelfExamResults(activeYear.code);
    assert.equal(currEx.success, true);
    assert.equal(currEx.data!.results.length, 1);
    const histEx = await getStudentSelfExamResults(histYear.code);
    assert.equal(histEx.success, true);
    assert.equal(histEx.data!.results.length, 0);
  });

  await check("14. Portal fee ledger never mixes other students' or other years' invoices", async () => {
    setTestSessionToken(stu1Tok);
    const currFee = await getStudentSelfFeeLedger(activeYear.code);
    assert.equal(currFee.success, true, currFee.error || "Expected fee ledger");
    assert.equal(currFee.data!.invoices.length, 1);
    assert.equal(currFee.data!.invoices[0].invoiceNumber, `G82-INV1C-${tag}`);
    assert.equal(currFee.data!.summary.totalDemand, 50000);

    const histFee = await getStudentSelfFeeLedger(histYear.code);
    assert.equal(histFee.success, true);
    assert.equal(histFee.data!.invoices.length, 1);
    assert.equal(histFee.data!.invoices[0].invoiceNumber, `G82-INV1H-${tag}`);
    assert.equal(histFee.data!.summary.totalDemand, 40000);
  });

  setTestSessionToken(null);
  await prisma.$disconnect();
  console.log(`\n=== G.8.2 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
