import fs from "node:fs";
import path from "node:path";
import type { BackupMetadata } from "./backupService";
import { inspectSqliteReadOnly, isPathInside, resolveRepoRoot } from "./sqliteEngine";

export interface BackupVerificationResult {
  status: "PASS" | "FAIL";
  backupPath: string;
  metadataPath: string | null;
  reasons: string[];
  sha256: string | null;
  sizeBytes: number;
  integrityCheck: string | null;
  foreignKeyViolations: number | null;
  tableCount: number | null;
  migrationCount: number | null;
  latestMigration: string | null;
}

export function verifyBackupFile(params: {
  backupPath: string;
  metadataPath?: string;
  expectedBackupDir?: string;
  requireMetadata?: boolean;
  repoRoot?: string;
}): BackupVerificationResult {
  const repoRoot = params.repoRoot ?? resolveRepoRoot();
  const resolvedBackup = path.resolve(params.backupPath);
  const reasons: string[] = [];

  if (isPathInside(resolvedBackup, repoRoot)) {
    reasons.push("Refusing backup path inside repository root.");
  }
  if (params.expectedBackupDir && !isPathInside(resolvedBackup, path.resolve(params.expectedBackupDir))) {
    reasons.push("Backup path is outside the configured backup directory.");
  }
  if (!fs.existsSync(resolvedBackup)) {
    return {
      status: "FAIL",
      backupPath: resolvedBackup,
      metadataPath: null,
      reasons: [...reasons, "Backup file does not exist."],
      sha256: null,
      sizeBytes: 0,
      integrityCheck: null,
      foreignKeyViolations: null,
      tableCount: null,
      migrationCount: null,
      latestMigration: null,
    };
  }

  const stat = fs.lstatSync(resolvedBackup);
  if (stat.isSymbolicLink()) {
    reasons.push("Refusing symbolic-link backup file.");
  }
  if (stat.size < 4096) {
    reasons.push(`Backup file is empty or truncated (${stat.size} bytes).`);
  }

  const resolvedMeta = path.resolve(params.metadataPath ?? `${resolvedBackup}.meta.json`);
  const hasMeta = fs.existsSync(resolvedMeta) && !fs.lstatSync(resolvedMeta).isSymbolicLink();
  if (params.requireMetadata && !hasMeta) {
    reasons.push(`Required backup metadata file is missing: ${resolvedMeta}`);
  }

  if (reasons.length > 0) {
    return {
      status: "FAIL",
      backupPath: resolvedBackup,
      metadataPath: hasMeta ? resolvedMeta : null,
      reasons,
      sha256: null,
      sizeBytes: stat.size,
      integrityCheck: null,
      foreignKeyViolations: null,
      tableCount: null,
      migrationCount: null,
      latestMigration: null,
    };
  }

  try {
    const inspected = inspectSqliteReadOnly(resolvedBackup);
    if (inspected.integrityCheck !== "ok") {
      reasons.push(`PRAGMA integrity_check failed: ${inspected.integrityCheck}`);
    }
    if (inspected.foreignKeyViolations !== 0) {
      reasons.push(`PRAGMA foreign_key_check found ${inspected.foreignKeyViolations} violation(s).`);
    }
    if (inspected.missingRequiredTables.length > 0) {
      reasons.push(`Missing required schema tables: ${inspected.missingRequiredTables.join(", ")}`);
    }
    if (inspected.migrationCount < 1) {
      reasons.push("Missing completed Prisma migration metadata in _prisma_migrations.");
    }

    if (hasMeta) {
      try {
        const meta = JSON.parse(fs.readFileSync(resolvedMeta, "utf-8")) as Partial<BackupMetadata>;
        if (meta.sha256 && meta.sha256.toUpperCase() !== inspected.sha256.toUpperCase()) {
          reasons.push(`SHA-256 mismatch: expected ${meta.sha256}, actual ${inspected.sha256}.`);
        }
        if (typeof meta.sizeBytes === "number" && meta.sizeBytes !== inspected.sizeBytes) {
          reasons.push(`Size mismatch: expected ${meta.sizeBytes}, actual ${inspected.sizeBytes}.`);
        }
      } catch {
        reasons.push("Corrupted or unreadable backup metadata JSON.");
      }
    }

    return {
      status: reasons.length === 0 ? "PASS" : "FAIL",
      backupPath: resolvedBackup,
      metadataPath: hasMeta ? resolvedMeta : null,
      reasons,
      sha256: inspected.sha256,
      sizeBytes: inspected.sizeBytes,
      integrityCheck: inspected.integrityCheck,
      foreignKeyViolations: inspected.foreignKeyViolations,
      tableCount: inspected.tableCount,
      migrationCount: inspected.migrationCount,
      latestMigration: inspected.latestMigration,
    };
  } catch (err) {
    return {
      status: "FAIL",
      backupPath: resolvedBackup,
      metadataPath: hasMeta ? resolvedMeta : null,
      reasons: [err instanceof Error ? err.message : "SQLite inspection failed."],
      sha256: null,
      sizeBytes: stat.size,
      integrityCheck: null,
      foreignKeyViolations: null,
      tableCount: null,
      migrationCount: null,
      latestMigration: null,
    };
  }
}
