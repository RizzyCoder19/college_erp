#!/usr/bin/env node

/**
 * ============================================================================
 * CAMPUSOS — DATABASE TARGET SAFETY GUARD & EXECUTION GATEKEEPER (HARDENED)
 * ============================================================================
 *
 * Strict Canonical Path Authorization Policy:
 * 1. Requires explicit targeting of approved isolated databases.
 * 2. Filename prefixes (e.g. 'isolated_') ALONE do NOT grant permission.
 * 3. Enforces an explicit canonical path allowlist strictly within prisma/.
 * 4. Resolves symlinks, Windows drive-letter cases, and relative traversal.
 * 5. Rejects unsupported URL schemes, path traversal, backups, and dev.db.
 * 6. Guarantees single-pass target resolution: the authorized path is the
 *    exact path passed to the Prisma child process in DATABASE_URL.
 * 7. Fails closed with non-zero exit code on any ambiguity.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, "..");
export const PRISMA_DIR = path.resolve(REPO_ROOT, "prisma");

/**
 * Normalizes any filesystem path to a canonical, cross-platform POSIX representation
 * with uppercase drive letters on Windows (e.g., G:/rpihm-campusos/prisma/...).
 */
export function normalizePosix(filePath) {
  let normalized = path.resolve(filePath).replace(/\\/g, "/");
  if (process.platform === "win32" && /^[a-zA-Z]:/.test(normalized)) {
    normalized = normalized[0].toUpperCase() + normalized.slice(1);
  }
  return normalized;
}

/**
 * Canonical realpath of the prisma directory.
 */
export const CANONICAL_PRISMA_DIR = (() => {
  try {
    if (fs.existsSync(PRISMA_DIR)) {
      return normalizePosix(fs.realpathSync(PRISMA_DIR));
    }
  } catch {
    // Fall back to normalized path
  }
  return normalizePosix(PRISMA_DIR);
})();

/**
 * EXPLICIT CANONICAL ALLOWLIST
 * Only these exact, verified isolated database files are authorized for writes/migrations.
 * A filename prefix alone is NEVER sufficient.
 */
export const APPROVED_ISOLATED_TARGETS = new Set([
  normalizePosix(path.join(CANONICAL_PRISMA_DIR, "isolated_dev.db")),
  normalizePosix(path.join(CANONICAL_PRISMA_DIR, "isolated_test.db")),
]);

/**
 * EXPLICIT CANONICAL PROTECTED BLACKLIST
 * These operational and historical baseline files must NEVER be targeted.
 */
export const PROTECTED_TARGETS = new Set([
  normalizePosix(path.join(CANONICAL_PRISMA_DIR, "dev.db")),
  normalizePosix(path.join(CANONICAL_PRISMA_DIR, "dev.db.pre_notices_migration.bak")),
]);

/**
 * Resolves and canonicalizes a raw database URL or filesystem path.
 * Follows Prisma SQLite datasource resolution rules:
 * - Relative SQLite paths resolve against prisma/ schema directory.
 * - Resolves symlinks via realpath where target exists.
 * - Strictly rejects non-file URL schemes (postgres, mysql, http, etc.).
 * - Normalizes Windows slashes and drive letters.
 */
export function canonicalizeDatabasePath(rawInput) {
  if (rawInput === undefined || rawInput === null || typeof rawInput !== "string") {
    throw new Error("Target database path is missing or invalid (null/undefined).");
  }

  const trimmed = rawInput.trim();
  if (trimmed.length === 0) {
    throw new Error("Target database path is empty.");
  }

  // Reject unsupported URL schemes
  if (trimmed.includes("://")) {
    if (!trimmed.toLowerCase().startsWith("file://")) {
      const scheme = trimmed.split("://")[0];
      throw new Error(`Unsupported database URL scheme: '${scheme}:'. CampusOS only permits SQLite 'file:' databases.`);
    }
  } else if (/^[a-zA-Z0-9+.-]+:/.test(trimmed) && !trimmed.toLowerCase().startsWith("file:") && !/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    const scheme = trimmed.split(":")[0];
    throw new Error(`Unsupported database URI scheme: '${scheme}:'. CampusOS only permits SQLite 'file:' databases.`);
  }

  let clean = trimmed;
  if (clean.toLowerCase().startsWith("file:")) {
    clean = clean.slice(5);
  }

  // Strip SQLite query parameters (e.g., ?mode=ro, ?connection_limit=1)
  const queryIndex = clean.indexOf("?");
  if (queryIndex !== -1) {
    clean = clean.slice(0, queryIndex);
  }

  // Handle file:// or file:/// prefixes
  if (clean.startsWith("///")) {
    clean = clean.slice(3);
  } else if (clean.startsWith("//")) {
    clean = clean.slice(2);
  }

  // On Windows, strip leading slash before drive letter (e.g. /G:/ -> G:/)
  if (process.platform === "win32" && /^\/[a-zA-Z]:/.test(clean)) {
    clean = clean.slice(1);
  }

  // Resolve relative path against PRISMA_DIR (mimicking Prisma SQLite resolution)
  let resolved;
  if (path.isAbsolute(clean)) {
    resolved = path.resolve(clean);
  } else {
    resolved = path.resolve(CANONICAL_PRISMA_DIR, clean);
  }

  // Normalize path segments (. and ..)
  resolved = path.normalize(resolved);

  // Symlink resolution: if file exists, resolve realpath to prevent symlink bypass
  try {
    if (fs.existsSync(resolved)) {
      resolved = fs.realpathSync(resolved);
    } else {
      const parentDir = path.dirname(resolved);
      if (fs.existsSync(parentDir)) {
        const realParent = fs.realpathSync(parentDir);
        resolved = path.join(realParent, path.basename(resolved));
      }
    }
  } catch {
    // If realpath resolution fails, retain normalized path
  }

  return normalizePosix(resolved);
}

