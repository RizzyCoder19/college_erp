import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const NPX = process.platform === "win32" ? "npx.cmd" : "npx";
const PYTHON = process.env.PYTHON || "python";

function runFixtureSuite(fixtureScript, testFiles) {
  const hex = crypto.randomBytes(16).toString("hex");
  const dir = path.join(os.tmpdir(), `campusos-g63-${hex}`);
  fs.mkdirSync(dir, { recursive: true });

  try {
    const schemaSql = execFileSync(
      NPX,
      ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
      { cwd: ROOT, encoding: "utf-8", shell: process.platform === "win32" }
    );
    fs.writeFileSync(path.join(dir, "schema.sql"), schemaSql, "utf-8");

    execFileSync(PYTHON, [path.join("tests", fixtureScript), dir], {
      cwd: ROOT,
      stdio: "inherit",
    });

    const dbPath = path.join(dir, "g63_fixture.db");
    const env = {
      ...process.env,
      APP_ENV: "test",
      G182_TEST_DATABASE_PATH: dbPath,
      DATABASE_URL: `file:${dbPath.replace(/\\/g, "/")}`,
    };

    for (const testFile of testFiles) {
      execFileSync(NPX, ["tsx", testFile], {
        cwd: ROOT,
        env,
        stdio: "inherit",
        shell: process.platform === "win32",
      });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

runFixtureSuite("g18_2_fixture.py", [
  "tests/stage1_access_regression.test.ts",
  "tests/g18_2_authenticated_acceptance.ts",
]);

runFixtureSuite("g18_2_r1_fixture.py", [
  "tests/g18_2_r1_security.test.ts",
]);

function runIsolatedMigratedTest(testFile, dbEnvVar) {
  const hex = crypto.randomBytes(16).toString("hex");
  const dir = path.join(os.tmpdir(), `campusos-cap-${hex}`);
  const storageDir = path.join(dir, "import-staging");
  const dbPath = path.join(dir, "cap_fixture.db");
  fs.mkdirSync(storageDir, { recursive: true });

  try {
    const env = {
      ...process.env,
      APP_ENV: "test",
      [dbEnvVar]: dbPath,
      CAMPUSOS_IMPORT_STORAGE_DIR: storageDir,
      DATABASE_URL: `file:${dbPath.replace(/\\/g, "/")}`,
    };
    execFileSync(NPX, ["prisma", "migrate", "deploy"], {
      cwd: ROOT,
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    execFileSync(NPX, ["tsx", testFile], {
      cwd: ROOT,
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

runIsolatedMigratedTest("tests/import_division_capacity.test.ts", "IMPORT_CAPACITY_TEST_DB");
runIsolatedMigratedTest("tests/all_routes_division_capacity.test.ts", "ALL_ROUTES_CAPACITY_TEST_DB");
