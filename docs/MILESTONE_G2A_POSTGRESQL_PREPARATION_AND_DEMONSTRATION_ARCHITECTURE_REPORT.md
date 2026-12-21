# RPIHM CampusOS — Milestone G.2-A: PostgreSQL Compatibility Preparation & Institutional Demonstration Architecture Report

**Date:** 2026-12-20  
**Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Working-tree entries at preflight:** `209` (all preserved; zero commits, pushes, resets, stashes, or deployments)

---

## A. Executive Verdict

**CONDITIONAL PASS — Preparation completed with named limitations**

All PostgreSQL compatibility preparation work that can be safely executed **without a live PostgreSQL runtime** is complete and verified against SQLite (`isolated_test.db`) and TypeScript/Prisma tooling.

**Important:** This milestone is **NOT** PostgreSQL runtime validation. Live PostgreSQL migration, trigger, partial-index, and end-to-end app testing remain pending **G.2-B** once a disposable PostgreSQL instance is available.

---

## B. Repository Baseline

- Branch: `main`
- HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working tree: `209` entries at preflight (all preserved)
- Protected databases unchanged (see Section J).
- No external infrastructure provisioned, no paid services used, live Supabase untouched.

---

## C. System Health Compatibility Changes

**Files modified:**
- `src/lib/dal/settingsRepository.ts`
- `src/components/modules/settings/SettingsView.tsx`

**What changed:**
1. Added pure exported helper `detectDatabaseProvider(databaseUrl?)` returning `"sqlite" | "postgresql" | "unknown"`.
2. Extended `SystemHealthAndBackupInfo` (backward-compatible) with `provider`, optional `serverVersion`, and optional `diagnosticsNote`.
3. **SQLite branch** preserves all existing `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, `PRAGMA journal_mode`, `PRAGMA page_count`, `PRAGMA page_size`, `sqlite_master` table counts, local file SHA-256, and `.bak` discovery.
4. **PostgreSQL branch** avoids every SQLite `PRAGMA` and local file read:
   - Queries `SELECT version() AS version, pg_database_size(current_database()) AS db_size_bytes;`
   - Queries `information_schema.tables` for `public` base tables (excluding `_prisma%`).
   - Redacts `databasePath` to `postgresql://<redacted>` (never exposes credentials or URLs).
   - Honestly marks `sha256Hash` and local `.bak` snapshots as not applicable on managed PostgreSQL.
5. **UI (`SettingsView.tsx`)** renders both providers cleanly with zero layout redesign.

**Verification note:** SQLite branch runtime-tested on `prisma/isolated_test.db` (`provider: "sqlite"`, `integrityCheck: "ok"`, `foreignKeyViolations: 0`). PostgreSQL branch verified by TypeScript compilation and static review only (pending live PG runtime in G.2-B).

---

## D. PostgreSQL Migration Strategy

### Current Layout Found
- `prisma/migrations/` — 12 SQLite migrations (authoritative for current SQLite dev/test).
- `prisma/migrations_postgresql/` — 1 reference file (`20261118224500_add_institutional_notices.sql`).
- `prisma/migrations_postgres/` — 3 reference files (`20261220000000_add_academic_year_scoping.sql` added in G.1, `20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql`, `20261220193000_add_profile_photographs.sql`).
- `prisma/postgres/triggers.sql` — 14 append-only/immutability PostgreSQL trigger definitions (exact 14-to-14 parity with SQLite; `BEFORE DELETE` return bug on unlocked `GovernanceDecision` fixed in G.1).

### Recommended Consolidation Strategy (Execute in G.2-B)
1. Do **not** rewrite or delete any SQLite migration history.
2. When a disposable PostgreSQL instance is ready in G.2-B, generate a clean **single PostgreSQL baseline** using `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` (with `provider = "postgresql"` in a temporary staging schema copy).
3. Layer the **non-Prisma raw SQL** (partial unique indexes + 14 triggers) cleanly in one consolidated folder `prisma/migrations_postgres/` (migrating the single file out of `prisma/migrations_postgresql/` during G.2-B with runtime verification).
4. **Timestamp standardization:** Use `TIMESTAMP(3)` everywhere to match Prisma's default PostgreSQL `DateTime` column mapping (changing `20261220193000_add_profile_photographs.sql`'s `TIMESTAMPTZ` to `TIMESTAMP(3)` in G.2-B so cross-table comparisons never hit implicit timezone conversion mismatches). Always store UTC timestamps in app code.

---

## E. Finance Compatibility & Financial Precision Recommendation

### Retry Hardening (`src/lib/dal/feeRepository.ts`)
- Added exported `isTransientDbConcurrencyError(err)` and `withDatabaseRetry(fn, maxRetries = 6)` (keeping `withSqliteRetry` as a backward-compatible wrapper).
- Now handles:
  - SQLite: `SQLITE_BUSY`, `database is locked`
  - PostgreSQL / Prisma: `P2034`, `Transaction failed due to a write conflict`, SQLSTATE `40001` (`could not serialize access`), `40P01` (`deadlock detected`)
  - Existing `FinanceSequence` `P2002` initialization race (both `Error` instances and plain serialized error objects — caught during our own G.2-A test run!).
