# G.19.5 — Import Preview, Mapping and Validation Report

**Status: VERIFIED for the scoped server-side preview and mapping layer**

This verifies the isolated SQLite implementation and targeted automated checks. It does not establish production-scale performance, browser acceptance, PostgreSQL compatibility, or destination-record processing.

## Implementation

- Added `GET` and `POST` at `src/app/api/imports/[jobId]/preview/route.ts`. The route authenticates the session, derives the actor server-side, verifies job authorization, bounds mapping request bodies, and returns `no-store` JSON without paths or storage keys.
- Added `src/lib/services/importPreviewService.ts`. It reads the existing private staged stream, verifies byte length and SHA-256, parses CSV incrementally, provides a ten-row sample, suggests mappings, validates explicit mappings and rows, and checks Student/Faculty relationships and identity conflicts. Existing identifiers are fetched in batches rather than with one lookup per row. The service records row outcomes and a fingerprint without creating Student or Faculty destination records.
- Updated `src/lib/services/importJobLifecycle.ts` to persist mapping, outcomes, counters and fingerprint transactionally, invalidate old preview/approval state when validation is restarted, and allow only the required preview transition.
- Updated `src/lib/services/privateImportFileStaging.ts` to expose an authorized internal stream opener. The API response still does not expose private storage details.
- Faculty preview remains restricted to `SYSTEM_ADMIN`. Student programme authority is re-derived through the existing authorization service. No three-programme allowlist was added.
- Existing defaults remain configurable: 50 MiB and 25,000 rows. These are engineering defaults, not institutional policy.

Approval binds to the current preview fingerprint. Tests confirm a changed mapping changes that fingerprint and cannot replace an already approved mapping. This milestone does not process approved rows.

## Targeted verification

The disposable runner created a fresh SQLite database under the operating system temporary directory, set process-only `APP_ENV=test` and `DATABASE_URL`, checked `PRAGMA database_list` before and after applying migrations, and asserted foreign-key enforcement. No protected or operational database was used.

Command:

```text
node scripts/run_g195_disposable_tests.mjs
```

The final run applied the 16 existing SQLite migrations to:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g195-9a0c8a4f8844266955d8ba4ffaf3f83c\g195_fixture.db`

All seven targeted checks passed:

1. `student-preview-suggestions-samples-and-server-owned-scope`
2. `student-validation-relationships-errors-and-no-three-programme-allowlist`
3. `mapping-conflicts-and-changes-recompute-preview-fingerprint`
4. `duplicate-classification-distinguishes-exact-in-file-and-conflicts`
5. `existing-database-identifiers-require-all-identifiers-for-exact-match`
6. `faculty-preview-validates-department-and-remains-admin-only`
7. `authenticated-preview-api-owner-and-response-path-boundary`

Coverage includes automatic and selected mappings, missing required data, invalid email/date/programme/department/relationships, duplicate identifiers, exact duplicates versus conflicts, cross-user denial, server-owned actor/scope, response path privacy, mapping fingerprint changes, and approval invalidation. The final runner asserted `PRAGMA integrity_check = ok` and an empty `PRAGMA foreign_key_check` result.

Static checks:

- `node node_modules/typescript/bin/tsc --noEmit --incremental false` — **PASS**, exit 0.
- Focused ESLint on the preview route, preview service, lifecycle service, staging service and G.19.5 test — **PASS**, exit 0 with no output.
- Prisma migrations were exercised only on the disposable SQLite fixture. No schema or migration file was changed in G.19.5.

## Synthetic workload measurements

These measurements are local test-process observations, not production benchmarks. Each workload validated distinct synthetic rows. RSS delta is process RSS before and after the operation; it is not an isolated peak-memory measurement and can include runtime/GC effects.

| Rows | CSV bytes | Validation time | RSS before → after | RSS delta |
|---:|---:|---:|---:|---:|
| 1,000 | 104,733 | 844 ms | 109,797,376 → 110,505,984 bytes | 708,608 bytes |
| 10,000 | 1,106,733 | 2,402 ms | 124,616,704 → 174,497,792 bytes | 49,881,088 bytes |
| 25,000 | 2,816,733 | 5,807 ms | 188,841,984 → 291,450,880 bytes | 102,608,896 bytes |

The CSV source is streamed and bounded by configured file, row, column and field limits. Validation retains bounded per-row working state and persists outcomes; these numbers show that memory is not constant as row count rises. Larger files, concurrent previews, process restarts and production hardware were not measured.

## Files

Files changed for G.19.5:

- `src/lib/services/importJobLifecycle.ts` — preview persistence, invalidation and lifecycle transition.
- `src/lib/services/privateImportFileStaging.ts` — authorized private-file stream access.
- `docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md` — dated G.19.5 addendum, preserving the historical design and recording the implementation outcome.

New G.19.5 files:

- `src/lib/services/importPreviewService.ts`
- `src/app/api/imports/[jobId]/preview/route.ts`
- `tests/g19_5_import_preview.test.ts`
- `scripts/run_g195_disposable_tests.mjs`
- `docs/G19_5_IMPORT_PREVIEW_MAPPING_REPORT.md` (this report)

No Prisma schema, migration, `.env`, application startup configuration, dependency, PostgreSQL setting or database file was changed. No browser or UI acceptance was attempted.

## Preservation

Baseline reconstructed from the retained G.19.4 final Git status plus the G.19.4 report path: branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 370 status entries. Comparing that path inventory with the pre-report G.19.5 final status found 370 baseline paths, **0 missing**, and four added implementation/test paths. After this report is added, expected inventory is 375 entries: 90 tracked modifications and 285 untracked paths. Existing changes are preserved; this work did not stage or commit files.

Canonical `prisma/dev.db` SHA-256 before and after verification:

`031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`

The hash matches the recorded baseline. Disposable test files and logs remain outside the repository at the temporary path listed above.

## Timing and remaining limits

The final workload validation times above were measured by the test. Exact wall-clock durations for investigation, editing, individual command wall time, and total milestone time were not captured at stage boundaries, so no end-to-end time claim is made.

Remaining work is outside G.19.5: browser/UI integration, large-file and concurrent-job testing, restart recovery in a managed worker, approved-row execution, and PostgreSQL testing. Student/Faculty destination writes were not implemented. G.19.6 has not started.
