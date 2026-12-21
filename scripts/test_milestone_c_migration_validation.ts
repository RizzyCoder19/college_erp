import fs from "fs";
import crypto from "crypto";
import path from "path";
import { execSync } from "child_process";
import { PrismaClient } from "@prisma/client";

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

async function runMigrationValidation() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE C: DISPOSABLE MIGRATION VALIDATION (A, B, C)");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const freshDb = path.resolve("G:/rpihm-campusos/storage/disposable_fresh_mig.db");
  const copyDb = path.resolve("G:/rpihm-campusos/storage/disposable_dev_copy_mig.db");

  try {
    if (fs.existsSync(freshDb)) fs.unlinkSync(freshDb);
    if (fs.existsSync(copyDb)) fs.unlinkSync(copyDb);

    // Scenario A: Fresh database
    console.log("--- Scenario A: Fresh Disposable Database ---");
    execSync("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: `file:${freshDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });
    const pFresh = new PrismaClient({ datasources: { db: { url: `file:${freshDb.replace(/\\/g, "/")}` } } });
    const freshTables = (await pFresh.$queryRawUnsafe(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%';"
    )) as Array<{ name: string }>;
    const ayCols = (await pFresh.$queryRawUnsafe("PRAGMA table_info('AcademicYear');")) as Array<{ name: string }>;
    const auditCols = (await pFresh.$queryRawUnsafe("PRAGMA table_info('AcademicMasterAudit');")) as Array<{ name: string }>;
    await pFresh.$disconnect();

    assert(freshTables.length === 48, `Scenario A1: Fresh DB has all 48 model tables (found ${freshTables.length})`);
    assert(
      ayCols.some((c) => c.name === "status") && ayCols.some((c) => c.name === "archivedAt"),
      "Scenario A2: AcademicYear has status and archivedAt columns"
    );
    assert(
      auditCols.some((c) => c.name === "beforeJson") && auditCols.some((c) => c.name === "afterJson"),
      "Scenario A3: AcademicMasterAudit table and columns created"
    );

    // Scenario B: Existing operational database disposable copy
    console.log("\n--- Scenario B: Disposable Copy of Operational dev.db ---");
    fs.copyFileSync(devDbPath, copyDb);

    const pPre = new PrismaClient({ datasources: { db: { url: `file:${copyDb.replace(/\\/g, "/")}` } } });
    const preStudentCount = (await pPre.$queryRawUnsafe("SELECT COUNT(*) as c FROM Student;")) as Array<{ c: bigint }>;
    const preStaffCount = (await pPre.$queryRawUnsafe("SELECT COUNT(*) as c FROM Staff;")) as Array<{ c: bigint }>;
    const preAyCount = (await pPre.$queryRawUnsafe("SELECT COUNT(*) as c FROM AcademicYear;")) as Array<{ c: bigint }>;
    await pPre.$disconnect();

    execSync("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: `file:${copyDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });

    const pPost = new PrismaClient({ datasources: { db: { url: `file:${copyDb.replace(/\\/g, "/")}` } } });
    const postTables = (await pPost.$queryRawUnsafe(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%';"
    )) as Array<{ name: string }>;
    const postStudentCount = await pPost.student.count();
    const postStaffCount = await pPost.staff.count();
    const postAyActiveCount = await pPost.academicYear.count({ where: { status: "ACTIVE" } });

    // Verify new audit insert works on migrated copy
    const someAdmin = await pPost.userAccount.findFirst();
    let auditInsertOk = false;
    if (someAdmin) {
      const inserted = await pPost.academicMasterAudit.create({
        data: {
          actorId: someAdmin.id,
          actorRole: someAdmin.role,
          action: "CREATE",
          entityType: "AcademicYear",
          entityId: "disposable-test-id",
          entityLabel: "TEST-MIG",
        },
      });
      auditInsertOk = Boolean(inserted.id);
    }
    await pPost.$disconnect();

    assert(postTables.length === 48, `Scenario B1: Migrated copy has all 48 model tables (found ${postTables.length})`);
    assert(
      Number(preStudentCount[0].c) === postStudentCount &&
        Number(preStaffCount[0].c) === postStaffCount &&
        Number(preAyCount[0].c) === postAyActiveCount,
      `Scenario B2: Existing records preserved & AcademicYears defaulted to ACTIVE (students=${postStudentCount}, staff=${postStaffCount}, activeAYs=${postAyActiveCount})`
    );
    assert(auditInsertOk, "Scenario B3: AcademicMasterAudit write succeeds on migrated copy");

    // Scenario C: Repeatability
    console.log("\n--- Scenario C: Repeatability Check ---");
    const statusOut = execSync("npx prisma migrate status", {
      env: { ...process.env, DATABASE_URL: `file:${copyDb.replace(/\\/g, "/")}` },
      encoding: "utf8",
    });
    assert(
      statusOut.includes("Database schema is up to date"),
      "Scenario C: prisma migrate status reports 'Database schema is up to date'"
    );
  } finally {
    if (fs.existsSync(freshDb)) fs.unlinkSync(freshDb);
    if (fs.existsSync(copyDb)) fs.unlinkSync(copyDb);
  }

  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runMigrationValidation()
  .catch((err) => {
    console.error("Fatal validation error:", err);
    failed += 1;
  })
  .finally(() => {
    console.log("\n=================================================================");
    console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
    console.log("=================================================================");
    process.exit(failed > 0 ? 1 : 0);
  });
