#!/usr/bin/env node
/**
 * Safe package.json test wrapper (Batch 3 Workstream A).
 *
 * Replaces direct invocation of the legacy runner against protected prisma/isolated_test.db.
 * Requires an explicit disposable SQLite database via CAMPUSOS_DISPOSABLE_DB or --db <path>.
 * Never falls back to prisma/dev.db or prisma/isolated_test.db.
 */
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  REPO_ROOT,
  validateDisposableDbPath,
} from "./run_g7_disposable_tests.mjs";

const testName = process.argv[2];
if (!testName || !/^[a-zA-Z0-9_.-]+$/.test(testName)) {
  console.error("[SAFE TEST WRAPPER] Invalid or missing test script name.");
  process.exit(2);
}

const rawDb = process.env.CAMPUSOS_DISPOSABLE_DB || "";
const check = validateDisposableDbPath(rawDb, { requireExists: true });
if (!check.ok) {
  console.error(
    `[SAFE TEST WRAPPER] Refused to run '${testName}'. ${check.error}\n` +
      `Set CAMPUSOS_DISPOSABLE_DB to a fresh disposable SQLite copy before running npm test scripts.`
  );
  process.exit(2);
}

const scriptPath = path.resolve(REPO_ROOT, "scripts", `${testName}.ts`);
const res = spawnSync(
  process.execPath,
  [
    path.resolve(REPO_ROOT, "scripts", "run_g7_disposable_tests.mjs"),
    "--db",
    check.resolvedPath,
    "--",
    path.resolve(REPO_ROOT, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx"),
    scriptPath,
  ],
  {
    cwd: REPO_ROOT,
    stdio: "inherit",
    env: process.env,
  }
);

process.exit(res.status ?? 1);
