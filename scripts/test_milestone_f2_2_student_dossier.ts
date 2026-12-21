import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const freshDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_2_test.db");
const tempStorageDir = path.resolve("G:/rpihm-campusos/storage/disposable_f2_2_test");
if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
if (fs.existsSync(tempStorageDir)) fs.rmSync(tempStorageDir, { recursive: true, force: true });
fs.mkdirSync(tempStorageDir, { recursive: true });

process.env.DATABASE_URL = `file:${freshDbPath.replace(/\\/g, "/")}`;
process.env.STORAGE_PROVIDER = "";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.STORAGE_ROOT = tempStorageDir;

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]);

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
  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.2.2: STUDENT DIRECTORY & 360° DOSSIER");
  console.log("Target DB: prisma/disposable_f2_2_test.db");
  console.log("=================================================================\n");

  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });

  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { LocalPrivateStorageProvider, setDocumentStorageProvider } = await import("../src/lib/storage");
  const { getStudentDossierAction, getStudentsAction } = await import("../src/lib/actions/students");
  const {
    uploadStudentProfilePhotoAction,
    verifyStudentProfilePhotoAction,
    getStudentProfilePhotoStateAction,
  } = await import("../src/lib/actions/profilePhotos");

  setDocumentStorageProvider(new LocalPrivateStorageProvider(tempStorageDir));

  // Fixtures
  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem1 = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const divA = await prisma.division.create({ data: { name: "Div A", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const divB = await prisma.division.create({ data: { name: "Div B", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Culinary Basics", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });

  const staff1 = await prisma.staff.create({ data: { employeeId: "EMP-1", fullName: "Prof. One", email: "p1@example.invalid", phone: "9000000001", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });

  const stuA = await prisma.student.create({ data: { rollNumber: "R-A", prn: "PRN-A", fullName: "Student Alpha", email: "sa@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stuB = await prisma.student.create({ data: { rollNumber: "R-B", prn: "PRN-B", fullName: "Student Beta", email: "sb@example.invalid", phone: "9100000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });

  const enr25A = await prisma.enrolment.create({ data: { studentId: stuA.id, academicYearId: ay25.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "PROMOTED" } });
  const enr26A = await prisma.enrolment.create({ data: { studentId: stuA.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divA.id, status: "ENROLLED" } });
  await prisma.enrolment.create({ data: { studentId: stuB.id, academicYearId: ay26.id, programmeId: prog.id, semesterId: sem1.id, divisionId: divB.id, status: "ENROLLED" } });

  const admin = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const hod = await prisma.userAccount.create({ data: { email: "hod@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true } });
  const fac = await prisma.userAccount.create({ data: { email: "fac@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. One", role: "FACULTY_MEMBER", staffId: staff1.id, isActive: true } });
  const stuUserA = await prisma.userAccount.create({ data: { email: "sua@example.invalid", passwordHash: "h", salt: "s", fullName: "Student Alpha", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true } });
  const stuUserB = await prisma.userAccount.create({ data: { email: "sub@example.invalid", passwordHash: "h", salt: "s", fullName: "Student Beta", role: "STUDENT_VIEWER", studentId: stuB.id, isActive: true } });

  // Attendance: 2 in 2026-27 (1 PRESENT, 1 ABSENT), 1 in 2025-26 (PRESENT)
  const att26a = await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2026-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  const att26b = await prisma.attendanceSession.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2026-09-02"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  const att25a = await prisma.attendanceSession.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, facultyId: staff1.id, sessionDate: new Date("2025-09-01"), startTime: "09:00", endTime: "10:00", recordedById: admin.id, status: "FINALIZED" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att26a.id, studentId: stuA.id, enrolmentId: enr26A.id, status: "PRESENT" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att26b.id, studentId: stuA.id, enrolmentId: enr26A.id, status: "ABSENT" } });
  await prisma.attendanceRecord.create({ data: { sessionId: att25a.id, studentId: stuA.id, enrolmentId: enr25A.id, status: "PRESENT" } });

  // Exam sessions: 2026-27 DRAFT + PUBLISHED, 2025-26 PUBLISHED
  const es26Pub = await prisma.examSession.create({ data: { academicYearId: ay26.id, name: "Mid 2026", sessionCode: "M-26", sessionType: "INTERNAL", startDate: new Date("2026-10-01"), endDate: new Date("2026-10-05"), status: "PUBLISHED" } });
  const es26Drf = await prisma.examSession.create({ data: { academicYearId: ay26.id, name: "End 2026", sessionCode: "E-26", sessionType: "REGULAR", startDate: new Date("2026-11-01"), endDate: new Date("2026-11-15"), status: "DRAFT" } });
  const es25Pub = await prisma.examSession.create({ data: { academicYearId: ay25.id, name: "End 2025", sessionCode: "E-25", sessionType: "REGULAR", startDate: new Date("2025-11-01"), endDate: new Date("2025-11-15"), status: "PUBLISHED" } });
  await prisma.examResultSummary.create({ data: { examSessionId: es26Pub.id, studentId: stuA.id, enrolmentId: enr26A.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 80, percentage: 80, sgpa: 8.0, letterGrade: "A", resultStatus: "PASSED", approvalStatus: "PUBLISHED", publishedAt: new Date("2026-10-10") } });
  await prisma.examResultSummary.create({ data: { examSessionId: es26Drf.id, studentId: stuA.id, enrolmentId: enr26A.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 90, percentage: 90, sgpa: 9.0, letterGrade: "O", resultStatus: "PASSED", approvalStatus: "DRAFT" } });
  await prisma.examResultSummary.create({ data: { examSessionId: es25Pub.id, studentId: stuA.id, enrolmentId: enr25A.id, semesterId: sem1.id, totalMaxMarks: 100, totalMarksObtained: 72, percentage: 72, sgpa: 7.2, letterGrade: "B+", resultStatus: "PASSED", approvalStatus: "PUBLISHED", publishedAt: new Date("2025-12-01") } });

  // Finance: 2026-27 active invoice 50,000 (20,000 paid) + CANCELLED invoice 30,000; 2025-26 active invoice 40,000 (40,000 paid)
  const fs26 = await prisma.feeStructure.create({ data: { name: "Tuition 2026-27", academicYearId: ay26.id, programmeId: prog.id, semesterNumber: 1, totalAmount: 50000, isActive: true } });
  const fs26Cancel = await prisma.feeStructure.create({ data: { name: "Cancelled Fee 2026-27", academicYearId: ay26.id, programmeId: prog.id, semesterNumber: 2, totalAmount: 30000, isActive: true } });
  const fs25 = await prisma.feeStructure.create({ data: { name: "Tuition 2025-26", academicYearId: ay25.id, programmeId: prog.id, semesterNumber: 1, totalAmount: 40000, isActive: true } });
  const inv26Active = await prisma.studentFeeInvoice.create({ data: { invoiceNumber: "INV-2026-0001", studentId: stuA.id, enrolmentId: enr26A.id, feeStructureId: fs26.id, totalDemand: 50000, status: "PARTIALLY_PAID", dueDate: new Date("2026-08-31") } });
  await prisma.studentFeeInvoice.create({ data: { invoiceNumber: "INV-2026-0002", studentId: stuA.id, enrolmentId: enr26A.id, feeStructureId: fs26Cancel.id, totalDemand: 30000, status: "CANCELLED", dueDate: new Date("2026-08-31") } });
  const inv25Active = await prisma.studentFeeInvoice.create({ data: { invoiceNumber: "INV-2025-0001", studentId: stuA.id, enrolmentId: enr25A.id, feeStructureId: fs25.id, totalDemand: 40000, status: "PAID", dueDate: new Date("2025-08-31") } });
  await prisma.feeReceipt.create({ data: { receiptNumber: "REC-2026-0001", invoiceId: inv26Active.id, studentId: stuA.id, amountPaid: 20000, paymentDate: new Date("2026-08-01"), paymentMethod: "UPI", transactionReference: "UTR-2026-1", collectedById: admin.id } });
  await prisma.feeReceipt.create({ data: { receiptNumber: "REC-2025-0001", invoiceId: inv25Active.id, studentId: stuA.id, amountPaid: 40000, paymentDate: new Date("2025-08-01"), paymentMethod: "NEFT", transactionReference: "UTR-2025-1", collectedById: admin.id } });

  const adminTok = (await createSession(admin.id)).token;
  const hodTok = (await createSession(hod.id)).token;
  const facTok = (await createSession(fac.id)).token;
  const stuATok = (await createSession(stuUserA.id)).token;
  const stuBTok = (await createSession(stuUserB.id)).token;

  // 1. Directory & search
  console.log("1. Testing student directory & role scoping...");
  setTestSessionToken(adminTok);
  const allDir = await getStudentsAction({ page: 1, pageSize: 20 });
  assert(allDir.success && allDir.data?.items.length === 2, "Admin sees both students in directory");
  const searchRes = await getStudentsAction({ search: "PRN-A" });
  assert(searchRes.success && searchRes.data?.items.length === 1 && searchRes.data.items[0].prn === "PRN-A", "Search by PRN returns exact student");

  // 2. Year-scoped dossier + cancelled invoice exclusion (Principal)
  console.log("\n2. Testing year-scoped dossier & cancelled invoice semantics...");
  const dos26 = await getStudentDossierAction(stuA.id, "2026-27");
  const dos25 = await getStudentDossierAction(stuA.id, "2025-26");
  const dosBad = await getStudentDossierAction(stuA.id, "NO-SUCH-AY");
  assert(dos26.success && dos26.data?.enrolments.length === 2, "Persistent full enrolment timeline preserved in 2026-27 view");
  assert(dos26.success && dos26.data?.attendance.records.length === 2, "Attendance scoped to 2026-27 (2 records)");
  assert(dos25.success && dos25.data?.attendance.records.length === 1, "Attendance scoped to 2025-26 (1 record)");
  assert(dos26.success && dos26.data?.finance.summary.totalBilled === 50000 && dos26.data.finance.summary.outstandingBalance === 30000, `2026-27 finance excludes CANCELLED invoice (billed=${dos26.data?.finance.summary.totalBilled}, out=${dos26.data?.finance.summary.outstandingBalance})`);
  assert(dos25.success && dos25.data?.finance.summary.totalBilled === 40000 && dos25.data.finance.summary.status === "CLEARED", `2025-26 finance shows CLEARED ₹40,000`);
  assert(dos26.success && dos26.data?.examinations.summaries.length === 2, "Admin sees both PUBLISHED and DRAFT exam summaries in 2026-27");
  assert(!dosBad.success && dosBad.code === "INVALID_ACADEMIC_YEAR", "Invalid academicYearCode rejected safely");

  // 3. Publication restrictions & RBAC isolation
  console.log("\n3. Testing publication gate & cross-user RBAC isolation...");
  setTestSessionToken(stuATok);
  const stuSelfDos = await getStudentDossierAction(stuA.id, "2026-27");
  assert(stuSelfDos.success && stuSelfDos.data?.examinations.summaries.length === 1 && stuSelfDos.data.examinations.summaries[0].approvalStatus === "PUBLISHED", "Student sees ONLY PUBLISHED exam result in 2026-27");

  setTestSessionToken(stuBTok);
  const crossStu = await getStudentDossierAction(stuA.id, "2026-27");
  assert(!crossStu.success && crossStu.code === "FORBIDDEN", "Student B denied Student A dossier (FORBIDDEN)");

  setTestSessionToken(facTok);
  const facOwnCohort = await getStudentDossierAction(stuA.id, "2026-27");
  const facOtherCohort = await getStudentDossierAction(stuB.id, "2026-27");
  assert(facOwnCohort.success && facOwnCohort.data?.examinations.summaries.length === 1, "Faculty sees assigned cohort student with PUBLISHED exams only");
  assert(!facOtherCohort.success && facOtherCohort.code === "FORBIDDEN", "Faculty denied student outside assigned cohort");

  setTestSessionToken(hodTok);
  const hodDos = await getStudentDossierAction(stuA.id, "2026-27");
  assert(hodDos.success, "HOD retains institution-wide dossier read access");

  // 4. Profile-photo integration
  console.log("\n4. Testing profile-photo workflow integrated with dossier...");
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array(VALID_PNG)], "stu.png", { type: "image/png" }));
  const upRes = await uploadStudentProfilePhotoAction(stuA.id, fd);
  assert(upRes.success && upRes.data?.status === "PENDING_VERIFICATION", "Photo uploaded as PENDING_VERIFICATION");
  const stPending = await getStudentProfilePhotoStateAction(stuA.id);
  assert(stPending.success && stPending.data?.verifiedPhotoUrl === null, "Pending photo NOT exposed as official");
  const verRes = await verifyStudentProfilePhotoAction(upRes.data!.id, "VERIFIED");
  assert(verRes.success && verRes.data?.linkedToProfile === true, "HOD verified student photo");
  const stVerified = await getStudentProfilePhotoStateAction(stuA.id);
  assert(stVerified.success && stVerified.data?.verifiedPhotoUrl === `/api/students/${stuA.id}/photo`, "Verified photo URL exposed after approval");

  // 5. Static UI wiring checks
  console.log("\n5. Testing UI wiring checks...");
  const dirSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/students/StudentsView.tsx"), "utf8");
  const dosSrc = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/students/StudentDossierView.tsx"), "utf8");
  assert(dirSrc.includes("IdentityPhoto") && dirSrc.includes("selectedDivision") && dirSrc.includes("handleExportCSV"), "StudentsView wires IdentityPhoto, Division filter, and CSV export");
  assert(dosSrc.includes("useAcademicYear()") && dosSrc.includes("IdentityPhoto") && dosSrc.includes("uploadStudentProfilePhotoAction") && dosSrc.includes("verifyStudentProfilePhotoAction") && dosSrc.includes("/modules/finance/receipts/"), "StudentDossierView wires AcademicYearContext, IdentityPhoto, photo upload/verify, and D.3.2 printable receipt links");

  // Protected DB hashes unchanged
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.2.2 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
}

runTests()
  .catch((err) => {
    console.error("FATAL TEST ERROR:", err);
    failed += 1;
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    if (fs.existsSync(freshDbPath)) { try { fs.unlinkSync(freshDbPath); } catch { /* ignore */ } }
    if (fs.existsSync(tempStorageDir)) { try { fs.rmSync(tempStorageDir, { recursive: true, force: true }); } catch { /* ignore */ } }
    process.exit(failed > 0 ? 1 : 0);
  });
