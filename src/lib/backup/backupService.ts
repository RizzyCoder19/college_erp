import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  computeFileSha256,
  getAvailableDiskSpaceBytes,
  inspectSqliteReadOnly,
  isPathInside,
  resolveRepoRoot,
  runSqliteOnlineBackup,
  validateBackupDirectory,
  validateSourceDatabasePath,
} from "./sqliteEngine";

export interface BackupMetadata {
  version: 1;
  fileName: string;
  timestampIso: string;
  sizeBytes: number;
  sha256: string;
  method: "SQLITE_ONLINE_BACKUP_API";
  integrityCheck: string;
  foreignKeyViolations: number;
  tableCount: number;
  migrationCount: number;
  latestMigration: string | null;
  verified: boolean;
}

export interface CreateBackupOptions {
  databaseUrl?: string;
  backupDir: string;
  expectedCanonicalPath?: string;
  allowDisposableSource?: boolean;
  minFreeBytesOverride?: number;
  repoRoot?: string;
}

export interface RetentionOptions {
  backupDir: string;
  dailyKeep?: number;
  weeklyKeep?: number;
  maxBackups?: number;
  activeBackupFileName?: string;
  repoRoot?: string;
}

const BACKUP_FILE_PATTERN = /^campusos_dev_(\d{8})_(\d{6})_(\d{3})_([a-f0-9]{6})\.db$/;

function formatTimestampParts(date: Date): { stamp: string; iso: string } {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const stamp =
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}_` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}_` +
    `${pad(date.getUTCMilliseconds(), 3)}`;
  return { stamp, iso: date.toISOString() };
}

function acquireBackupLock(lockPath: string): void {
  try {
    const fd = fs.openSync(lockPath, "wx");
    fs.writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
    fs.closeSync(fd);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "EEXIST") {
      throw new Error("Concurrent backup job in progress (lockfile exists).");
    }
    throw err;
  }
}

function releaseBackupLock(lockPath: string): void {
  if (fs.existsSync(lockPath)) {
    fs.rmSync(lockPath, { force: true });
  }
}

export function createVerifiedBackup(options: CreateBackupOptions): {
  backupPath: string;
  metadataPath: string;
  metadata: BackupMetadata;
} {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to create a database backup.");
  }

  const sourcePath = validateSourceDatabasePath({
    databaseUrl,
    expectedCanonicalPath: options.expectedCanonicalPath,
    allowDisposableSource: options.allowDisposableSource,
    repoRoot,
  });

  const backupDir = validateBackupDirectory(options.backupDir, repoRoot);
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  const lockPath = path.join(backupDir, ".campusos_backup.lock");
  acquireBackupLock(lockPath);

  let tempDbPath = "";
  try {
    const srcStat = fs.statSync(sourcePath);
    const requiredFree = options.minFreeBytesOverride ?? Math.max(srcStat.size * 2, 10 * 1024 * 1024);
    const availableFree = getAvailableDiskSpaceBytes(backupDir);
    if (availableFree < requiredFree) {
      throw new Error(
        `Insufficient storage in backup directory: ${availableFree} bytes free, ${requiredFree} bytes required.`
      );
    }

    const now = new Date();
    const { stamp, iso } = formatTimestampParts(now);
    const rand = crypto.randomBytes(3).toString("hex");
    const fileName = `campusos_dev_${stamp}_${rand}.db`;
    const finalDbPath = path.join(backupDir, fileName);
    const metadataPath = `${finalDbPath}.meta.json`;
    tempDbPath = path.join(backupDir, `.tmp_${fileName}`);

    if (fs.existsSync(finalDbPath) || fs.existsSync(metadataPath)) {
      throw new Error(`Refusing to overwrite existing backup artifact: ${finalDbPath}`);
    }

    // 1. Consistent SQLite Online Backup snapshot
    runSqliteOnlineBackup(sourcePath, tempDbPath);

    // 2. Verify temporary backup before atomic finalization
    const inspection = inspectSqliteReadOnly(tempDbPath);
    if (inspection.integrityCheck !== "ok") {
      throw new Error(`Backup integrity check failed: ${inspection.integrityCheck}`);
    }
    if (inspection.foreignKeyViolations !== 0) {
      throw new Error(`Backup foreign_key_check failed with ${inspection.foreignKeyViolations} violations.`);
    }
    if (inspection.missingRequiredTables.length > 0) {
      throw new Error(
        `Backup missing required schema tables: ${inspection.missingRequiredTables.join(", ")}`
      );
    }

    // 3. Atomic finalization
    fs.renameSync(tempDbPath, finalDbPath);
    tempDbPath = "";
    try {
      fs.chmodSync(finalDbPath, 0o600);
    } catch {
      // Windows NTFS ignores POSIX mode bits cleanly
    }

    const verifiedSha = computeFileSha256(finalDbPath);
    const metadata: BackupMetadata = {
      version: 1,
      fileName,
      timestampIso: iso,
      sizeBytes: inspection.sizeBytes,
      sha256: verifiedSha,
      method: "SQLITE_ONLINE_BACKUP_API",
      integrityCheck: inspection.integrityCheck,
      foreignKeyViolations: inspection.foreignKeyViolations,
      tableCount: inspection.tableCount,
      migrationCount: inspection.migrationCount,
      latestMigration: inspection.latestMigration,
      verified: true,
    };

    const tempMetaPath = `${metadataPath}.tmp`;
    fs.writeFileSync(tempMetaPath, JSON.stringify(metadata, null, 2), { mode: 0o600 });
    fs.renameSync(tempMetaPath, metadataPath);

    return { backupPath: finalDbPath, metadataPath, metadata };
  } finally {
    if (tempDbPath && fs.existsSync(tempDbPath)) {
      fs.rmSync(tempDbPath, { force: true });
    }
    releaseBackupLock(lockPath);
  }
}

