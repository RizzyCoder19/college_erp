# CAMPUSOS — ISOLATED DATABASE EXECUTION & CANONICAL SAFETY PROCEDURE

**Document Version:** 2.0.0 (Hardened Canonical Policy)  
**Effective Date:** 22 November 2026  
**Governance Policy:** Mandatory Pre-Execution Safety Guard & Canonical Path Allowlist  
**Workspace:** `G:\rpihm-campusos`  

---

## 1. Objective & Architecture

CampusOS employs SQLite as its relational datastore. To safeguard the operational development database (`prisma/dev.db`) and the immutable reference backup (`prisma/dev.db.pre_notices_migration.bak`) against accidental mutation, data corruption, or schema divergence, all database migrations, schema pushes, seed operations, and write-capable tests **must be executed through the CampusOS Database Safety Guard (`scripts/db_safety_guard.mjs`)**.

### The Precedence & Defaulting Hazard
1. **Next.js vs. Prisma CLI Precedence Mismatch:**
   - Next.js automatically loads `.env.local` over `.env`.
   - **Prisma CLI (`npx prisma`) only loads `.env` by default** and completely ignores `.env.local`.
   - A developer or automated agent assuming `.env.local` protects the system will find that running `npx prisma migrate deploy` directly in the shell silently falls back to `.env` (`DATABASE_URL="file:./dev.db"`), immediately writing migrations to the operational database.
2. **Filename Prefix Vulnerability (Remediated):**
   - Earlier implementations permitted any filename beginning with `isolated_` or `test_`.
   - Under Version 2.0.0, **filename prefixes alone NEVER authorize a database mutation**.
   - Every target must match an explicit, pre-approved canonical path allowlist within the `prisma/` directory.

---

## 2. Protected Database Registry

The following database files are **strictly protected** and write-locked against migrations, schema pushes, resets, and seed scripts:

| Target File | Canonical Path | Policy | Safety Guard Enforcement |
| :--- | :--- | :--- | :--- |
| `prisma/dev.db` | `G:/rpihm-campusos/prisma/dev.db` | Operational development database. Live institutional records. | **STRICTLY WRITE-LOCKED (BLOCKED)** |
| `prisma/dev.db.pre_notices_migration.bak` | `G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak` | Historical pre-notices reference backup. | **IMMUTABLE (BLOCKED)** |
| `dev.db*` or `*.bak` | Any pattern match | Backups and operational clones. | **STRICTLY BLOCKED** |

---

## 3. Approved Isolated Database Allowlist

Only the following explicit canonical paths are authorized for development migrations, schema prototyping, resets, and automated tests:

| Canonical Path | Purpose | Allowlist Key |
| :--- | :--- | :---: |
| `G:/rpihm-campusos/prisma/isolated_dev.db` | Local development migrations, manual testing, feature prototyping. | `APPROVED` |
| `G:/rpihm-campusos/prisma/isolated_test.db` | Automated regression test harness (`run_isolated_regression_suite.mjs`). | `APPROVED` |

> [!CAUTION] Strict Allowlist Policy
> Any path not matching one of the two explicit canonical paths above is **automatically rejected with exit code 1**.
> Creating ad-hoc files (e.g. `isolated_custom.db`, `test_temp.db`, or paths outside `prisma/`) will be rejected by the safety guard.

---

## 4. Single-Pass Resolution & Fail-Closed Guard

The safety guard (`scripts/db_safety_guard.mjs`) enforces:
1. **Single-Pass Canonical Target Resolution:**
   - The target path is canonicalized once (resolving symlinks via `fs.realpathSync`, normalizing Windows drive letter cases, resolving `.` and `..` segments, and stripping query parameters).
2. **Directory Confinement:**
   - The resolved target must reside directly in `G:/rpihm-campusos/prisma/`. Any directory traversal (e.g. `../../`) or external directory path is rejected with `DIRECTORY_ESCAPE`.
3. **Child Process Injection:**
   - The authorized target is injected into the child process environment as an explicit absolute URL:  
     `DATABASE_URL="file:G:/rpihm-campusos/prisma/isolated_dev.db"`
   - This ensures Prisma CLI cannot read or fall back to `.env`.
4. **Execution Interception:**
   - If authorization fails, the child process (`npx prisma`, `node seed`, etc.) is **NEVER spawned**. The guard halts immediately with exit code 1.

---

## 5. Supported Standard Operating Procedures

### 5.1 Safe Target Verification (Read-Only)
Inspect what database path is currently resolved by the environment without performing any database operations or writes:

```bash
npm run db:verify
```
*Output when `.env` is active (Protected):*
```
=================================================================
CAMPUSOS DATABASE TARGET SAFETY VERIFICATION
=================================================================
Input Target       : [Default fallback: file:./dev.db]
Resolved Target    : G:/rpihm-campusos/prisma/dev.db
File Exists        : Yes (876,544 bytes)
Safety Decision    : PROTECTED (WRITES PROHIBITED) ✗
Policy Assessment  : Target matches protected database baseline: 'dev.db'.
Write Permission   : FORBIDDEN
=================================================================
```

### 5.2 Applying Migrations Safely
To run `prisma migrate deploy` against the authorized isolated database:

```bash
npm run db:migrate:isolated
# Equivalent to:
node scripts/db_safety_guard.mjs migrate-deploy isolated_dev.db
```

### 5.3 Prototyping Schema Changes (`db push`)
To push experimental schema changes safely to the isolated database:

```bash
npm run db:push:isolated
# Equivalent to:
node scripts/db_safety_guard.mjs db-push isolated_dev.db
```

### 5.4 Seeding the Isolated Database
To seed test fixtures and credentials into the isolated database:

```bash
npm run db:seed:isolated
# Equivalent to:
node scripts/db_safety_guard.mjs seed scripts/seed_isolated_dev.mjs isolated_dev.db
```

### 5.5 Resetting the Isolated Database
To reset and re-apply migrations on the isolated database:

```bash
npm run db:reset:isolated
# Equivalent to:
node scripts/db_safety_guard.mjs reset isolated_dev.db
```

### 5.6 Running the Harmless Security Test Suite
To verify that all safety guard protections, symlink defenses, and child-process execution interception mechanisms remain operational:

```bash
npm run db:test-guard
# Equivalent to:
node scripts/test_db_safety_guard.mjs
```

---

## 6. Prohibited Commands & Direct CLI Bypass Warning

> [!WARNING] Direct Prisma CLI Bypass Warning
> A project-level npm wrapper (such as `npm run db:migrate:isolated` or `scripts/db_safety_guard.mjs`) **cannot intercept a developer or external script typing raw `npx prisma` in their terminal shell**.
> If someone executes:
> ```bash
> # ❌ PROHIBITED: NEVER RUN DIRECT PRISMA CLI COMMANDS
> npx prisma migrate deploy
> npx prisma db push
> npx prisma migrate reset
> ```
> Prisma CLI will bypass `package.json` scripts, load `.env` directly, and mutate `prisma/dev.db`.

### Strict Operational Rule
Developers and automated agents **MUST NEVER** execute raw `npx prisma migrate ...` or `npx prisma db push` without passing through `node scripts/db_safety_guard.mjs` or `npm run db:migrate:isolated`.

---

## 7. Automated Regression Suite Execution

All regression suites must be executed exclusively through the regression runner:

```bash
node scripts/run_isolated_regression_suite.mjs all
```
The regression runner automatically binds `DATABASE_URL` to `file:G:/rpihm-campusos/prisma/isolated_test.db` and enforces strict preflight assertions preventing execution against `prisma/dev.db`.
