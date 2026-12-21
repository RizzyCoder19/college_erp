import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptsDirectory, "..");
const suites = {
  test_portal_quality_and_authorization: "scripts/test_portal_quality_and_authorization.ts",
  test_m2a4_s3_workstream_1: "scripts/test_m2a4_s3_workstream_1.ts",
  test_m2a4_s3_workstream_2: "scripts/test_m2a4_s3_workstream_2.ts",
  test_student_portal_boundaries: "scripts/test_student_portal_boundaries.ts",
  test_targeted_correction_pass: "scripts/test_targeted_correction_pass.ts",
  test_faculty_attendance_workflow: "scripts/test_faculty_attendance_workflow.ts",
  test_timetable_workflow: "scripts/test_timetable_workflow.ts",
  test_administrative_hierarchy_and_deletion_boundaries: "scripts/test_administrative_hierarchy_and_deletion_boundaries.ts",
  test_notices_workflow: "scripts/test_notices_workflow.ts",
  test_stage_3a_actions: "scripts/test_stage_3a_actions.ts",
  test_stage_3b_portal_notices: "scripts/test_stage_3b_portal_notices.ts",
  test_global_search_security: "scripts/test_global_search_security.ts",
  test_deletion_request_workflow: "scripts/test_deletion_request_workflow.ts",
  test_academic_calendar: "scripts/test_academic_calendar.ts",
  test_portal_calendar_integration: "scripts/test_portal_calendar_integration.ts",
};

const requestedSuite = process.argv[2];
const suiteEntries = requestedSuite && requestedSuite !== "all"
  ? (suites[requestedSuite] ? [[requestedSuite, suites[requestedSuite]]] : null)
  : Object.entries(suites);

if (!suiteEntries) {
  console.error(`Choose one suite name or 'all': all, ${Object.keys(suites).join(", ")}`);
  process.exit(2);
}

const toPosix = (value) => value.replaceAll("\\", "/");
const isolatedDatabase = path.resolve(repositoryRoot, "prisma/isolated_test.db");
const operationalDatabase = path.resolve(repositoryRoot, "prisma/dev.db");
const isolatedDatabaseUrl = `file:${toPosix(isolatedDatabase)}`;
const isolatedStorage = path.resolve(repositoryRoot, "storage/isolated_test_documents");
const tsxCli = path.resolve(repositoryRoot, "node_modules/tsx/dist/cli.mjs");
const osCompatibilityShim = path.resolve(scriptsDirectory, "tsx_os_compat.cjs");

if (!existsSync(isolatedDatabase)) {
  console.error(`Isolated database is missing: ${isolatedDatabase}`);
  process.exit(2);
}
if (isolatedDatabase === operationalDatabase || !existsSync(tsxCli) || !existsSync(osCompatibilityShim)) {
  console.error("Isolation or test-runner preflight failed; no suite was started.");
  process.exit(2);
}

const env = {
  ...process.env,
  DATABASE_URL: isolatedDatabaseUrl,
  APP_ENV: "test",
  NODE_ENV: "test",
  STORAGE_ROOT: isolatedStorage,
  STORAGE_PROVIDER: "LOCAL_PRIVATE",
};
const shimNodeOption = `--require=${osCompatibilityShim}`;
env.NODE_OPTIONS = [process.env.NODE_OPTIONS, shimNodeOption].filter(Boolean).join(" ");
const packageInfo = JSON.parse(
  readFileSync(path.join(repositoryRoot, "node_modules/tsx/package.json"), "utf8")
);

console.log(`Running regression test run (${suiteEntries.length} suite(s))`);
console.log(`Effective DATABASE_URL: ${env.DATABASE_URL}`);
console.log(`APP_ENV=${env.APP_ENV}; NODE_ENV=${env.NODE_ENV}`);
console.log(`STORAGE_ROOT: ${env.STORAGE_ROOT}; STORAGE_PROVIDER=${env.STORAGE_PROVIDER}`);
console.log(`Runner: tsx ${packageInfo.version}`);

let totalFailed = 0;
for (const [suiteName, suitePath] of suiteEntries) {
  const scriptFile = path.resolve(repositoryRoot, suitePath);
  console.log(`\n=================================================================`);
  console.log(`EXECUTING SUITE: ${suiteName} (${suitePath})`);
  console.log(`=================================================================`);

  const child = spawnSync(
    process.execPath,
    ["--require", osCompatibilityShim, tsxCli, scriptFile],
    { cwd: repositoryRoot, env, stdio: "inherit" }
  );

  if (child.error) {
    console.error(`Unable to execute suite ${suiteName}:`, child.error);
    totalFailed++;
  } else if ((child.status ?? 1) !== 0) {
    console.error(`Suite ${suiteName} exited with code ${child.status}`);
    totalFailed++;
  }
}

if (totalFailed > 0) {
  console.error(`\nRegression test run finished: ${totalFailed} suite(s) FAILED.`);
  process.exit(1);
} else {
  console.log(`\nAll ${suiteEntries.length} suite(s) PASSED cleanly.`);
  process.exit(0);
}
