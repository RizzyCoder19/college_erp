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
const dir = path.join(tempRoot, `campusos-g196-${crypto.randomBytes(16).toString("hex")}`);
const dbPath = path.join(dir, "g196_fixture.db");
const storage = path.join(dir, "private-import-staging");
const url = `file:${dbPath.replaceAll("\\", "/")}`;
const protectedPaths = ["prisma/dev.db", "prisma/isolated_dev.db", "prisma/isolated_test.db", "prisma/g4_1_academic_disposable.db", "prisma/g4_8_integration_runtime.db"].map((file) => path.resolve(root, file).toLowerCase());
assert.equal(path.dirname(dir), tempRoot); assert.ok(!protectedPaths.includes(path.resolve(dbPath).toLowerCase()));
fs.mkdirSync(dir, { recursive: false }); fs.writeFileSync(dbPath, "", { flag: "wx" });
const env = { ...process.env, APP_ENV: "test", NODE_ENV: "test", DATABASE_URL: url, G196_TEST_DATABASE_PATH: dbPath, CAMPUSOS_IMPORT_STORAGE_DIR: storage, CAMPUSOS_IMPORT_MAX_ROWS: "25000", CAMPUSOS_IMPORT_CHUNK_SIZE: "100" };
function run(label, args) {
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  process.stdout.write(result.stdout ?? ""); process.stderr.write(result.stderr ?? "");
  assert.equal(result.status, 0, `${label} failed with exit ${result.status}`);
}
async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const rows = await db.$queryRawUnsafe("PRAGMA database_list");
    assert.equal(fs.realpathSync(rows.find((row) => row.file)?.file ?? ""), fs.realpathSync(dbPath));
    assert.equal(Number((await db.$queryRawUnsafe("PRAGMA foreign_keys"))[0]?.foreign_keys), 1);
    console.log(`[before migration] PRAGMA database_list=${fs.realpathSync(dbPath)}; foreign_keys=1`);
  } finally { await db.$disconnect(); }
  run("disposable SQLite migrations", [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy", "--schema", "prisma/schema.prisma"]);
  const preload = path.join(dir, "tsx-userinfo-preload.cjs");
  fs.writeFileSync(preload, 'const os = require("node:os"); os.userInfo = () => ({ username: process.env.USERNAME || "campusos-test" });\n', { flag: "wx" });
  env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --require "${preload.replaceAll("\\", "/")}"`.trim();
  run("G.19.6 isolated processing acceptance", [path.join(root, "node_modules/tsx/dist/cli.mjs"), "tests/g19_6_import_processing.test.ts"]);
  console.log(`Disposable database and private files retained at ${dir}`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
