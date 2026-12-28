import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const REQUIRED_SCHEMA_TABLES = [
  "UserAccount",
  "AcademicYear",
  "Programme",
  "Student",
  "Staff",
  "Enrolment",
  "SupportTicket",
  "AdmissionApplication",
  "LeaveRequest",
  "_prisma_migrations",
] as const;

export interface SqliteInspectReport {
  sizeBytes: number;
  sha256: string;
  journalMode: string;
  integrityCheck: string;
  foreignKeyViolations: number;
  tableCount: number;
  tables: string[];
  missingRequiredTables: string[];
  migrationCount: number;
  latestMigration: string | null;
}

export function resolveRepoRoot(cwd: string = process.cwd()): string {
  return path.resolve(cwd);
}

export function isPathInside(childPath: string, parentPath: string): boolean {
  const rel = path.relative(path.resolve(parentPath), path.resolve(childPath));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function resolveDatabaseUrlPath(databaseUrl: string, repoRoot: string = resolveRepoRoot()): string {
  const trimmed = databaseUrl.trim();
  if (!trimmed.startsWith("file:")) {
    throw new Error("Unsupported DATABASE_URL protocol for SQLite backup (expected file:).");
  }
  const rawFile = trimmed.slice("file:".length);
  if (path.isAbsolute(rawFile)) {
    return path.resolve(rawFile);
  }
  // Prisma resolves relative SQLite paths relative to prisma/schema.prisma directory
  return path.resolve(repoRoot, "prisma", rawFile);
}

export function validateSourceDatabasePath(params: {
  databaseUrl: string;
  expectedCanonicalPath?: string;
  allowDisposableSource?: boolean;
  repoRoot?: string;
}): string {
  const repoRoot = params.repoRoot ?? resolveRepoRoot();
  const resolved = resolveDatabaseUrlPath(params.databaseUrl, repoRoot);
  const canonical = path.resolve(params.expectedCanonicalPath ?? path.join(repoRoot, "prisma", "dev.db"));

  if (!params.allowDisposableSource && resolved.toLowerCase() !== canonical.toLowerCase()) {
    throw new Error(
      `Refusing backup of unexpected database path: ${resolved} (expected canonical ${canonical}).`
    );
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Source database does not exist at ${resolved}.`);
  }
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink()) {
    throw new Error("Refusing to operate on symbolic-link database file.");
  }
  return resolved;
}

export function validateBackupDirectory(backupDir: string, repoRoot: string = resolveRepoRoot()): string {
  const resolved = path.resolve(backupDir);
  if (isPathInside(resolved, repoRoot)) {
    throw new Error(`Backup directory must be outside the repository root (${repoRoot}).`);
  }
  if (fs.existsSync(resolved)) {
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing symbolic-link backup directory: ${resolved}.`);
    }
    if (!stat.isDirectory()) {
      throw new Error(`Backup path exists and is not a directory: ${resolved}.`);
    }
  }
  return resolved;
}

export function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.allocUnsafe(65536);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex").toUpperCase();
}

export function getAvailableDiskSpaceBytes(targetDir: string): number {
  const checkDir = fs.existsSync(targetDir) ? targetDir : path.dirname(targetDir);
  const statfs = fs.statfsSync(checkDir);
  return Number(statfs.bavail) * Number(statfs.bsize);
}

/**
 * Performs a consistent snapshot using the SQLite Online Backup API (sqlite3.Connection.backup)
 * from a read-only source URI into a temporary destination file.
 */
export function runSqliteOnlineBackup(sourcePath: string, tempDestPath: string): void {
  const py = `
import sqlite3, sys
src_path, dst_path = sys.argv[1], sys.argv[2]
src = sqlite3.connect(f"file:{src_path}?mode=ro", uri=True, timeout=15.0)
dst = sqlite3.connect(dst_path)
try:
    with dst:
        src.backup(dst)
    dst.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    dst.execute("PRAGMA journal_mode=DELETE")
finally:
    dst.close()
    src.close()
`;
  execFileSync("python", ["-c", py, sourcePath, tempDestPath], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/**
 * Inspects a SQLite database in read-only mode, returning integrity, FK, schema, and migration metadata.
 */
export function inspectSqliteReadOnly(dbPath: string): SqliteInspectReport {
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Database file does not exist: ${dbPath}`);
  }
  const stat = fs.lstatSync(dbPath);
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing symbolic link database file: ${dbPath}`);
  }
  if (stat.size < 4096) {
    throw new Error(`Database file is empty or truncated (${stat.size} bytes): ${dbPath}`);
  }

  const py = `
import json, sqlite3, sys
db_path = sys.argv[1]
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=10.0)
try:
    cur = conn.cursor()
    jm = cur.execute("PRAGMA journal_mode").fetchone()[0]
    ic = cur.execute("PRAGMA integrity_check").fetchone()[0]
    fks = cur.execute("PRAGMA foreign_key_check").fetchall()
    tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()]
    mig_count = 0
    latest_mig = None
    if "_prisma_migrations" in tables:
        mig_count = cur.execute("SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL").fetchone()[0]
        row = cur.execute("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1").fetchone()
        latest_mig = row[0] if row else None
    print(json.dumps({
        "journalMode": jm,
        "integrityCheck": ic,
        "foreignKeyViolations": len(fks),
        "tables": tables,
        "migrationCount": mig_count,
        "latestMigration": latest_mig,
    }))
finally:
    conn.close()
`;
  const raw = execFileSync("python", ["-c", py, dbPath], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const parsed = JSON.parse(raw.trim()) as {
    journalMode: string;
    integrityCheck: string;
    foreignKeyViolations: number;
    tables: string[];
    migrationCount: number;
    latestMigration: string | null;
  };

  const missingRequiredTables = REQUIRED_SCHEMA_TABLES.filter((t) => !parsed.tables.includes(t));
  const sha256 = computeFileSha256(dbPath);

  return {
    sizeBytes: stat.size,
    sha256,
    journalMode: parsed.journalMode,
    integrityCheck: parsed.integrityCheck,
    foreignKeyViolations: parsed.foreignKeyViolations,
    tableCount: parsed.tables.length,
    tables: parsed.tables,
    missingRequiredTables,
    migrationCount: parsed.migrationCount,
    latestMigration: parsed.latestMigration,
  };
}