/**
 * Applies daily, weekly, and max-count retention strictly inside backupDir,
 * always preserving the last known-good verified backup and never deleting unknown files or symlinks.
 */
export function applyBackupRetention(options: RetentionOptions): {
  kept: string[];
  deleted: string[];
  lastKnownGood: string | null;
} {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const backupDir = validateBackupDirectory(options.backupDir, repoRoot);
  if (!fs.existsSync(backupDir)) {
    return { kept: [], deleted: [], lastKnownGood: null };
  }

  const dailyKeep = Math.max(1, options.dailyKeep ?? 7);
  const weeklyKeep = Math.max(1, options.weeklyKeep ?? 4);
  const maxBackups = Math.max(1, options.maxBackups ?? 14);

  const entries = fs.readdirSync(backupDir, { withFileTypes: true });
  const backups: Array<{ fileName: string; fullPath: string; dateStr: string; mtimeMs: number; verified: boolean }> = [];

  for (const entry of entries) {
    if (!entry.isFile() || entry.isSymbolicLink()) continue;
    const match = BACKUP_FILE_PATTERN.exec(entry.name);
    if (!match) continue; // Never delete unknown files
    const fullPath = path.join(backupDir, entry.name);
    if (!isPathInside(fullPath, backupDir)) continue;

    const metaPath = `${fullPath}.meta.json`;
    let verified = false;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as Partial<BackupMetadata>;
        verified = meta.verified === true;
      } catch {
        verified = false;
      }
    }
    const stat = fs.lstatSync(fullPath);
    backups.push({
      fileName: entry.name,
      fullPath,
      dateStr: match[1],
      mtimeMs: stat.mtimeMs,
      verified,
    });
  }

  // Sort newest first
  backups.sort((a, b) => b.mtimeMs - a.mtimeMs || b.fileName.localeCompare(a.fileName));

  const lastKnownGood = backups.find((b) => b.verified)?.fileName ?? null;
  const keepSet = new Set<string>();

  if (lastKnownGood) keepSet.add(lastKnownGood);
  if (options.activeBackupFileName) keepSet.add(options.activeBackupFileName);

  // Daily slots (most recent unique days)
  const seenDays = new Set<string>();
  for (const b of backups) {
    if (!seenDays.has(b.dateStr) && seenDays.size < dailyKeep) {
      seenDays.add(b.dateStr);
      keepSet.add(b.fileName);
    }
  }

  // Weekly slots (ISO week buckets YYYY-WW)
  const seenWeeks = new Set<string>();
  for (const b of backups) {
    const y = Number(b.dateStr.slice(0, 4));
    const m = Number(b.dateStr.slice(4, 6)) - 1;
    const d = Number(b.dateStr.slice(6, 8));
    const dt = new Date(Date.UTC(y, m, d));
    const week = `${y}-W${String(Math.ceil((dt.getUTCDate() + 6 - dt.getUTCDay()) / 7)).padStart(2, "0")}-${m}`;
    if (!seenWeeks.has(week) && seenWeeks.size < weeklyKeep) {
      seenWeeks.add(week);
      keepSet.add(b.fileName);
    }
  }

  // Respect maxBackups cap while ALWAYS protecting lastKnownGood and activeBackupFileName
  const orderedKept = backups.filter((b) => keepSet.has(b.fileName));
  if (orderedKept.length > maxBackups) {
    let removableCount = orderedKept.length - maxBackups;
    for (let i = orderedKept.length - 1; i >= 0 && removableCount > 0; i--) {
      const candidate = orderedKept[i];
      if (candidate.fileName === lastKnownGood || candidate.fileName === options.activeBackupFileName) {
        continue;
      }
      keepSet.delete(candidate.fileName);
      removableCount -= 1;
    }
  }

  const kept: string[] = [];
  const deleted: string[] = [];
  for (const b of backups) {
    if (keepSet.has(b.fileName)) {
      kept.push(b.fileName);
    } else {
      fs.rmSync(b.fullPath, { force: true });
      const metaPath = `${b.fullPath}.meta.json`;
      if (fs.existsSync(metaPath) && !fs.lstatSync(metaPath).isSymbolicLink()) {
        fs.rmSync(metaPath, { force: true });
      }
      deleted.push(b.fileName);
    }
  }

  return { kept, deleted, lastKnownGood };
}
