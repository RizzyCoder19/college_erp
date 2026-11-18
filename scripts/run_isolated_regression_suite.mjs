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
};

const suiteName = process.argv[2];
const suitePath = suites[suiteName];
if (!suitePath) {
  console.error(`Choose one suite name: ${Object.keys(suites).join(", ")}`);
  process.exit(2);
}

const toPosix = (value) => value.replaceAll("\\", "/");
const isolatedDatabase = path.resolve(repositoryRoot, "prisma/isolated_test.db");
const operationalDatabase = path.resolve(repositoryRoot, "prisma/dev.db");
const isolatedDatabaseUrl = `file:${toPosix(isolatedDatabase)}`;
const isolatedStorage = path.resolve(repositoryRoot, "storage/isolated_test_documents");
const scriptFile = path.resolve(repositoryRoot, suitePath);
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

console.log(`Regression suite: ${suiteName}`);
console.log(`Effective DATABASE_URL before test startup: ${env.DATABASE_URL}`);
console.log(`APP_ENV=${env.APP_ENV}; NODE_ENV=${env.NODE_ENV}`);
console.log(`STORAGE_ROOT: ${env.STORAGE_ROOT}; STORAGE_PROVIDER=${env.STORAGE_PROVIDER}`);
console.log(`Runner: tsx ${packageInfo.version}`);

const child = spawnSync(
  process.execPath,
  ["--require", osCompatibilityShim, tsxCli, scriptFile],
  { cwd: repositoryRoot, env, stdio: "inherit" }
);

if (child.error) {
  console.error("Unable to start the regression suite:", child.error);
  process.exit(1);
}
process.exitCode = child.status ?? 1;
