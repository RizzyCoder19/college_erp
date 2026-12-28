import assert from "node:assert/strict";
import { loadPolicySummary } from "../src/lib/dashboard/policySummary";

async function run() {
  console.log("=== G.7.1 Dashboard Policy Summary Tests (G62-04) ===");

  // 1. Successful nonzero counts
  const okNonZero = await loadPolicySummary({
    ratified: async () => 2,
    provisional: async () => 5,
    proposed: async () => 1,
  });
  assert.equal(okNonZero.status, "OK");
  assert.equal(okNonZero.ratified, 2);
  assert.equal(okNonZero.provisional, 5);
  assert.equal(okNonZero.proposed, 1);
  assert.equal(okNonZero.unavailableFields, undefined);
  console.log("  [PASS] Successful nonzero counts return status=OK");

  // 2. Successful genuine zero counts
  const okZero = await loadPolicySummary({
    ratified: async () => 0,
    provisional: async () => 0,
    proposed: async () => 0,
  });
  assert.equal(okZero.status, "OK");
  assert.equal(okZero.ratified, 0);
  assert.equal(okZero.provisional, 0);
  assert.equal(okZero.proposed, 0);
  assert.equal(okZero.unavailableFields, undefined);
  console.log("  [PASS] Genuine zero counts remain distinguishable (status=OK)");

  // 3. Total query failure
  const failedFields: string[] = [];
  const totalFail = await loadPolicySummary(
    {
      ratified: async () => { throw new Error("db error 1"); },
      provisional: async () => { throw new Error("db error 2"); },
      proposed: async () => { throw new Error("db error 3"); },
    },
    (field) => failedFields.push(field)
  );
  assert.equal(totalFail.status, "UNAVAILABLE");
  assert.deepEqual(totalFail.unavailableFields, ["ratified", "provisional", "proposed"]);
  assert.deepEqual(failedFields, ["ratified", "provisional", "proposed"]);
  console.log("  [PASS] Total query failure returns status=UNAVAILABLE (not misreported as OK zeros)");

  // 4. Partial query failure
  const partialFields: string[] = [];
  const partialFail = await loadPolicySummary(
    {
      ratified: async () => 1,
      provisional: async () => { throw new Error("timeout"); },
      proposed: async () => 0,
    },
    (field) => partialFields.push(field)
  );
  assert.equal(partialFail.status, "PARTIAL");
  assert.equal(partialFail.ratified, 1);
  assert.equal(partialFail.proposed, 0);
  assert.deepEqual(partialFail.unavailableFields, ["provisional"]);
  assert.deepEqual(partialFields, ["provisional"]);
  console.log("  [PASS] Partial query failure preserves valid counts and flags failed field");

  console.log("\nAll 4/4 G.7.1 policySummary tests PASSED.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
