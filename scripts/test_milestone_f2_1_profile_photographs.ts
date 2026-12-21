import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as {
  DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => {
    prepare: (sql: string) => { all: () => unknown[]; get: () => unknown };
    close: () => void;
  };
};

const freshDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_1_fresh.db");
const devCopyPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_1_devcopy.db");
const tempStorageDir = path.resolve("G:/rpihm-campusos/storage/disposable_f2_1_test");

for (const f of [freshDbPath, devCopyPath]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
if (fs.existsSync(tempStorageDir)) fs.rmSync(tempStorageDir, { recursive: true, force: true });
fs.mkdirSync(tempStorageDir, { recursive: true });

process.env.DATABASE_URL = `file:${freshDbPath.replace(/\\/g, "/")}`;
process.env.STORAGE_PROVIDER = "";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.STORAGE_ROOT = tempStorageDir;

// Minimal valid synthetic image headers for validation & round-trip testing (NOT real portraits)
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]);
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const FAKE_PDF = Buffer.from("%PDF-1.4\n%fake\n");
const FAKE_SVG = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
const GARBAGE = Buffer.from("not-an-image-at-all");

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

function makeFormData(buf: Buffer, name: string, type: string): FormData {
  const fd = new FormData();
  const file = new File([new Uint8Array(buf)], name, { type });
  fd.set("file", file);
  return fd;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaRef: any = null;

async function runTests() {
  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.2.1: PROFILE PHOTOGRAPHS & STORAGE SUITE");
  console.log("Targets: disposable_f2_1_fresh.db & disposable_f2_1_devcopy.db");
  console.log("=================================================================\n");

  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });

  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { createSession, SESSION_COOKIE_NAME } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { validateProfilePhotoFile, MAX_PROFILE_PHOTO_SIZE } = await import("../src/lib/storage/validation");
  const { LocalPrivateStorageProvider, setDocumentStorageProvider } = await import("../src/lib/storage");
  const {
    uploadStudentProfilePhotoAction,
    verifyStudentProfilePhotoAction,
    getStudentProfilePhotoStateAction,
    uploadStaffProfilePhotoAction,
    verifyStaffProfilePhotoAction,
    getStaffProfilePhotoStateAction,
  } = await import("../src/lib/actions/profilePhotos");
  const { GET: studentPhotoGET } = await import("../src/app/api/students/[id]/photo/route");
  const { GET: facultyPhotoGET } = await import("../src/app/api/faculty/[id]/photo/route");
  const { NextRequest } = await import("next/server");

  setDocumentStorageProvider(new LocalPrivateStorageProvider(tempStorageDir));

  // 1. Validation tests
  console.log("1. Testing profile photograph file validation...");
  assert(validateProfilePhotoFile(VALID_PNG, "pic.png", "image/png").isValid, "Valid PNG accepted");
  assert(validateProfilePhotoFile(VALID_JPEG, "pic.jpg", "image/jpeg").isValid, "Valid JPEG accepted");
  assert(!validateProfilePhotoFile(FAKE_PDF, "doc.pdf", "application/pdf").isValid, "PDF rejected for profile photo");
  assert(!validateProfilePhotoFile(FAKE_SVG, "xss.svg", "image/svg+xml").isValid, "SVG rejected for profile photo");
  assert(!validateProfilePhotoFile(GARBAGE, "fake.png", "image/png").isValid, "Invalid binary content with .png ext rejected");
  assert(!validateProfilePhotoFile(VALID_PNG, "spoof.jpg", "image/jpeg").isValid, "PNG bytes with .jpg ext / MIME spoofing rejected");
  assert(!validateProfilePhotoFile(VALID_PNG, "spoof.png", "image/jpeg").isValid, "Declared MIME mismatch rejected");
  assert(!validateProfilePhotoFile(Buffer.alloc(0), "empty.png", "image/png").isValid, "Empty 0-byte file rejected");
  const oversized = Buffer.concat([VALID_PNG, Buffer.alloc(MAX_PROFILE_PHOTO_SIZE + 10)]);
  assert(!validateProfilePhotoFile(oversized, "huge.png", "image/png").isValid, "Oversized (>2 MB) photo rejected");

  // Seed fixtures
  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const stuA = await prisma.student.create({ data: { rollNumber: "R-A", prn: "PRN-A", fullName: "Student A", email: "sa@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stuB = await prisma.student.create({ data: { rollNumber: "R-B", prn: "PRN-B", fullName: "Student B", email: "sb@example.invalid", phone: "9100000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });
  const staffA = await prisma.staff.create({ data: { employeeId: "EMP-A", fullName: "Prof. A", email: "fa@example.invalid", phone: "9000000001", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const staffB = await prisma.staff.create({ data: { employeeId: "EMP-B", fullName: "Prof. B", email: "fb@example.invalid", phone: "9000000002", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });

  const adminUser = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const hodUser = await prisma.userAccount.create({ data: { email: "hod@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true } });
  const stuUserA = await prisma.userAccount.create({ data: { email: "sua@example.invalid", passwordHash: "h", salt: "s", fullName: "Student A", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true } });
  const stuUserB = await prisma.userAccount.create({ data: { email: "sub@example.invalid", passwordHash: "h", salt: "s", fullName: "Student B", role: "STUDENT_VIEWER", studentId: stuB.id, isActive: true } });
  const facUserA = await prisma.userAccount.create({ data: { email: "fua@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. A", role: "FACULTY_MEMBER", staffId: staffA.id, isActive: true } });
  const facUserB = await prisma.userAccount.create({ data: { email: "fub@example.invalid", passwordHash: "h", salt: "s", fullName: "Prof. B", role: "FACULTY_MEMBER", staffId: staffB.id, isActive: true } });

  const adminTok = (await createSession(adminUser.id)).token;
  const hodTok = (await createSession(hodUser.id)).token;
  const stuATok = (await createSession(stuUserA.id)).token;
  const stuBTok = (await createSession(stuUserB.id)).token;
  const facATok = (await createSession(facUserA.id)).token;
  const facBTok = (await createSession(facUserB.id)).token;

  const makeReq = (url: string, token?: string) => {
    const req = new NextRequest(url);
    if (token) req.cookies.set(SESSION_COOKIE_NAME, token);
    return req;
  };

  // 2. Upload authorization checks
  console.log("\n2. Testing upload authorization & unverified state...");
  setTestSessionToken(null);
  assert(!(await uploadStudentProfilePhotoAction(stuA.id, makeFormData(VALID_PNG, "a.png", "image/png"))).success, "Unauthenticated student photo upload rejected");

  setTestSessionToken(stuATok);
  const crossStuUp = await uploadStudentProfilePhotoAction(stuB.id, makeFormData(VALID_PNG, "x.png", "image/png"));
  assert(!crossStuUp.success && crossStuUp.code === "FORBIDDEN", "Student A denied uploading photo for Student B");

  const ownStuUp1 = await uploadStudentProfilePhotoAction(stuA.id, makeFormData(VALID_PNG, "../../evil.png", "image/png"));
  assert(ownStuUp1.success && ownStuUp1.data?.status === "PENDING_VERIFICATION", "Student A upload accepted as PENDING_VERIFICATION (sanitized key)");

  const pendingState = await getStudentProfilePhotoStateAction(stuA.id);
  assert(pendingState.success && pendingState.data?.status === "PENDING_VERIFICATION" && pendingState.data.verifiedPhotoUrl === null, "Unverified student photo is NOT exposed as verified");

  // Unverified photo must return 404 on normal photo route
  const pendingHttp = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`, stuATok), { params: Promise.resolve({ id: stuA.id }) });
  assert(pendingHttp.status === 404, "Unverified student photo route returns 404 (not served as official)");

  // 3. Rejection workflow
  console.log("\n3. Testing verification & rejection workflow...");
  setTestSessionToken(stuATok);
  assert(!(await verifyStudentProfilePhotoAction(ownStuUp1.data!.id, "VERIFIED")).success, "Student cannot self-verify own photo");

  setTestSessionToken(hodTok);
  const noReasonRej = await verifyStudentProfilePhotoAction(ownStuUp1.data!.id, "REJECTED", "");
  assert(!noReasonRej.success && noReasonRej.code === "REASON_REQUIRED", "Rejecting without reason is blocked");
  const rejRes = await verifyStudentProfilePhotoAction(ownStuUp1.data!.id, "REJECTED", "Blurry image");
  assert(rejRes.success && rejRes.data?.linkedToProfile === false, "HOD rejected blurry photo; not linked to profile");

  const rejState = await getStudentProfilePhotoStateAction(stuA.id);
  assert(rejState.success && rejState.data?.status === "REJECTED" && rejState.data.verifiedPhotoUrl === null, "Rejected photo falls back to monogram");

  // 4. Upload v2, verify by Principal, check private HTTP delivery & cross-student denial
  console.log("\n4. Testing verified delivery, headers & cross-account isolation...");
  setTestSessionToken(stuATok);
  const ownStuUp2 = await uploadStudentProfilePhotoAction(stuA.id, makeFormData(VALID_JPEG, "clear.jpg", "image/jpeg"));
  assert(ownStuUp2.success && ownStuUp2.data?.version === 2, "Replacement student photo increments version to 2");

  setTestSessionToken(adminTok);
  const verRes2 = await verifyStudentProfilePhotoAction(ownStuUp2.data!.id, "VERIFIED");
  assert(verRes2.success && verRes2.data?.linkedToProfile === true, "Principal verified student photo v2 and linked to Student.photoDocumentId");

  // Authorized delivery: self student + Principal + HOD
  const okSelf = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`, stuATok), { params: Promise.resolve({ id: stuA.id }) });
  assert(okSelf.status === 200 && okSelf.headers.get("X-Content-Type-Options") === "nosniff" && (okSelf.headers.get("Cache-Control") || "").includes("private"), "Verified photo served to owning student with private + nosniff headers");
  const okAdmin = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`, adminTok), { params: Promise.resolve({ id: stuA.id }) });
  assert(okAdmin.status === 200, "Principal can access verified student photo");

  // Cross-student & unauthenticated denial
  const unauthHttp = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`), { params: Promise.resolve({ id: stuA.id }) });
  assert(unauthHttp.status === 401, "Unauthenticated direct URL request returns 401");
  const crossStuHttp = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`, stuBTok), { params: Promise.resolve({ id: stuA.id }) });
  assert(crossStuHttp.status === 403, "Student B denied Student A's photo (403)");
  const crossStuState = await getStudentProfilePhotoStateAction(stuA.id);
  setTestSessionToken(stuBTok);
  assert(!(await getStudentProfilePhotoStateAction(stuA.id)).success, "Student B denied Student A's photo state action");
  assert(crossStuState.success, "Principal retains state-action read access");

  // 5. Replacement history preserved (v3 supersedes v2)
  setTestSessionToken(stuATok);
  const ownStuUp3 = await uploadStudentProfilePhotoAction(stuA.id, makeFormData(VALID_PNG, "v3.png", "image/png"));
  setTestSessionToken(adminTok);
  await verifyStudentProfilePhotoAction(ownStuUp3.data!.id, "VERIFIED");
  const v2After = await prisma.studentDocument.findUnique({ where: { id: ownStuUp2.data!.id } });
  assert(v2After?.status === "SUPERSEDED" && v2After.isArchived === true, "Previous verified photo v2 marked SUPERSEDED & archived when v3 verified");

  // 6. Faculty photo workflow & cross-faculty denial
  console.log("\n5. Testing Faculty photo workflow & cross-faculty isolation...");
  setTestSessionToken(facATok);
  assert(!(await uploadStaffProfilePhotoAction(staffB.id, makeFormData(VALID_PNG, "x.png", "image/png"))).success, "Faculty A denied uploading photo for Faculty B");
  const facUp = await uploadStaffProfilePhotoAction(staffA.id, makeFormData(VALID_PNG, "prof.png", "image/png"));
  assert(facUp.success && facUp.data?.status === "PENDING_VERIFICATION", "Faculty A upload starts as PENDING_VERIFICATION");
  assert(!(await verifyStaffProfilePhotoAction(facUp.data!.id, "VERIFIED")).success, "Faculty A cannot self-verify own photo");

  setTestSessionToken(hodTok);
  const facVer = await verifyStaffProfilePhotoAction(facUp.data!.id, "VERIFIED");
  assert(facVer.success && facVer.data?.linkedToProfile === true, "HOD verified Faculty A photo");

  const facSelfHttp = await facultyPhotoGET(makeReq(`http://localhost:3001/api/faculty/${staffA.id}/photo`, facATok), { params: Promise.resolve({ id: staffA.id }) });
  assert(facSelfHttp.status === 200, "Faculty A can view own verified photo");
  const crossFacHttp = await facultyPhotoGET(makeReq(`http://localhost:3001/api/faculty/${staffA.id}/photo`, facBTok), { params: Promise.resolve({ id: staffA.id }) });
  assert(crossFacHttp.status === 403, "Faculty B denied Faculty A's photo (403)");
  const stuOnFacHttp = await facultyPhotoGET(makeReq(`http://localhost:3001/api/faculty/${staffA.id}/photo`, stuATok), { params: Promise.resolve({ id: staffA.id }) });
  assert(stuOnFacHttp.status === 403, "Student denied Faculty A's private photo (403)");
  setTestSessionToken(facBTok);
  assert(!(await getStaffProfilePhotoStateAction(staffA.id)).success, "Faculty B denied Faculty A's photo state action");

  // 7. Missing object & storage provider failure handling
  console.log("\n6. Testing missing storage object & storage failure handling...");
  const v3Doc = await prisma.studentDocument.findUnique({ where: { id: ownStuUp3.data!.id } });
  const v3Path = path.join(tempStorageDir, v3Doc!.storageKey);
  if (fs.existsSync(v3Path)) fs.unlinkSync(v3Path);
  const missingHttp = await studentPhotoGET(makeReq(`http://localhost:3001/api/students/${stuA.id}/photo`, adminTok), { params: Promise.resolve({ id: stuA.id }) });
  assert(missingHttp.status === 404, "Missing storage object returns clean 404");

  // Simulate storage provider failure on read
  setDocumentStorageProvider({
    storeDocument: async () => { throw new Error("Simulated secret_key_leak_xyz failure"); },
    readDocument: async () => { throw new Error("Simulated /internal/path failure"); },
    deleteDocument: async () => false,
    documentExists: async () => false,
  });
  const failHttp = await facultyPhotoGET(makeReq(`http://localhost:3001/api/faculty/${staffA.id}/photo`, adminTok), { params: Promise.resolve({ id: staffA.id }) });
  const failBody = await failHttp.text();
  assert(failHttp.status === 503 && !failBody.includes("/internal/path"), "Storage failure returns sanitized 503 without leaking paths");
  setDocumentStorageProvider(new LocalPrivateStorageProvider(tempStorageDir));

  // 8. Migration check on disposable copy of prisma/dev.db
  console.log("\n7. Testing formal migration on disposable copy of prisma/dev.db...");
  fs.copyFileSync(devDbPath, devCopyPath);
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: `file:${devCopyPath.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });
  const copyDb = new DatabaseSync(devCopyPath, { readOnly: true });
  const stuNull = (copyDb.prepare(`SELECT COUNT(*) AS c FROM "Student" WHERE photoDocumentId IS NULL`).get() as { c: number }).c;
  const stuAll = (copyDb.prepare(`SELECT COUNT(*) AS c FROM "Student"`).get() as { c: number }).c;
  const stfNull = (copyDb.prepare(`SELECT COUNT(*) AS c FROM "Staff" WHERE photoDocumentId IS NULL`).get() as { c: number }).c;
  const stfAll = (copyDb.prepare(`SELECT COUNT(*) AS c FROM "Staff"`).get() as { c: number }).c;
  copyDb.close();
  assert(stuNull === stuAll && stfNull === stfAll, `dev.db copy preserves all ${stuAll} students and ${stfAll} staff with photoDocumentId = NULL`);

  // Protected DB invariance
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.2.1 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
}

runTests()
  .catch((err) => {
    console.error("FATAL TEST ERROR:", err);
    failed += 1;
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    for (const f of [freshDbPath, devCopyPath]) {
      if (fs.existsSync(f)) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
    }
    if (fs.existsSync(tempStorageDir)) { try { fs.rmSync(tempStorageDir, { recursive: true, force: true }); } catch { /* ignore */ } }
    process.exit(failed > 0 ? 1 : 0);
  });
