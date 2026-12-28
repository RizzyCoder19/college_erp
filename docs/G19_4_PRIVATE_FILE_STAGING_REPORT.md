# G.19.4 — Secure Private Bulk Import File Staging

**Status: PARTIALLY VERIFIED**  
**Scope:** authenticated CSV file staging and durable `ImportJob` association only. No student/faculty destination import, worker process, UI, PostgreSQL, or browser acceptance.

## Result

Added a streaming CSV upload route backed by a private local staging service. Uploads use a random 256-bit key, exclusive temporary-file creation, SHA-256 calculation while streaming, bounded bytes/rows/fields/columns, UTF-8 decoding, CSV structure checks, and platform-specific access controls. The original filename is display metadata only. Responses do not expose storage paths or keys.

The default limits are 50 MiB and 25,000 data rows. They can be configured with `CAMPUSOS_IMPORT_MAX_FILE_BYTES` and `CAMPUSOS_IMPORT_MAX_ROWS`; these are engineering defaults, not institutional policy. Set `CAMPUSOS_IMPORT_STORAGE_DIR` to a protected server-side directory. Production fails closed if it is unset. XLS/XLSX, downloads, retention scheduling and import processing remain out of scope.

The route requires the existing session cookie and derives the actor from the persisted session. The existing import authorization service checks category, account role, ownership and current scope. Faculty imports remain SYSTEM_ADMIN-only; student imports retain the existing provisional HOD scope. A job can receive a file only while `UPLOADING`; approved jobs cannot be replaced. Association invalidates old preview/approval metadata. Status checks size and hash. Cancellation/expiration clears the ledger reference before unlinking bytes. A concurrent losing upload cannot invalidate the successful winner.

## Files changed or added

- `prisma/schema.prisma` — already modified before this milestone; added nullable `sourceFileFormat`, `uploadValidationCode`, and `uploadedAt` fields. Runtime ledger operations use parameterized raw SQL; no new generated-client delegates are used.
- `prisma/migrations/20261228070000_add_import_file_metadata/migration.sql` — new forward-only SQLite migration for those three fields. SHA-256: `C5983FF8A31FF22312F8CA081F78016B3A8AC69E682609DA69C5F3250D9CA6E4`.
- `src/lib/services/importJobLifecycle.ts` — upload metadata, failure invalidation, and staged-file revocation lifecycle operations.
- `src/lib/services/privateImportFileStaging.ts` — private storage, streaming validation, integrity checking, deletion and expiration.
- `src/app/api/imports/[jobId]/file/route.ts` — authenticated raw-body `POST`, status `GET`, and `DELETE` handlers; no filesystem paths in responses.
- `tests/g19_4_private_staging.test.ts` — targeted isolated integration assertions.
- `scripts/run_g194_disposable_tests.mjs` — creates a fresh OS-temp SQLite database/private directory, verifies `PRAGMA database_list` and foreign keys before migration and tests, then applies the migration chain.
- `docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md` — dated G.19.4 follow-up addendum, preserving historical design text.
- `docs/G19_4_PRIVATE_FILE_STAGING_REPORT.md` — this report.

No existing migration was edited. `.env`, package manifests, dependencies, PostgreSQL, application startup configuration, and protected databases were not intentionally changed. Prisma Client was not regenerated or overwritten.

## Validation evidence

The final test database was `C:\Users\ADMIN\AppData\Local\Temp\campusos-g194-212c62d883c9df65b41b8d3ef4ba9565\g194_fixture.db`. The runner confirmed that exact real path with `PRAGMA database_list` before and after migration, and confirmed `foreign_keys=1`. The private directory was a sibling under that same unique temp directory, outside the repository and `public/`. On Windows, its ACL was inspected: current test identity, SYSTEM, and local Administrators only; no Everyone, Users, or Authenticated Users grant. A symlink/junction root was rejected.

**Targeted checks: 15 passed, 0 failed.** They covered valid upload/checksum/metadata, invalid extension/MIME/path filename, malformed UTF-8, binary signature, malformed CSV, duplicate headers, empty input, oversized bytes and rows, role/category/owner denial, concurrent association, symlink root, authenticated route/status/delete responses, approved-file replacement denial, missing/tampered-file invalidation, deletion/expiration consistency, interrupted stream cleanup, and database integrity/foreign-key checks. `PRAGMA integrity_check` returned `ok`; `PRAGMA foreign_key_check` returned zero rows.

The 10,000-row streaming fixture was 217,797 bytes and took **203 ms** in the final run. Process RSS sampled at 109,645,824 bytes before and 110,239,744 bytes after (about 580 KiB net increase). The validated data-row count was persisted to the job. This is one local synthetic run, not a service-level benchmark.

- Prisma schema validation: **PASS** (`prisma validate --schema prisma/schema.prisma`).
- TypeScript: **PASS** (`tsc --noEmit --incremental false`; final run completed with exit 0).
- Focused ESLint on the service, lifecycle file, route and test: **PASS**, no output/errors.
- Disposable SQLite migration and targeted suite: **PASS**, 15/15 assertions.
- PostgreSQL and browser acceptance: **NOT TESTED**.

The tested MIME declaration is checked but is not treated as proof of content; bytes are decoded and CSV structure is validated. No public serving route exists. There is no expiry scheduler; expiration is an explicitly authorized lifecycle operation, not an automatic retention policy.

## Preservation and timing

Baseline captured at `2026-12-28T04:06:38.5855094Z`: branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 90 tracked modified and 274 untracked paths (364 total). Final pre-report inventory: branch and HEAD unchanged, 90 tracked modified and 279 untracked paths (369 total). The five pre-report additions are the migration, test, runner, staging service and API route. The baseline path inventory is retained at `%TEMP%\campusos-g194-before.json`; the final pre-report status inventory at `%TEMP%\campusos-g194-final-status.txt`. The existing report and source documents remain part of the pre-existing tree. No pre-existing path was intentionally removed. After this report is added, expected status count is 370 (90 tracked, 280 untracked); the report itself is the sixth new untracked path.

Canonical `prisma/dev.db` SHA-256 before: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`. Final SHA-256: the same value. The tests used only fresh OS-temp SQLite files. No PostgreSQL connection occurred.

Elapsed wall time from baseline capture through final validation exceeded the suggested 30-minute target. The baseline was captured at `04:06:38 UTC`; final repository reconciliation was completed afterward. We did not instrument each editing phase independently; command/test runtimes are reported only where captured by the runner. The final 15-check suite reported 4.724 seconds in its internal timer; the 10k stage itself was 203 ms.

No reset, clean, stash, checkout, revert, commit, push, deployment, dependency install, or process stop occurred. Existing working-tree changes were preserved. `prisma/dev.db` remained unchanged.

## Remaining limitations and next step

This verifies the isolated SQLite staging layer, not production storage security, multi-host filesystems, upload behavior through a deployed reverse proxy, or application import processing. Status/delete route tests use authenticated synthetic sessions; no browser UI exists for this milestone. The default Prisma Client remains the existing client, and new columns are accessed through raw SQL as required.

**Next milestone:** connect an authorized import workspace to this staging API and implement server-side preview/mapping only after review. Do not add destination-record processing or automatic retention until separately scoped.
