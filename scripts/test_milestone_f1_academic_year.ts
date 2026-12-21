import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";
import { PrismaClient } from "@prisma/client";

const disposableDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f1_ay.db");
const disposableCopyPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f1_devcopy.db");
if (fs.existsSync(disposableDbPath)) fs.unlinkSync(disposableDbPath);
if (fs.existsSync(disposableCopyPath)) fs.unlinkSync(disposableCopyPath);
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
    getAcademicYearsAction,
    setAcademicYearCurrentAction,
    transitionAcademicEntityStatusAction,
  } = await import("../src/lib/actions/academics");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const devHashBefore = sha256(devDbPath);
  const bakHashBefore = sha256(bakDbPath);

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE F.1: ACADEMIC-YEAR ARCHITECTURE SUITE");
  console.log("Target Database: prisma/disposable_f1_ay.db");
  console.log("=================================================================\n");

  // 1. Verify Migration Index on Fresh DB
  console.log("1. Verifying schema & partial unique index on fresh DB...");
  const idx = (await prisma.$queryRawUnsafe(
    `SELECT name FROM sqlite_master WHERE type='index' AND name='idx_single_current_academic_year';`
  )) as Array<{ name: string }>;
  assert(idx.length === 1, "idx_single_current_academic_year created by formal migration");

  // Seed users and years
  const principal = await prisma.userAccount.create({
    data: { email: "f1.p@example.invalid", passwordHash: "h", salt: "s", fullName: "Principal", role: "SYSTEM_ADMIN", isActive: true },
  });
  const hod = await prisma.userAccount.create({
    data: { email: "f1.h@example.invalid", passwordHash: "h", salt: "s", fullName: "HOD", role: "ACADEMIC_ADMIN", isActive: true },
  });
  const faculty = await prisma.userAccount.create({
    data: { email: "f1.f@example.invalid", passwordHash: "h", salt: "s", fullName: "Faculty", role: "FACULTY_MEMBER", isActive: true },
  });
  const student = await prisma.userAccount.create({
    data: { email: "f1.s@example.invalid", passwordHash: "h", salt: "s", fullName: "Student", role: "STUDENT_VIEWER", isActive: true },
  });

  const ay26 = await prisma.academicYear.create({
    data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" },
  });
  const ay27 = await prisma.academicYear.create({
    data: { code: "2027-28", name: "AY 2027-28", startDate: new Date("2027-07-01"), endDate: new Date("2028-05-31"), isCurrent: false, status: "ACTIVE" },
  });
  const ayInactive = await prisma.academicYear.create({
    data: { code: "2024-25", name: "AY 2024-25", startDate: new Date("2024-07-01"), endDate: new Date("2025-05-31"), isCurrent: false, status: "INACTIVE" },
  });
  const ayArchived = await prisma.academicYear.create({
    data: { code: "2023-24", name: "AY 2023-24", startDate: new Date("2023-07-01"), endDate: new Date("2024-05-31"), isCurrent: false, status: "ARCHIVED", archivedAt: new Date("2024-06-01") },
  });

  // 2. DB-level single current year enforcement
  console.log("\n2. Testing DB-level single current academic year constraint...");
  let secondCurrentBlocked = false;
  try {
    await prisma.academicYear.update({ where: { id: ay27.id }, data: { isCurrent: true } });
  } catch {
    secondCurrentBlocked = true;
  }
  assert(secondCurrentBlocked, "Partial unique index rejects second isCurrent = true row");

  // 3. RBAC for reading & changing current year
  console.log("\n3. Testing RBAC for TopBar year loading & current-year changes...");
  const pTok = (await createSession(principal.id)).token;
  const hTok = (await createSession(hod.id)).token;
  const fTok = (await createSession(faculty.id)).token;
  const sTok = (await createSession(student.id)).token;

  for (const [label, tok] of [["Principal", pTok], ["HOD", hTok], ["Faculty", fTok], ["Student", sTok]] as const) {
    setTestSessionToken(tok);
    const r = await getAcademicYearsAction();
    assert(r.success && Array.isArray(r.data) && r.data.length === 4, `${label} can load academic years for TopBar selector`);
  }

  for (const [label, tok] of [["HOD", hTok], ["Faculty", fTok], ["Student", sTok]] as const) {
    setTestSessionToken(tok);
    const r = await setAcademicYearCurrentAction(ay27.id, true);
    assert(!r.success, `${label} denied changing institutional current year`);
  }

  // 4. Lifecycle guards on current & non-active years
  console.log("\n4. Testing current-year deactivation/archival guards...");
  setTestSessionToken(pTok);
  const deactCur = await transitionAcademicEntityStatusAction("AcademicYear", ay26.id, "INACTIVE");
  assert(!deactCur.success && deactCur.code === "CANNOT_DEACTIVATE_CURRENT_YEAR", "Blocks deactivating current year");

  const archCur = await transitionAcademicEntityStatusAction("AcademicYear", ay26.id, "ARCHIVED");
  assert(!archCur.success && archCur.code === "CANNOT_ARCHIVE_CURRENT_YEAR", "Blocks archiving current year");

  const setInact = await setAcademicYearCurrentAction(ayInactive.id, true);
  assert(!setInact.success && setInact.code === "CANNOT_ACTIVATE_NON_ACTIVE_YEAR", "Blocks setting INACTIVE year as current");

  const setArch = await setAcademicYearCurrentAction(ayArchived.id, true);
  assert(!setArch.success && setArch.code === "CANNOT_ACTIVATE_NON_ACTIVE_YEAR", "Blocks setting ARCHIVED year as current");

  // 5. Controlled switch + audit + concurrent switch safety
  console.log("\n5. Testing controlled current-year switch, audit, and concurrency...");
  const switchRes = await setAcademicYearCurrentAction(ay27.id, true);
  assert(switchRes.success && switchRes.data?.isCurrent === true, "Principal switched current year to 2027-28");
  const curAfter = await prisma.academicYear.findMany({ where: { isCurrent: true } });
  assert(curAfter.length === 1 && curAfter[0].id === ay27.id, "Exactly 1 current academic year exists after switch");

  const audits = await prisma.academicMasterAudit.findMany({ where: { entityType: "AcademicYear" } });
  assert(audits.length >= 1 && audits.some((a: { actorId: string; entityId: string }) => a.actorId === principal.id && a.entityId === ay27.id), "Current-year switch wrote persistent AcademicMasterAudit");

  // Concurrent switch attempt
  await Promise.all([
    setAcademicYearCurrentAction(ay26.id, true),
    setAcademicYearCurrentAction(ay27.id, true),
  ]);
  const curConcurrent = await prisma.academicYear.findMany({ where: { isCurrent: true } });
  assert(curConcurrent.length <= 1, `Concurrent switch maintains <= 1 current year (found ${curConcurrent.length})`);

  // 6. Disposable dev.db copy migration validation
  console.log("\n6. Testing formal F.1 migration on disposable copy of prisma/dev.db...");
  fs.copyFileSync(devDbPath, disposableCopyPath);
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: `file:${disposableCopyPath.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });
  const copyClient = new PrismaClient({ datasources: { db: { url: `file:${disposableCopyPath.replace(/\\/g, "/")}` } } });
  const copyTa = await copyClient.teachingAssignment.count();
  const copyTt = await copyClient.timetableEntry.count();
  const copyAtt = await copyClient.attendanceSession.count();
  const copyTaNull = await copyClient.teachingAssignment.count({ where: { academicYearId: null } });
  await copyClient.$disconnect();
  assert(copyTa === copyTaNull && copyTt >= 0 && copyAtt >= 0, `dev.db copy migrated cleanly preserving ambiguous rows as NULL (ta=${copyTa}, tt=${copyTt}, att=${copyAtt})`);

  // 7. Operational DB & Backup invariance
  console.log("\n7. Verifying protected database & backup invariance...");
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.1 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);
  if (failed > 0) process.exit(1);
}

runTests()
  .catch((err) => {
    console.error("F.1 test fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    for (const f of [disposableDbPath, disposableCopyPath]) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* Windows lock release */ }
    }
  });