- Explicitly **does not** retry non-transient errors (validation, `P2003` FK, generic `P2002`, permissions).
- Idempotency, unique transaction references, and transactional audit inserts are completely unchanged.

### Financial Precision Recommendation (`Float` → Future Migration)
Four monetary fields currently use `Float`:
- `FeeStructure.totalAmount`
- `FeeHead.amount`
- `StudentFeeInvoice.totalDemand`
- `FeePaymentReceipt.amountPaid`

Application-level integer-paise arithmetic (`src/lib/utils/money.ts`) protects calculations and comparisons today, but does **not** eliminate IEEE-754 drift at the database storage layer.

| Option | SQLite Support | PostgreSQL Support | Pros | Cons |
| --- | --- | --- | --- | --- |
| **PostgreSQL `DECIMAL(12, 2)` (Prisma `Decimal`)** | Weak (stored as REAL/TEXT) | Native exact decimal | Standard accounting representation; SQL `SUM()` exact | Requires changing JS/TS code from `number` to `Decimal` / `.toNumber()` across Finance, Reports, CSV, Receipts |
| **Integer paise (`Int`/`BigInt`, 1 INR = 100 paise)** | Native exact integer | Native exact integer | Exact in **both** SQLite & PostgreSQL; zero rounding drift; matches existing `toPaise`/`fromPaise` | Requires formatting conversion at UI/CSV/receipt boundaries and careful migration of existing rupee values × 100 |

**Recommendation:** When moving to PostgreSQL production (post-G.2-B), prefer **`DECIMAL(12, 2)`** (industry-standard for INR accounting) as a dedicated, separately approved migration with full backup, rupee-exact reconciliation checks, and receipt/CSV regression tests. Do **not** alter the existing SQLite `Float` columns silently.

---

## F. Security & Multi-Instance Deployment Readiness

- **Login rate limiter (`src/lib/auth/rateLimit.ts`):** Uses an in-process `Map` (`MAX_FAILED_ATTEMPTS = 5`, 15-min window/cooldown). Suitable for local dev and single-instance hosting; **not** distributed across multiple serverless instances (e.g., Vercel). Recommend adopting shared external state (Upstash Redis or a dedicated DB throttling table) before multi-instance production launch.
- **PostgreSQL connection security (for G.2-B / production):**
  - Require SSL (`sslmode=require`).
  - Use a connection pooler for app traffic and a separate direct URL (`directUrl`) for migrations.
  - Separate DDL migration credentials from least-privilege runtime DML credentials.
  - Keep all secrets strictly outside Git and logs.

---

## G. Institutional Demonstration Dataset Architecture Plan (For Future Milestone G.3)

*Planning only — no records were seeded in G.2-A.*

### Existing Seed Script Findings
- `scripts/seed.js` (14 KB), `scripts/seed_isolated_dev.mjs` (10 KB), `scripts/seed_comprehensive_isolated.ts` (42 KB), `scripts/expand_isolated_dev_dataset.ts` (18 KB).
- **Existing provenance helper:** `src/lib/utils/dataProvenance.ts` already implements `DataOrigin = "PROTOTYPE_SYNTHETIC" | "VERIFIED_INSTITUTIONAL"`, uniqueness validation (PRN, rollNumber, email, employeeId), placeholder-name blocking, and repeated-name-cluster detection!
- **Key gap in current scripts:** Existing demo accounts and IDs use obvious `DEMO-` / `demo.rpihm.ac.in` labels and small volumes.

### Proposed G.3 Scale (Isolated DB Only)

| Entity | Proposed Volume | Notes |
| --- | --- | --- |
| Academic years | 2–3 (`2025-26`, `2026-27` current, optional `2027-28` planned) | Exactly 1 `isCurrent = true` |
| Departments & Programmes | Verified existing structure only | No invented programmes |
| Divisions & Semesters | Aligned to verified programme structure | Consistent institutional naming |
| Faculty | 20–30 | Distinct plausible Indian names, unique employee IDs |
| Students | 300–500 | Distinct plausible Indian names, unique PRNs/roll numbers |
| Attendance sessions & records | 4–6 weeks per active division | Computed strictly from real session/record rows |
| Timetable entries | Weekly grid per active division | Zero faculty/division/room collisions |
| Fee structures, invoices & receipts | 300–500 invoices + partial/full/cancelled scenarios | Fee-head sums match demand; unique sequence numbers |
| Examination records | Multiple assessment scenarios | Published vs draft strictly respecting policy gates |
| Notices | 15–25 academic/administrative notices | Mixed published, archived, acknowledgement states |

