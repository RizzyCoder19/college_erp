# RPIHM CampusOS — Milestone G.1: PostgreSQL Staging Infrastructure & Compatibility Report

**Date:** 2026-12-20  
**Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Working-tree entries at preflight:** `208` (all preserved; no commits/pushes/resets/stashes)

---

## A. Executive Verdict

**BLOCKED — Runtime validation could not be completed**

PostgreSQL runtime tooling (`psql`, `postgres`, `pg_isready`, `initdb`, `docker`, `podman`) and any authorized disposable PostgreSQL staging database are **not installed or configured** in this local Windows environment. Per Milestone G.1 safety rules, no paid infrastructure was provisioned, no external database was created, no credentials were invented, and the live Supabase database was **not** touched.

Static compatibility auditing, migration inventory, trigger-script auditing, and two safe, narrowly scoped static PostgreSQL artifact fixes were completed and verified locally. **Do not treat CampusOS as PostgreSQL runtime-validated or production-ready until Stage 3 & Stage 4 execute against a real disposable PostgreSQL instance.**

---

## B. Environment Details

| Item | Evidence |
| --- | --- |
| Operating System | Windows (`win32` x64), Node.js `v24.19.0` |
| Prisma / `@prisma/client` | `5.22.0` |
| `datasource db` provider | `sqlite` (`url = env("DATABASE_URL")`) |
| `psql` / `pg_isready` / `postgres` / `initdb` | **NOT_FOUND** |
| `docker` / `podman` | **NOT_FOUND** |
| Local Windows PostgreSQL services | **None** |
| `C:\Program Files\PostgreSQL` | **Does not exist** |
| `.env` key names (values redacted) | `DATABASE_URL`, `DATA_SOURCE`, `STORAGE_PROVIDER`, `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_SERVICE_ROLE_KEY` |
| PostgreSQL-related npm packages | `@prisma/client`, `@supabase/supabase-js`, `prisma` (no `pg` driver) |
| External infrastructure / costs incurred | **None** |

---

## C. Migration Results & Inventory

### 12 SQLite Migrations in `prisma/migrations/` (chronological)

| # | Migration | DDL ops count | SQLite-specific / PostgreSQL concern | PG Reference SQL | Runtime Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `20261031000000_init` | 26 | SQLite DDL (`DATETIME`, integer booleans) | None (baseline must be generated for PG) | NOT RUN (BLOCKED) |
| 2 | `20261102133000_add_student_document` | 2 | SQLite DDL | None | NOT RUN (BLOCKED) |
| 3 | `20261118224500_add_institutional_notices` | 4 | Partial unique index `idx_institutional_notice_latest` | `prisma/migrations_postgresql/20261118224500_add_institutional_notices.sql` (`TIMESTAMP(3)`) | NOT RUN (BLOCKED) |
| 4 | `20261122153000_add_institutional_deletion_requests` | 1 | SQLite DDL | None | NOT RUN (BLOCKED) |
| 5 | `20261123100000_add_academic_events` | 1 | SQLite DDL | None | NOT RUN (BLOCKED) |
| 6 | `20261125000000_add_assessment_division_submissions` | 5 | SQLite DDL; audit triggers applied separately | Covered by `prisma/postgres/triggers.sql` (triggers 1–4) | NOT RUN (BLOCKED) |
| 7 | `20261218000000_reconcile_policies_and_governance` | 9 | SQLite DDL; 9 governance/policy models; triggers 5–10 | Covered by `prisma/postgres/triggers.sql` (triggers 5–10) | NOT RUN (BLOCKED) |
| 8 | `20261218010000_add_academic_lifecycle_and_master_audit` | 13 | SQLite DDL; triggers 11–12 | Covered by `prisma/postgres/triggers.sql` (triggers 11–12) | NOT RUN (BLOCKED) |
| 9 | `20261218020000_add_finance_sequence_and_audit` | 2 | SQLite DDL; triggers 13–14 | Covered by `prisma/postgres/triggers.sql` (triggers 13–14) | NOT RUN (BLOCKED) |
| 10 | `20261220000000_add_academic_year_scoping` | 3 | Uses `WHERE "isCurrent" = 1` (invalid in PG boolean) | **Added in G.1:** `prisma/migrations_postgres/20261220000000_add_academic_year_scoping.sql` (`WHERE "isCurrent" = TRUE`) | NOT RUN (BLOCKED) |
| 11 | `20261220180000_fix_teaching_assignment_multiyear_uniqueness` | 0 (index/constraint) | 3 partial unique indexes (Cases B/C/D) | `prisma/migrations_postgres/20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql` | NOT RUN (BLOCKED) |
| 12 | `20261220193000_add_profile_photographs` | 3 | Uses `TIMESTAMPTZ` in PG ref (inconsistent with `TIMESTAMP(3)`) | `prisma/migrations_postgres/20261220193000_add_profile_photographs.sql` | NOT RUN (BLOCKED) |

