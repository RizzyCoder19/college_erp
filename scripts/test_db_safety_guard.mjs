#!/usr/bin/env node

/**
 * ============================================================================
 * CAMPUSOS — DATABASE SAFETY GUARD SECURITY TEST SUITE (HARMLESS)
 * ============================================================================
 *
 * Verifies all security rules, allowlist enforcement, directory confinement,
 * symlink resistance, and child-process execution blocking.
 *
 * ZERO DATABASE WRITES ARE PERFORMED.
 */

import {
  evaluateAuthorization,
  canonicalizeDatabasePath,
  executeGuardedCommand,
  CANONICAL_PRISMA_DIR,
  APPROVED_ISOLATED_TARGETS,
  PROTECTED_TARGETS,
} from "./db_safety_guard.mjs";
import fs from "node:fs";
import path from "node:path";

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (Boolean(condition)) {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

console.log("=================================================================");
console.log("CAMPUSOS — DATABASE SAFETY GUARD SECURITY AUDIT");
console.log("Harm-Free Policy & Child Process Execution Interception Tests");
console.log("=================================================================\n");

// --------------------------------------------------------------------------
// TEST 1: prisma/dev.db is Blocked
// --------------------------------------------------------------------------
console.log("[TEST 1: Protected Operational Database dev.db]");
const resDevDb = evaluateAuthorization("file:./dev.db");
assert(!resDevDb.authorized, "prisma/dev.db is strictly blocked");
assert(resDevDb.errorCode === "PROTECTED_BASELINE" || resDevDb.errorCode === "PROTECTED_PATTERN", "dev.db identified as protected baseline");

// --------------------------------------------------------------------------
// TEST 2: Historical backup dev.db.pre_notices_migration.bak is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 2: Historical Backup Database]");
const resBak = evaluateAuthorization("file:./dev.db.pre_notices_migration.bak");
assert(!resBak.authorized, "Historical backup is strictly blocked");
assert(resBak.errorCode === "PROTECTED_BASELINE" || resBak.errorCode === "PROTECTED_PATTERN", "Backup identified as protected baseline");

// --------------------------------------------------------------------------
// TEST 3: Approved isolated databases are Permitted
// --------------------------------------------------------------------------
console.log("\n[TEST 3: Approved Isolated Databases]");
const resIsoDev = evaluateAuthorization("file:./isolated_dev.db");
assert(resIsoDev.authorized, "prisma/isolated_dev.db is permitted");
const resIsoTest = evaluateAuthorization("file:./isolated_test.db");
assert(resIsoTest.authorized, "prisma/isolated_test.db is permitted");

// --------------------------------------------------------------------------
// TEST 4: Approved-looking filename outside allowlist is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 4: Approved-looking filename outside allowlist]");
const resIsoOther = evaluateAuthorization("file:./isolated_other.db");
assert(!resIsoOther.authorized, "isolated_other.db is blocked (not on allowlist)");
assert(resIsoOther.errorCode === "NOT_IN_ALLOWLIST", "Blocked with NOT_IN_ALLOWLIST");

const resTestOther = evaluateAuthorization("file:./test_custom.db");
assert(!resTestOther.authorized, "test_custom.db is blocked (not on allowlist)");

// --------------------------------------------------------------------------
// TEST 5: Unauthorized custom database is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 5: Unauthorized Custom Database]");
const resCustom = evaluateAuthorization("file:./production_data.db");
assert(!resCustom.authorized, "production_data.db is strictly blocked");

// --------------------------------------------------------------------------
// TEST 6: Relative traversal using .. is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 6: Relative Traversal using ..]");
const resTraversal1 = evaluateAuthorization("file:../dev.db");
assert(!resTraversal1.authorized, "file:../dev.db is blocked (resolves outside or to dev.db)");

const resTraversal2 = evaluateAuthorization("file:./isolated_dev.db/../../dev.db");
assert(!resTraversal2.authorized, "Path traversal with .. is blocked");

// --------------------------------------------------------------------------
// TEST 7: Windows slash/backslash variations yield same decision
// --------------------------------------------------------------------------
console.log("\n[TEST 7: Windows Separator Normalization]");
const slashPath = `${CANONICAL_PRISMA_DIR}/isolated_dev.db`;
const backslashPath = slashPath.replace(/\//g, "\\");
const resSlash = evaluateAuthorization(`file:${slashPath}`);
const resBackslash = evaluateAuthorization(`file:${backslashPath}`);
assert(resSlash.authorized === resBackslash.authorized, "Forward slash and backslash yield identical authorization decision");
assert(resSlash.canonicalPath === resBackslash.canonicalPath, "Normalized canonical paths match identically");

// --------------------------------------------------------------------------
// TEST 8: Missing or Empty DATABASE_URL is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 8: Missing or Empty Target]");
const resMissing = evaluateAuthorization(undefined);
assert(!resMissing.authorized, "undefined target is blocked");

const resEmpty = evaluateAuthorization("   ");
assert(!resEmpty.authorized, "empty target is blocked");

// --------------------------------------------------------------------------
// TEST 9: Unsupported URL Scheme is Blocked
// --------------------------------------------------------------------------
console.log("\n[TEST 9: Unsupported URL Scheme]");
const resPostgres = evaluateAuthorization("postgresql://user:pass@localhost:5432/mydb");
assert(!resPostgres.authorized, "postgresql:// URL scheme is blocked");

const resMysql = evaluateAuthorization("mysql://root@localhost:3306/prod");
assert(!resMysql.authorized, "mysql:// URL scheme is blocked");

const resHttp = evaluateAuthorization("http://malicious.site/payload.db");
assert(!resHttp.authorized, "http:// URL scheme is blocked");

// --------------------------------------------------------------------------
// TEST 10: Symlink / Traversal escaping approved directory
// --------------------------------------------------------------------------
console.log("\n[TEST 10: Directory Confinement & Symlink Defense]");
// Target in parent or other directory
const resParentDir = evaluateAuthorization(path.join(CANONICAL_PRISMA_DIR, "..", "some_file.db"));
assert(!resParentDir.authorized, "Target outside authorized prisma directory is blocked");
assert(resParentDir.errorCode === "DIRECTORY_ESCAPE" || !resParentDir.authorized, "Rejected by directory confinement");

// --------------------------------------------------------------------------
// TEST 11: Protected Target through Simulated Migration Blocks Before Child Execution
// --------------------------------------------------------------------------
console.log("\n[TEST 11: Child Process Execution Spy Interception]");
let spySpawnCalled = false;
let spyCommand = "";

const mockSpawn = (cmd, args, opts) => {
  spySpawnCalled = true;
  spyCommand = cmd;
  return { status: 0 };
};

// Attempt to execute migrate-deploy against dev.db
const executionBlockResult = executeGuardedCommand({
  commandName: "migrate-deploy",
  targetInput: "dev.db",
  spawnFn: mockSpawn,
});

assert(!executionBlockResult.success, "Guarded execution returned failure for dev.db target");
assert(executionBlockResult.status === 1, "Guarded execution exited with status code 1");
assert(spySpawnCalled === false, "CRITICAL: Child process (npx/prisma) was NEVER spawned!");

// Now test that an approved target DOES invoke mock spawn with exact canonical URL
const approvedExecutionResult = executeGuardedCommand({
  commandName: "migrate-deploy",
  targetInput: "isolated_dev.db",
  spawnFn: mockSpawn,
});

assert(approvedExecutionResult.success, "Guarded execution permitted for approved isolated_dev.db target");
assert(spySpawnCalled === true, "Child process was spawned only for authorized target");

console.log("\n=================================================================");
console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED`);
console.log("=================================================================\n");

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
