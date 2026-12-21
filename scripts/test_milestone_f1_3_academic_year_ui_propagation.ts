import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f1_3_test.db");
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
    getStudentSelfTimetable,
    getStudentSelfAttendance,
    getStudentSelfExamResults,
    getStudentSelfFeeLedger,
  } = await import("../src/lib/actions/portalStudent");
  const {
    getFacultySelfTeachingAssignments,
    getFacultySelfTimetable,
    getFacultyAttendanceSessions,
  } = await import("../src/lib/actions/portalFaculty");
  const { getFacultyWorkloadReportAction } = await import("../src/lib/actions/workloadActions");
  const { ReportsRepository } = await import("../src/lib/dal/reportsRepository");
  const { TimetableRepository } = await import("../src/lib/dal/timetableRepository");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.1.3: AY UI PROPAGATION & PORTAL COVERAGE");
  console.log("Target Database: prisma/disposable_f1_3_test.db");
  console.log("=================================================================\n");

  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });
  const ay24 = await prisma.academicYear.create({ data: { code: "2024-25", name: "AY 2024-25", startDate: new Date("2024-07-01"), endDate: new Date("2025-05-31"), isCurrent: false, status: "ARCHIVED", archivedAt: new Date("2025-06-01") } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem1 = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const divA = await prisma.division.create({ data: { name: "Div A", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Culinary Basics", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });
  const subj2 = await prisma.subject.create({ data: { code: "HM-102", title: "Hospitality Fundamentals", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });

  const staff1 = await prisma.staff.create({ data: { employeeId: "EMP-1", fullName: "Prof. One", email: "p1@example.invalid", phone: "9000000001", designation: "Chef Instructor", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const staff2 = await prisma.staff.create({ data: { employeeId: "EMP-2", fullName: "Prof. Two", email: "p2@example.invalid", phone: "9000000002", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2023-06-01"), status: "ACTIVE" } });

  const stu1 = await prisma.student.create({ data: { rollNumber: "R-1", prn: "PRN-1", fullName: "Student One", email: "s1@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stu2 = await prisma.student.create({ data: { rollNumber: "R-2", prn: "PRN-2", fullName: "Student Two", email: "s2@example.invalid", phone: "9100000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });

  // Student 1 enrolled in BOTH 2025-26 and 2026-27; Student 2 only in 2026-27
  const enr25s1 = await prisma.enrolment.create({ data: { studentId: stu1.id, academicYearId: ay25.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "PROMOTED" } });
  const enr26s1 = await prisma.enrolment.create({ data: { studentId: stu1.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "ENROLLED" } });
  const enr26s2 = await prisma.enrolment.create({ data: { studentId: stu2.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "ENROLLED" } });

  // Teaching assignments: 2026-27, 2025-26, and legacy NULL
  const ta26 = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });
  const ta25 = await prisma.teachingAssignment.create({ data: { academicYearId: ay25.id, staffId: staff1.id, subjectId: subj2.id, divisionId: divA.id, weeklyHours: 2 } });
  const taLegacy = await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff2.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 3 } });

  // Timetable entries
  await prisma.timetableEntry.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, teachingAssignmentId: ta26.id, dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", status: "ACTIVE" } });
  await prisma.timetableEntry.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj2.id, teachingAssignmentId: ta25.id, dayOfWeek: "TUESDAY", startTime: "10:00", endTime: "11:00", status: "ACTIVE" } });

  const admin = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "h", salt: "s", fullName: "Admin", role: "SYSTEM_ADMIN", isActive: true } });
  const facUser = await prisma.userAccount.create({ data: { email: "f1@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. One", role: "FACULTY_MEMBER", staffId: staff1.id, isActive: true } });
  const stuUser1 = await prisma.userAccount.create({ data: { email: "su1@example.invalid", passwordHash: "h", salt: "s", fullName: "Student One", role: "STUDENT_VIEWER", studentId: stu1.id, isActive: true } });

  // Attendance sessions & records across 2026-27 (2 sessions) and 2025-26 (1 session)
  const att26a = await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2026-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  const att26b = await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2026-09-02"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  const att25a = await prisma.attendanceSession.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2025-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });

  await prisma.attendanceRecord.create({ data: { sessionId: att26a.id, studentId: stu1.id, enrolmentId: enr26s1.id, status: "PRESENT" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att26b.id, studentId: stu1.id, enrolmentId: enr26s1.id, status: "ABSENT" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att25a.id, studentId: stu1.id, enrolmentId: enr25s1.id, status: "PRESENT" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att26a.id, studentId: stu2.id, enrolmentId: enr26s2.id, status: "PRESENT" } });

  // Exam sessions & results: PUBLISHED in 2025-26, PUBLISHED + DRAFT in 2026-27
  const es26 = await prisma.examSession.create({ data: { academicYearId: ay26.id, name: "End Sem 2026", sessionCode: "ES-26", sessionType: "REGULAR", startDate: new Date("2026-11-01"), endDate: new Date("2026-11-15"), status: "PUBLISHED" } });
  const es25 = await prisma.examSession.create({ data: { academicYearId: ay25.id, name: "End Sem 2025", sessionCode: "ES-25", sessionType: "REGULAR", startDate: new Date("2025-11-01"), endDate: new Date("2025-11-15"), status: "PUBLISHED" } });

  await prisma.examResultSummary.create({ data: { examSessionId: es26.id, studentId: stu1.id, enrolmentId: enr26s1.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 82, percentage: 82, sgpa: 8.2, letterGrade: "A", resultStatus: "PASSED", approvalStatus: "PUBLISHED", publishedAt: new Date("2026-12-01") } });
  await prisma.examResultSummary.create({ data: { examSessionId: es26.id, studentId: stu2.id, enrolmentId: enr26s2.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 91, percentage: 91, sgpa: 9.1, letterGrade: "O", resultStatus: "PASSED", approvalStatus: "DRAFT" } });
  await prisma.examResultSummary.create({ data: { examSessionId: es25.id, studentId: stu1.id, enrolmentId: enr25s1.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 74, percentage: 74, sgpa: 7.4, letterGrade: "B+", resultStatus: "PASSED", approvalStatus: "PUBLISHED", publishedAt: new Date("2025-12-01") } });

  // Fee structures & invoices in 2026-27 (50,000) and 2025-26 (40,000)
  const fs26 = await prisma.feeStructure.create({ data: { name: "Tuition 2026-27", academicYearId: ay26.id, programmeId: prog.id, semesterNumber: 1, totalAmount: 50000, isActive: true } });
  const fs25 = await prisma.feeStructure.create({ data: { name: "Tuition 2025-26", academicYearId: ay25.id, programmeId: prog.id, semesterNumber: 1, totalAmount: 40000, isActive: true } });

  await prisma.studentFeeInvoice.create({ data: { invoiceNumber: "INV-2026-0001", studentId: stu1.id, enrolmentId: enr26s1.id, feeStructureId: fs26.id, totalDemand: 50000, status: "PENDING", dueDate: new Date("2026-08-31") } });
  await prisma.studentFeeInvoice.create({ data: { invoiceNumber: "INV-2025-0001", studentId: stu1.id, enrolmentId: enr25s1.id, feeStructureId: fs25.id, totalDemand: 40000, status: "PENDING", dueDate: new Date("2025-08-31") } });

  // 1. Student Portal full AY propagation & strict self-scope
  console.log("1. Testing Student Portal AY scoping (timetable, attendance, exams, fees)...");
  const stuTok1 = (await createSession(stuUser1.id)).token;
  setTestSessionToken(stuTok1);

  const stTt26 = await getStudentSelfTimetable("2026-27");
  const stTt25 = await getStudentSelfTimetable("2025-26");
  const stTtBad = await getStudentSelfTimetable("INVALID-AY");
  assert(stTt26.success && stTt26.data?.entries.length === 1 && stTt26.data.entries[0].dayOfWeek === "MONDAY", "Student timetable returns 2026-27 MONDAY entry");
  assert(stTt25.success && stTt25.data?.entries.length === 1 && stTt25.data.entries[0].dayOfWeek === "TUESDAY", "Student timetable returns 2025-26 TUESDAY entry");
  assert(!stTtBad.success && stTtBad.code === "INVALID_ACADEMIC_YEAR", "Student timetable rejects invalid academicYearCode");

  const stAtt26 = await getStudentSelfAttendance("2026-27");
  const stAtt25 = await getStudentSelfAttendance("2025-26");
  const stAtt24 = await getStudentSelfAttendance("2024-25");
  assert(stAtt26.success && stAtt26.data?.records.length === 2 && stAtt26.data.summary.totalConductedSessions === 2, "Student attendance returns 2 records for 2026-27");
  assert(stAtt25.success && stAtt25.data?.records.length === 1 && stAtt25.data.summary.totalConductedSessions === 1, "Student attendance returns 1 record for 2025-26");
  assert(stAtt24.success && stAtt24.data?.records.length === 0, "Student attendance returns 0 records for unenrolled 2024-25");

  const stEx26 = await getStudentSelfExamResults("2026-27");
  const stEx25 = await getStudentSelfExamResults("2025-26");
  const stExBad = await getStudentSelfExamResults("NO-SUCH-AY");
  assert(stEx26.success && stEx26.data?.results.length === 1 && stEx26.data.results[0].examSession.sessionCode === "ES-26", "Student exam results return only PUBLISHED ES-26 for 2026-27");
  assert(stEx25.success && stEx25.data?.results.length === 1 && stEx25.data.results[0].examSession.sessionCode === "ES-25", "Student exam results return only PUBLISHED ES-25 for 2025-26");
  assert(!stExBad.success && stExBad.code === "INVALID_ACADEMIC_YEAR", "Student exam results reject invalid academicYearCode");

  const stFee26 = await getStudentSelfFeeLedger("2026-27");
  const stFee25 = await getStudentSelfFeeLedger("2025-26");
  const stFeeAll = await getStudentSelfFeeLedger();
  assert(stFee26.success && stFee26.data?.invoices.length === 1 && stFee26.data.summary.totalDemand === 50000, "Student fee ledger returns ₹50,000 invoice for 2026-27");
  assert(stFee25.success && stFee25.data?.invoices.length === 1 && stFee25.data.summary.totalDemand === 40000, "Student fee ledger returns ₹40,000 invoice for 2025-26");
  assert(stFeeAll.success && stFeeAll.data?.invoices.length === 2 && stFeeAll.data.summary.totalDemand === 90000, "Student fee ledger returns combined ₹90,000 when no year filter supplied");

  // 2. Faculty Portal full AY propagation
  console.log("\n2. Testing Faculty Portal AY scoping (assignments, timetable, attendance)...");
  const facTok = (await createSession(facUser.id)).token;
  setTestSessionToken(facTok);

  const fTa26 = await getFacultySelfTeachingAssignments("2026-27");
  const fTa25 = await getFacultySelfTeachingAssignments("2025-26");
  const fTa24 = await getFacultySelfTeachingAssignments("2024-25");
  assert(fTa26.success && fTa26.data?.length === 1 && fTa26.data[0].weeklyHours === 4, "Faculty assignments return 4h 2026-27 assignment");
  assert(fTa25.success && fTa25.data?.length === 1 && fTa25.data[0].weeklyHours === 2, "Faculty assignments return 2h 2025-26 assignment");
  assert(fTa24.success && fTa24.data?.length === 0, "Faculty assignments return 0 for 2024-25 (legacy NULL excluded)");

  const fTt26 = await getFacultySelfTimetable("2026-27");
  const fTt25 = await getFacultySelfTimetable("2025-26");
  assert(fTt26.success && fTt26.data?.length === 1 && fTt26.data[0].dayOfWeek === "MONDAY", "Faculty timetable returns MONDAY for 2026-27");
  assert(fTt25.success && fTt25.data?.length === 1 && fTt25.data[0].dayOfWeek === "TUESDAY", "Faculty timetable returns TUESDAY for 2025-26");

  const fAtt26 = await getFacultyAttendanceSessions("2026-27");
  const fAtt25 = await getFacultyAttendanceSessions("2025-26");
  assert(fAtt26.success && fAtt26.data?.length === 2, "Faculty attendance returns 2 sessions for 2026-27");
  assert(fAtt25.success && fAtt25.data?.length === 1, "Faculty attendance returns 1 session for 2025-26");

  // 3. Faculty Workload Action passes academicYearId through to service
  console.log("\n3. Testing getFacultyWorkloadReportAction AY propagation...");
  const adminTok = (await createSession(admin.id)).token;
  setTestSessionToken(adminTok);

  const wl26 = await getFacultyWorkloadReportAction({ semesterId: sem1.id, requestedDepartmentId: dept.id, academicYearId: ay26.id });
  const wl25 = await getFacultyWorkloadReportAction({ semesterId: sem1.id, requestedDepartmentId: dept.id, academicYearId: ay25.id });
  const wl24 = await getFacultyWorkloadReportAction({ semesterId: sem1.id, requestedDepartmentId: dept.id, academicYearId: ay24.id });
  assert(wl26.success && wl26.data?.totalAssignedHours === 4, `Workload action 2026-27 assigned hours = 4 (got ${wl26.data?.totalAssignedHours})`);
  assert(wl25.success && wl25.data?.totalAssignedHours === 2, `Workload action 2025-26 assigned hours = 2 (got ${wl25.data?.totalAssignedHours})`);
  assert(wl24.success && wl24.data?.totalAssignedHours === 0, `Workload action 2024-25 assigned hours = 0 (legacy NULL not fabricated)`);

  // 4. Reports DAL AY scoping (zero cross-year leakage)
  console.log("\n4. Testing Reports DAL AY scoping...");
  const rAtt26 = await ReportsRepository.getAttendanceSummaryReport({ academicYearId: ay26.id });
  const rAtt25 = await ReportsRepository.getAttendanceSummaryReport({ academicYearId: ay25.id });
  assert(rAtt26.success && rAtt26.data?.[0]?.totalSessions === 2, "Attendance summary report 2026-27 = 2 sessions");
  assert(rAtt25.success && rAtt25.data?.[0]?.totalSessions === 1, "Attendance summary report 2025-26 = 1 session");

  const rEx26 = await ReportsRepository.getExamResultsReport({ academicYearId: ay26.id });
  const rEx25 = await ReportsRepository.getExamResultsReport({ academicYearId: ay25.id });
  assert(rEx26.success && rEx26.data?.length === 2, "Exam results report 2026-27 = 2 rows");
  assert(rEx25.success && rEx25.data?.length === 1 && rEx25.data[0].sessionCode === "ES-25", "Exam results report 2025-26 = 1 ES-25 row");

  const rFin26 = await ReportsRepository.getFinanceCollectionReport({ academicYearId: ay26.id });
  const rFin25 = await ReportsRepository.getFinanceCollectionReport({ academicYearId: ay25.id });
  assert(rFin26.success && rFin26.data?.summary.totalDemand === 50000, `Finance collection report 2026-27 = 50000 (got ${rFin26.data?.summary.totalDemand})`);
  assert(rFin25.success && rFin25.data?.summary.totalDemand === 40000, `Finance collection report 2025-26 = 40000 (got ${rFin25.data?.summary.totalDemand})`);

  // 5. Historical write guard + legacy NULL preservation
  console.log("\n5. Testing historical write guard & legacy NULL preservation...");
  const histWrite = await TimetableRepository.createTimetableEntry({
    academicYearId: ay25.id,
    semesterId: sem1.id,
    divisionId: divA.id,
    subjectId: subj.id,
    teachingAssignmentId: ta25.id,
    dayOfWeek: "WEDNESDAY",
    startTime: "11:00",
    endTime: "12:00",
  });
  assert(!histWrite.success, "Creating timetable entry in historical 2025-26 is rejected");

  const legacyCheck = await prisma.teachingAssignment.findUnique({ where: { id: taLegacy.id } });
  assert(legacyCheck?.academicYearId === null, "Legacy NULL teachingAssignment remains unmapped");

  // 6. Static UI wiring checks (no dead optional params)
  console.log("\n6. Testing UI component wiring to useAcademicYear()...");
  const stuViewSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/portal/StudentPortalView.tsx"), "utf8");
  const facViewSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx"), "utf8");
  const wlPanelSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/attendance/FacultyWorkloadPanel.tsx"), "utf8");
  const repViewSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/reports/ReportsView.tsx"), "utf8");

  assert(stuViewSrc.includes("useAcademicYear()") && stuViewSrc.includes("getStudentSelfTimetable(ayCode)") && stuViewSrc.includes("getStudentSelfAttendance(ayCode)") && stuViewSrc.includes("getStudentSelfExamResults(ayCode)") && stuViewSrc.includes("getStudentSelfFeeLedger(ayCode)"), "StudentPortalView passes ayCode to all 4 year-dependent actions");
  assert(facViewSrc.includes("useAcademicYear()") && facViewSrc.includes("getFacultySelfTeachingAssignments(yearCodeOverride ?? ayCode)") && facViewSrc.includes("getFacultySelfTimetable(yearCodeOverride ?? ayCode)") && facViewSrc.includes("getFacultyAttendanceSessions(yearCodeOverride ?? ayCode)"), "FacultyPortalView passes ayCode to all 3 year-dependent actions");
  assert(wlPanelSrc.includes("useAcademicYear()") && wlPanelSrc.includes("academicYearId: selectedYearId"), "FacultyWorkloadPanel passes selectedYearId to getFacultyWorkloadReportAction");
  assert(repViewSrc.includes("useAcademicYear()") && repViewSrc.includes("const academicYearId = selectedYearId || localAcademicYearId"), "ReportsView binds academicYearId to global AcademicYearContext");

  // Protected DB fingerprint verification
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
}

runTests()
  .catch((err) => {
    console.error("FATAL TEST ERROR:", err);
    failed += 1;
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    if (fs.existsSync(disposableDbPath)) {
      try { fs.unlinkSync(disposableDbPath); } catch { /* ignore */ }
    }
    process.exit(failed > 0 ? 1 : 0);
  });
