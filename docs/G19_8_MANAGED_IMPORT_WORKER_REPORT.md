# G.19.8 — Managed Import Worker Report

**Status: PARTIALLY VERIFIED**  
**Date:** 28 December 2026

## Summary

Implemented a separately launched Node.js worker executable around the existing approved-import processor. It discovers queued jobs, due retries, and expired processing leases; the processor claims them through the existing persisted lease/fencing service. Added separate validation counters so queueing no longer erases preview rejection totals, and added an authorized keyset-streamed CSV export for every persisted rejected/conflict/retryable/final-failure outcome.

This is a managed-process entry point, not an installed Windows service or production supervisor. The verified worker processes one job at a time per process. Multiple processes may run concurrently; conditional claims and fencing remain the ownership boundary.

## Implementation

- `scripts/import_worker.ts` — standalone `tsx` process with `--health`, `--once`, and continuous polling modes; SIGINT/SIGTERM stop requests; structured logs contain safe state/count/timing/RSS fields and opaque job IDs, not uploaded rows or file paths.
- `src/lib/services/importWorkerCoordinator.ts` — bounded discovery of queued, due retry, and expired-lease jobs, plus aggregate health counts.
- `src/lib/services/importProcessingService.ts` — permits expired `PROCESSING` jobs to reach the lease-reclaim check; supports chunk-boundary shutdown/yield and leaves the job retryable after already committed chunks.
- `prisma/schema.prisma` and `prisma/migrations/20261228160000_separate_import_validation_counts/migration.sql` — distinct durable validation rejection/duplicate/conflict counters. Migration is forward-only and was applied only to fresh disposable test databases in this task.
- `src/lib/services/importJobLifecycle.ts`, `importPreviewService.ts`, and `importWorkspaceService.ts` — preserve validation counters independently from execution counters, expose skipped/pending values, and refuse approval/queueing when no rows are ready.
- `src/components/modules/imports/ImportWorkspace.tsx` — separate validation and execution counts; shows imported/inserted and skipped separately and keeps queued state visibly distinct from completion.
- `src/lib/services/importIssueExportService.ts` and `src/app/api/imports/[jobId]/errors/route.ts` — job-authorized CSV stream using 100-row keyset pages; includes all persisted rejected, conflict, retryable-failure, and final-failure outcomes and protects CSV formula cells.
- `tests/g19_8_managed_worker.test.ts` and `scripts/run_g198_disposable_tests.mjs` — isolated worker/export acceptance fixture and runner.

Exact files modified in this milestone:

- `prisma/schema.prisma`
- `src/lib/services/importJobLifecycle.ts`
- `src/lib/services/importPreviewService.ts`
- `src/lib/services/importProcessingService.ts`
- `src/lib/services/importWorkspaceService.ts`
- `src/components/modules/imports/ImportWorkspace.tsx`
- `tests/g19_6_import_processing.test.ts`
- `docs/G19_7_BULK_IMPORT_WORKSPACE_REPORT.md` (dated addendum; historical G.19.7 findings retained)
- `docs/campusos_real_erp_blueprint_and_roadmap.md`

Exact files newly added:

- `docs/G19_8_MANAGED_IMPORT_WORKER_REPORT.md`
- `prisma/migrations/20261228160000_separate_import_validation_counts/migration.sql`
- `scripts/import_worker.ts`
- `scripts/run_g198_disposable_tests.mjs`
- `src/app/api/imports/[jobId]/errors/route.ts`
- `src/lib/services/importIssueExportService.ts`
- `src/lib/services/importWorkerCoordinator.ts`
- `tests/g19_8_managed_worker.test.ts`
- `tests/g19_6_import_processing.test.ts` — updated the no-ready HOD case for the tightened preview/approval gate.

## Start and stop

The worker must use the **same explicitly verified isolated SQLite database and private staging directory** as its application instance. Do not aim it at `prisma/dev.db`, another protected file, or a database whose identity is uncertain. These settings are process-local; no `.env` or persistent environment setting was changed.

