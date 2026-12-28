# RPIHM CampusOS — PostgreSQL Staging & Deployment Readiness Report

**Repository:** `G:\rpihm-campusos`  
**Date:** `2026-12-27`

---

## A. Initial Baseline (`PASS`)
- **Git Branch & HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (`270` working-tree entries preserved).
- **Canonical DB:** `G:\rpihm-campusos\prisma\dev.db` (`1,662,976` bytes, `journal_mode=delete`, `PRAGMA integrity_check=ok`, `PRAGMA foreign_key_check=0`).
- **Initial SHA-256:** `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`
- **Port `3000`:** Active (`PID 19324`).

## B. PostgreSQL Compatibility Findings (`PASS` — Audit Complete)
See [POSTGRESQL_COMPATIBILITY_ASSESSMENT.md](POSTGRESQL_COMPATIBILITY_ASSESSMENT.md):
- **BLOCKING (at cutover):** `prisma/schema.prisma` sets `provider = "sqlite"`.
- **REQUIRES CHANGE:** Case-sensitive `contains` queries across `search.ts`, `facultyRepository.ts`, `feeRepository.ts`, `noticesRepository.ts` (PostgreSQL requires `mode: "insensitive"`); `Float` monetary/grade columns in `schema.prisma` should migrate to `Decimal`/`Int` paise; SQLite backup engine (`src/lib/backup/*`) requires `pg_dump`/`pg_restore` equivalent for PostgreSQL; minor `"Live SQLite Database"` UI copy.
- **COMPATIBLE:** All 66 models use `String @id @default(uuid())` (no `autoincrement()` sequences); JSON stored as `String`; UTC `DateTime` fields.

## C. PostgreSQL Availability (`BLOCKED`)
- `psql=NOT_FOUND`, `pg_isready=NOT_FOUND`, `docker=NOT_FOUND`, and no local `*postgres*` service is installed.
- Per safety rules, no PostgreSQL server or Docker engine was installed and no paid cloud database was provisioned.

## D. Staging Setup (`BLOCKED`)
- Blocked pending availability of an authorized PostgreSQL 15/16 instance (`STAGING_DATABASE_URL`). Reproducible setup prerequisites are documented in [POSTGRESQL_COMPATIBILITY_ASSESSMENT.md](POSTGRESQL_COMPATIBILITY_ASSESSMENT.md).

## E. Migration Rehearsal Results (`NOT TESTED`)
- **NOT TESTED** — requires an authorized PostgreSQL staging server (Stage C skipped per Stage B rule).

## F. Data Reconciliation Results (`NOT TESTED`)
- **NOT TESTED** — requires Stage C SQLite-to-PostgreSQL data transfer.

## G. Functional & Regression Test Results (`PASS` on SQLite Disposable DBs; PostgreSQL `NOT TESTED`)
All 9 suites executed against disposable OS `%TEMP%` copies of `prisma/dev.db`:
- `tests/backup_restore_drill.test.ts`: **7/7 PASS**
- `tests/backup_wal_mode_drill.test.ts`: **PASS** (100%)
- `tests/sec07_sec04_security_regression.test.ts`: **5/5 PASS**
- `tests/batch2_auth_matrix.test.ts`: **33/33 PASS**
- `tests/g8_2_student_enrolment_portal_integration.test.ts`: **14/14 PASS**
- `tests/g8_3_faculty_assignment_timetable_portal_integration.test.ts`: **15/15 PASS**
- `tests/g8_4_cross_module_reporting_dashboard_reconciliation.test.ts`: **8/8 PASS**
- `tests/v1_expansion_domain_lifecycle.test.ts`: **5/5 PASS**
- `tests/v1_expansion_db_integration.test.ts`: **5/5 PASS**
- `npx tsc --noEmit --incremental false`: **EXIT 0**
- Focused ESLint (`src/lib/backup/sqliteEngine.ts`, `tests/backup_wal_mode_drill.test.ts`): **EXIT 0** (`0` errors, `0` warnings)
- Next.js `next build`: **NOT TESTED** (skipped to avoid disrupting the running port `3000` `next dev` `.next` directory).

## H. SQLite WAL-Mode Backup Test Results (`PASS`)
- [backup_wal_mode_drill.test.ts](../../tests/backup_wal_mode_drill.test.ts) enabled `PRAGMA journal_mode=WAL` on a disposable copy, held an open Python writer connection with committed WAL data (`-wal`/`-shm` active), executed `createVerifiedBackup()`, verified `PASS` + `integrity_check=ok` + `foreign_key_check=0`, and restored to staging via `PrismaClient` confirming the committed WAL record was present.
- Caught & fixed `.tmp_*-wal` / `.tmp_*-shm` sidecar residue in `runSqliteOnlineBackup` (`src/lib/backup/sqliteEngine.ts`) via `PRAGMA wal_checkpoint(TRUNCATE)` and `PRAGMA journal_mode=DELETE` on the destination snapshot.

