# G.19.1 — Bulk Import Reliability and Scalability Audit

**Status: PARTIALLY VERIFIED**  
**Date:** 27 December 2026

## Executive summary

CampusOS has a CSV parsing/validation utility and authenticated student and
faculty server actions. They are not a complete institutional import product:
the actions buffer all input in memory, the current student/faculty screens do
not call these CSV actions, and import history is written to process logs
rather than durable database records. XLS/XLSX is rejected. The app's current
Next.js Server Action request limit is 1 MB by default, while the synthetic
10,000-student CSV measured 1,320,058 bytes.

The isolated action handled 1,000, 2,500, and 10,000 rows successfully in
single runs. A controlled later-chunk failure showed that earlier chunks remain
committed and the failed chunk rolls back. Sequentially replaying the file
skipped exact committed identities and inserted the remaining records without
duplicates. This does not establish network-interruption recovery, concurrent
request safety, durable import-run tracking, or an HTTP file-upload workflow.

One correctness defect was confirmed and fixed: duplicate detection previously
treated PRN, roll number, and email matches across different existing students
as an exact replay. Faculty employee-ID/email matches had the same defect. The
fix requires all identity fields to match the same existing record before
classifying a row as an idempotent replay.

## Baseline and preservation

- Repository: `G:\rpihm-campusos`
- Branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- Before this batch: 90 tracked changed paths, 260 untracked files, 350 status
  entries (recorded at the start of G.19.1).
- Final read-only check: 90 tracked changed paths, 220 untracked files, 310
  status entries. This is 40 fewer untracked paths than the initial count; the
  initial path-by-path inventory was not retained, so the difference cannot be
  attributed reliably. I did not intentionally delete or clean repository
  files. The G.19.1 test and report are present as new untracked files.
  `src/lib/actions/bulkImport.ts` was already untracked at the baseline and
  remains untracked. No files were staged or committed.
- Canonical `prisma/dev.db` SHA-256 before: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`
- Last successful post-test SHA-256 check: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`. A later final read-only hash attempt was blocked because another process held the database file; no process was stopped. The latest hash therefore could not be independently recalculated during final reconciliation.

Every database-writing test used a newly generated synthetic SQLite database
under the OS temporary directory. The test asserted the canonical temporary
path and checked `PRAGMA database_list` before its test queries. No application
preview or protected database was used. The separate upgrade worktree was not
accessed.

## Existing import paths inspected

### CSV server actions

`src/lib/actions/bulkImport.ts` defines:

- `bulkImportStudentsAction` — requires `MANAGE_ACADEMICS`, resolves the
  existing programme scope, maps programme/year/semester/division references,
  checks existing identity keys, and creates each Student plus Enrolment in a
  transaction per chunk.
- `bulkImportFacultyAction` — requires `MANAGE_ACADEMICS`, additionally limits
  the action to `SYSTEM_ADMIN`, resolves department codes, and creates Staff
  rows in a transaction per chunk.
- Both default to dry-run, clamp chunk size to 10–250 (default 100), produce
  row errors and an error-report CSV, and emit an in-memory/process-log
  `ImportAuditEvent` using `console.info`.

`src/lib/utils/bulkImport.ts` implements an in-memory RFC-4180-style CSV
parser, column mapping, validation and error report serialization. UTF-8 BOM,
quoted cells, escaped quotes, embedded commas/newlines and CRLF/LF are handled.
XLS/XLSX input is explicitly rejected. The parser does not stream; it creates
the complete record table and normalized arrays in memory. It does not enforce
its own byte or row ceiling.

`src/lib/utils/dataProvenance.ts` checks required identifiers, duplicate keys
within a file, placeholder names for verified institutional imports, and low
name diversity. It does not provide a persisted import job or resume token.

### Current visible workflows

The student and faculty modules use `PrototypeReconciliationModal` with
browser-held prototype rows. `StudentsView` and `FacultyView` reconcile those
records by repeatedly invoking single-record create actions. No current module
screen was found calling `bulkImportStudentsAction` or
`bulkImportFacultyAction`; therefore the CSV actions are not demonstrated as
an end-user upload workflow. The modal's per-record loop is not a substitute
for a large-file import pipeline.

Admissions, academics, attendance, finance and other modules have their own
record creation or export operations, but this audit found no shared CSV bulk
import path for those entity types. Existing CSV generation in reports and
module exports is outbound export, not inbound import.

### Existing test harness