From the repository in PowerShell, after setting values for an approved isolated runtime:

```powershell
$env:DATABASE_URL = 'file:C:\path\to\verified-isolated.db'
$env:CAMPUSOS_IMPORT_STORAGE_DIR = 'C:\path\to\the-apps-private-import-staging'
npm exec -- tsx scripts/import_worker.ts --health
npm exec -- tsx scripts/import_worker.ts --once
npm exec -- tsx scripts/import_worker.ts
```

The last command polls until stopped. Press **Ctrl+C** or send the process SIGTERM to request shutdown; it finishes/records the current chunk boundary and exits. `--once` performs a single discovery pass; `--health` prints queue counts without processing. No worker was started against an operational ERP database in this milestone. No OS service, supervisor, auto-start, restart policy, or production health monitor is installed.

## Verification evidence

The G.19.8 runner created and migrated a fresh OS-temporary database and private storage root. Before test writes it verified `PRAGMA database_list` resolved to that exact fixture path, `APP_ENV=test`, and SQLite integrity. Final evidence directory:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g198-23b1fbc2177b6f6af49a9ff0ece5bc32`

| Check | Result |
| --- | --- |
| 501 Student source rows (500 unique plus one exact in-file duplicate) | PASS: 500 inserted, 1 skipped, 501 processed, 6 committed chunks |
| Two independent worker Node processes competing for that job | PASS: job completed once; 500 destination students; no duplicate insertion |
| Faculty import through worker executable | PASS: 1 Staff record inserted |
| Mixed valid/invalid relationship rows | PASS: 1 ready/inserted, 1 validation-rejected; validation rejection remained distinct from execution rejection |
| Validation counters after queue and completion | PASS: 501-row case retained 1 validation duplicate; mixed case retained 1 validation rejection |
| Authorized complete error export | PASS: 501 rejected rows with two issues each, 1,002 CSV issue lines; 100-row DB pagination path exercised |
| Unauthorized cross-user export | PASS: FACULTY_MEMBER received 403 for an administrator-owned job |
| No-ready approval | PASS: rejected with `IMPORT_NO_READY_ROWS` |
| Graceful chunk-boundary yield then worker restart | PASS: first run committed 100/201; restarted worker committed remaining 101; final 201 inserted with no duplicate |
| Expired lease / restart recovery | PASS: separate worker reclaimed the expired lease; ownership version advanced and one destination row persisted |
| Queued cancellation | PASS: worker did not insert the cancelled job's student |
| Worker health command | PASS: safe health event emitted |
| SQLite integrity / FK check | PASS: `ok`; 0 foreign-key violations |

The managed-worker 501-row run took **6,992 ms** (two competing processes); sampled peak RSS from worker logs was **105,332,736 bytes**. This is a local synthetic measurement, not a production throughput guarantee. G.19.6's rerun after the lifecycle gate change also completed its separate 1k/10k/25k disposable processing workloads: 1,000 in 8,848 ms, 10,000 in 79,342 ms, and 25,000 in 124,837 ms; sampled peak RSS at 25k was 334,286,848 bytes. Those are one-shot processor compatibility measurements, not managed-worker scale certification. Its injected later-chunk failure was logged and the retry/reconciliation suite completed; integrity was `ok`, FK violations 0.

The separate-process G.19.3 foundation runner had previously passed 13/13, including competing claims, lease reclaim, stale fencing rejection, and valid new-owner commit. That result is retained as prior foundation evidence; G.19.8 did not repeat that full suite. G.19.8's expired-lease test simulates a crashed owner by expiring its persisted lease and starting a new worker process. It did not forcibly kill a process during an active SQLite transaction. Cancellation was tested for a queued job; a user cancellation racing an in-flight chunk was not independently exercised here.

## Static checks and limitations

- `npx prisma validate` — **PASS**, PostgreSQL/SQLite schema syntax validated locally; this is not a PostgreSQL runtime claim.
- Focused ESLint over worker, coordinator, processing/lifecycle/preview/workspace services, route, workspace component, and targeted tests — **PASS**, no findings.
- `npx tsc --noEmit --incremental false` — **FAIL (existing unrelated diagnostic)**: `scripts/test_targeted_correction_pass.ts(53,10): TS2367`, comparison between literal types `14` and `13`. No other diagnostics were emitted in that run; no unrelated test file was changed to hide it.
- No visual/browser acceptance was run.
- No production process supervision, multi-host worker support, or deployment validation was performed.
- Very large all-errors exports are streamed server-side, but the browser's native download and client/network interruption behavior were not browser-tested.
- Full 1k/10k/25k work was not run through competing managed worker processes; only the 501-row and recovery/concurrency cases used the new executable.

## Preservation

Initial baseline: branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 389 `git status --short --untracked-files=all` entries. The initial `prisma/dev.db` SHA-256 was `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.

