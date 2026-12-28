# G.19.6 — Durable Student and Faculty Import Processing

**Status: VERIFIED for the scoped server-side processing engine and isolated SQLite acceptance.**

Verification covers approved synthetic Student and Faculty jobs processed by a bounded one-shot worker invocation. It does not establish production readiness, UI acceptance, PostgreSQL compatibility, or a deployed worker service.

## Implementation

`src/lib/services/importProcessingService.ts` adds `processApprovedImportJob(jobId)`, a single bounded invocation rather than a background loop. It claims only queued/retryable jobs through the existing worker ownership service, verifies current approval/fingerprint/scope and staged file hash, re-reads the CSV as a stream, and accumulates one persisted chunk at a time. It re-resolves Student programme/year/semester/division and Faculty department relationships, current role/account state and database identity conflicts before writing.

Student rows create a `Student` and its initial `Enrolment` in the same fenced chunk transaction. Faculty rows create the existing `Staff` model with its resolved `Department`. No parallel destination models or schema changes were added. Destination writes use parameterized SQL batches of up to 40 records inside the worker transaction; uniqueness/FK constraints remain the final race guard. Exact identities are skipped. Partial identifier matches become conflicts; no existing record is overwritten.

Related adjustments:

- `ImportWorkerOwnership.commitChunk` now replaces preview outcomes in parameterized batches, so preview `VALIDATED`/duplicate/error outcomes can atomically become final chunk outcomes without per-row ledger read queries. Destination rows, final outcomes, chunk state and counters/checkpoint remain in the same transaction and are protected by the ownership fencing token.
- Worker retries durably mark the attempted chunk and release the job lease in one transaction. Reclaim resumes at `nextRowNumber`; previously committed rows are not replayed.
- `queueApprovedImportJob` resets execution counters/checkpoint while retaining preview totals, avoiding preview rejections being counted a second time during processing.
- Worker-only file opening rechecks the persisted job’s process authority and private staged-file metadata. The processor verifies SHA-256 before processing and again while consuming the processing stream.
- Job chunk size can be set per job or by process-level `CAMPUSOS_IMPORT_CHUNK_SIZE`; accepted range is 10–250 rows and default is 100. No environment file or application startup configuration was changed.

No HTTP processing endpoint or UI was added. The server-side one-shot service is the controlled invocation boundary; a future managed worker may call it after polling eligible jobs. No persistent worker was deployed.

## Isolated verification

Command:

```text
node scripts/run_g196_disposable_tests.mjs
```

