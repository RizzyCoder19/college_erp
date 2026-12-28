#!/usr/bin/env node
/**
 * Self-test for CampusOS G.7.1 Safe Disposable Test Harness safeguards.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PROTECTED_DB_RELATIVE_PATHS,
  REPO_ROOT,
  validateDisposableDbPath,
} from "./run_g7_disposable_tests.mjs";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log("=== G.7.1 Disposable Test Guard Self-Tests ===");

test("Missing path is rejected", () => {
  assert.equal(validateDisposableDbPath("").ok, false);
  assert.equal(validateDisposableDbPath("   ").ok, false);
  assert.equal(validateDisposableDbPath(null).ok, false);
});

for (const rel of PROTECTED_DB_RELATIVE_PATHS) {
  test(`Protected DB rejected: ${rel}`, () => {
    assert.equal(validateDisposableDbPath(rel).ok, false);
    assert.equal(validateDisposableDbPath(path.resolve(REPO_ROOT, rel)).ok, false);
    assert.equal(validateDisposableDbPath(`file:${path.resolve(REPO_ROOT, rel)}`).ok, false);
  });
}

test("Path traversal targeting protected DB is rejected", () => {
  assert.equal(validateDisposableDbPath("scripts/../prisma/dev.db").ok, false);
  assert.equal(validateDisposableDbPath("scripts/../prisma/isolated_test.db").ok, false);
});

test("Backup and WAL/SHM filenames are rejected", () => {
  assert.equal(validateDisposableDbPath("prisma/dev.db.pre_notices_migration.bak").ok, false);
  assert.equal(validateDisposableDbPath("tmp/test.db-wal").ok, false);
  assert.equal(validateDisposableDbPath("tmp/test.db-shm").ok, false);
  assert.equal(validateDisposableDbPath("tmp/not_a_db.txt").ok, false);
});

test("URL query parameters and remote schemes are rejected", () => {
  assert.equal(validateDisposableDbPath("file:./tmp.db?mode=ro").ok, false);
  assert.equal(validateDisposableDbPath("postgres://localhost/test.db").ok, false);
});

test("Valid disposable DB path in OS temp directory is accepted", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "campusos-g71-guard-"));
  const tempDb = path.join(tempDir, "disposable.db");
  fs.writeFileSync(tempDb, "");
  try {
    const res = validateDisposableDbPath(tempDb, { requireExists: true });
    assert.equal(res.ok, true);
    assert.equal(res.resolvedPath, path.resolve(tempDb));
    assert.ok(res.databaseUrl.startsWith("file:"));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("Non-existent disposable DB fails when requireExists=true", () => {
  const missing = path.join(os.tmpdir(), "campusos-g71-nonexistent-99999.db");
  assert.equal(validateDisposableDbPath(missing, { requireExists: true }).ok, false);
});

console.log(`\nG.7.1 Guard Self-Tests PASSED: ${passed}/${passed}`);