Final baseline check remained on the same branch and HEAD. All 389 baseline status paths remain present; seven implementation/test paths were added before this report, and this report is the eighth new path. No baseline path disappeared. The canonical database hash was recalculated as `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35` (unchanged). Tests used only fresh temporary databases. No PostgreSQL, `.env`, `DATABASE_URL` file setting, commit, push, deployment, or unrelated process was changed.

Wall-clock duration of the full milestone was not captured by an end-to-end timer; measured test workload times are reported above rather than inventing a total. The runner commands and retained fixture outputs are the evidence for this report.

## Recommendation

G.19.8 is **PARTIALLY VERIFIED** because the full TypeScript gate fails on the unrelated literal-type diagnostic, managed-worker stress was limited to 501 rows, and OS-level supervision and in-flight cancellation races remain unverified. Resolve the existing TypeScript diagnostic in its own scoped correction, then run managed-worker scale/recovery acceptance under an isolated runtime before enabling a supervised worker for real users.

## Follow-up: preview failure on the pre-G.19.8 database — 28 December 2026

The workspace error `PREVIEW_FAILED` was traced to a database-version mismatch. The current canonical `prisma/dev.db` was inspected strictly read-only: its `ImportJob` table lacks `validationRejectedRows`, `validationDuplicateRows`, and `validationConflictRows`. Preview persistence attempted to update those new fields, and the route converted SQLite's missing-column exception into the generic 500 response. No import rows or institutional values were read for this diagnosis.

Added compatibility behavior in `importJobLifecycle.ts`: it checks the table's actual columns, uses the new dedicated fields when present, and otherwise persists preview state using the legacy columns. On the legacy schema it derives validation-only rejection/duplicate/conflict counts from saved row outcomes whose `updatedAt` is no later than the job's `validatedAt`. This leaves `dev.db` unchanged and avoids a migration solely to make validation work. Added a legacy-schema disposable runner/test that deploys migrations only through the existing G.19.4 file-metadata migration, asserts the three columns are absent, then validates a mixed CSV and verifies that the rejected count survives approval and queueing.

- `node scripts/run_g198_legacy_schema_tests.mjs` — **PASS**, 2 rows (1 ready, 1 rejected), legacy schema, integrity `ok`, 0 FK violations.
- `node scripts/run_g198_disposable_tests.mjs` — **PASS** after compatibility changes; 501 Student rows, 500 inserted, 1 skipped, two worker processes, six chunks, 2,811 ms, sampled worker RSS 89,837,568 bytes; Faculty, recovery, cancellation, 1,002 issue lines, integrity and FK checks passed.
- Focused ESLint — **PASS**, no findings.
- `npx prisma validate --schema prisma/schema.prisma` — **PASS**.
- `npx tsc --noEmit --incremental false` — still **FAIL** only at `scripts/test_targeted_correction_pass.ts(53,10)` (`TS2367`, literal `14` compared with `13`).

The canonical SHA-256 was recalculated after the read-only inspection and remains `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`. This compatibility fix does not apply the G.19.8 migration to the canonical database.