`tests/g11_demo_db_and_bulk_import.test.ts` exercises the G.11 demo-database
fixture and importer. It checks `APP_ENV=test` and that the process
`DATABASE_URL` resolves below the OS temp directory, but it does not verify
Prisma's actual `PRAGMA database_list` after connecting. It also assumes a
pre-populated demo database. It was inspected and not executed for this
milestone. A new test runner was used with an independently generated fresh
synthetic schema and an explicit `database_list` assertion.

## Capability and risk assessment

| Area | Current evidence and assessment |
|---|---|
| CSV format | Implemented; XLS/XLSX is not supported. |
| Preview/dry-run | Server action defaults to dry-run and reports validation errors; there is no integrated CSV upload UI found. |
| Row validation | Required mapped fields, basic email/date/semester checks, duplicate keys, provenance checks and relationship lookups exist. Parsing is whole-file and structural quoting errors are not comprehensively rejected. |
| Relationship resolution | Year, programme, semester and division names/codes are resolved through preloaded maps. The importer checks that a semester is under a programme by using the composite lookup, and enforces HOD programme IDs. It does not expose a general mapping/reconciliation UI. |
| Duplicate handling | Exact pre-existing identity replay is skipped; any partial/conflicting identity is rejected after the G.19.1 fix. Duplicate key races between concurrent imports are not proven safe at the action level. SQLite unique constraints can reject one chunk, but there is no explicit bounded retry protocol. |
| Write transaction | Student and enrolment for each row are in one interactive transaction per chunk. Faculty rows are also transactionally chunked. A chunk is all-or-nothing; earlier chunks are already committed if a later chunk fails. |
| `atomicAllOrNothing` | Student action suppresses all writes when pre-write validation errors exist. It does not make multiple write chunks one transaction, so a later runtime failure can leave earlier chunks committed. Do not interpret the option as whole-file atomicity. |
| Retry/recovery | Exact sequential replay can skip committed rows; demonstrated after a controlled later-chunk error. There is no durable run ID, resume checkpoint, automatic retry policy or proved recovery after lost network response/restart. |
| Audit/history | A structured event is logged to process output. There is no durable import-history record with file hash, row outcomes, chunk state or persistent initiating-user evidence. |
| Memory/request limits | Full CSV and intermediate arrays are resident in memory. No action-level byte/row limit exists. Next.js 16.4.6 documents a default 1 MB Server Action request limit; no override was found in `next.config.ts`. The 10,000-row sample was 1.32 MB and was tested by direct in-process action invocation, not by HTTP. |
| Scale | 1,000, 2,500 and 10,000 synthetic student imports were tested once each. 25,000 and larger imports were not tested. |
| Authorization | Source applies `MANAGE_ACADEMICS`, HOD programme scope for students, and SYSTEM_ADMIN-only faculty import. This batch ran mutations as a synthetic SYSTEM_ADMIN; HOD denial and forged scope tests were not freshly executed here. |

## Synthetic load and failure tests