### Identity & Provenance Rules
- Use plausible, diverse Indian names (e.g., Ayaan Shaikh, Ananya Patil, Rohan Kulkarni, Sana Khan, Aditya More, Fatima Ansari) — **no** sequential placeholders, **no** repeated name clusters, **no** real addresses/phones/government IDs, **no** scraped/AI photos.
- Use reserved non-contact synthetic emails (e.g., `@demo.rpihm.ac.in` or `@example.invalid`).
- Record dataset-level designation `INSTITUTIONAL_DEMONSTRATION`, seed version, and generation timestamp in administrative metadata (reusing `dataProvenance.ts`).
- Keep the everyday UI clean and free of loud `DEMO` watermarks while preserving an unobtrusive administrative environment indicator and never falsely marking synthetic data as verified institutional records.

---

## H. Future Institutional Onboarding & Migration Strategy

To replace the demonstration dataset cleanly after HOD approval without rebuilding the ERP:
1. **Source intake:** Official Excel/CSV rosters exported from approved college systems.
2. **Pre-import validation:** Reuse and extend `src/lib/utils/dataProvenance.ts` with `VERIFIED_INSTITUTIONAL` origin to validate PRN/employee-ID uniqueness, missing values, placeholder rejection, and name diversity.
3. **Dry-run preview & rejected-row report:** Never insert directly; generate a reviewable preview + error CSV.
4. **Structural mapping:** Explicitly map programmes, divisions, semesters, and academic years (never guess NULL historical years).
5. **Financial reconciliation:** Verify opening balances, fee structures, and receipts reconcile to institutional ledgers before cutover.
6. **Provisioning & audit:** Provision real accounts with least-privilege RBAC, log every import batch with checksum/timestamp/approver, and preserve rollback snapshots.
7. **Clean cutover:** Start production on a **fresh** PostgreSQL database (never delete/overwrite synthetic rows into a mixed live table).

---

## I. Test Evidence

| Check | Exact Command | Result | Assertions | Target | Type |
| --- | --- | --- | --- | --- | --- |
| G.2-A compatibility suite | `npx tsx scripts/test_milestone_g2a_compat.ts` | `exit 0` | **18/18 passed** | `prisma/isolated_test.db` + simulated PG errors | Automated |
| Prisma schema validation | `npx prisma validate` | `exit 0` | Schema valid | `prisma/schema.prisma` | Static |
| Database safety guard | `npm run db:test-guard` | `exit 0` | **26/26 passed** | Guard spy | Automated |
| TypeScript strict check | `npx tsc --noEmit` | `exit 0` | 0 errors (after narrowing `res.data` in new test file) | Repo | Static |
| Live PostgreSQL runtime tests | — | **NOT RUN** | No PG server/Docker installed | — | Runtime |

*(Note: First run of `test_milestone_g2a_compat.ts` caught a real plain-object error-message extraction bug in `isTransientDbConcurrencyError`; fixed immediately and re-run passed **18/18**.)*

---

## J. Protected Database Integrity (Before vs After)

| File | Size (bytes) | Before SHA-256 | After SHA-256 | Status |
| --- | --- | --- | --- | --- |
| `prisma/dev.db` | `909312` | `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` | `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` | **UNCHANGED** |
| `prisma/dev.db.pre_notices_migration.bak` | `749568` | `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` | `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` | **UNCHANGED** |

---

## K. Next Milestone Recommendation

Proceed to **G.3 — Institutional Demonstration Dataset & Data Readiness** (which can run right now on isolated SQLite to make the ERP genuinely compelling for HOD demonstration) **or** run **G.2-B — Live Disposable PostgreSQL Staging Validation** once PostgreSQL/Docker or a disposable staging URL is provided.

---

## What I Should Understand as the Project Owner

1. **What was improved:** The **System Health** screen now knows whether it is talking to SQLite or PostgreSQL (instead of crashing on PostgreSQL), and **Finance** retry logic now recognizes PostgreSQL temporary busy/deadlock errors safely.
2. **Why PostgreSQL compatibility matters:** SQLite is great on one laptop, while PostgreSQL is the multi-user database server a real college needs so many teachers and students can work safely at the same time.
3. **Why we keep the demonstration dataset separate:** So the HOD can evaluate a realistic, rich ERP without ever confusing practice data with real students, real staff, or real money.
4. **How the realistic dataset will work (in G.3):** Plausible Indian names, unique IDs, real attendance sessions, collision-free timetables, and balanced fee invoices/receipts — all generated cleanly on an isolated database and tagged at the dataset level as demonstration data.
5. **What still needs live PostgreSQL testing (in G.2-B):** Actually running migrations, the 14 database safety locks (triggers), partial unique indexes, and real app screens against a real disposable PostgreSQL database.
6. **What happens after HOD approval:** We start a fresh production PostgreSQL database, validate the college's real spreadsheets with our provenance checker (catching duplicates and mistakes before import), reconcile finances, and load only verified institutional records — **without rebuilding the ERP.**
