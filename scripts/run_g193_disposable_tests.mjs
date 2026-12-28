#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.realpathSync(os.tmpdir());
const testDir = path.join(tempRoot, `campusos-g193-${crypto.randomBytes(16).toString("hex")}`);
const dbPath = path.join(testDir, "g193_fixture.db");
const dbUrl = `file:${dbPath.replaceAll("\\", "/")}`;
const protectedDbPaths = [
  "prisma/dev.db",
  "prisma/isolated_dev.db",
  "prisma/isolated_test.db",
  "prisma/g4_1_academic_disposable.db",
  "prisma/g4_8_integration_runtime.db",
].map((item) => path.resolve(repoRoot, item).toLowerCase());

assert.match(path.basename(testDir), /^campusos-g193-[a-f0-9]{32}$/);
assert.equal(path.dirname(testDir), tempRoot);
assert.ok(!protectedDbPaths.includes(path.resolve(dbPath).toLowerCase()));
fs.mkdirSync(testDir, { recursive: false });
fs.writeFileSync(dbPath, "", { flag: "wx" });

const env = {
  ...process.env,
  APP_ENV: "test",
  NODE_ENV: "test",
  DATABASE_URL: dbUrl,
  G193_TEST_DATABASE_PATH: dbPath,
};

async function verifyPrismaTarget(label) {
  const { PrismaClient } = await import("@prisma/client");
  const client = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const rows = await client.$queryRawUnsafe("PRAGMA database_list");
    const actual = fs.realpathSync(rows.find((row) => row.file)?.file ?? "");
    assert.equal(actual, fs.realpathSync(dbPath));
    const foreignKeys = await client.$queryRawUnsafe("PRAGMA foreign_keys");
    assert.equal(Number(foreignKeys[0]?.foreign_keys), 1);
    console.log(`[${label}] Prisma database_list=${actual}; foreign_keys=1`);
  } finally {
    await client.$disconnect();
  }
}

async function main() {
  await verifyPrismaTarget("before migration");

  const migration = spawnSync(process.execPath, [
    path.join(repoRoot, "node_modules/prisma/build/index.js"),
    "migrate",
    "deploy",
    "--schema",
    "prisma/schema.prisma",
  ], { cwd: repoRoot, env, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(migration.stdout ?? "");
  process.stderr.write(migration.stderr ?? "");
  assert.equal(migration.status, 0, `Disposable migration failed with status ${migration.status}`);

  await verifyPrismaTarget("after migration");
  // Node 24 on this Windows host currently throws ENOMEM from os.userInfo(),
  // which tsx uses only to name its IPC temp directory. Keep this compatibility
  // shim inside the disposable evidence directory; it does not affect the app.
  const userInfoShim = path.join(testDir, "tsx-userinfo-preload.cjs");
  fs.writeFileSync(userInfoShim, 'const os = require("node:os"); os.userInfo = () => ({ username: process.env.USERNAME || "campusos-test" });\n', { flag: "wx" });
  const testEnv = {
    ...env,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require "${userInfoShim.replaceAll("\\", "/")}"`.trim(),
  };
  const test = spawnSync(process.execPath, [
    path.join(repoRoot, "node_modules/tsx/dist/cli.mjs"),
    "tests/g19_3_import_foundation.test.ts",
  ], { cwd: repoRoot, env: testEnv, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(test.stdout ?? "");
  process.stderr.write(test.stderr ?? "");
  assert.equal(test.status, 0, `G.19.3 test suite failed with status ${test.status}`);

  const processTest = spawnSync(process.execPath, [
    path.join(repoRoot, "node_modules/tsx/dist/cli.mjs"),
    "tests/g19_3_separate_process.test.ts",
  ], { cwd: repoRoot, env: testEnv, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(processTest.stdout ?? "");
  process.stderr.write(processTest.stderr ?? "");
  assert.equal(processTest.status, 0, `G.19.3 separate-process test failed with status ${processTest.status}`);
  console.log(`G.19.3 disposable test database retained at ${dbPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(`Disposable evidence directory retained at ${testDir}`);
  process.exitCode = 1;
});