Database:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-b299be98388a48f1a7e78a252ed68df0\g63_fixture.db`

This was generated offline from the current Prisma SQLite datamodel and
populated by the existing synthetic G.18.2 fixture generator. Test CSV rows
used unique synthetic identities and the fixture's BSCIT semester/division.
Each import used chunk size 100. RSS is a 10 ms sampled process-resident-set
size; it is an observed peak, not a profiler allocation measurement.

| Synthetic operation | Result | Time | Chunks | CSV bytes | Sampled peak RSS |
|---|---:|---:|---:|---:|---:|
| Student import, 1,000 rows | 1,000 inserted, 0 failures | 2,079 ms | 10 | 128,058 | 105 MiB |
| Student import, 2,500 rows | 2,500 inserted, 0 failures | 5,376 ms | 25 | 320,058 | 129 MiB |
| Student import, 10,000 rows | 10,000 inserted, 0 failures | 22,453 ms | 100 | 1,320,058 | 190 MiB |

Every load verified the expected Student and Enrolment counts, `PRAGMA
integrity_check = ok`, and an empty `PRAGMA foreign_key_check`. These are
single in-process synthetic runs on local SQLite. They are not repeated
percentile benchmarks, HTTP upload tests, concurrent-user benchmarks or
production performance guarantees.

Failure injection added a disposable SQLite trigger that aborted a student
insert in chunk 2 of a 20-row import. The action reported 10 inserted and 10
row failures; chunk 1 remained committed, chunk 2 rolled back. After removing
the test trigger, replay reported 10 exact duplicates skipped and inserted the
remaining 10. Final state was 20 students and 20 matching enrolments, with
integrity and foreign-key checks passing. The action-level row code was
`BATCH_ROLLBACK`; its error text was returned, while the importer does not
retain or expose a typed Prisma/SQLite error code.

### Confirmed duplicate-classification defect and correction

The baseline test inserted two synthetic students and supplied a CSV row whose
PRN matched the first while roll number and email matched the second. The old
three-independent-set check marked all three booleans true and skipped the
row as an exact replay. The analogous split employee-ID/email case did the
same for faculty.

The action now builds keyed lookups to the actual existing rows. It skips only
when all applicable identity fields match one and the same existing record;
matches spread across records return `CONFLICTING_DUPLICATE`. The fresh
post-correction test verified both cases return no insertion, no duplicate
skip and no database count change. The lookup remains linear in the returned
records plus input rows; it does not add a quadratic per-row scan.

## Test execution and history

Final targeted command, with process-level test environment and the disposable
database above:

```powershell
$env:APP_ENV = 'test'
$env:G191_TEST_DATABASE_PATH = '<fresh temp>\g63_fixture.db'
$env:DATABASE_URL = 'file:' + $env:G191_TEST_DATABASE_PATH.Replace('\','/')
node node_modules/tsx/dist/cli.mjs tests/g19_1_bulk_import_reliability.test.ts
```

Final result: **7/7 passed**:

1. Student split identity match is a conflict, not replay.
2. Faculty split identity match is a conflict, not replay.
3. 1,000-row student import and reconciliation.
4. 2,500-row student import and reconciliation.
5. 10,000-row student import and reconciliation.
6. Later-chunk rollback and retry without duplicate creation.
7. Final foreign-key and database integrity.

Failure history was preserved: the first fixture launch rejected a temporary
directory named with the wrong prefix; the initial test run then reproduced
the two duplicate-classification defects and exposed an incorrect test marker
count in the failure-injection assertion. A fresh database and corrected test
marker were used for the final 7/7 run. The source defect was fixed; the test
assertion was corrected without weakening its transaction expectations.

- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` — **PASS**, exit 0.
- Focused ESLint: `node node_modules/eslint/bin/eslint.js src/lib/actions/bulkImport.ts tests/g19_1_bulk_import_reliability.test.ts` — **PASS**, exit 0.
- Existing G.11 full suite: inspected, **NOT RUN** because its target guard does not verify the actual Prisma database list and it expects a pre-populated demo fixture; this batch used the stronger fresh-database runner instead.

## Files changed

- `src/lib/actions/bulkImport.ts` — correct student and faculty exact-replay classification for cross-record identifier collisions.
- `tests/g19_1_bulk_import_reliability.test.ts` — new guarded synthetic tests for the confirmed defect, 1k/2.5k/10k loads, later-chunk failure/retry and integrity checks.
- `docs/G19_1_BULK_IMPORT_RELIABILITY_AUDIT.md` — this report.
- `CAMPUSOS_PRODUCT_AUDIT.md` and `docs/campusos_real_erp_blueprint_and_roadmap.md` — dated addenda for the implemented importer correction and its limits.

No dependency, schema, migration, environment, database configuration,
PostgreSQL or UI change was made. Existing programmes and modules were
preserved. No commit, push or deployment occurred.

## Unresolved limitations and recommended next batch

- Actual large CSV uploads are not integrated in the current module UI.
- The current Server Action body cap prevents the tested 1.32 MB sample from
  traversing the normal Server Action request path without a separately
  approved configuration or upload architecture.
- Parsing is not streaming, and 25,000+ rows have not been measured.
- A later-chunk runtime failure leaves earlier chunks committed by design;
  there is no persistent resumable import job or durable history.
- Network interruption, process restart, concurrent duplicate imports and
  cross-process retry were not tested.
- Faculty/HOD authorization was inspected in source, not freshly exercised in
  this load suite.
- Imports of admissions, attendance, finance and other entities are not
  provided by this CSV action.

Recommended next engineering batch: design and approve an end-user import
workflow boundary that addresses request size, streaming/staging, durable job
and row status, resume/idempotency semantics, and authorized reconciliation
before adding file-upload UI. This is an architecture decision; do not claim
production-ready bulk imports from the current in-process SQLite results.

## Final preservation

The final branch and HEAD remain `main` and
`52719a471e58fb7945824fbb3d9688e2d727708d`. The latest successfully read
post-test canonical SQLite hash matched the baseline; a subsequent attempt was
blocked by an active file handle, as noted above. The final observed status is
90 tracked changed paths and 220 untracked paths. Because the initial
path-by-path untracked inventory was not retained and the final count is 40
lower, preservation of every pre-existing untracked path cannot be confirmed
from this evidence.
