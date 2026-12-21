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

const freshDbPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_0_fresh.db");
const devCopyPath = path.resolve("G:/rpihm-campusos/prisma/disposable_f2_0_devcopy.db");
if (fs.existsSync(freshDbPath)) fs.unlinkSync(freshDbPath);
if (fs.existsSync(devCopyPath)) fs.unlinkSync(devCopyPath);

process.env.DATABASE_URL = `file:${freshDbPath.replace(/\\/g, "/")}`;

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
  console.log("CAMPUSOS — MILESTONE F.2.0: TEACHING ASSIGNMENT UNIQUENESS SUITE");
  console.log("Targets: disposable_f2_0_fresh.db & disposable_f2_0_devcopy.db");
  console.log("=================================================================\n");

  // 1. Deploy formal migrations to fresh disposable DB
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "pipe",
  });

  // 2. Introspect indexes on fresh DB
  console.log("1. Introspecting SQLite indexes on fresh migrated DB...");
  const freshSqlite = new DatabaseSync(freshDbPath, { readOnly: true });
  const freshIndexes = freshSqlite
    .prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'TeachingAssignment'`)
    .all() as Array<{ name: string; sql: string | null }>;
  freshSqlite.close();

  const idxNames = new Set(freshIndexes.map((i) => i.name));
  assert(!idxNames.has("TeachingAssignment_staffId_subjectId_divisionId_key"), "Old 3-column unique index dropped");
  assert(idxNames.has("TeachingAssignment_staffId_subjectId_divisionId_academicYearId_key"), "Case A: 4-column composite unique index exists");
  assert(idxNames.has("idx_ta_unique_staff_subject_ay_null_div"), "Case B: partial unique index (divisionId IS NULL, academicYearId IS NOT NULL) exists");
  assert(idxNames.has("idx_ta_unique_staff_subject_div_null_ay"), "Case C: partial unique index (divisionId IS NOT NULL, academicYearId IS NULL) exists");
  assert(idxNames.has("idx_ta_unique_staff_subject_null_div_null_ay"), "Case D: partial unique index (both NULL) exists");

  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;
  const { FacultyRepository } = await import("../src/lib/dal/facultyRepository");

  // Seed minimal fixture data
  const ay26 = await prisma.academicYear.create({ data: { code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-07-01"), endDate: new Date("2027-05-31"), isCurrent: true, status: "ACTIVE" } });
  const ay25 = await prisma.academicYear.create({ data: { code: "2025-26", name: "AY 2025-26", startDate: new Date("2025-07-01"), endDate: new Date("2026-05-31"), isCurrent: false, status: "ACTIVE" } });
  const ayArch = await prisma.academicYear.create({ data: { code: "2024-25", name: "AY 2024-25", startDate: new Date("2024-07-01"), endDate: new Date("2025-05-31"), isCurrent: false, status: "ARCHIVED", archivedAt: new Date("2025-06-01") } });

  const dept = await prisma.department.create({ data: { code: "HM", name: "Hospitality", status: "ACTIVE" } });
  const prog = await prisma.programme.create({ data: { code: "BHM", name: "B.Sc. Hospitality", departmentId: dept.id, durationYears: 3, degreeLevel: "UG", status: "ACTIVE" } });
  const sem1 = await prisma.semester.create({ data: { programmeId: prog.id, semesterNumber: 1, termType: "ODD", status: "ACTIVE" } });
  const divA = await prisma.division.create({ data: { name: "Div A", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const divB = await prisma.division.create({ data: { name: "Div B", semesterId: sem1.id, maxCapacity: 60, status: "ACTIVE" } });
  const subj = await prisma.subject.create({ data: { code: "HM-101", title: "Culinary Basics", credits: 4, semesterId: sem1.id, status: "ACTIVE" } });

  const staff1 = await prisma.staff.create({ data: { employeeId: "EMP-1", fullName: "Prof. One", email: "p1@example.invalid", phone: "9000000001", designation: "Chef Instructor", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2022-06-01"), status: "ACTIVE" } });
  const staff2 = await prisma.staff.create({ data: { employeeId: "EMP-2", fullName: "Prof. Two", email: "p2@example.invalid", phone: "9000000002", designation: "Lecturer", category: "TEACHING", departmentId: dept.id, dateOfJoining: new Date("2023-06-01"), status: "ACTIVE" } });

  // Test 1: Multi-year same staff/subject/division
  console.log("\n2. Testing all 4 uniqueness cases & multi-year support...");
  const ta25 = await prisma.teachingAssignment.create({ data: { academicYearId: ay25.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 3 } });
  const ta26 = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });
  assert(ta25.id !== ta26.id, "Same staff, subject, division allowed in 2025-26 and 2026-27");

  // Test 2: Case A duplicate rejected
  let dupACaught = false;
  try {
    await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 9 } });
  } catch { dupACaught = true; }
  assert(dupACaught, "Case A: Duplicate (staff, subject, division, 2026-27) rejected");
  const ta26After = await prisma.teachingAssignment.findUnique({ where: { id: ta26.id } });
  assert(ta26After?.weeklyHours === 4, "Failed duplicate did not modify existing record");

  // Test 3: Case B duplicate (division NULL, academicYear present) rejected
  await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: null, weeklyHours: 2 } });
  let dupBCaught = false;
  try {
    await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: null, weeklyHours: 5 } });
  } catch { dupBCaught = true; }
  assert(dupBCaught, "Case B: Duplicate cohort-wide (staff, subject, NULL, 2026-27) rejected");

  // Test 4: Case C duplicate (division non-NULL, academicYear NULL) rejected
  await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 2 } });
  let dupCCaught = false;
  try {
    await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff1.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 6 } });
  } catch { dupCCaught = true; }
  assert(dupCCaught, "Case C: Duplicate legacy (staff, subject, divA, NULL) rejected");

  // Test 5: Case D duplicate (both NULL) rejected
  await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff1.id, subjectId: subj.id, divisionId: null, weeklyHours: 1 } });
  let dupDCaught = false;
  try {
    await prisma.teachingAssignment.create({ data: { academicYearId: null, staffId: staff1.id, subjectId: subj.id, divisionId: null, weeklyHours: 7 } });
  } catch { dupDCaught = true; }
  assert(dupDCaught, "Case D: Duplicate legacy (staff, subject, NULL, NULL) rejected");

  // Test 6 & 7: Different division / different staff in same year allowed
  const taDivB = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff1.id, subjectId: subj.id, divisionId: divB.id, weeklyHours: 4 } });
  const taStaff2 = await prisma.teachingAssignment.create({ data: { academicYearId: ay26.id, staffId: staff2.id, subjectId: subj.id, divisionId: divA.id, weeklyHours: 4 } });
  assert(Boolean(taDivB.id) && Boolean(taStaff2.id), "Different division & different staff allowed in same academic year");

  // Test 8: Repository write guard & official current year stamping
  console.log("\n3. Testing FacultyRepository.assignTeachingSubject academic-year guards...");
  const badHist = await FacultyRepository.assignTeachingSubject(staff2.id, subj.id, divB.id, 4, ay25.id);
  const badArch = await FacultyRepository.assignTeachingSubject(staff2.id, subj.id, divB.id, 4, ayArch.id);
  const badId = await FacultyRepository.assignTeachingSubject(staff2.id, subj.id, divB.id, 4, "does-not-exist");
  assert(!badHist.success, "Repository rejects historical non-current academic year");
  assert(!badArch.success, "Repository rejects archived academic year");
  assert(!badId.success, "Repository rejects invalid academic year ID");

  const validRepo = await FacultyRepository.assignTeachingSubject(staff2.id, subj.id, divB.id, 5);
  assert(validRepo.success && validRepo.data?.academicYearId === ay26.id, "Repository defaults to & stamps official current year 2026-27");

  // Test 9: Migrate disposable copy of prisma/dev.db and verify legacy NULL rows preserved
  console.log("\n4. Testing formal migration on disposable copy of prisma/dev.db...");
  fs.copyFileSync(devDbPath, devCopyPath);
  const preCopyDb = new DatabaseSync(devCopyPath, { readOnly: true });
  const preCount = (preCopyDb.prepare(`SELECT COUNT(*) AS c FROM "TeachingAssignment"`).get() as { c: number }).c;
  preCopyDb.close();

  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: `file:${devCopyPath.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });

  // Repeatability check (second migrate deploy must succeed cleanly with 0 pending)
  execSync("npx prisma migrate deploy", {
    cwd: "G:/rpihm-campusos",
    env: { ...process.env, DATABASE_URL: `file:${devCopyPath.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });

  const postCopyDb = new DatabaseSync(devCopyPath, { readOnly: true });
  const postCount = (postCopyDb.prepare(`SELECT COUNT(*) AS c FROM "TeachingAssignment"`).get() as { c: number }).c;
  const postNullAy = (postCopyDb.prepare(`SELECT COUNT(*) AS c FROM "TeachingAssignment" WHERE academicYearId IS NULL`).get() as { c: number }).c;
  const postIdxNames = new Set(
    (postCopyDb.prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'TeachingAssignment'`).all() as Array<{ name: string }>).map((i) => i.name)
  );
  postCopyDb.close();

  assert(postCount === preCount && postNullAy === preCount, `All ${preCount} legacy dev.db copy rows preserved with academicYearId = NULL`);
  assert(!postIdxNames.has("TeachingAssignment_staffId_subjectId_divisionId_key"), "Old 3-col index removed on dev.db copy");
  assert(postIdxNames.has("idx_ta_unique_staff_subject_div_null_ay"), "Partial Case C index active on dev.db copy");

  // Protected DB fingerprint invariance
  assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
  assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

  console.log(`\n=================================================================`);
  console.log(`MILESTONE F.2.0 SUMMARY: ${passed} passed, ${failed} failed`);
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
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f); } catch { /* ignore */ }
      }
    }
    process.exit(failed > 0 ? 1 : 0);
  });