/**
 * Strict Security Evaluation against Canonical Allowlist and Protected Blacklist.
 * Returns { authorized: boolean, reason: string, canonicalPath: string }
 */
export function evaluateAuthorization(rawInput) {
  let canonicalPath;
  try {
    canonicalPath = canonicalizeDatabasePath(rawInput);
  } catch (err) {
    return {
      authorized: false,
      reason: err instanceof Error ? err.message : String(err),
      canonicalPath: "",
      errorCode: "INVALID_TARGET",
    };
  }

  const baseName = path.basename(canonicalPath).toLowerCase();
  const parentDir = normalizePosix(path.dirname(canonicalPath));

  // 1. Explicit Protected Blacklist Check
  if (PROTECTED_TARGETS.has(canonicalPath)) {
    return {
      authorized: false,
      reason: `Target matches protected operational/historical database: '${canonicalPath}'.`,
      canonicalPath,
      errorCode: "PROTECTED_BASELINE",
    };
  }

  // 2. Backup and Operational Pattern Check
  if (baseName.endsWith(".bak") || baseName.includes(".bak.") || baseName === "dev.db" || baseName.startsWith("dev.db")) {
    return {
      authorized: false,
      reason: `Target '${baseName}' is classified as a protected operational or backup database.`,
      canonicalPath,
      errorCode: "PROTECTED_PATTERN",
    };
  }

  // 3. Directory Confinement: Target MUST reside directly within the authorized prisma directory
  if (parentDir !== CANONICAL_PRISMA_DIR) {
    return {
      authorized: false,
      reason: `Target path '${canonicalPath}' escapes the authorized prisma directory '${CANONICAL_PRISMA_DIR}'.`,
      canonicalPath,
      errorCode: "DIRECTORY_ESCAPE",
    };
  }

  // 4. Explicit Canonical Allowlist Check
  if (!APPROVED_ISOLATED_TARGETS.has(canonicalPath)) {
    return {
      authorized: false,
      reason: `Target '${canonicalPath}' is not in the approved isolated database allowlist. Only explicitly approved isolated databases are permitted.`,
      canonicalPath,
      errorCode: "NOT_IN_ALLOWLIST",
    };
  }

  return {
    authorized: true,
    reason: `Target is an authorized isolated database on the explicit allowlist.`,
    canonicalPath,
    errorCode: null,
  };
}

/**
 * Formats a verified SQLite file URL for Prisma child processes.
 */
export function formatDatabaseUrl(canonicalPath) {
  return `file:${canonicalPath}`;
}

/**
 * Executes a write-capable command with strict target authorization.
 * Single-pass resolution: the authorized path is the exact path passed to the child process.
 */