The runner created a fresh database and private staging directory under:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g196-7b7479f8e8facb1e36674738086d1f90\`

It asserted the exact SQLite path with `PRAGMA database_list` before migrations, verified `PRAGMA foreign_keys = 1`, and applied the existing 16 SQLite migrations only to `g196_fixture.db`. The targeted test then confirmed `PRAGMA integrity_check = ok` and an empty `PRAGMA foreign_key_check` result. No test wrote to `prisma/dev.db` or another protected database.

Verified scenarios included:

- Approved Student import creates the actual Student and correctly related Enrolment; approved Faculty import creates the actual Staff row with the correct Department.
- Processing before approval/queue is rejected. A stale approved fingerprint is not claimed and creates no destination record.
- A modified staged file checksum is rejected and creates no destination record.
- HOD import retains the provisional scope: an excluded `BSC-HS` row is rejected. Faculty import initiation remains SYSTEM_ADMIN-only.
- A full existing Student identity is skipped; identifier collisions and conflicting file rows do not overwrite existing records.
- A relationship deleted after preview is rejected at processing time, with no Student write.
- Three chunks process; a synthetic trigger fails a later chunk. The earlier ten Student+Enrolment writes remain committed, the failed chunk rolls back, and retry after removing the trigger resumes without duplicating prior rows. Chunk, row outcomes and job counters reconcile.
- An expired worker’s fence is rejected before its destination callback runs. The new owner’s higher fencing token commits a valid Student+Enrolment chunk and completes the job.
- Cancellation at a chunk boundary blocks a subsequent chunk commit. A queued cancelled job cannot start processing.
- Cross-user preview/route denial and forged request metadata remain covered by the existing G.19.5 targeted test. Processing itself is an internal worker operation, not a user-facing route; it uses persisted job ownership and current server-derived authority.
- Existing separate-process regression runner: `node scripts/run_g193_disposable_tests.mjs` — **PASS**. G.19.3 foundation tests passed 13/13; two distinct worker process IDs (`18048`, `6728`) produced one successful claim, reclaimed with fence 2, rejected the stale commit, accepted the current owner’s commit, and passed SQLite integrity/foreign-key checks.

The injected later-chunk trigger intentionally emits a Prisma constraint error in test output; the runner exits 0 because the test verifies rollback and successful retry.

## Synthetic processing measurements

These are single local synthetic runs. Times cover `processApprovedImportJob` after the job has already been staged, previewed, approved and queued. RSS was sampled every 25 ms during the processing invocation. The process RSS before processing includes memory retained from the preceding preview and validation work; RSS is not a heap-only or production benchmark.

| CSV rows | Inserted | Duplicate | Rejected | Committed chunks | Processing time | RSS before → after | Sampled peak RSS |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 1,000 | 0 | 0 | 10 | 2,454 ms | 110,206,976 → 118,923,264 bytes | 118,923,264 bytes |
| 10,000 | 10,000 | 0 | 0 | 100 | 20,532 ms | 214,421,504 → 135,921,664 bytes | 223,498,240 bytes |
| 25,000 | 25,000 | 0 | 0 | 250 | 60,578 ms | 324,771,840 → 338,968,576 bytes | 340,402,176 bytes |

A separate 21-row recovery fixture with a deliberate later-chunk failure and retry completed with 21 inserts in 3 chunks; combined failure plus retry invocation time was 1,500 ms. Earlier committed chunks were preserved. These numbers demonstrate successful local processing, not constant memory or production-scale capacity. RSS starts higher at larger counts because G.19.5 preview has already processed and persisted each row.

## Static checks

- `node node_modules/typescript/bin/tsc --noEmit --incremental false` — **PASS**, exit 0.
- Focused ESLint on `importProcessingService.ts`, `importWorkerOwnership.ts`, `importJobLifecycle.ts`, `privateImportFileStaging.ts`, and `g19_6_import_processing.test.ts` — **PASS**, exit 0, no warnings.
- Existing disposable G.19.3 foundation and separate-process regression — **PASS**, 13/13 foundation checks and separate-process ownership/fencing assertions passed.
- SQLite integrity — **PASS** (`ok`).
- SQLite foreign-key check — **PASS** (zero rows).
- PostgreSQL and browser/UI acceptance — **NOT TESTED**.

## Files changed

Implementation changes:

- `src/lib/services/importProcessingService.ts` — new bounded processing service and destination writes.
- `src/lib/services/importWorkerOwnership.ts` — batched outcome upsert, fenced retry chunk bookkeeping, and fenced terminal failure.
- `src/lib/services/importJobLifecycle.ts` — execution counter reset on queue and validated configurable job chunk size.
- `src/lib/services/privateImportFileStaging.ts` — authorized internal worker file stream.

Test/support changes:

- `tests/g19_6_import_processing.test.ts` — isolated destination, authorization, retry, fencing, cancellation and scale acceptance.
- `scripts/run_g196_disposable_tests.mjs` — guarded fresh temporary SQLite runner.
- `docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md` — dated G.19.6 implementation addendum; historical design text was retained.
- `docs/G19_6_STUDENT_FACULTY_IMPORT_PROCESSING_REPORT.md` — this report.

No schema or migration, generated Prisma Client, `.env`, dependency, application startup, PostgreSQL setting, or protected database was changed.

## Preservation and timing

Fresh baseline: branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 375 status paths (90 tracked modifications, 285 untracked). The final inventory before this report contained 378 paths: all 375 baseline paths plus the new processing service, test and runner. After adding this report, expected inventory is 379 (90 tracked modifications, 289 untracked); the existing G.19.2 architecture document was already untracked at baseline and remains in that state. No baseline path is missing.

Canonical `prisma/dev.db` SHA-256 before and after:

`031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`

Exact end-to-end editing/investigation wall time and static-check command runtimes were not captured at stage boundaries. The table reports the measured processing command sections; no total-time estimate is asserted.

## Remaining limitations

- G.19.5’s preview/mapping pass still builds row/candidate/outcome collections before processing; its 25k preview raised process RSS substantially. G.19.6 destination processing itself reads bounded chunks and does not build a whole-file row array, but the preceding preview remains a memory-growth limitation for the combined workflow.
- A row’s final critical database relationships are rechecked per chunk; if a unique race appears after lookup, the chunk rolls back and enters retry. Operational backoff/supervision and repeated terminal-failure policy need a managed worker design.
- Cancellation is observed between chunks. The test verifies that a cancellation state fences the next chunk; no UI or live multi-process cancellation walkthrough was run.
- Local SQLite only. PostgreSQL behavior, multiple hosts, automatic worker supervision, production data, and production-scale guarantees are unverified.
- G.19.7 and import UI were not started.