## I. Deployment Readiness Findings (`REQUIRES INSTITUTIONAL APPROVAL`)
See [PRODUCTION_DEPLOYMENT_READINESS.md](PRODUCTION_DEPLOYMENT_READINESS.md) for architecture, environment variable categories, deployment/rollback procedures, monitoring, and status matrix.

## J. Outstanding Blockers (`BLOCKED` / `REQUIRES INSTITUTIONAL APPROVAL`)
1. Provision an authorized PostgreSQL 15/16 staging instance (`STAGING_DATABASE_URL`) to run Stages C & D.
2. Activate scheduled backup execution + encrypted off-device/off-site storage.
3. Institutional ratification of `AcademicPolicy`, Finance `D01–D10`, RPO/RTO, and external credential rotation (`SEC-07`).

## K. Canonical Database Integrity & Hash Comparison (`PASS`)
- Initial `prisma/dev.db` SHA-256: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`
- Final `prisma/dev.db` SHA-256: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35` (**exact match**)
- `PRAGMA integrity_check=ok`, `PRAGMA foreign_key_check=0`, port `3000` `/login` `HTTP 200`.

## L. Git & Working-Tree Preservation (`PASS`)
- Branch `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` intact; zero commits, pushes, resets, stashes, or upgrade-worktree touches.

## M. Exact Recommended Next Engineering Action
Install or authorize a local/staging **PostgreSQL 15/16** instance (`STAGING_DATABASE_URL`), generate the PostgreSQL-provider schema/migrations, and execute **Stages C & D** (SQLite-to-PostgreSQL migration rehearsal, row/FK reconciliation, and full regression + concurrency verification).

## G.16 — Offline staging preparation (27 December 2026)

### Scope and candidate

The separate [PostgreSQL schema](../prisma/postgres/schema.prisma) and adjacent
[`migrations`](../prisma/postgres/migrations) are **offline candidates**. They do not change
the application's SQLite schema or generated client. The baseline is derived from the
current datamodel, not the SQLite migration history. The second migration carries the
existing PostgreSQL audit/locked-decision trigger proposal and the three nullable
teaching-assignment uniqueness indexes from SQLite migration
`20261220180000_fix_teaching_assignment_multiyear_uniqueness`. Review these on a real
server before use. Earlier PostgreSQL migration directories are incomplete historical
artifacts and are not the deployment chain for this candidate.

`node scripts/prepare_postgres_staging.mjs --check` checks schema and SQL against
offline generation. Use `--write` only to regenerate the candidate after reviewing
changes to the canonical schema and trigger source. The generator never applies SQL.
Prisma validation and an empty-to-datamodel diff were run offline with a dummy
process-level staging URL. No PostgreSQL server was contacted. The Prisma CLI may
load `.env` automatically; the staging URL was explicitly supplied for these commands.
Do not run migration commands with a real URL until staging is authorized.

### Hosting choice and isolation

Prefer an owner-authorized local PostgreSQL 16 instance on an existing machine when
installation is approved. It avoids cloud usage charges and permits isolated
backup/restore and concurrency testing. PostgreSQL 15 is an alternative if the
deployment target requires it. No PostgreSQL tools or container runtime were found
on the current PATH. Installation, service creation and provisioning remain blocked
until approval. A managed free tier such as Neon is an alternative only after
checking current limits, version availability, billing controls, data residency and
institutional permission. Free tiers can change; no account or billable resource was
created. Use synthetic data in staging and restrict network access.