export function executeGuardedCommand({
  commandName,
  targetInput = "isolated_dev.db",
  cliArgs = [],
  dryRun = false,
  spawnFn = spawnSync,
}) {
  const evaluation = evaluateAuthorization(targetInput);

  if (!evaluation.authorized) {
    console.error("=================================================================");
    console.error("CAMPUSOS DATABASE SAFETY GUARD — EXECUTION BLOCKED");
    console.error("=================================================================");
    console.error(`Attempted Command : ${commandName}`);
    console.error(`Input Target      : ${targetInput || "[NONE]"}`);
    console.error(`Resolved Target   : ${evaluation.canonicalPath || "[CANNOT RESOLVE]"}`);
    console.error(`Policy Decision   : REJECTED (FAIL-CLOSED)`);
    console.error(`Violation Reason  : ${evaluation.reason}`);
    console.error("=================================================================");
    return {
      success: false,
      status: 1,
      evaluation,
      spawned: false,
    };
  }

  const explicitDatabaseUrl = formatDatabaseUrl(evaluation.canonicalPath);

  if (dryRun) {
    console.log("=================================================================");
    console.log("CAMPUSOS DATABASE SAFETY GUARD — DRY RUN (VERIFIED)");
    console.log("=================================================================");
    console.log(`Command         : ${commandName}`);
    console.log(`Approved Target : ${evaluation.canonicalPath}`);
    console.log(`Injected URL    : ${explicitDatabaseUrl}`);
    console.log("Status          : AUTHORIZED (Child process not spawned in dry-run)");
    console.log("=================================================================");
    return {
      success: true,
      status: 0,
      evaluation,
      spawned: false,
      explicitDatabaseUrl,
    };
  }

  console.log("=================================================================");
  console.log("CAMPUSOS DATABASE SAFETY GUARD — PERMITTED EXECUTION");
  console.log("=================================================================");
  console.log(`Command         : ${commandName}`);
  console.log(`Approved Target : ${evaluation.canonicalPath}`);
  console.log(`Injected URL    : ${explicitDatabaseUrl}`);
  console.log("=================================================================\n");

  const childEnv = {
    ...process.env,
    DATABASE_URL: explicitDatabaseUrl,
  };

  const isNpx = commandName === "migrate-deploy" || commandName === "db-push" || commandName === "reset";
  let executable;
  let finalArgs;

  if (isNpx) {
    executable = process.platform === "win32" ? "npx.cmd" : "npx";
    if (commandName === "migrate-deploy") {
      finalArgs = ["prisma", "migrate", "deploy"];
    } else if (commandName === "db-push") {
      finalArgs = ["prisma", "db", "push"];
    } else if (commandName === "reset") {
      finalArgs = ["prisma", "migrate", "reset", "--force"];
    }
  } else if (commandName === "seed") {
    executable = process.execPath;
    finalArgs = [cliArgs[0] || "scripts/seed_isolated_dev.mjs"];
  } else if (commandName === "exec") {
    executable = cliArgs[0];
    finalArgs = cliArgs.slice(1);
  }

  const result = spawnFn(executable, finalArgs, {
    cwd: REPO_ROOT,
    env: childEnv,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  return {
    success: (result.status ?? 1) === 0,
    status: result.status ?? 1,
    evaluation,
    spawned: true,
  };
}

// ============================================================================
// CLI COMMAND ROUTING (When invoked directly)
// ============================================================================

const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMainModule) {
  const args = process.argv.slice(2);
  const command = args[0] || "verify";

  if (command === "verify") {
    const specifiedTarget = args[1];
    const rawTarget = specifiedTarget || process.env.DATABASE_URL || "file:./dev.db";
    const evaluation = evaluateAuthorization(rawTarget);
    const exists = evaluation.canonicalPath ? fs.existsSync(evaluation.canonicalPath) : false;
    const stats = exists ? fs.statSync(evaluation.canonicalPath) : null;

    console.log("=================================================================");
    console.log("CAMPUSOS DATABASE TARGET SAFETY VERIFICATION");
    console.log("=================================================================");
    console.log(`Input Target       : ${process.env.DATABASE_URL ? "[DATABASE_URL environment variable]" : "[Default fallback: file:./dev.db]"}`);
    console.log(`Resolved Target    : ${evaluation.canonicalPath || "Unresolvable"}`);
    console.log(`File Exists        : ${exists ? `Yes (${stats.size.toLocaleString()} bytes)` : "No"}`);
    console.log(`Safety Decision    : ${evaluation.authorized ? "AUTHORIZED ISOLATED TARGET ✓" : "PROTECTED (WRITES PROHIBITED) ✗"}`);
    console.log(`Policy Assessment  : ${evaluation.reason}`);
    console.log(`Write Permission   : ${evaluation.authorized ? "PERMITTED" : "FORBIDDEN"}`);
    console.log("=================================================================");

    process.exit(evaluation.authorized ? 0 : 1);
  }

  if (command === "check-url") {
    const inputUrl = args[1];
    if (!inputUrl) {
      console.error("Usage: node scripts/db_safety_guard.mjs check-url <url_or_path>");
      process.exit(2);
    }
    const evaluation = evaluateAuthorization(inputUrl);

    console.log(`Input String       : ${inputUrl}`);
    console.log(`Resolved Canonical : ${evaluation.canonicalPath || "[ERROR]"}`);
    console.log(`Authorized         : ${evaluation.authorized}`);
    console.log(`Reason             : ${evaluation.reason}`);

    process.exit(evaluation.authorized ? 0 : 1);
  }

  if (command === "migrate-deploy" || command === "db-push" || command === "reset" || command === "seed" || command === "exec") {
    const specifiedTarget = args[1] && !args[1].startsWith("-") ? args[1] : "isolated_dev.db";
    const dryRun = args.includes("--dry-run");
    const cliArgs = args.slice(2);

    const outcome = executeGuardedCommand({
      commandName: command,
      targetInput: specifiedTarget,
      cliArgs,
      dryRun,
    });

    process.exit(outcome.status);
  }

  console.error(`Unknown command: '${command}'`);
  console.error("Usage:");
  console.error("  node scripts/db_safety_guard.mjs verify");
  console.error("  node scripts/db_safety_guard.mjs check-url <url_or_path>");
  console.error("  node scripts/db_safety_guard.mjs migrate-deploy [isolated_db] [--dry-run]");
  console.error("  node scripts/db_safety_guard.mjs db-push [isolated_db] [--dry-run]");
  console.error("  node scripts/db_safety_guard.mjs seed [script_path] [isolated_db]");
  console.error("  node scripts/db_safety_guard.mjs reset [isolated_db] [--dry-run]");
  process.exit(2);
}
