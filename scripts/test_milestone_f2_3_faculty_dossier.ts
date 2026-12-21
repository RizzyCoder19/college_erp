import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const freshDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_3_test.db");
const tempStorageDir = path.resolve("G:/rpihm-campusos/storage/disposable_f2_3_test");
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
  console.log("CAMPUSOS — MILESTONE F.2.3: FACULTY DIRECTORY & DOSSIER SUITE");
  console.log("Target DB: prisma/disposable_f2_3_test.db");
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
  const { getFacultyDossierAction } = await import("../src/lib/actions/faculty");
  const {
    uploadStaffProfilePhotoAction,
    verifyStaffProfilePhotoAction,
    getStaffProfilePhotoStateAction,
  } = await import("../src/lib/actions/profilePhotos");
  const { escapeCsvCell, buildCsvDocument } = await import("../src/lib/utils/csv");

  setDocumentStorageProvider(new LocalPrivateStorageProvider(tempStorageDir));

  // Fixtures
  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem1 = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const divA = await prisma.division.create({ data: { name: "Div A", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Culinary Basics", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });
  const subj2 = await prisma.subject.create({ data: { code: "HM-102", title: "Legacy Course", credits: 2, semesterId: sem1.id, status: "ACTIVE" } });

  const staffA = await prisma.staff.create({ data: { employeeId: "EMP-A", fullName: "Prof. Alpha", email: "pa@example.invalid", phone: "9000000001", designation: "Chef Instructor", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const staffB = await prisma.staff.create({ data: { employeeId: "EMP-B", fullName: "Prof. Beta", email: "pb@example.invalid", phone: "9000000002", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2023-06-01"), status: "ACTIVE" } });
  const stuA = await prisma.student.create({ data: { rollNumber: "R-A", prn: "PRN-A", fullName: "Student A", email: "sa@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });

  // Multi-year assignments on same staff/subject/division (enabled by F.2.0!) + 1 legacy NULL
  const ta26 = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staffA.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });
  const ta25 = await prisma.teachingAssignment.create({ data: { academicYearId: ay25.id, staffId: staffA.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 3 } });
  await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staffA.id, subjectId: subj2.id, divisionId: divA.id, weeklyHours: 2 } });

  // Timetable entries: 1.5h in 2026-27, 1.0h in 2025-26
  await prisma.timetableEntry.create({ data: { academicYearId: ay26.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, teachingAssignmentId: ta26.id, dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:30", status: "ACTIVE" } });
  await prisma.timetableEntry.create({ data: { academicYearId: ay25.id, semesterId: sem1.id, divisionId: divA.id, subjectId: subj.id, teachingAssignmentId: ta25.id, dayOfWeek: "TUESDAY", startTime: "10:00", endTime: "11:00", status: "ACTIVE" } });

  const admin = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "secret_hash", salt: "secret_salt", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const hod = await prisma.userAccount.create({ data: { email: "hod@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true } });
  const facA = await prisma.userAccount.create({ data: { email: "fa@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. Alpha", role: "FACULTY_MEMBER", staffId: staffA.id, isActive: true } });
  const facB = await prisma.userAccount.create({ data: { email: "fb@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. Beta", role: "FACULTY_MEMBER", staffId: staffB.id, isActive: true } });
  const stuUser = await prisma.userAccount.create({ data: { email: "sa@example.invalid", passwordHash: "h", salt: "s", fullName: "Student A", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true } });

  const adminTok = (await createSession(admin.id)).token;
  const hodTok = (await createSession(hod.id)).token;
  const facATok = (await createSession(facA.id)).token;
  const facBTok = (await createSession(facB.id)).token;
  const stuTok = (await createSession(stuUser.id)).token;

  // 1. RBAC & missing ID checks
  console.log("1. Testing RBAC, self-only access, and missing ID...");
  setTestSessionToken(null);
  assert((await getFacultyDossierAction(staffA.id)).code === "UNAUTHORIZED", "Unauthenticated caller denied (UNAUTHORIZED)");

  setTestSessionToken(stuTok);
  assert((await getFacultyDossierAction(staffA.id)).code === "FORBIDDEN", "Student denied access to faculty dossier (FORBIDDEN)");

  setTestSessionToken(facATok);
  assert((await getFacultyDossierAction(staffA.id)).success === true, "Faculty A can view own dossier");
  assert((await getFacultyDossierAction(staffB.id)).code === "FORBIDDEN", "Faculty A denied Faculty B dossier (FORBIDDEN)");
  assert((await getFacultyDossierAction("does-not-exist")).code === "FORBIDDEN", "Faculty caller does not leak missing-ID existence");

  setTestSessionToken(facBTok);
  assert((await getFacultyDossierAction(staffA.id)).code === "FORBIDDEN", "Faculty B denied Faculty A dossier (FORBIDDEN)");

  setTestSessionToken(hodTok);
  assert((await getFacultyDossierAction(staffA.id)).success === true, "HOD retains institutional faculty dossier access");

  setTestSessionToken(adminTok);
  assert((await getFacultyDossierAction("does-not-exist")).code === "NOT_FOUND", "Admin gets NOT_FOUND for missing faculty ID");
  assert((await getFacultyDossierAction("EMP-A")).success === true, "Admin can resolve faculty dossier by employeeId");

  // 2. Academic-year filtering, multi-year separation, legacy NULL handling, workload consistency
  console.log("\n2. Testing multi-year assignments, legacy NULL & workload consistency...");
  const dos26 = await getFacultyDossierAction(staffA.id, "2026-27");
  const dos25 = await getFacultyDossierAction(staffA.id, "2025-26");
  const dosBad = await getFacultyDossierAction(staffA.id, "BAD-AY");

  assert(dos26.success && dos26.data?.teachingAssignments.length === 3, "Full multi-year + legacy assignment history preserved (3 rows)");
  assert(dos26.success && dos26.data?.teachingAssignments.filter((a) => a.isLegacyUnmapped).length === 1, "Legacy NULL assignment flagged isLegacyUnmapped = true");
  assert(dos26.success && dos26.data?.workloadSummary.prescribedWeeklyHours === 4 && dos26.data.workloadSummary.scheduledTimetableHours === 1.5, `2026-27 workload = 4h assigned / 1.5h scheduled (excludes legacy NULL)`);
  assert(dos25.success && dos25.data?.workloadSummary.prescribedWeeklyHours === 3 && dos25.data.workloadSummary.scheduledTimetableHours === 1, `2025-26 workload = 3h assigned / 1.0h scheduled`);
  assert(dos26.success && dos26.data?.timetableEntries.length === 1 && dos26.data.timetableEntries[0].dayOfWeek === "MONDAY", "2026-27 timetable shows only MONDAY slot");
  assert(dos25.success && dos25.data?.timetableEntries.length === 1 && dos25.data.timetableEntries[0].dayOfWeek === "TUESDAY", "2025-26 timetable shows only TUESDAY slot");
  assert(!dosBad.success && dosBad.code === "INVALID_ACADEMIC_YEAR", "Invalid academicYearCode rejected safely");

  // 3. Privacy check: no internal storage keys / password hashes leaked
  const serialized = JSON.stringify(dos26.data);
  assert(!serialized.includes("passwordHash") && !serialized.includes("secret_hash") && !serialized.includes("storageKey"), "No password hashes or storage keys leaked in dossier payload");

  // 4. Photo workflow integration
  console.log("\n3. Testing staff profile-photo upload/verify permissions...");
  setTestSessionToken(facATok);
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array(VALID_PNG)], "prof.png", { type: "image/png" }));
  const up = await uploadStaffProfilePhotoAction(staffA.id, fd);
  assert(up.success && up.data?.status === "PENDING_VERIFICATION", "Faculty self-upload starts PENDING_VERIFICATION");
  assert(!(await verifyStaffProfilePhotoAction(up.data!.id, "VERIFIED")).success, "Faculty cannot self-verify own photo");
  const pend = await getStaffProfilePhotoStateAction(staffA.id);
  assert(pend.success && pend.data?.verifiedPhotoUrl === null, "Pending photo not exposed as verified");

  setTestSessionToken(hodTok);
  const ver = await verifyStaffProfilePhotoAction(up.data!.id, "VERIFIED");
  assert(ver.success && ver.data?.linkedToProfile === true, "HOD verified faculty photo");

  // 5. CSV escaping & formula-injection protection
  console.log("\n4. Testing CSV escaping & formula-injection protection...");
  assert(escapeCsvCell("=SUM(A1:A2)") === `"'=SUM(A1:A2)"`, "Formula starting with = neutralized");
  assert(escapeCsvCell("+1+1") === `"'+1+1"`, "Formula starting with + neutralized");
  assert(escapeCsvCell("-cmd|'/C calc'!A0") === `"'-cmd|'/C calc'!A0"`, "Formula starting with - neutralized");
  assert(escapeCsvCell("@SUM(1,2)") === `"'@SUM(1,2)"`, "Formula starting with @ neutralized");
  assert(escapeCsvCell('Chef "Alpha", Vasai') === `"Chef ""Alpha"", Vasai"`, "Quotes and commas escaped per RFC 4180");
  const doc = buildCsvDocument(["Name", "Note"], [["Prof. A", "=HYPERLINK(\"x\")"]]);
  assert(doc.includes(`"'=HYPERLINK(""x"")"`), "buildCsvDocument neutralizes injected formula cells");

  // Protected DB hashes unchanged
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.2.3 SUMMARY: ${passed} passed, ${failed} failed`);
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
