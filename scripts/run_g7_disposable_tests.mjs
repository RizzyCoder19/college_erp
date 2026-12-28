#!/usr/bin/env node
/**
 * CampusOS G.7.1 — Safe Disposable Test Harness
 *
 * Guarantees:
 * - Requires an explicit disposable SQLite database path (--db <path> or CAMPUSOS_DISPOSABLE_DB).
 * - Never falls back to prisma/dev.db, prisma/isolated_test.db, or any protected database.
 * - Rejects all 5 protected databases, backup files (.bak*), and path traversal tricks.
 * - Does not modify .env, does not kill unrelated processes, and never deletes existing DBs.
 * - Verifies protected database hashes are unchanged before and after execution.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, "..");

export const PROTECTED_DB_RELATIVE_PATHS = [
  "prisma/dev.db",
  "prisma/isolated_dev.db",
  "prisma/isolated_test.db",
  "prisma/g4_1_academic_disposable.db",
  "prisma/g4_8_integration_runtime.db",
];

function normalizePathForCompare(p) {
  let resolved = path.resolve(p);
  if (fs.existsSync(resolved)) {
    try {
      resolved = fs.realpathSync(resolved);
    } catch {
      // Keep resolved path if realpath fails
    }
  }
  return resolved.replace(/\\/g, "/").toLowerCase();
}

export function getProtectedNormalizedSet(repoRoot = REPO_ROOT) {
  return new Set(
    PROTECTED_DB_RELATIVE_PATHS.map((rel) =>
      normalizePathForCompare(path.resolve(repoRoot, rel))
    )
  );
}

export function validateDisposableDbPath(rawTarget, options = {}) {
  const repoRoot = options.repoRoot || REPO_ROOT;
  const requireExists = options.requireExists ?? false;

  if (!rawTarget || typeof rawTarget !== "string" || !rawTarget.trim()) {
    return {
      ok: false,
      error: "Missing explicit disposable database path. Provide --db <path> or CAMPUSOS_DISPOSABLE_DB.",
    };
  }

  let candidate = rawTarget.trim();
  if (candidate.startsWith("file:")) {
    candidate = candidate.slice("file:".length);
  }
  // Reject query parameters or unsupported URL schemes
  if (candidate.includes("://") || candidate.includes("?")) {
    return {
      ok: false,
      error: `Invalid SQLite path/scheme: "${rawTarget}". Use a plain local .db file path.`,
    };
  }

  const resolved = path.resolve(repoRoot, candidate);
  const normalized = normalizePathForCompare(resolved);
  const baseName = path.basename(normalized);

  if (!baseName.endsWith(".db") && !baseName.endsWith(".sqlite")) {
    return {
      ok: false,
      error: `Invalid database filename "${baseName}". Disposable database must end with .db or .sqlite.`,
    };
  }

  if (
    baseName.includes(".bak") ||
    baseName.includes("-wal") ||
    baseName.includes("-shm") ||
    baseName.includes("-journal") ||
    baseName === "dev.db" ||
    baseName.startsWith("dev.db")
  ) {
    return {
      ok: false,
      error: `Refused protected/backup filename pattern: "${baseName}".`,
    };
  }

  const protectedSet = getProtectedNormalizedSet(repoRoot);
  if (protectedSet.has(normalized)) {
    return {
      ok: false,
      error: `Refused protected database path: "${resolved}". Never target operational or frozen databases.`,
    };
  }

  if (requireExists && !fs.existsSync(resolved)) {
    return {
      ok: false,
      error: `Disposable database file does not exist: "${resolved}".`,
    };
  }

  return {
    ok: true,
    resolvedPath: resolved,
    databaseUrl: `file:${resolved.replace(/\\/g, "/")}`,
  };
}

export function hashFileIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  return {
    size: buf.length,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
  };
}

export function snapshotProtectedHashes(repoRoot = REPO_ROOT) {
  const result = {};
  for (const rel of PROTECTED_DB_RELATIVE_PATHS) {
    result[rel] = hashFileIfExists(path.resolve(repoRoot, rel));
  }
  return result;
}

function parseArgs(argv) {
  const out = { db: process.env.CAMPUSOS_DISPOSABLE_DB || "", cmd: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--db" && i + 1 < argv.length) {
      out.db = argv[++i];
    } else if (argv[i] === "--") {
      out.cmd = argv.slice(i + 1);
      break;
    }
  }
  return out;
}

function main() {
  const { db, cmd } = parseArgs(process.argv.slice(2));
  const check = validateDisposableDbPath(db, { requireExists: true });
  if (!check.ok) {
    console.error(`[G.7.1 SAFETY BLOCK] ${check.error}`);
    process.exit(2);
  }

  if (cmd.length === 0) {
    console.error("[G.7.1 SAFETY BLOCK] No test command provided after '--'.");
    process.exit(2);
  }

  console.log(`[G.7.1 DISPOSABLE RUNNER] Target DB: ${check.resolvedPath}`);
  console.log(`[G.7.1 DISPOSABLE RUNNER] DATABASE_URL: ${check.databaseUrl}`);

  const beforeHashes = snapshotProtectedHashes();
  const res = spawnSync(cmd[0], cmd.slice(1), {
    cwd: REPO_ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      APP_ENV: "test",
      DATABASE_URL: check.databaseUrl,
    },
  });
  const afterHashes = snapshotProtectedHashes();

  let tampered = false;
  for (const rel of PROTECTED_DB_RELATIVE_PATHS) {
    const b = beforeHashes[rel]?.sha256;
    const a = afterHashes[rel]?.sha256;
    if (b !== a) {
      console.error(`[G.7.1 SAFETY VIOLATION] Protected DB changed: ${rel} (${b} -> ${a})`);
      tampered = true;
    }
  }

  if (tampered) process.exit(3);
  process.exit(res.status ?? 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