Reference the [PostgreSQL version support policy](https://www.postgresql.org/support/versioning/)
and [Neon pricing](https://neon.com/pricing/) when selecting infrastructure.
The [Prisma migration diff reference](https://www.prisma.io/docs/orm/v5/reference/prisma-cli-reference)
describes the offline comparison command used here.

The application currently imports the SQLite-generated client in `src/lib/db.ts`.
The candidate generator targets a separate output directory under
`node_modules/.prisma/campusos-postgres-staging`. Generating it and wiring a staging
application build to it require a separate approved step. Do not point the SQLite
client at a PostgreSQL URL. `STAGING_DATABASE_URL` is staging-only and must not replace
the canonical `DATABASE_URL` or be committed. Port 3000 remains the only approved
application port. Do not start a second application or overwrite a running build.

### Provider corrections to validate

- Search `contains` filters in `src/lib/actions/search.ts`,
  `src/lib/dal/facultyRepository.ts`, `feeRepository.ts` and
  `noticesRepository.ts` can differ in case sensitivity. Plan a provider-aware
  filter using PostgreSQL `mode: "insensitive"` only in the PostgreSQL client.
  Test Unicode and collation explicitly; SQLite's default ASCII behavior is not
  equivalent to every PostgreSQL locale. Check other search paths before cutover.
- `src/lib/dal/settingsRepository.ts` already branches between SQLite PRAGMAs and
  PostgreSQL catalog queries. Verify catalog permissions, counts and identifier
  handling on staging. `src/lib/backup/sqliteEngine.ts` and the backup/restore
  services require a separate PostgreSQL adapter using `pg_dump -Fc` and
  `pg_restore`, encrypted restricted storage and a restore rehearsal.
- Prisma `Float` becomes PostgreSQL double precision. Provider parity alone does
  not establish exact financial arithmetic. `src/lib/utils/money.ts` currently
  uses Number-based paise and rounding; retain it for the initial compatibility
  rehearsal and separately approve exact-money conversion and bounds. Review
  concurrent payment, issuance and cancellation transactions in
  `src/lib/dal/feeRepository.ts` under PostgreSQL isolation, including conditional
  updates or row locks, idempotency and bounded retries. SQLite serialization
  cannot establish PostgreSQL correctness.

### Float field review

| Fields in `prisma/schema.prisma` | Initial staging treatment and decision |
| --- | --- |
| FeeStructure.totalAmount, FeeHead.amount, StudentFeeInvoice.totalDemand, FeeReceipt.amountPaid | Preserve initially. Plan integer paise or exact numeric columns separately; reconcile each record and totals, quarantine ambiguous values. No silent rounding or historical reconstruction. |
| AssessmentComponent.maxMarks, minPassingMarks, weightagePercentage | Preserve. Establish allowed mark increments and percentage precision independently. |
| StudentAssessmentEntry.marksObtained, moderatedMarks; AssessmentRevisionAudit.previousScore, newScore | Preserve. Verify precision and null semantics against approved assessment policy. |
| ExamResultSummary.totalMaxMarks, totalMarksObtained, percentage, sgpa; SubjectResultEntry.totalMaxMarks, totalMarksObtained, credits, gradePoint | Preserve. Specify calculation and display rounding independently; derived values require policy and regression evidence. |
| Subject.credits, Student.attendanceRate, PlacementDrive.minCgpa, minAttendancePct | Preserve. Confirm units, permitted increments, ranges and whether values are derived before choosing numeric types. |

### Transfer and reconciliation procedure

1. Obtain approval for a synthetic staging source and target. Never migrate
   `prisma/dev.db`. Take an authorized consistent SQLite online backup to a
   separate location, including committed WAL content through the backup API.
   Hash the source snapshot, run integrity and foreign-key checks, and record
   schema version, table counts and provenance without personal data.
2. Review candidate SQL against the datamodel and custom invariants. On an
   explicitly authorized empty PostgreSQL staging database only, deploy the
   candidate migration chain and generate the separate client. Use separate
   staging credentials with least privilege. Confirm server identity and database
   name before any write. Do not use `db push` or SQLite migration SQL.
3. Build and review a table/column mapping from the snapshot. Preserve IDs,
   references, nulls, timestamps and text-encoded JSON; normalize timestamp
   handling to UTC explicitly. Exclude SQLite internals and
   `_prisma_migrations`. Load in foreign-key dependency order, handling cycles
   explicitly in a controlled transaction. Do not invent missing values or
   disable constraints as a substitute for resolving violations.
4. Compare per-table counts and primary-key sets, per-record normalized values,
   foreign keys and unique constraints. Reconcile invoice and receipt totals by
   scope and status using exact paise with exceptions reviewed individually.
   Compare search, nullable assignments and audit invariants. Preserve a signed
   reconciliation manifest and record rejected rows. Stop on unexplained differences.
5. Rehearse rollback by restoring the staging backup into a separate authorized
   database and repeating reconciliation. If a load fails, retain evidence and
   discard only the explicitly approved staging target after review. Never
   overwrite the SQLite source. No production cutover is authorized here.

### Acceptance gates

On an authorized PostgreSQL 15/16 server, verify migration deployment and
schema drift, FK and nullable uniqueness behavior, trigger restrictions, and
Prisma client connectivity. Run existing authentication/role, academic,
attendance, examination, finance, reporting and search regression tests against
synthetic data. Exercise competing payments, duplicate requests, cancellation
races, rollback and ambiguous outcomes with independent connections, bounded
retries and persisted-state checks. Verify backup, isolated restore, counts,
financial totals and permissions. Record actual error codes and results.
All PostgreSQL runtime, concurrency and restore tests remain **NOT TESTED**.

The existing direct-SQL audit limitation and outstanding financial and HOD
acceptance remain open. Architecture and institutional policy approval, server
provisioning and any migration or production cutover require separate authorization.

### G.17 live staging gate

The fresh installation check found no standard PostgreSQL installation, service,
CLI tools or configured staging URL. Live validation remains blocked pending
explicit installation authorization. See the [G.17 baseline and gate report](G17_POSTGRESQL_LIVE_STAGING_VALIDATION_REPORT.md).

### G.17.3 role preparation

The local PostgreSQL installation and empty staging database were subsequently
verified in [G.17.2](G17_2_STAGING_DATABASE_VERIFICATION_REPORT.md).
The candidate remains unapplied pending interactive creation of the dedicated
roles and a staging backup. See the [rehearsal report](G17_3_POSTGRESQL_MIGRATION_REHEARSAL_REPORT.md).
 
