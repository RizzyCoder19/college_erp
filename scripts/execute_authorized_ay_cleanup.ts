import { PrismaClient } from "@prisma/client";
import fs from "fs";
import crypto from "crypto";
import path from "path";

const isolatedDbPath = path.resolve("G:/rpihm-campusos/prisma/isolated_test.db");
const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `file:${isolatedDbPath}`,
    },
  },
});

async function runPreflightAndCleanup() {
  console.log("=== 1. PREFLIGHT VERIFICATION ===");
  console.log("Database target path:", isolatedDbPath);

  // Check file exists
  if (!fs.existsSync(isolatedDbPath)) {
    throw new Error(`Target database not found: ${isolatedDbPath}`);
  }

  // Hashes & sizes before cleanup
  const preIsoHash = crypto.createHash("sha256").update(fs.readFileSync(isolatedDbPath)).digest("hex");
  const preIsoSize = fs.statSync(isolatedDbPath).size;
  const preDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const preBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log(`Pre-cleanup isolated_test.db SHA-256: ${preIsoHash} (${preIsoSize} bytes)`);
  console.log(`Pre-cleanup dev.db SHA-256:           ${preDevHash}`);
  console.log(`Pre-cleanup backup SHA-256:           ${preBakHash}`);

  // Query all AcademicYear records
  const allYears = await prisma.academicYear.findMany({
    orderBy: { createdAt: "asc" },
  });
  const totalCount = allYears.length;
  const currentYears = allYears.filter((y) => y.isCurrent);
  const inactiveYears = allYears.filter((y) => !y.isCurrent);

  console.log(`Total AcademicYear records: ${totalCount}`);
  console.log(`Current AcademicYears (isCurrent=true): ${currentYears.length}`);
  console.log(`Inactive AcademicYears (isCurrent=false): ${inactiveYears.length}`);

  // Designated retain record check
  const designatedId = "031782c1-a5c8-46a1-8c19-83797c67cefa";
  const designatedCode = "SYN-AY26-1795583289853";
  const designated = currentYears.find((y) => y.id === designatedId);

  if (!designated) {
    throw new Error(`Designated retain record (${designatedId}) not found among active academic years!`);
  }
  if (designated.code !== designatedCode) {
    throw new Error(`Designated record code mismatch: expected ${designatedCode}, got ${designated.code}`);
  }
  console.log(`Designated record confirmed: ${designated.id} | ${designated.code} | isCurrent: ${designated.isCurrent}`);

  // Verify all current records are synthetic fixtures
  const nonSynthetic = currentYears.filter((y) => {
    const isSynPrefix =
      y.code.startsWith("SYN-AY") ||
      y.code.startsWith("AY-2C") ||
      y.code.startsWith("AY-P2") ||
      y.code.startsWith("AY-P3") ||
      y.code.startsWith("AY-P4") ||
      y.code.startsWith("AY26-") ||
      y.code.startsWith("FAIL-TEST-AY");
    return !isSynPrefix;
  });

  if (nonSynthetic.length > 0) {
    throw new Error(`Non-synthetic or uncertain current academic years found: ${JSON.stringify(nonSynthetic)}`);
  }
  console.log(`All ${currentYears.length} active records confirmed as synthetic fixtures.`);

  // Expected post-cleanup counts:
  const expectedTotal = totalCount;
  const expectedCurrent = 1;
  const expectedInactive = totalCount - 1;
  console.log(`Calculated postflight expectation: Total: ${expectedTotal}, Current: ${expectedCurrent}, Inactive: ${expectedInactive}`);

  // === 2. EXECUTION ===
  console.log("\n=== 2. EXECUTING AUTHORIZED CLEANUP ===");
  const updateResult = await prisma.academicYear.updateMany({
    where: {
      isCurrent: true,
      id: { not: designatedId },
    },
    data: {
      isCurrent: false,
    },
  });
  console.log(`Rows updated to isCurrent=false: ${updateResult.count}`);

  // === 3. POSTFLIGHT VERIFICATION ===
  console.log("\n=== 3. POSTFLIGHT VERIFICATION ===");
  const postAllYears = await prisma.academicYear.findMany({
    orderBy: { createdAt: "asc" },
  });
  const postTotalCount = postAllYears.length;
  const postCurrentYears = postAllYears.filter((y) => y.isCurrent);
  const postInactiveYears = postAllYears.filter((y) => !y.isCurrent);

  console.log(`Post-cleanup Total AcademicYears: ${postTotalCount}`);
  console.log(`Post-cleanup Current AcademicYears: ${postCurrentYears.length}`);
  console.log(`Post-cleanup Inactive AcademicYears: ${postInactiveYears.length}`);

  if (postTotalCount !== expectedTotal) {
    throw new Error(`Postflight total count mismatch: expected ${expectedTotal}, got ${postTotalCount}`);
  }
  if (postCurrentYears.length !== 1) {
    throw new Error(`Postflight current count mismatch: expected 1, got ${postCurrentYears.length}`);
  }
  if (postCurrentYears[0].id !== designatedId || postCurrentYears[0].code !== designatedCode) {
    throw new Error(`Postflight active record mismatch: expected ${designatedId}, got ${postCurrentYears[0].id}`);
  }
  if (postInactiveYears.length !== expectedInactive) {
    throw new Error(`Postflight inactive count mismatch: expected ${expectedInactive}, got ${postInactiveYears.length}`);
  }

  // Hashes & sizes after cleanup
  const postIsoHash = crypto.createHash("sha256").update(fs.readFileSync(isolatedDbPath)).digest("hex");
  const postIsoSize = fs.statSync(isolatedDbPath).size;
  const postDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const postBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log(`Post-cleanup isolated_test.db SHA-256: ${postIsoHash} (${postIsoSize} bytes)`);
  console.log(`Post-cleanup dev.db SHA-256:           ${postDevHash}`);
  console.log(`Post-cleanup backup SHA-256:           ${postBakHash}`);

  if (postDevHash !== preDevHash) {
    throw new Error("CRITICAL SAFETY VIOLATION: dev.db hash changed!");
  }
  if (postBakHash !== preBakHash) {
    throw new Error("CRITICAL SAFETY VIOLATION: backup hash changed!");
  }

  console.log("\nPreflight, Execution, and Postflight Checks PASSED with 100% database safety.");
}

runPreflightAndCleanup()
  .catch((e) => {
    console.error("Cleanup aborted with error:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
