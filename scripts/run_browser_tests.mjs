import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const NPX = process.platform === "win32" ? "npx.cmd" : "npx";

const BROWSER_TESTS = [
  "tests/students_division_filter.test.ts",
  "tests/examinations_policy_drawer.test.ts",
  "tests/workflow_journey_1.test.ts",
  "tests/workflow_journey_2.test.ts",
  "tests/workflow_journey_3.test.ts",
  "tests/workflow_journey_4.test.ts",
];

for (const testFile of BROWSER_TESTS) {
  console.log(`\n=== Running ${testFile} ===`);
  execFileSync(NPX, ["tsx", testFile], {
    cwd: ROOT,
    env: { ...process.env, APP_ENV: "test" },
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}
