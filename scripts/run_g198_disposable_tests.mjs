#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.realpathSync(os.tmpdir());
const directory = path.join(tempRoot, `campusos-g198-${crypto.randomBytes(16).toString("hex")}`);
const dbPath = path.join(directory, "g198_fixture.db");
const storageRoot = path.join(directory, "private-import-staging");
const databaseUrl = `file:${dbPath.replaceAll("\\", "/")}`;
const protectedPaths = ["prisma/dev.db", "prisma/isolated_dev.db", "prisma/isolated_test.db", "prisma/g4_1_academic_disposable.db", "prisma/g4_8_integration_runtime.db"].map((item) => path.resolve(root, item).toLowerCase());
assert.equal(path.dirname(directory), tempRoot);
assert.ok(!protectedPaths.includes(path.resolve(dbPath).toLowerCase()));
fs.mkdirSync(directory, { recursive: false });
fs.writeFileSync(dbPath, "", { flag: "wx" });
const environment = { ...process.env, APP_ENV: "test", NODE_ENV: "test", DATABASE_URL: databaseUrl, G198_TEST_DATABASE_PATH: dbPath, CAMPUSOS_IMPORT_STORAGE_DIR: storageRoot, CAMPUSOS_IMPORT_MAX_ROWS: "25000", CAMPUSOS_IMPORT_CHUNK_SIZE: "100", CAMPUSOS_IMPORT_WORKER_RETRY_DELAY_MS: "1000" };
function run(label, args) {
  const result = spawnSync(process.execPath, args, { cwd: root, env: environment, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  assert.equal(result.status, 0, `${label} failed with exit ${result.status}`);
}
async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const connected = await db.$queryRawUnsafe("PRAGMA database_list");
    assert.equal(fs.realpathSync(connected.find((row) => row.file)?.file ?? ""), fs.realpathSync(dbPath));
    assert.equal(Number((await db.$queryRawUnsafe("PRAGMA foreign_keys"))[0]?.foreign_keys), 1);
    console.log(`[before migration] verified fresh disposable SQLite target: ${fs.realpathSync(dbPath)}`);
  } finally {
    await db.$disconnect();
  }
  run("G.19.8 disposable SQLite migration", [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy", "--schema", "prisma/schema.prisma"]);
  const preload = path.join(directory, "tsx-userinfo-preload.cjs");
  fs.writeFileSync(preload, 'const os = require("node:os"); os.userInfo = () => ({ username: process.env.USERNAME || "campusos-test" });\n', { flag: "wx" });
  environment.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --require "${preload.replaceAll("\\", "/")}"`.trim();
  run("G.19.8 separate-process worker, status-count and streamed-error-export acceptance", [path.join(root, "node_modules/tsx/dist/cli.mjs"), "tests/g19_8_managed_worker.test.ts"]);
  console.log(`Disposable G.19.8 evidence retained at ${directory}`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
