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
const directory = path.join(tempRoot, `campusos-g198-legacy-${crypto.randomBytes(16).toString("hex")}`);
const schemaPath = path.join(directory, "schema.prisma");
const migrationsPath = path.join(directory, "migrations");
const dbPath = path.join(directory, "legacy_fixture.db");
const storagePath = path.join(directory, "private-import-staging");
const migrationRoot = path.join(root, "prisma", "migrations");
const newestMigration = "20261228160000_separate_import_validation_counts";
const databaseUrl = `file:${dbPath.replaceAll("\\", "/")}`;
assert.equal(path.dirname(directory), tempRoot);
fs.mkdirSync(directory, { recursive: false });
fs.mkdirSync(migrationsPath, { recursive: false });
fs.writeFileSync(dbPath, "", { flag: "wx" });
fs.copyFileSync(path.join(root, "prisma", "schema.prisma"), schemaPath);
for (const item of fs.readdirSync(migrationRoot, { withFileTypes: true })) {
  const source = path.join(migrationRoot, item.name);
  const destination = path.join(migrationsPath, item.name);
  if (item.isDirectory()) {
    if (item.name !== newestMigration) fs.cpSync(source, destination, { recursive: true, errorOnExist: true });
  } else if (item.isFile()) fs.copyFileSync(source, destination, { flag: "wx" });
}
const environment = { ...process.env, APP_ENV: "test", NODE_ENV: "test", DATABASE_URL: databaseUrl, G198_TEST_DATABASE_PATH: dbPath, CAMPUSOS_IMPORT_STORAGE_DIR: storagePath };
function run(label, args, env = environment) {
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  assert.equal(result.status, 0, `${label} failed with exit ${result.status}`);
}
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
run("legacy disposable SQLite migrations", [prismaCli, "migrate", "deploy", "--schema", schemaPath]);
const preload = path.join(directory, "tsx-userinfo-preload.cjs");
fs.writeFileSync(preload, 'const os = require("node:os"); os.userInfo = () => ({ username: process.env.USERNAME || "campusos-test" });\n', { flag: "wx" });
environment.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --require "${preload.replaceAll("\\", "/")}"`.trim();
run("legacy schema preview compatibility", [path.join(root, "node_modules", "tsx", "dist", "cli.mjs"), "tests/g19_8_legacy_schema_preview.test.ts"]);
console.log(`Disposable legacy-schema evidence retained at ${directory}`);
