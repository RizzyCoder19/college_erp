import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";

const ROOT = "G:/rpihm-campusos";
const DEV_DB = path.join(ROOT, "prisma/dev.db");
const BAK_DB = path.join(ROOT, "prisma/dev.db.pre_notices_migration.bak");
const ISO_DEV_DB = path.join(ROOT, "prisma/isolated_dev.db");
const ISO_TEST_DB = path.join(ROOT, "prisma/isolated_test.db");
const BASE_URL = "http://localhost:3001";

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

function makeSolidPng(r: number, g: number, b: number): Buffer {
  const crc32 = (buf: Buffer): number => {
    let c = ~0;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (~c) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(8, 0);
  ihdr.writeUInt32BE(8, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows: Buffer[] = [];
  for (let y = 0; y < 8; y++) {
    const row = Buffer.alloc(1 + 8 * 3);
    for (let x = 0; x < 8; x++) {
      row[1 + x * 3] = r;
      row[2 + x * 3] = g;
      row[3 + x * 3] = b;
    }
    rows.push(row);
  }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

async function main() {
  const preDev = sha256(DEV_DB);
  const preBak = sha256(BAK_DB);
  let passed = 0;
  const check = async (label: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  };

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE G.3.1: LIVE 4-ROLE + HELP + PHOTO MATRIX");
  console.log("=================================================================\n");

  // PART A: Live HTTP checks against http://localhost:3001 (isolated_dev.db)
  const { PrismaClient } = await import("@prisma/client");
  const devPrisma = new PrismaClient({ datasources: { db: { url: `file:${ISO_DEV_DB.replace(/\\/g, "/")}` } } });
  const mintedHashes: string[] = [];

  const mint = async (email?: string, role?: string) => {
    const u = email
      ? await devPrisma.userAccount.findUnique({ where: { email } })
      : await devPrisma.userAccount.findFirst({ where: { role, isActive: true } });
    assert.ok(u, `Missing account for ${email || role}`);
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await devPrisma.session.create({
      data: { tokenHash, userId: u.id, expiresAt: new Date(Date.now() + 5 * 60_000) },
    });
    mintedHashes.push(tokenHash);
    return { token, user: u };
  };

  try {
    console.log("1. Testing live /modules/help across all 4 roles + unauthenticated...");
    await check("Unauthenticated /modules/help redirects (307) to /login", async () => {
      const r = await fetch(`${BASE_URL}/modules/help`, { redirect: "manual" });
      assert.equal(r.status, 307);
      assert.ok((r.headers.get("location") || "").includes("/login"));
    });

    const principal = await mint(undefined, "SYSTEM_ADMIN");
    const hod = await mint(undefined, "ACADEMIC_ADMIN");
    const faculty = await mint(undefined, "FACULTY_MEMBER");
    const student = await mint(undefined, "STUDENT_VIEWER");

    for (const [label, sess] of [
      ["SYSTEM_ADMIN", principal],
      ["ACADEMIC_ADMIN", hod],
      ["FACULTY_MEMBER", faculty],
      ["STUDENT_VIEWER", student],
    ] as const) {
      await check(`${label} /modules/help returns HTTP 200 with Help & Support Center`, async () => {
        const r = await fetch(`${BASE_URL}/modules/help`, {
          headers: { Cookie: `rpihm_session_token=${sess.token}` },
          redirect: "manual",
        });
        assert.equal(r.status, 200, `Expected 200 for ${label}, got ${r.status}`);
        const html = await r.text();
        assert.ok(html.includes("Help &amp; Support Center") || html.includes("Help & Support Center"));
        assert.ok(html.includes("Config Pending"));
      });
    }

    console.log("\n2. Testing excluded modules & RBAC partitioning (live HTTP)...");
    for (const slug of ["hostel", "library", "transport"]) {
      await check(`SYSTEM_ADMIN /modules/${slug} returns HTTP 404 (excluded)`, async () => {
        const r = await fetch(`${BASE_URL}/modules/${slug}`, {
          headers: { Cookie: `rpihm_session_token=${principal.token}` },
          redirect: "manual",
        });
        assert.equal(r.status, 404);
      });
    }
    await check("STUDENT_VIEWER /modules/students concealed as 404", async () => {
      const r = await fetch(`${BASE_URL}/modules/students`, {
        headers: { Cookie: `rpihm_session_token=${student.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 404);
    });
    await check("FACULTY_MEMBER /modules/finance concealed as 404", async () => {
      const r = await fetch(`${BASE_URL}/modules/finance`, {
        headers: { Cookie: `rpihm_session_token=${faculty.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 404);
    });
    await check("ACADEMIC_ADMIN /modules/students returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/modules/students`, {
        headers: { Cookie: `rpihm_session_token=${hod.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 200);
    });
    await check("STUDENT_VIEWER /portal/student returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/portal/student`, {
        headers: { Cookie: `rpihm_session_token=${student.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 200);
    });
    await check("FACULTY_MEMBER /portal/faculty returns HTTP 200", async () => {
      const r = await fetch(`${BASE_URL}/portal/faculty`, {
        headers: { Cookie: `rpihm_session_token=${faculty.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 200);
    });
    await check("SYSTEM_ADMIN dashboard / returns HTTP 200 with live Quick Actions", async () => {
      const r = await fetch(`${BASE_URL}/?ay=2026-27`, {
        headers: { Cookie: `rpihm_session_token=${principal.token}` },
        redirect: "manual",
      });
      assert.equal(r.status, 200);
      const html = await r.text();
      assert.ok(html.includes("Quick Actions"));
      assert.ok(!html.includes("Notice Integration Pending"));
    });
  } finally {
    if (mintedHashes.length > 0) {
      await devPrisma.session.deleteMany({ where: { tokenHash: { in: mintedHashes } } });
    }
    await devPrisma.$disconnect();
  }

  // PART B: Independent multi-identity photo lifecycle matrix on disposable DB copy + LOCAL_PRIVATE
  console.log("\n3. Testing independent identity photo matrix (disposable copy + LOCAL_PRIVATE)...");
  const tmpDb = path.join(ROOT, "prisma/disposable_g31_photo_matrix.db");
  fs.copyFileSync(ISO_TEST_DB, tmpDb);
  process.env.DATABASE_URL = `file:${tmpDb.replace(/\\/g, "/")}`;
  process.env.STORAGE_PROVIDER = "LOCAL_PRIVATE";
  process.env.SUPABASE_URL = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";

  const tmpStorageDir = path.join(ROOT, "storage/private_documents_g31_tmp");
  const { setDocumentStorageProvider, LocalPrivateStorageProvider } = await import("../src/lib/storage/index");
  const localProvider = new LocalPrivateStorageProvider(tmpStorageDir);
  setDocumentStorageProvider(localProvider);

  const { PrismaClient: TestPrisma } = await import("@prisma/client");
  const { default: appPrisma } = await import("../src/lib/db");
  const tdb = new TestPrisma({ datasources: { db: { url: `file:${tmpDb.replace(/\\/g, "/")}` } } });
  const { ProfilePhotoRepository } = await import("../src/lib/dal/profilePhotoRepository");
  const { resolveAccountPhoto } = await import("../src/lib/auth/session");

  try {
    const admin = await tdb.userAccount.findFirst({ where: { role: "SYSTEM_ADMIN" } });
    const students = await tdb.student.findMany({ where: { photoDocumentId: null }, take: 3 });
    const staffs = await tdb.staff.findMany({ where: { photoDocumentId: null }, take: 2 });
    assert.ok(admin && students.length === 3 && staffs.length === 2, "Missing test fixtures");

    const [stuA, stuB, stuC] = students;
    const [facA, facB] = staffs;

    // Student A: distinct blue PNG -> verified
    const upA1 = await ProfilePhotoRepository.uploadStudentProfilePhoto({
      entityId: stuA.id, buffer: makeSolidPng(20, 60, 180), originalFileName: "stuA_v1.png", reportedMimeType: "image/png", uploadedByUserId: admin!.id,
    });
    assert.ok(upA1.success);
    const verA1 = await ProfilePhotoRepository.verifyStudentProfilePhoto({ photoId: upA1.data!.id, reviewerUserId: admin!.id, decision: "VERIFIED" });
    assert.ok(verA1.success);

    // Student A: replacement green PNG -> v1 SUPERSEDED, v2 VERIFIED
    const upA2 = await ProfilePhotoRepository.uploadStudentProfilePhoto({
      entityId: stuA.id, buffer: makeSolidPng(25, 160, 80), originalFileName: "stuA_v2.png", reportedMimeType: "image/png", uploadedByUserId: admin!.id,
    });
    assert.ok(upA2.success);
    const verA2 = await ProfilePhotoRepository.verifyStudentProfilePhoto({ photoId: upA2.data!.id, reviewerUserId: admin!.id, decision: "VERIFIED" });
    assert.ok(verA2.success);

    // Student C: distinct yellow PNG -> REJECTED
    const upC = await ProfilePhotoRepository.uploadStudentProfilePhoto({
      entityId: stuC.id, buffer: makeSolidPng(210, 180, 30), originalFileName: "stuC.png", reportedMimeType: "image/png", uploadedByUserId: admin!.id,
    });
    assert.ok(upC.success);
    const rejC = await ProfilePhotoRepository.verifyStudentProfilePhoto({ photoId: upC.data!.id, reviewerUserId: admin!.id, decision: "REJECTED", reason: "Blurry test image" });
    assert.ok(rejC.success);

    // Faculty A: distinct crimson PNG -> VERIFIED
    const upFA = await ProfilePhotoRepository.uploadStaffProfilePhoto({
      entityId: facA.id, buffer: makeSolidPng(190, 35, 45), originalFileName: "facA.png", reportedMimeType: "image/png", uploadedByUserId: admin!.id,
    });
    assert.ok(upFA.success);
    const verFA = await ProfilePhotoRepository.verifyStaffProfilePhoto({ photoId: upFA.data!.id, reviewerUserId: admin!.id, decision: "VERIFIED" });
    assert.ok(verFA.success);

    await check("Student A active photo switched to v2 and v1 marked SUPERSEDED", async () => {
      const sA = await tdb.student.findUnique({ where: { id: stuA.id } });
      const d1 = await tdb.studentDocument.findUnique({ where: { id: upA1.data!.id } });
      assert.equal(sA?.photoDocumentId, upA2.data!.id);
      assert.equal(d1?.status, "SUPERSEDED");
      const r = resolveAccountPhoto({ studentId: stuA.id, studentPhotoDocumentId: sA?.photoDocumentId, staffId: null });
      assert.deepEqual(r, { photoUrl: `/api/students/${stuA.id}/photo`, photoStatus: "VERIFIED" });
    });
    await check("Student B (no photo) resolves to NONE", async () => {
      const sB = await tdb.student.findUnique({ where: { id: stuB.id } });
      const r = resolveAccountPhoto({ studentId: stuB.id, studentPhotoDocumentId: sB?.photoDocumentId, staffId: null });
      assert.deepEqual(r, { photoUrl: null, photoStatus: "NONE" });
    });
    await check("Student C (rejected photo) resolves to NONE and pointer stays null", async () => {
      const sC = await tdb.student.findUnique({ where: { id: stuC.id } });
      assert.equal(sC?.photoDocumentId, null);
      const r = resolveAccountPhoto({ studentId: stuC.id, studentPhotoDocumentId: sC?.photoDocumentId, staffId: null });
      assert.deepEqual(r, { photoUrl: null, photoStatus: "NONE" });
    });
    await check("Faculty A resolves to own faculty photo URL (distinct from Student A)", async () => {
      const fA = await tdb.staff.findUnique({ where: { id: facA.id } });
      const r = resolveAccountPhoto({ studentId: null, staffId: facA.id, staffPhotoDocumentId: fA?.photoDocumentId });
      assert.deepEqual(r, { photoUrl: `/api/faculty/${facA.id}/photo`, photoStatus: "VERIFIED" });
      assert.notEqual(r.photoUrl, `/api/students/${stuA.id}/photo`);
    });
    await check("Faculty B (no photo) and Admin resolve to NONE", async () => {
      const fB = await tdb.staff.findUnique({ where: { id: facB.id } });
      assert.deepEqual(resolveAccountPhoto({ studentId: null, staffId: facB.id, staffPhotoDocumentId: fB?.photoDocumentId }), { photoUrl: null, photoStatus: "NONE" });
      assert.deepEqual(resolveAccountPhoto({ studentId: null, staffId: null }), { photoUrl: null, photoStatus: "NONE" });
    });
  } finally {
    setDocumentStorageProvider(null);
    await tdb.$disconnect();
    await appPrisma.$disconnect();
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      const f = tmpDb + ext;
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // Windows handle release race; safe to ignore after disconnect
        }
      }
    }
    if (fs.existsSync(tmpStorageDir)) fs.rmSync(tmpStorageDir, { recursive: true, force: true });
  }

  console.log("\n4. Verifying protected database hashes unchanged...");
  await check("prisma/dev.db unchanged", () => assert.equal(sha256(DEV_DB), preDev));
  await check("prisma/dev.db.pre_notices_migration.bak unchanged", () => assert.equal(sha256(BAK_DB), preBak));

  console.log(`\n=================================================================`);
  console.log(`MILESTONE G.3.1 SUMMARY: ${passed} passed, 0 failed`);
  console.log(`=================================================================`);
}

main().catch((err) => {
  console.error("G31_TEST_FAILED:", err);
  process.exit(1);
});
