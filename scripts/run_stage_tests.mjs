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
runIsolatedMigratedTest("tests/leave_alerts_help_support.test.ts", "LEAVE_ALERTS_TEST_DB");

function runLeaveAckMigrationCheck() {
  const hex = crypto.randomBytes(16).toString("hex");
  const dir = path.join(os.tmpdir(), `campusos-leave-mig-${hex}`);
  const dbPath = path.join(dir, "leave_mig.db");
  fs.mkdirSync(dir, { recursive: true });
  try {
    const dbUrl = `file:${dbPath.replace(/\\/g, "/")}`;
    const env = { ...process.env, APP_ENV: "test", DATABASE_URL: dbUrl };
    // Apply all migrations EXCEPT the final 20261229152000_add_leave_requester_acknowledged_at
    const migDir = path.join(ROOT, "prisma", "migrations");
    const preMigs = fs
      .readdirSync(migDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "20261229152000_add_leave_requester_acknowledged_at")
      .map((d) => d.name)
      .sort();
    // Apply pre-migrations via sqlite in node, then run prisma migrate deploy for the new migration
    const pyScript = `
import sqlite3, pathlib
con = sqlite3.connect(${JSON.stringify(dbPath)})
con.execute("CREATE TABLE IF NOT EXISTS _prisma_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, finished_at DATETIME, migration_name TEXT NOT NULL, logs TEXT, rolled_back_at DATETIME, started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, applied_steps_count INTEGER NOT NULL DEFAULT 0)")
mig_root = pathlib.Path(${JSON.stringify(migDir)})
for name in ${JSON.stringify(preMigs)}:
    sql = (mig_root / name / "migration.sql").read_text(encoding="utf-8")
    con.executescript(sql)
    con.execute("INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (?, 'test', CURRENT_TIMESTAMP, ?, 1)", (name, name))
con.execute("""INSERT INTO LeaveRequest (id, requestNumber, applicantType, requesterUserId, academicYearId, leaveCategory, startDate, endDate, totalDays, reason, status, reviewedAt, updatedAt)
VALUES ('lv-old-app', 'LVE-OLD-1', 'STUDENT', 'u1', 'ay1', 'MEDICAL', 1900000000000, 1900086400000, 2, 'Old approved', 'APPROVED', 1900000000000, 1900000000000),
       ('lv-old-rej', 'LVE-OLD-2', 'FACULTY', 'u2', 'ay1', 'PERSONAL', 1900000000000, 1900086400000, 2, 'Old rejected', 'REJECTED', 1900000000000, 1900000000000),
       ('lv-old-pend', 'LVE-OLD-3', 'STUDENT', 'u3', 'ay1', 'MEDICAL', 1900000000000, 1900086400000, 2, 'Old pending', 'PENDING', NULL, 1900000000000)""")
con.commit()
con.close()
`;
    execFileSync(PYTHON, ["-c", pyScript], { cwd: ROOT, stdio: "inherit" });
    execFileSync(NPX, ["prisma", "migrate", "deploy"], { cwd: ROOT, env, stdio: "inherit", shell: process.platform === "win32" });
    const verifyPy = `
import sqlite3
con = sqlite3.connect(${JSON.stringify(dbPath)})
rows = dict(con.execute("SELECT id, requesterAcknowledgedAt FROM LeaveRequest").fetchall())
assert rows["lv-old-app"] is not None, "Existing APPROVED leave must be marked seen"
assert rows["lv-old-rej"] is not None, "Existing REJECTED leave must be marked seen"
assert rows["lv-old-pend"] is None, "Existing PENDING leave must remain NULL"
con.close()
print("LEAVE_ACK_MIGRATION_CHECK=PASS")
`;
    execFileSync(PYTHON, ["-c", verifyPy], { cwd: ROOT, stdio: "inherit" });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

runLeaveAckMigrationCheck();

execFileSync(NPX, ["tsx", "tests/student_login_provisioning.test.ts"], {
  cwd: ROOT,
  env: { ...process.env, APP_ENV: "test" },
  stdio: "inherit",
  shell: process.platform === "win32",
});

execFileSync(NPX, ["tsx", "tests/results_policy_and_approval.test.ts"], {
  cwd: ROOT,
  env: { ...process.env, APP_ENV: "test" },
  stdio: "inherit",
  shell: process.platform === "win32",
});
