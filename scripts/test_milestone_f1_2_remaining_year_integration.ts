import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f1_2_ay.db");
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
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  const { FacultyRepository } = await import("../src/lib/dal/facultyRepository");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
  const { TimetableRepository } = await import("../src/lib/dal/timetableRepository");
  const {
    getFacultySelfTeachingAssignments,
    getFacultySelfTimetable,
    getFacultyAttendanceSessions,
  } = await import("../src/lib/actions/portalFaculty");
  const { getStudentSelfTimetable } = await import("../src/lib/actions/portalStudent");
  const { WorkloadService } = await import("../src/lib/services/workloadService");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.1.2: REMAINING AY READ INTEGRATION SUITE");
  console.log("Target Database: prisma/disposable_f1_2_ay.db");
  console.log("=================================================================\n");

  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });
  const ay24 = await prisma.academicYear.create({ data: { code: "2024-25", name: "AY 2024-25", startDate: new Date("2024-07-01"), endDate: new Date("2025-05-31"), isCurrent: false, status: "ARCHIVED", archivedAt: new Date("2025-06-01") } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem1 = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const divA = await prisma.division.create({ data: { name: "Div A", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Culinary Basics", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });

  const staff1 = await prisma.staff.create({ data: { employeeId: "EMP-1", fullName: "Prof. One", email: "p1@example.invalid", phone: "9000000001", designation: "Chef Instructor", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const staff2 = await prisma.staff.create({ data: { employeeId: "EMP-2", fullName: "Prof. Two (No Assign)", email: "p2@example.invalid", phone: "9000000002", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2023-06-01"), status: "ACTIVE" } });

  const stu1 = await prisma.student.create({ data: { rollNumber: "R-1", prn: "PRN-1", fullName: "Student One", email: "s1@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stu2 = await prisma.student.create({ data: { rollNumber: "R-2", prn: "PRN-2", fullName: "Student Two (No 2025 Enrol)", email: "s2@example.invalid", phone: "9100000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });

  await prisma.enrolment.create({ data: { studentId: stu1.id, academicYearId: ay25.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "PROMOTED" } });
  await prisma.enrolment.create({ data: { studentId: stu1.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "ENROLLED" } });
  await prisma.enrolment.create({ data: { studentId: stu2.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "ENROLLED" } });

  const ta26 = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });
  const taLegacy = await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff2.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 2 } });

  await prisma.timetableEntry.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, teachingAssignmentId: ta26.id, dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", status: "ACTIVE" } });
  await prisma.timetableEntry.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, teachingAssignmentId: ta26.id, dayOfWeek: "TUESDAY", startTime: "10:00", endTime: "11:00", status: "ACTIVE" } });

  const admin = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "h", salt: "s", fullName: "Admin", role: "SYSTEM_ADMIN", isActive: true } });
  const facUser1 = await prisma.userAccount.create({ data: { email: "f1@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. One", role: "FACULTY_MEMBER", staffId: staff1.id, isActive: true } });
  const stuUser1 = await prisma.userAccount.create({ data: { email: "su1@example.invalid", passwordHash: "h", salt: "s", fullName: "Student One", role: "STUDENT_VIEWER", studentId: stu1.id, isActive: true } });

  await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2026-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  await prisma.attendanceSession.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2025-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });

  // 1. Persistent Identities Visible Across Years
  console.log("1. Testing persistent Student & Faculty identities...");
  const stuDir = await StudentRepository.getStudents();
  assert(stuDir.success && stuDir.data?.items.length === 2, "Both Student identities remain visible in directory");
  const dossier = await StudentRepository.getStudentDossier360(stu1.id);
  assert(dossier.success && !!dossier.data && dossier.data.enrolments.length === 2, "Student dossier preserves both 2025-26 and 2026-27 enrolments");

  const facDir = await FacultyRepository.getStaff();
  assert(facDir.success && facDir.data?.items.length === 2, "Both Faculty identities remain visible in directory");

  // 2. Faculty Workload & Portal Filtering
  console.log("\n2. Testing Faculty workload & portal AY filtering...");
  const wl26 = await WorkloadService.calculateDepartmentWorkload(dept.id, sem1.id, { academicYearId: ay26.id });
  const wl24 = await WorkloadService.calculateDepartmentWorkload(dept.id, sem1.id, { academicYearId: ay24.id });
  assert(wl26.success && wl24.success, "WorkloadService accepts academicYearId option cleanly");

  const facTok1 = (await createSession(facUser1.id)).token;
  setTestSessionToken(facTok1);
  const fTa26 = await getFacultySelfTeachingAssignments("2026-27");
  const fTa25 = await getFacultySelfTeachingAssignments("2025-26");
  const fTaBad = await getFacultySelfTeachingAssignments("BAD-AY");
  assert(fTa26.success && fTa26.data?.length === 1, "Faculty portal returns 1 assignment for 2026-27");
  assert(fTa25.success && fTa25.data?.length === 0, "Faculty portal returns 0 assignments for 2025-26 (does not include legacy NULL)");
  assert(!fTaBad.success && fTaBad.code === "INVALID_ACADEMIC_YEAR", "Faculty portal rejects invalid academicYearCode");

  const fTt26 = await getFacultySelfTimetable("2026-27");
  const fTt25 = await getFacultySelfTimetable("2025-26");
  assert(fTt26.success && fTt26.data?.length === 1 && fTt25.success && fTt25.data?.length === 1, "Faculty timetable isolates 2026-27 and 2025-26 slots");

  const fAtt26 = await getFacultyAttendanceSessions("2026-27");
  const fAtt25 = await getFacultyAttendanceSessions("2025-26");
  assert(fAtt26.success && fAtt26.data?.length === 1 && fAtt25.success && fAtt25.data?.length === 1, "Faculty attendance sessions isolate 2026-27 and 2025-26");

  // 3. Student Portal Self-Scope & Historical Year
  console.log("\n3. Testing Student portal AY filtering & self-scope...");
  const stuTok1 = (await createSession(stuUser1.id)).token;
  setTestSessionToken(stuTok1);
  const sTt26 = await getStudentSelfTimetable("2026-27");
  const sTt25 = await getStudentSelfTimetable("2025-26");
  const sTt24 = await getStudentSelfTimetable("2024-25");
  const sTtBad = await getStudentSelfTimetable("INVALID-AY");
  assert(sTt26.success && sTt26.data?.entries.length === 1, "Student portal timetable shows 1 entry for 2026-27");
  assert(sTt25.success && sTt25.data?.entries.length === 1, "Student portal timetable shows 1 entry for 2025-26");
  assert(!sTt24.success && sTt24.code === "NO_ACTIVE_ENROLMENT", "Student portal handles missing 2024-25 enrolment honestly");
  assert(!sTtBad.success && sTtBad.code === "INVALID_ACADEMIC_YEAR", "Student portal rejects invalid academicYearCode");

  // 4. Reports Year Filtering
  console.log("\n4. Testing ReportsRepository AY filtering...");
  const reg26 = await ReportsRepository.getStudentAttendanceRegister({ academicYearId: ay26.id });
  const reg25 = await ReportsRepository.getStudentAttendanceRegister({ academicYearId: ay25.id });
  assert(reg26.success && reg26.data?.length === 2, "Attendance register 2026-27 includes 2 enrolled students");
  assert(reg25.success && reg25.data?.length === 1, "Attendance register 2025-26 includes only 1 enrolled student");

  // 5. Legacy NULL Preservation & Historical Write Guard
  console.log("\n5. Testing legacy NULL preservation & historical write guard...");
  assert((await prisma.teachingAssignment.findUnique({ where: { id: taLegacy.id } }))?.academicYearId === null, "Legacy NULL TeachingAssignment remains NULL");
  const blockHistTt = await TimetableRepository.createTimetableEntry({
    academicYearId: ay25.id,
    semesterId: sem1.id,
    divisionId: divA.id,
    subjectId: subj.id,
    teachingAssignmentId: ta26.id,
    dayOfWeek: "WEDNESDAY",
    startTime: "11:00",
    endTime: "12:00",
  });
  assert(!blockHistTt.success && blockHistTt.code === "HISTORICAL_YEAR_READ_ONLY", "Historical year write blocked");

  // 6. Protected DB Invariance
  console.log("\n6. Verifying protected database invariance...");
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.1.2 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("F.1.2 test fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    try { if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath); } catch { /* Windows lock release */ }
  });
