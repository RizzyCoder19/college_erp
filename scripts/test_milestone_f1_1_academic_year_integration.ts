import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f1_1_ay.db");
if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
process.env.DATABASE_URL = `file:${disposableDbPath.replace(/\\/g, "/")}`;

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaRef: any = null;

async function runTests() {
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });

  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getOfficialCurrentAcademicYear,
    resolveViewingAcademicYear,
    assertWritableAcademicYear,
  } = await import("../src/lib/auth/academicYearContext");
  const {
    setAcademicYearCurrentAction,
    getUnmappedLegacyAcademicYearSummaryAction,
  } = await import("../src/lib/actions/academics");
  const { TimetableRepository } = await import("../src/lib/dal/timetableRepository");
  const { AttendanceRepository } = await import("../src/lib/dal/attendanceRepository");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.1.1: ACADEMIC-YEAR INTEGRATION SUITE");
  console.log("Target Database: prisma/disposable_f1_1_ay.db");
  console.log("=================================================================\n");

  // Seed clean institutional structure
  const principal = await prisma.userAccount.create({ data: { email: "f11.p@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const hod = await prisma.userAccount.create({ data: { email: "f11.h@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true } });
  const faculty = await prisma.userAccount.create({ data: { email: "f11.f@example.invalid", passwordHash: "h", salt: "s", fullName: "Faculty", role: "FACULTY_MEMBER", isActive: true } });
  const studentUser = await prisma.userAccount.create({ data: { email: "f11.s@example.invalid", passwordHash: "h", salt: "s", fullName: "Student", role: "STUDENT_VIEWER", isActive: true } });

  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });
  const ayArch = await prisma.academicYear.create({ data: { code: "2023-24", name: "AY 2023-24", startDate: new Date("2023-07-01"), endDate: new Date("2024-05-31"), isCurrent: false, status: "ARCHIVED", archivedAt: new Date("2024-06-01") } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const div = await prisma.division.create({ data: { name: "Div A", semesterId: sem.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Food Production I", credits: 4, semesterId: sem.id, status: "ACTIVE" } });
  const staff = await prisma.staff.create({ data: { employeeId: "EMP-F11-1", fullName: "Prof. Test", email: "prof.f11@example.invalid", phone: "9000000011", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const stu = await prisma.student.create({ data: { rollNumber: "F11-R-1", prn: "F11-PRN-1", fullName: "Student F11", email: "stu.f11@example.invalid", phone: "9000000012", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const enr26 = await prisma.enrolment.create({ data: { studentId: stu.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem.id, divisionId: div.id, status: "ENROLLED" } });
  const enr25 = await prisma.enrolment.create({ data: { studentId: stu.id, academicYearId: ay25.id, programmeId: prog.id, semesterId: sem.id, divisionId: div.id, status: "PROMOTED" } });

  // One legacy TeachingAssignment with NULL academicYearId
  const taLegacy = await prisma.teachingAssignment.create({ data: { staffId: staff.id, subjectId: subj.id, divisionId: div.id, weeklyHours: 4, academicYearId: null } });

  // 1. Official Current Year & Viewing Context Resolution
  console.log("1. Testing official current year & viewing year resolution...");
  const official = await getOfficialCurrentAcademicYear();
  assert(official?.id === ay26.id, "Official current year is 2026-27");

  const viewHist = await resolveViewingAcademicYear("2025-26");
  assert(viewHist?.id === ay25.id, "Viewing year resolves historical 2025-26 by code");
  assert((await getOfficialCurrentAcademicYear())?.id === ay26.id, "Viewing historical year never modifies isCurrent");

  const viewInvalid = await resolveViewingAcademicYear("NO-SUCH-YEAR");
  assert(viewInvalid === null, "Invalid viewing year returns null safely");

  // 2. Write Guards Against Historical / Archived Years
  console.log("\n2. Testing write guards against historical and archived years...");
  assert((await assertWritableAcademicYear(undefined)).success, "Omitted AY defaults to official current year");
  assert((await assertWritableAcademicYear(ay26.id)).success, "Official current year is writable");
  const wHist = await assertWritableAcademicYear(ay25.id);
  assert(!wHist.success && wHist.code === "HISTORICAL_YEAR_READ_ONLY", "Historical year blocked for writes");
  const wArch = await assertWritableAcademicYear(ayArch.id);
  assert(!wArch.success && wArch.code === "HISTORICAL_YEAR_READ_ONLY", "Archived year blocked for writes");
  const wBad = await assertWritableAcademicYear("bad-id");
  assert(!wBad.success && wBad.code === "INVALID_ACADEMIC_YEAR", "Invalid AY ID rejected");

  // 3. Timetable & Attendance Year Scoping
  console.log("\n3. Testing Timetable and Attendance academic-year scoping...");
  const ttHistBlocked = await TimetableRepository.createTimetableEntry({
    academicYearId: ay25.id,
    semesterId: sem.id,
    divisionId: div.id,
    subjectId: subj.id,
    teachingAssignmentId: taLegacy.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(!ttHistBlocked.success && ttHistBlocked.code === "HISTORICAL_YEAR_READ_ONLY", "Timetable creation blocked for historical year");

  const ttCur = await TimetableRepository.createTimetableEntry({
    semesterId: sem.id,
    divisionId: div.id,
    subjectId: subj.id,
    teachingAssignmentId: taLegacy.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(ttCur.success && (ttCur.data as { academicYearId?: string }).academicYearId === ay26.id, "New TimetableEntry stamped with official current year 2026-27");

  const tt26List = await TimetableRepository.getTimetable({ academicYearId: ay26.id });
  const tt25List = await TimetableRepository.getTimetable({ academicYearId: ay25.id });
  assert(tt26List.success && tt26List.data?.length === 1 && tt25List.success && tt25List.data?.length === 0, "Timetable queries isolate 2026-27 from 2025-26");

  // Attendance sessions in separate years + legacy NULL
  await prisma.attendanceSession.create({ data: { academicYearId: ay25.id, semesterId: sem.id, divisionId: div.id, subjectId: subj.id, facultyId: staff.id, sessionDate: new Date("2025-09-10"), startTime: "09:00", endTime: "10:00", recordedById: principal.id, status: "FINALIZED" } });
  await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem.id, divisionId: div.id, subjectId: subj.id, facultyId: staff.id, sessionDate: new Date("2026-09-10"), startTime: "09:00", endTime: "10:00", recordedById: principal.id, status: "FINALIZED" } });
  await prisma.attendanceSession.create({ data: { academicYearId: null, semesterId: sem.id, divisionId: div.id, subjectId: subj.id, facultyId: staff.id, sessionDate: new Date("2024-09-10"), startTime: "09:00", endTime: "10:00", recordedById: principal.id, status: "FINALIZED" } });

  const att26 = await AttendanceRepository.getAttendanceSessions({ academicYearId: ay26.id });
  const att25 = await AttendanceRepository.getAttendanceSessions({ academicYearId: ay25.id });
  assert(att26.success && att26.data?.length === 1 && att25.success && att25.data?.length === 1, "Attendance sessions isolate 2026-27 and 2025-26 cleanly");

  // 4. Finance & Reports Year Scoping
  console.log("\n4. Testing Finance & Reports academic-year scoping...");
  const actor = { id: principal.id, role: principal.role };
  const fs25 = (await FeeRepository.createFeeStructure({ academicYearId: ay25.id, programmeId: prog.id, semesterNumber: 1, name: "BHM 2025-26", feeHeads: [{ headName: "Tuition", amount: 10000 }] }, actor)).data!;
  const fs26 = (await FeeRepository.createFeeStructure({ academicYearId: ay26.id, programmeId: prog.id, semesterNumber: 1, name: "BHM 2026-27", feeHeads: [{ headName: "Tuition", amount: 25000 }] }, actor)).data!;
  const inv25 = (await FeeRepository.generateStudentInvoice({ studentId: stu.id, enrolmentId: enr25.id, feeStructureId: fs25.id, dueDate: new Date("2025-08-15"), generatedById: principal.id }, actor)).data!;
  await FeeRepository.generateStudentInvoice({ studentId: stu.id, enrolmentId: enr26.id, feeStructureId: fs26.id, dueDate: new Date("2026-08-15"), generatedById: principal.id }, actor);
  await FeeRepository.recordFeePayment({ invoiceId: inv25.id, amountPaid: 10000, paymentMethod: "UPI", transactionReference: "F11-UTR-25", collectedById: principal.id }, actor);

  const rep25 = await ReportsRepository.getFinanceCollectionReport({ academicYearId: ay25.id });
  const rep26 = await ReportsRepository.getFinanceCollectionReport({ academicYearId: ay26.id });
  assert(
    rep25.success && rep25.data?.summary.totalDemand === 10000 && rep25.data?.summary.totalPaid === 10000,
    "Collection report for 2025-26 shows ₹10,000 demand / ₹10,000 paid"
  );
  assert(
    rep26.success && rep26.data?.summary.totalDemand === 25000 && rep26.data?.summary.totalPaid === 0 && rep26.data?.summary.outstanding === 25000,
    "Collection report for 2026-27 shows ₹25,000 demand / ₹0 paid / ₹25,000 outstanding"
  );

  // 5. Legacy NULL Audit Summary & RBAC
  console.log("\n5. Testing read-only legacy NULL mapping audit & RBAC...");
  const pTok = (await createSession(principal.id)).token;
  const hTok = (await createSession(hod.id)).token;
  const fTok = (await createSession(faculty.id)).token;
  const sTok = (await createSession(studentUser.id)).token;

  setTestSessionToken(pTok);
  const legAudit = await getUnmappedLegacyAcademicYearSummaryAction();
  assert(legAudit.success && legAudit.data?.totalUnmapped === 2, `Legacy NULL audit reports exact count (2: 1 TA + 1 AttendanceSession, found ${legAudit.data?.totalUnmapped})`);

  setTestSessionToken(hTok);
  assert((await getUnmappedLegacyAcademicYearSummaryAction()).success, "HOD can view read-only legacy NULL audit");
  assert(!(await setAcademicYearCurrentAction(ay25.id, true)).success, "HOD denied switching official current year");

  setTestSessionToken(fTok);
  assert(!(await getUnmappedLegacyAcademicYearSummaryAction()).success, "Faculty denied legacy NULL audit");
  assert(!(await setAcademicYearCurrentAction(ay25.id, true)).success, "Faculty denied switching official current year");

  setTestSessionToken(sTok);
  assert(!(await getUnmappedLegacyAcademicYearSummaryAction()).success, "Student denied legacy NULL audit");
  assert(!(await setAcademicYearCurrentAction(ay25.id, true)).success, "Student denied switching official current year");

  // 6. Concurrent Current-Year Switch Safety & Historical Preservation
  console.log("\n6. Testing concurrent current-year switching & historical preservation...");
  setTestSessionToken(pTok);
  await Promise.all([
    setAcademicYearCurrentAction(ay25.id, true),
    setAcademicYearCurrentAction(ay26.id, true),
  ]);
  const curRows = await prisma.academicYear.findMany({ where: { isCurrent: true } });
  assert(curRows.length === 1, `Concurrent switch yields exactly 1 current year (found ${curRows.length})`);
  assert((await prisma.enrolment.count()) === 2, "Historical enrolments remain intact after year switches");
  assert((await prisma.teachingAssignment.count({ where: { academicYearId: null } })) === 1, "Legacy NULL TeachingAssignment remains NULL");

  // 7. Protected DB Invariance
  console.log("\n7. Verifying protected database invariance...");
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.1.1 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("F.1.1 test fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    try { if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath); } catch { /* Windows lock release */ }
  });
