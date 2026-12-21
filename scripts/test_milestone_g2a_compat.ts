import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = "G:/rpihm-campusos";
const DEV_DB = path.join(ROOT, "prisma/dev.db");
const BAK_DB = path.join(ROOT, "prisma/dev.db.pre_notices_migration.bak");
const ISO_TEST_DB = path.join(ROOT, "prisma/isolated_test.db");

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

process.env.DATABASE_URL = `file:${ISO_TEST_DB.replace(/\\/g, "/")}`;

async function main() {
  const preDev = sha256(DEV_DB);
  const preBak = sha256(BAK_DB);

  const { detectDatabaseProvider, SettingsRepository } = await import(
    "../src/lib/dal/settingsRepository"
  );
  const { isTransientDbConcurrencyError, withDatabaseRetry } = await import(
    "../src/lib/dal/feeRepository"
  );

  let passed = 0;
  const check = async (label: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  };

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE G.2-A: COMPATIBILITY PREPARATION TESTS");
  console.log("=================================================================\n");

  console.log("1. Testing detectDatabaseProvider()...");
  await check("Detects postgresql:// URL", () => {
    assert.equal(detectDatabaseProvider("postgresql://user:pass@host:5432/db"), "postgresql");
  });
  await check("Detects postgres:// URL", () => {
    assert.equal(detectDatabaseProvider("postgres://user:pass@host/db"), "postgresql");
  });
  await check("Detects file: SQLite URL", () => {
    assert.equal(detectDatabaseProvider("file:./isolated_test.db"), "sqlite");
  });
  await check("Returns unknown for empty URL", () => {
    assert.equal(detectDatabaseProvider(""), "unknown");
  });
  await check("Returns unknown for unsupported mysql:// URL", () => {
    assert.equal(detectDatabaseProvider("mysql://user:pass@host/db"), "unknown");
  });

  console.log("\n2. Testing SQLite System Health branch against isolated_test.db...");
  await check("System Health returns provider=sqlite, integrityCheck=ok, tableCounts>0", async () => {
    const res = await SettingsRepository.getSystemHealthAndBackups();
    assert.equal(res.success, true);
    if (res.success && res.data) {
      assert.equal(res.data.provider, "sqlite");
      assert.equal(res.data.integrityCheck, "ok");
      assert.equal(res.data.foreignKeyViolations, 0);
      assert.ok(res.data.tableCounts.length >= 20, `Expected >=20 tables, got ${res.data.tableCounts.length}`);
    } else {
      assert.fail("Expected System Health response data to be defined.");
    }
  });

  console.log("\n3. Testing transient DB error classification (SQLite + PostgreSQL simulations)...");
  await check("Retries SQLITE_BUSY", () => {
    assert.equal(isTransientDbConcurrencyError(new Error("SQLITE_BUSY: database is locked")), true);
  });
  await check("Retries Prisma P2034 write conflict", () => {
    assert.equal(isTransientDbConcurrencyError({ code: "P2034", message: "write conflict" }), true);
  });
  await check("Retries PostgreSQL 40001 serialization failure", () => {
    assert.equal(isTransientDbConcurrencyError({ code: "40001", message: "could not serialize access" }), true);
  });
  await check("Retries PostgreSQL 40P01 deadlock detected", () => {
    assert.equal(isTransientDbConcurrencyError({ code: "40P01", message: "deadlock detected" }), true);
  });
  await check("Retries FinanceSequence P2002 init race", () => {
    assert.equal(
      isTransientDbConcurrencyError({ code: "P2002", message: "Unique constraint failed on FinanceSequence" }),
      true
    );
  });
  await check("Does NOT retry generic P2002 unique violation", () => {
    assert.equal(
      isTransientDbConcurrencyError({ code: "P2002", message: "Unique constraint failed on UserAccount.email" }),
      false
    );
  });
  await check("Does NOT retry validation or P2003 FK error", () => {
    assert.equal(isTransientDbConcurrencyError({ code: "P2003", message: "Foreign key constraint failed" }), false);
    assert.equal(isTransientDbConcurrencyError(new Error("CANCELLED invoice cannot accept payment")), false);
  });

  console.log("\n4. Testing bounded withDatabaseRetry()...");
  await check("Succeeds on 3rd attempt after simulated PG 40001 errors", async () => {
    let calls = 0;
    const out = await withDatabaseRetry(async () => {
      calls++;
      if (calls < 3) {
        const err = new Error("could not serialize access due to concurrent update") as Error & { code: string };
        err.code = "40001";
        throw err;
      }
      return "OK";
    }, 5);
    assert.equal(out, "OK");
    assert.equal(calls, 3);
  });
  await check("Fails immediately without retry on non-transient error", async () => {
    let calls = 0;
    await assert.rejects(
      withDatabaseRetry(async () => {
        calls++;
        throw new Error("Insufficient permission");
      }, 5),
      /Insufficient permission/
    );
    assert.equal(calls, 1);
  });
  await check("Respects maxRetries bound on persistent transient error", async () => {
    let calls = 0;
    await assert.rejects(
      withDatabaseRetry(async () => {
        calls++;
        const err = new Error("deadlock detected") as Error & { code: string };
        err.code = "40P01";
        throw err;
      }, 2),
      /deadlock detected/
    );
    assert.equal(calls, 3); // initial + 2 retries
  });

  console.log("\n5. Verifying protected database hashes unchanged...");
  await check("prisma/dev.db unchanged", () => {
    assert.equal(sha256(DEV_DB), preDev);
  });
  await check("prisma/dev.db.pre_notices_migration.bak unchanged", () => {
    assert.equal(sha256(BAK_DB), preBak);
  });

  console.log(`\n=================================================================`);
  console.log(`MILESTONE G.2-A SUMMARY: ${passed} passed, 0 failed`);
  console.log(`NOTE: PostgreSQL error codes were SIMULATED — not live PG runtime.`);
  console.log(`=================================================================`);
}

main().catch((err) => {
  console.error("G2A_TEST_FAILED:", err);
  process.exit(1);
});