**Trigger parity:** Exact **14-to-14** trigger parity between `scripts/apply_isolated_triggers.mjs` (SQLite) and `prisma/postgres/triggers.sql` (PostgreSQL). All 14 PG triggers are static SQL only and have **not** yet been runtime-verified on PostgreSQL.

---

## D. Compatibility Matrix

| Area | SQLite Status | PostgreSQL Status | Evidence | Remaining Issue |
| --- | --- | --- | --- | --- |
| Prisma Schema (`prisma/schema.prisma`) | Verified | Static only | Zero `@db.*`, zero `Unsupported(...)`, zero `dbgenerated` | `provider = "sqlite"` must switch for PG build/deploy |
| Migrations (12 files) | Verified | **BLOCKED** | Static scan of all 12 migrations | Split dirs (`migrations_postgres/` vs `migrations_postgresql/`); no PG baseline; no PG runtime |
| Append-only triggers (14) | Verified | Static (bug fixed in G.1) | `prisma/postgres/triggers.sql` | Fixed `BEFORE DELETE` returning `NEW` on unlocked decisions; runtime test pending |
| Partial unique indexes | Verified | Static only | AY `WHERE "isCurrent" = TRUE` + TA Cases B/C/D | Runtime test pending on PostgreSQL |
| Finance (`Float` money + `withSqliteRetry`) | Verified | **Needs hardening** | 4 `Float` monetary fields; `feeRepository.ts` catches `SQLITE_BUSY` only | Add PG retry codes (`P2034`/`40001`/`40P01`); plan future `Decimal`/paise migration |
| AcademicYear scoping | Verified | Static ref added | `20261220000000_add_academic_year_scoping.sql` | Runtime test pending |
| TeachingAssignment uniqueness | Verified | Static ref exists | `20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql` | Runtime test pending |
| Settings health telemetry | Verified | **Incompatible** | `src/lib/dal/settingsRepository.ts` runs `PRAGMA` + `sqlite_master` + reads `prisma/dev.db` | Refactor with DB-provider branch before PG deployment |
| Authentication & Rate Limit | Verified | In-process only | In-memory limiter | Not distributed across multi-instance Vercel deploys |
| Reports & Portals | Verified | Untested on PG | No PG runtime available | Needs runtime verification in G.2 |
| Profile Photos (schema + storage) | Verified (live Supabase tested in F.2.7) | Static ref exists | `TIMESTAMPTZ` vs `TIMESTAMP(3)` mismatch | Standardize timestamp type; runtime test on PG |

---

## E. Defects Found & Corrections Made

### Fixed Safely in G.1 (Static PostgreSQL Artifacts Only)

1. **`prisma/postgres/triggers.sql` — `campusos_prevent_locked_decision_mutation()` silent DELETE bug**
   - **Original behavior:** Returned `NEW` even on `BEFORE DELETE` when `OLD."isLocked" = FALSE`. In PostgreSQL, `NEW` is `NULL` inside a `BEFORE DELETE` trigger, which silently cancels legitimate deletes of unlocked decisions.
   - **Fix:** Added `IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;` before `RETURN NEW;`.
   - **Impact on SQLite:** None.
   - **Runtime test:** Pending disposable PostgreSQL instance (G.2).

