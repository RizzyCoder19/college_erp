import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { createVerifiedBackup } from "../src/lib/backup/backupService";
import { restoreBackupToStaging } from "../src/lib/backup/restoreService";
import { inspectSqliteReadOnly } from "../src/lib/backup/sqliteEngine";
import { verifyBackupFile } from "../src/lib/backup/verifyService";

async function main() {
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), "campusos_wal_drill_"));
  const walSource = path.join(workRoot, "wal_source.db");
  const backupDir = path.join(workRoot, "wal_backups");
  const stagingDir = path.join(workRoot, "wal_staging");
  fs.copyFileSync(path.resolve(process.cwd(), "prisma", "dev.db"), walSource);

  try {
    // 1. Enable WAL mode and commit a live write while keeping a Python writer connection open
    const srcPrismaBefore = new PrismaClient({
      datasources: { db: { url: `file:${walSource.replace(/\\/g, "/")}` } },
    });
    const baseTickets = await srcPrismaBefore.supportTicket.count();
    await srcPrismaBefore.$disconnect();

    // Use a child Python process that enables WAL mode, inserts a committed row, holds an open connection
    // with active -wal/-shm, signals readiness via stdout, and waits for stdin EOF before closing.
    const { spawn } = await import("node:child_process");
    const pyScript = `
import sqlite3, sys
db_path = sys.argv[1]
conn = sqlite3.connect(db_path, timeout=15.0)
jm = conn.execute("PRAGMA journal_mode=WAL").fetchone()[0]
conn.execute(
    "INSERT INTO SupportTicket (id, ticketNumber, subject, category, priority, status, requesterUserId, requesterRole, reopenedCount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)",
    ("wal-test-ticket-id", "TKT-WAL-0001", "WAL mode backup consistency check", "OTHER", "NORMAL", "OPEN", "wal-tester", "SYSTEM_ADMIN")
)
conn.commit()
print("READY:" + jm, flush=True)
sys.stdin.read()
conn.close()
`;
    const child = spawn("python", ["-c", pyScript, walSource], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    const readyLine = await new Promise<string>((resolve, reject) => {
      let buf = "";
      child.stdout.on("data", (chunk: Buffer) => {
        buf += chunk.toString("utf-8");
        if (buf.includes("\n")) resolve(buf.trim());
      });
      child.stderr.on("data", (chunk: Buffer) => {
        reject(new Error(chunk.toString("utf-8")));
      });
      child.on("error", reject);
    });

    assert.equal(readyLine.toLowerCase(), "ready:wal");
    assert.equal(fs.existsSync(`${walSource}-wal`), true, "Expected active -wal file");

    // 2. Execute Online Backup while writer connection + WAL are active
    const walUrl = `file:${walSource.replace(/\\/g, "/")}`;
    const created = createVerifiedBackup({
      databaseUrl: walUrl,
      allowDisposableSource: true,
      backupDir,
    });

    // Release writer connection
    child.stdin.end();
    await new Promise<void>((resolve) => child.on("close", () => resolve()));

    // 3. Verify backup & metadata
    const ver = verifyBackupFile({
      backupPath: created.backupPath,
      expectedBackupDir: backupDir,
      requireMetadata: true,
    });
    assert.equal(ver.status, "PASS");
    assert.equal(ver.integrityCheck, "ok");
    assert.equal(ver.foreignKeyViolations, 0);

    // Confirm no leftover lock or temp files
    assert.equal(fs.existsSync(path.join(backupDir, ".campusos_backup.lock")), false);
    const tmpFiles = fs.readdirSync(backupDir).filter((f) => f.startsWith(".tmp_"));
    assert.equal(tmpFiles.length, 0);

    // 4. Staged restore + Prisma read of the committed WAL row
    const restoreReport = await restoreBackupToStaging({
      backupPath: created.backupPath,
      expectedBackupDir: backupDir,
      stagingDir,
      requireMetadata: true,
    });
    assert.equal(restoreReport.status, "PASS");

    const restoredPrisma = new PrismaClient({
      datasources: { db: { url: `file:${restoreReport.restoredStagingPath.replace(/\\/g, "/")}` } },
    });
    const restoredTickets = await restoredPrisma.supportTicket.count();
    const walRow = await restoredPrisma.supportTicket.findUnique({
      where: { id: "wal-test-ticket-id" },
    });
    await restoredPrisma.$disconnect();

    assert.equal(restoredTickets, baseTickets + 1);
    assert.equal(walRow?.ticketNumber, "TKT-WAL-0001");

    // Confirm inspected source still healthy
    const srcInspect = inspectSqliteReadOnly(walSource);
    assert.equal(srcInspect.integrityCheck, "ok");

    console.log("PASS: SQLite WAL-mode online backup, verification, & staged restore drill (100%)");
  } finally {
    // Ensure python/wal files cleaned up
    try {
      execFileSync("python", ["-c", "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute('PRAGMA wal_checkpoint(TRUNCATE)'); c.close()", walSource], { stdio: "ignore" });
    } catch {
      // Ignore cleanup checkpoint error
    }
    fs.rmSync(workRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
