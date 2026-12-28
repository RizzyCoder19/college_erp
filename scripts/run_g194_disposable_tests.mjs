#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.realpathSync(os.tmpdir());
const testDir = path.join(tempRoot, `campusos-g194-${crypto.randomBytes(16).toString("hex")}`);
const dbPath = path.join(testDir, "g194_fixture.db");
const privatePath = path.join(testDir, "private-staging");
const dbUrl = `file:${dbPath.replaceAll("\\", "/")}`;
const protectedDbPaths = ["prisma/dev.db", "prisma/isolated_dev.db", "prisma/isolated_test.db", "prisma/g4_1_academic_disposable.db", "prisma/g4_8_integration_runtime.db"].map((x) => path.resolve(repoRoot, x).toLowerCase());
assert.equal(path.dirname(testDir), tempRoot);
assert.ok(!protectedDbPaths.includes(path.resolve(dbPath).toLowerCase()));
fs.mkdirSync(testDir, { recursive: false });
fs.writeFileSync(dbPath, "", { flag: "wx" });
const env = { ...process.env, APP_ENV: "test", NODE_ENV: "test", DATABASE_URL: dbUrl, G194_TEST_DATABASE_PATH: dbPath, CAMPUSOS_IMPORT_STORAGE_DIR: privatePath, CAMPUSOS_IMPORT_MAX_FILE_BYTES: "1048576", CAMPUSOS_IMPORT_MAX_ROWS: "10000" };

async function verifyTarget(label) {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const rows = await db.$queryRawUnsafe("PRAGMA database_list");
    const actual = fs.realpathSync(rows.find((x) => x.file)?.file ?? "");
    assert.equal(actual, fs.realpathSync(dbPath));
    const fk = await db.$queryRawUnsafe("PRAGMA foreign_keys");
    assert.equal(Number(fk[0]?.foreign_keys), 1);
    console.log(`[${label}] PRAGMA database_list=${actual}; foreign_keys=1`);
  } finally { await db.$disconnect(); }
}

async function main() {
  await verifyTarget("before migration");
  const migration = spawnSync(process.execPath, [path.join(repoRoot, "node_modules/prisma/build/index.js"), "migrate", "deploy", "--schema", "prisma/schema.prisma"], { cwd: repoRoot, env, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(migration.stdout ?? ""); process.stderr.write(migration.stderr ?? "");
  assert.equal(migration.status, 0, `isolated migration deploy failed (${migration.status})`);
  await verifyTarget("after migration");
  const preload = path.join(testDir, "tsx-userinfo-preload.cjs");
  fs.writeFileSync(preload, 'const os = require("node:os"); os.userInfo = () => ({ username: process.env.USERNAME || "campusos-test" });\n', { flag: "wx" });
  const testEnv = { ...env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require "${preload.replaceAll("\\", "/")}"`.trim() };
  const test = spawnSync(process.execPath, [path.join(repoRoot, "node_modules/tsx/dist/cli.mjs"), "tests/g19_4_private_staging.test.ts"], { cwd: repoRoot, env: testEnv, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(test.stdout ?? ""); process.stderr.write(test.stderr ?? "");
  assert.equal(test.status, 0, `G.19.4 targeted tests failed (${test.status})`);
  console.log(`G.19.4 disposable evidence retained at ${testDir}`);
}
main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); console.error(`Disposable evidence directory retained at ${testDir}`); process.exitCode = 1; });