2. **Missing PostgreSQL reference SQL for `20261220000000_add_academic_year_scoping`**
   - **Original behavior:** SQLite migration used `WHERE "isCurrent" = 1`, which fails in PostgreSQL (`boolean = integer`).
   - **Fix:** Created `prisma/migrations_postgres/20261220000000_add_academic_year_scoping.sql` using `WHERE "isCurrent" = TRUE`.
   - **Impact on SQLite:** None.
   - **Runtime test:** Pending disposable PostgreSQL instance (G.2).

### Catalogued Defects Deferred (Not Safely Testable Without PostgreSQL Runtime)

3. **Split PostgreSQL reference directories:** `prisma/migrations_postgresql/` (1 file) vs `prisma/migrations_postgres/` (3 files). Recommend consolidating into one directory when generating the formal PG migration chain in G.2.
4. **Timestamp type inconsistency:** `20261118224500_add_institutional_notices.sql` uses `TIMESTAMP(3)` (Prisma default), whereas `20261220193000_add_profile_photographs.sql` uses `TIMESTAMPTZ`. Standardize in G.2 before cutover.
5. **SQLite-only health telemetry in `src/lib/dal/settingsRepository.ts`:** Executes `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, `PRAGMA journal_mode`, `PRAGMA page_count`, `PRAGMA page_size`, queries `sqlite_master`, and hashes `prisma/dev.db` on disk. Will fail at runtime on PostgreSQL.
6. **Monetary `Float` columns (4 fields):** `FeeStructure.totalAmount`, `FeeHead.amount`, `StudentFeeInvoice.totalDemand`, `FeePaymentReceipt.amountPaid`. (Plus 17 non-monetary `Float` fields for credits/marks/percentages/attendance.) Application-level paise arithmetic in `src/lib/utils/money.ts` reduces drift, but database storage remains `Float`. Plan a dedicated `Decimal(12,2)` or integer-paise migration separately.
7. **Retry helper scope in `src/lib/dal/feeRepository.ts`:** `withSqliteRetry` catches `SQLITE_BUSY` only; PostgreSQL needs `P2034` / `40001` / `40P01`.
8. **Distributed rate limiting:** Current login rate limiter is in-memory and does not coordinate across multiple serverless instances (e.g., Vercel).
9. **Leftover empty/stale `.db-journal` files in `prisma/`:** Observed 5 orphan journal files (`disposable_*_db-journal`) from earlier test runs. Left untouched per preservation rules.

---

## F. Test Evidence

| Check | Exact Command | Result | Assertions | Target | Type |
| --- | --- | --- | --- | --- | --- |
| Prisma schema validation | `npx prisma validate` | `exit 0` | Schema valid | `prisma/schema.prisma` | Static |
| Database safety guard | `npm run db:test-guard` | `exit 0` | **26/26 passed** | Mocked/guard spy | Automated |
| TypeScript strict check | `npx tsc --noEmit` | `exit 0` | 0 errors | Repo | Static |
| Protected DB hashing | `Get-FileHash -Algorithm SHA256` | `exit 0` | Exact match | `dev.db` & backup | Read-only |
| PostgreSQL migration & trigger tests | — | **BLOCKED** | Not run (no PG tooling/instance) | — | Runtime |

---

## G. Protected Database Integrity (Before vs After)

| File | Size (bytes) | Before SHA-256 | After SHA-256 | Status |
| --- | --- | --- | --- | --- |
| `prisma/dev.db` | `909312` | `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` | `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` | **UNCHANGED** |
| `prisma/dev.db.pre_notices_migration.bak` | `749568` | `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` | `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` | **UNCHANGED** |

---

## H. Security Findings

- No credentials, API keys, tokens, or connection strings were printed or committed.
- `.env` keeps secrets outside Git.
- For future PostgreSQL staging/production:
  - Enforce SSL (`sslmode=require`) on external PostgreSQL connections.
  - Use a connection pooler (e.g., Supabase Pooler / PgBouncer) for app traffic and a **direct** connection URL for migrations (`directUrl` in Prisma).
  - Separate migration credentials (DDL privileges) from runtime app credentials (least-privilege DML).
  - Replace in-process login rate limiting with a shared store (e.g., Redis/Upstash) before multi-instance Vercel production deployment.

---

## I. Remaining Blockers

- **Infrastructure blockers:** No local PostgreSQL (`psql`/server), no Docker/Podman, and no authorized disposable PostgreSQL staging URL configured.
- **Technical blockers:** `settingsRepository.ts` SQLite-only `PRAGMA`/`sqlite_master` queries; split PG reference migration folders; `TIMESTAMP(3)` vs `TIMESTAMPTZ` mismatch; `Float` monetary fields; `withSqliteRetry` PG retry codes; non-distributed rate limiter.
- **Institutional policy blockers:** Unratified examination/governance policies and photograph consent/retention policy remain outside G.1.
- **Data-readiness blockers:** Synthetic demonstration records must not be mixed with real institutional records during cutover.
- **Production deployment blockers:** Full PostgreSQL runtime validation, distributed rate limiting, and explicit approval are required before any cutover.

---

## J. Recommended Next Milestone

**G.2 — Live Disposable PostgreSQL Staging Validation** once **either**:
1. Local PostgreSQL 16+ (or Docker Desktop) is installed on this machine, **or**
2. A **separate, free-tier disposable** PostgreSQL staging database URL (never the live Supabase production DB with real data) is provided in a dedicated untracked env file (e.g., `.env.pg_staging`).

G.2 should: generate/consolidate a clean PostgreSQL migration chain, run fresh + repeatability migration tests, runtime-test all 14 triggers (including unlocked `GovernanceDecision` DELETE!), test partial unique indexes, refactor `settingsRepository.ts` for PostgreSQL compatibility, and run representative app workflows against PostgreSQL.

---

## What the Project Owner Should Understand

1. **What PostgreSQL is and why CampusOS needs it:** Right now, CampusOS stores its practice data in a single local file called SQLite. That is great for building and testing on one laptop, but a real college ERP with many teachers, students, and web servers needs a proper multi-user database server like **PostgreSQL** so people can safely read and save data at the same time without locking or losing records.
2. **What was actually tested:** We inspected every database blueprint (schema), all 12 migration files, all 14 safety rules (triggers), and all database code in the app. We caught **two real PostgreSQL bugs** and fixed both safely.
3. **What was NOT tested:** Because this computer does not have PostgreSQL or Docker installed yet (and we never spend money or touch live production databases without your permission), **we did not actually start PostgreSQL or run the app on it.** That is why this milestone is honestly marked **BLOCKED** rather than pretending it passed.
4. **What a successful migration proves (later in G.2):** It proves PostgreSQL can build every table, column, and rule cleanly from scratch without errors.
5. **What a successful trigger test proves (later in G.2):** Triggers are automatic safety locks inside the database that stop anyone from quietly editing or deleting audit history. Testing them live on PostgreSQL will prove those locks actually block bad changes while still letting normal records be added.
6. **Can the ERP run on PostgreSQL today?** Not yet — one screen (`Settings → System Health`) still runs SQLite-only diagnostic commands, and the PostgreSQL migration chain needs to be tested live first.
7. **Is it safe to migrate right now?** No. Keep using the isolated SQLite databases until G.2 completes on a disposable PostgreSQL database.
8. **Why your operational SQLite database was preserved:** Both `prisma/dev.db` and its backup remain byte-for-byte identical, so nothing in your existing work was risked.
9. **What you need to approve before moving to G.2:** Either allow installing PostgreSQL / Docker locally, or supply a separate **disposable** PostgreSQL staging database URL so we can run the real runtime tests safely.
