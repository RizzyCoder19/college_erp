import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

const freshDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_5_test.db");
const tempStorageDir = path.resolve("G:/rpihm-campusos/storage/disposable_f2_5_test");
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
  console.log("CAMPUSOS — MILESTONE F.2.5: PHOTO UPLOAD RUNTIME & DIAGNOSTICS");
  console.log("Target DB: prisma/disposable_f2_5_test.db");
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
  const { LocalPrivateStorageProvider, setDocumentStorageProvider, getStorageStatus } = await import("../src/lib/storage");
  const {
    uploadStudentProfilePhotoAction,
    verifyStudentProfilePhotoAction,
    getStudentProfilePhotoStateAction,
    uploadStaffProfilePhotoAction,
    verifyStaffProfilePhotoAction,
  } = await import("../src/lib/actions/profilePhotos");
  const { GET: studentPhotoGET } = await import("../src/app/api/students/[id]/photo/route");
  const { NextRequest } = await import("next/server");

  // 1. Storage provider selection
  console.log("1. Testing storage provider selection...");
  assert(getStorageStatus().providerType === "LOCAL_PRIVATE", "Dev defaults to LOCAL_PRIVATE when Supabase vars unset");
  process.env.STORAGE_PROVIDER = "SUPABASE";
  assert(!getStorageStatus().available, "Explicit SUPABASE without credentials fails closed cleanly");
  process.env.STORAGE_PROVIDER = "";

  // Seed fixtures
  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const stu = await prisma.student.create({ data: { rollNumber: "R-1", prn: "PRN-1", fullName: "Student One", email: "s1@example.invalid", phone: "9100000001", dob: new Date("2005-01-01"), status: "ACTIVE" } });
  const stu2 = await prisma.student.create({ data: { rollNumber: "R-2", prn: "PRN-2", fullName: "Student Two", email: "s2@example.invalid", phone: "9100000002", dob: new Date("2005-01-02"), status: "ACTIVE" } });
  const staff = await prisma.staff.create({ data: { employeeId: "EMP-1", fullName: "Prof. One", email: "p1@example.invalid", phone: "9000000001", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const admin = await prisma.userAccount.create({ data: { email: "admin@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true } });
  const stuUser2 = await prisma.userAccount.create({ data: { email: "su2@example.invalid", passwordHash: "h", salt: "s", fullName: "Student Two", role: "STUDENT_VIEWER", studentId: stu2.id, isActive: true } });

  const adminTok = (await createSession(admin.id)).token;
  const stu2Tok = (await createSession(stuUser2.id)).token;
  setTestSessionToken(adminTok);

  const makeFd = (buf = VALID_PNG, name = "test.png", type = "image/png") => {
    const fd = new FormData();
    fd.set("file", new File([new Uint8Array(buf)], name, { type }));
    return fd;
  };

  // 2. Structured error classification tests (ENOTFOUND, 401/403, bucket not found)
  console.log("\n2. Testing structured storage error classification & no orphan DB rows...");
  setDocumentStorageProvider({
    storeDocument: async () => { throw new Error("Supabase Storage upload failed: fetch failed [cause:ENOTFOUND]"); },
    readDocument: async () => null,
    deleteDocument: async () => true,
    documentExists: async () => false,
  });
  const eNet = await uploadStudentProfilePhotoAction(stu.id, makeFd());
  assert(!eNet.success && eNet.code === "STORAGE_UNREACHABLE" && /\(Ref: [0-9a-f]{8}\)/.test(eNet.error || ""), "ENOTFOUND classified as STORAGE_UNREACHABLE with 8-char Ref ID");
  assert((await prisma.studentDocument.count({ where: { studentId: stu.id } })) === 0, "Failed upload created zero orphan StudentDocument rows");

  setDocumentStorageProvider({
    storeDocument: async () => { throw new Error("Supabase Storage upload failed: Invalid JWT [status:403]"); },
    readDocument: async () => null,
    deleteDocument: async () => true,
    documentExists: async () => false,
  });
  const eAuth = await uploadStudentProfilePhotoAction(stu.id, makeFd());
  assert(!eAuth.success && eAuth.code === "STORAGE_AUTH_ERROR" && !(eAuth.error || "").includes("JWT"), "403/Invalid JWT classified as STORAGE_AUTH_ERROR without leaking secret detail");

  setDocumentStorageProvider({
    storeDocument: async () => { throw new Error("Supabase Storage upload failed: Bucket not found [status:404]"); },
    readDocument: async () => null,
    deleteDocument: async () => true,
    documentExists: async () => false,
  });
  const eBucket = await uploadStudentProfilePhotoAction(stu.id, makeFd());
  assert(!eBucket.success && eBucket.code === "STORAGE_BUCKET_NOT_FOUND", "Bucket missing classified as STORAGE_BUCKET_NOT_FOUND");

  // 3. Real local private storage end-to-end (student + staff)
  console.log("\n3. Testing end-to-end upload -> PENDING -> VERIFY -> private GET...");
  setDocumentStorageProvider(new LocalPrivateStorageProvider(tempStorageDir));

  const badType = await uploadStudentProfilePhotoAction(stu.id, makeFd(Buffer.from("%PDF-1.4"), "bad.pdf", "application/pdf"));
  assert(!badType.success && badType.code === "UNSUPPORTED_FORMAT", "PDF rejected on upload");

  const upStu = await uploadStudentProfilePhotoAction(stu.id, makeFd());
  assert(upStu.success && upStu.data?.status === "PENDING_VERIFICATION", "Valid synthetic PNG uploaded as PENDING_VERIFICATION");

  const stPend = await getStudentProfilePhotoStateAction(stu.id);
  assert(stPend.success && stPend.data?.verifiedPhotoUrl === null, "Pending photo not displayed as official");

  const verStu = await verifyStudentProfilePhotoAction(upStu.data!.id, "VERIFIED");
  assert(verStu.success && verStu.data?.linkedToProfile === true, "Admin verified synthetic student photo");

  const reqAdmin = new NextRequest(`http://localhost:3001/api/students/${stu.id}/photo`);
  reqAdmin.cookies.set(SESSION_COOKIE_NAME, adminTok);
  const resOk = await studentPhotoGET(reqAdmin, { params: Promise.resolve({ id: stu.id }) });
  assert(resOk.status === 200 && resOk.headers.get("X-Content-Type-Options") === "nosniff", "Verified photo delivered privately (200 + nosniff)");

  const reqStu2 = new NextRequest(`http://localhost:3001/api/students/${stu.id}/photo`);
  reqStu2.cookies.set(SESSION_COOKIE_NAME, stu2Tok);
  const resDeny = await studentPhotoGET(reqStu2, { params: Promise.resolve({ id: stu.id }) });
  assert(resDeny.status === 403, "Other student denied access (403)");

  // Staff end-to-end
  const upStaff = await uploadStaffProfilePhotoAction(staff.id, makeFd());
  assert(upStaff.success && upStaff.data?.status === "PENDING_VERIFICATION", "Valid synthetic staff PNG uploaded as PENDING_VERIFICATION");
  const verStaff = await verifyStaffProfilePhotoAction(upStaff.data!.id, "VERIFIED");
  assert(verStaff.success && verStaff.data?.linkedToProfile === true, "Admin verified synthetic staff photo");

  // Protected DB hashes unchanged
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.2.5 SUMMARY: ${passed} passed, ${failed} failed`);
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
