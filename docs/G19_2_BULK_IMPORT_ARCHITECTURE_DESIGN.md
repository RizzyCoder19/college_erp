# G.19.2 — CampusOS Institutional Bulk Import Architecture Design

**Status: DESIGN ONLY — NOT IMPLEMENTED**  
**Date:** 27 December 2026  
**Scope:** Institutional import architecture for future approval and staged implementation.

## 1. Executive recommendation

Build a durable, database-backed import workflow around the CSV parser,
validators, relationship lookups and entity-specific write logic that already
exist. Do not send large file contents through Server Actions. Use an
authenticated streaming upload endpoint that writes to a private, non-public
staging directory; persist a job and row/chunk outcomes; and process approved
jobs with a single local worker when SQLite is the active provider.

Use the database as the authoritative job/checkpoint ledger, not as a second
copy of every uploaded row. Keep the original staged file immutable until the
job reaches a terminal state and its retention period expires. For each chunk,
write destination records, row outcomes, chunk completion and the checkpoint
in one transaction. This lets a restarted worker inspect committed outcomes
and continue without replaying already committed effects.

Start with CSV, Students and Faculty/Staff. Keep the existing parser and
validators as reusable domain code, but refactor them to consume a bounded
stream or an iterator before claiming bounded-memory support. Add later
entities only with their own validation and permission rules. Do not import
marks, results or financial transactions until the relevant institutional
policies and approval gates are defined.

For the current SQLite deployment, use local private staging plus one
database-backed worker and one active writer. This avoids paid queue or object
storage infrastructure. It is a single-host design, not a multi-instance
availability design. If the project later adopts PostgreSQL, retain the same
job/outcome model and transaction boundary, then separately validate worker
claim concurrency and provider behavior. PostgreSQL is not a substitute for
idempotency or validation.

## 2. Existing architecture assessment

### CSV parsing and validation

`src/lib/utils/bulkImport.ts` provides `parseCsvTable`, column mappings,
student/faculty normalization and `buildErrorReportCsv`. It handles a UTF-8
BOM, quoted cells, escaped quotes, embedded commas/newlines and CRLF/LF. It
currently receives a complete string, creates full `records`, `rows`, and
normalized arrays in memory, and does not itself enforce byte or row limits.
XLS/XLSX are explicitly rejected because no spreadsheet parser dependency is
approved.

`src/lib/utils/dataProvenance.ts` checks required identifiers, duplicates
within a batch, placeholder names for verified institutional input, and low
name diversity. It is useful validation logic but is not a durable job or
recovery mechanism.

### Server actions, authorization and writes

`src/lib/actions/bulkImport.ts` exposes:

- `bulkImportStudentsAction` — calls `requirePermission("MANAGE_ACADEMICS")`,
  derives programme scope through `getProgrammeScope`, resolves academic year,
  programme, semester and division from database records, checks existing
  identities, and creates Student plus Enrolment rows in a Prisma transaction
  per chunk.
- `bulkImportFacultyAction` — requires the same permission and additionally
  restricts the operation to `SYSTEM_ADMIN`; it resolves department codes and
  creates Staff rows in a transaction per chunk.

Both default to dry-run and clamp chunk sizes to 10–250, with a default of
100. The student path uses `atomicAllOrNothing` to suppress all writes when
pre-write validation errors exist; it does not make multiple chunks one
whole-file transaction. If a later chunk fails, earlier committed chunks stay
committed. G.19.1 demonstrated this behavior and sequential replay, but not
restart recovery or concurrent job safety.

The current action accepts all CSV text as an argument. The G.19.1 report
records that the tested 10,000-row input was 1,320,058 bytes and was invoked
in-process, not sent through HTTP. Next's configured default Server Action
body limit is 1 MB; `next.config.ts` has no override. The module screens do
not call these CSV actions: `StudentsView.tsx` and `FacultyView.tsx` use
`PrototypeReconciliationModal` and call single-record actions in a browser
loop. The current CSV capability is therefore not a delivered upload workflow.

### Duplicate handling, audit and persistence

The G.19.1 correction now classifies an existing row as an exact replay only
when the identity fields match one and the same existing record. A split
PRN/roll/email or employee-ID/email match is a conflict. This fixes the
confirmed cross-record duplicate-classification defect. It does not create a
durable import-run identity: a separate job can still encounter a database
unique constraint or a race with another job.

The action emits a structured `ImportAuditEvent` through `console.info`. No
durable import-run, file hash, mapping version, row outcome, approval record,
chunk checkpoint or job history is stored. `buildErrorReportCsv` reuses the
project CSV writer, which is intended to neutralize spreadsheet formula
injection. The generated report can contain identifiers and must remain
available only to authorized users.

### Current data model and constraints

The existing schema has useful relational foundations in
`prisma/schema.prisma`:

- `Student` has unique `rollNumber`, `prn`, and `email` fields.
- `Staff` has unique `employeeId` and `email` fields and a required
  `departmentId` relation.
- `Enrolment` requires Student, AcademicYear, Programme, Semester and Division
  relations and has a unique `(studentId, academicYearId, semesterId)` key.
- `Programme` belongs to Department; Semester belongs to Programme; Division
  belongs to Semester.
- `UserAccount` is the existing actor identity and can relate to Staff or
  Student identities.
- Admission models and operational records have their own lifecycle fields
  and relations; they should not be treated as generic roster rows.

These existing constraints remain the final integrity boundary. Import
validation should explain violations before confirmation, but the worker must
still handle database constraint races at write time.

## 3. Current limitations

| Area | Current state | Architecture consequence |
| --- | --- | --- |
| Upload path | CSV text argument to a Server Action; no connected bulk upload screen | Large files exceed the documented default request body limit; no upload progress or private staging lifecycle |
| Parsing | Full file and intermediate arrays in memory | Memory grows with the source and normalized dataset; current measured 10k run sampled 190 MiB RSS |
| Supported format | UTF-8 CSV only | Excel must be exported to CSV or wait for a separately approved parser |
| Job persistence | None | No durable status, approval, history, lease, retry, or restart recovery |
| Transactions | One transaction per chunk | A later chunk failure leaves prior chunks committed; no safe whole-file rollback |
| Retry | Sequential exact identity match can skip existing records | No persisted checkpoint or proof after lost response; concurrent submissions are untested |
| Audit | Process log event | Not durable or searchable after process/log retention ends |
| Authorization | Current actions enforce action-level permission and server-side scope | New upload/status/download endpoints must independently enforce the same scope and ownership |
| Entity scope | CSV actions cover Student and Faculty only | Other entities require distinct dependency and lifecycle validation |
| Scale evidence | One synthetic run each at 1k, 2.5k and 10k; no HTTP test | No 25k/100k, concurrent, repeatability, or request-path evidence |

The G.19.1 timings (2.079 s, 5.376 s, and 22.453 s respectively) are single
in-process SQLite runs, not percentiles or service-level guarantees. They are
useful baselines only for the same test setup.

## 4. Proposed system architecture

```mermaid
flowchart LR
  U[Authorized user] --> UI[Import workspace]
  UI -->|create job + metadata| API[Authenticated import API]
  UI -->|stream CSV bytes| API
  API --> FS[Private staging storage]
  API --> DB[(Import job ledger)]
  DB --> W[Single SQLite import worker]
  FS --> W
  W --> V[Streaming parse, map, validate, resolve]
  V --> DB
  W -->|bounded chunk transaction| ERP[(Existing ERP tables)]
  W --> DB
  UI -->|authorized polling| API
  API --> UI
  UI -->|authorized error export| API
```

### Component responsibilities

1. **Import workspace:** category, file, mapping, preview, explicit approval,
   progress, results and history. It does not decide authorization.
2. **Import API:** authenticates each operation; creates a job; streams a
   bounded file to private staging; calculates and records its SHA-256; checks
   ownership/scope for status, approval, cancellation and report access.
3. **Private staging store:** keeps immutable source bytes under a server
   generated opaque key, outside `public/`, the repository, and the SQLite
   database file. Never accept a client path. The filename is display metadata
   only.
4. **Import service:** category-specific mapping, validation, relationship
   resolution, conflict classification and transaction construction. Reuse
   existing parsing/validation rules after refactoring their input to stream
   safely.
5. **Job ledger:** durable lifecycle, actor, scope, file metadata, approval,
   attempts, counts, row outcomes and chunk checkpoints.
6. **Worker:** claims only eligible jobs, processes one active write job for
   SQLite, renews a lease, records progress and stops between chunks on
   cancellation. A server restart leaves durable work for the worker to
   reclaim after lease expiry.

## 5. Import lifecycle and state machine

Recommended job states (stored as validated strings for provider portability;
allowed transitions are enforced in service code and reviewed in tests):

```mermaid
stateDiagram-v2
  [*] --> UPLOADING
  UPLOADING --> UPLOADED: complete stream + hash
  UPLOADING --> UPLOAD_FAILED: size, transport, or storage failure
  UPLOADED --> VALIDATING
  VALIDATING --> PREVIEW_READY: structural validation completed
  VALIDATING --> VALIDATION_FAILED: unusable file or mapping
  PREVIEW_READY --> AWAITING_APPROVAL: policy requires second approver
  PREVIEW_READY --> APPROVED: authorized confirmation
  AWAITING_APPROVAL --> APPROVED: authorized independent approval
  AWAITING_APPROVAL --> REJECTED: approver rejects
  PREVIEW_READY --> CANCELLED: user cancels before writes
  APPROVED --> QUEUED
  QUEUED --> PROCESSING: worker lease acquired
  PROCESSING --> COMPLETED: all eligible rows committed
  PROCESSING --> COMPLETED_WITH_ERRORS: terminal row errors remain
  PROCESSING --> RETRY_WAIT: retryable infrastructure failure
  RETRY_WAIT --> QUEUED: bounded retry due
  PROCESSING --> FAILED: retry limit exhausted or permanent failure
  PROCESSING --> CANCEL_REQUESTED: user requests cancellation
  CANCEL_REQUESTED --> CANCELLED: no rows committed
  CANCEL_REQUESTED --> CANCELLED_PARTIAL: prior chunks committed
  UPLOAD_FAILED --> EXPIRED
  VALIDATION_FAILED --> EXPIRED
```

`PREVIEW_READY` binds to the file hash, mapping, category, schema/validator
version, and server-derived scope snapshot. Changing the file or mapping
requires revalidation; it must not reuse an old approval. An approval is an
explicit actor action, not a client-submitted status value. Where maker-checker
approval is required, the confirmer must differ from the initiator.

Terminal success can still contain row-level rejected or duplicate outcomes,
so `COMPLETED_WITH_ERRORS` is distinct from infrastructure `FAILED`. A job
does not change an existing ERP record merely because a row was imported.

### Row outcomes

Use durable per-row outcomes such as `VALIDATED`, `REJECTED`,
`DUPLICATE_SKIPPED`, `CONFLICT`, `COMMITTED`, `FAILED_RETRYABLE`, and
`FAILED_FINAL`. Preserve a stable source row number, error code, field path,
safe message, and (when available) destination type/ID for authorized
reconciliation. Do not copy full source rows into logs. Limit or mask
identifiers in routine UI/log output; authorized row-level error export can
show the minimum identifier required to resolve the row.

## 6. File handling and processing strategy

### File handling options

| Option | Advantages | Limits / risks | Recommendation |
| --- | --- | --- | --- |
| Direct Server Action with `csvText` | Reuses current API shape | Body limit, full buffering, no durable upload boundary | Do not use for large imports |
| Dedicated endpoint using `request.formData()` | Familiar browser upload | Often buffers file before application processing; not sufficient to claim streaming | Suitable only for small bounded files if measured |
| Dedicated authenticated endpoint consuming the raw request stream | Bounded byte handling; can hash and write incrementally without a new queue | Requires explicit metadata/job creation and careful stream failure cleanup | Recommended for initial CSV path |
| Private local staging | No recurring vendor cost; matches single-host SQLite | Tied to one host/volume; backup, permissions and disk capacity matter | Recommended initial option |
| Object storage | Multi-instance and durable storage options | Cost, credentials, lifecycle and network dependencies | Defer until multi-host need and owner approval |

Recommended upload sequence: create an authorized job with category and
mapping draft; stream raw CSV bytes to an opaque staging key; reject once the
configured byte ceiling is crossed; calculate SHA-256 during the write; fsync
and atomically finalize the staged file; then transition `UPLOADING` to
`UPLOADED`. A failed stream leaves an incomplete temporary object that is
never processed and is removed by a bounded cleanup task after checking job
state.

Use a configurable initial file cap (proposed 50 MiB, subject to measurement),
row cap and column cap. Reject malformed UTF-8, empty/duplicate headers,
unclosed quotes, excessive field length, NUL/control characters where not
allowed, and unsupported format. The 50 MiB proposal is a policy/configuration
decision, not a benchmark result. XLS/XLSX remain out of the first version;
zip-bomb and formula-bearing workbook handling need their own parser/security
review before adding support.

Staging path configuration must be server-only, absolute, outside the repo and
outside static serving, with restrictive OS ACLs. Store an opaque storage key,
not an arbitrary path supplied by the client. Require appropriate host disk
encryption and retention controls; do not claim application-level encryption
without a separately designed key-management path. Delete source files after
terminal retention expiry while keeping the minimal audit manifest and row
outcomes for the approved retention period.

### Parsing and validation

Use a streaming CSV state machine that preserves quote state across stream
chunks and emits one bounded batch at a time. Validate headers/mapping first;
then validate row values, duplicates within the file, relationship references
and server-derived scope. Preload only bounded lookup dictionaries when
practical; for very large reference sets, use indexed batched queries and
cache only immutable lookup data for the job. Do not load all ERP students or
all normalized input rows merely to perform duplicate checks.

The preview must classify `ready`, `rejected`, `exact duplicate`, and
`conflict` separately. It should show total counts and representative errors,
with a downloadable complete error report. A mapping change, source hash
change, authorization-scope change, or validator version change invalidates
the preview and approval.

## 7. Database design proposal

These are proposed models only. No Prisma model or migration is created in
G.19.2. Existing `UserAccount`, Student, Staff, Programme, Department,
AcademicYear, Semester, Division and entity constraints should be reused.

### `ImportJob`

| Proposed field | Purpose |
| --- | --- |
| `id` | Opaque stable job identifier returned to the authorized initiator |
| `entityType` | Selects a category-specific handler such as STUDENT or FACULTY |
| `status` | Job lifecycle state; validated against the transition table |
| `requestedByUserId` | FK to `UserAccount`; records the initiating account |
| `approvedByUserId`, `approvedAt` | Optional approval evidence; separate actor when maker-checker applies |
| `sourceFileName` | Sanitized display filename only |
| `sourceStorageKey` | Server-generated opaque key for the private immutable staged file |
| `fileSha256`, `fileByteLength` | Integrity, preview binding, duplicate investigation and storage audit |
| `mappingJson` | Column-to-field mapping; versioned and never treated as authorization |
| `scopeSnapshotJson` | Audit snapshot of server-derived programme/department scope at preview; revalidated before approval and execution |
| `validatorVersion` | Identifies rules used to build the preview |
| `idempotencyKey` | Unique key for one confirmed job submission, not a global file-hash dedupe key |
| `totalRows`, `readyRows`, `rejectedRows`, `insertedRows`, `duplicateRows`, `conflictRows` | Durable summary counters reconciled from row outcomes |
| `nextRowNumber` | Checkpoint for the next source row requiring processing |
| `chunkSize` | Persisted processing batch size so resume uses the same plan |
| `attemptCount`, `lastErrorCode` | Bounded retry accounting and safe diagnostic classification |
| `leaseOwner`, `leaseExpiresAt` | Lets a worker claim and recover stale work without trusting a client |
| `cancelRequestedAt`, `cancelledAt` | Records cancellation request and safe stop point |
| `createdAt`, `validatedAt`, `startedAt`, `completedAt`, `expiresAt` | Lifecycle, retention and operational timing |

`requestedByUserId` and approver fields should use named relations to
`UserAccount` with restrictive deletion behavior (audit rows must not vanish
when an account is disabled). Disable accounts instead of deleting identities
referenced by import history. Scope JSON is evidence, not a grant: the worker
must re-check that the actor/job is still authorized before execution and
must stop for review if the governing scope changed.

### `ImportRowOutcome`

| Proposed field | Purpose |
| --- | --- |
| `id` | Stable row outcome identifier |
| `jobId` | FK to `ImportJob` with cascade only if retention policy explicitly permits deleting all job evidence together |
| `rowNumber` | 1-based source row; unique with `jobId` for deterministic replay |
| `status` | Row state such as REJECTED, DUPLICATE_SKIPPED, CONFLICT, COMMITTED |
| `errorCode`, `fieldPath`, `safeMessage` | Machine-readable and user-readable validation/write result without raw stack traces |
| `targetType`, `targetId` | Optional reconciliation pointer; polymorphic and therefore not relied on as a relational FK |
| `updatedAt` | Outcome update and report generation time |

Required uniqueness: `(jobId, rowNumber)`. Keep raw row payload out of this
table to reduce duplicate PII. If a future recovery design requires mapped
payload persistence, document and approve its encryption, access and retention
separately. Row-result export is authorized against the parent job.

### `ImportChunk`

| Proposed field | Purpose |
| --- | --- |
| `id` | Stable chunk execution identifier |
| `jobId`, `chunkNumber` | Parent and deterministic sequence; unique together |
| `firstRowNumber`, `lastRowNumber` | Source range owned by the chunk |
| `status` | CLAIMED, COMMITTED, RETRY_WAIT, or FAILED |
| `attemptCount`, `workerId`, `leaseExpiresAt` | Worker recovery and bounded attempt tracking |
| `insertedCount`, `duplicateCount`, `errorCount` | Reconciliation totals for that chunk |
| `startedAt`, `completedAt`, `lastErrorCode` | Operational evidence without secret or source-row dumps |

The chunk ledger is justified because G.19.1 observed partial completion across
chunks. Each chunk's destination writes, row outcome updates, chunk COMMITTED
state and job cursor advance must commit atomically. A failed chunk is marked
failed/retryable in a separate short transaction after its destination
transaction rolls back. Reconcile job counters from committed chunk/row
outcomes rather than trusting counters alone.

### Constraints and indexes

- Unique `ImportJob.idempotencyKey` for one user-confirmed submission.
- Index jobs by `(status, createdAt)` for worker polling and history filters;
  index `(requestedByUserId, createdAt)` for user-visible history.
- Unique `(ImportRowOutcome.jobId, rowNumber)` and index
  `(jobId, status, rowNumber)` for resume and error reports.
- Unique `(ImportChunk.jobId, chunkNumber)` and index
  `(status, leaseExpiresAt)` for worker claims/recovery.
- Restrict destructive deletion of referenced users and avoid cascading
  deletion of completed import evidence by default. Retention cleanup must
  follow explicit policy and remove private files before/with their metadata
  in a verifiable order.
- Destination unique constraints remain authoritative (Student PRN/roll/email,
  Staff employee ID/email, and entity-specific constraints). Add no schema
  indexes without query-plan evidence in the later implementation stage.

## 8. Job recovery, retries, cancellation and rollback

### Chunk transaction and restart recovery

1. Worker claims a `QUEUED` job with a conditional state/lease update and
   validates current actor, approval and scope. SQLite design permits one
   active writer; do not launch parallel writer workers against the same file.
2. Worker reads the next source range from the immutable file and computes
   row operations. It does not trust preview-provided IDs or values.
3. In one transaction: create the destination records/relations for eligible
   rows; record row outcomes; mark chunk committed; advance job cursor and
   aggregate counters.
4. On process death before commit, the transaction rolls back and the lease
   eventually expires. On death after commit, the persisted chunk and row
   outcomes cause recovery to start after that chunk.
5. If the client loses the response, the client queries the job by its
   authorized ID and reads persisted state; it does not submit another
   independent import.

The exact implementation must test the database/provider behavior around the
lease and transaction boundary. Do not claim recovery until fault-injection
tests kill the worker before and after commit and verify persisted state.

### Retry classification

- Retry only classified transient database/worker/storage failures, with a
  small bounded attempt count, backoff and jitter.
- Do not retry invalid rows, missing relationships, permission denial,
  conflicting duplicate identity, changed preview, approval failure, or
  business validation failures.
- Resolve any uncertain commit by reading durable chunk and row outcomes
  before retrying.
- Preserve the failed chunk's row range and error category; do not convert an
  unrecognized exception into success.
- After a configured exhaustion count, mark the job `FAILED` and allow an
  authorized operator to review/requeue only after state reconciliation.

### Cancellation and correction

Cancellation is accepted during upload, validation or between chunks. A
currently executing database transaction is allowed to finish or roll back;
it is not interrupted halfway. The terminal state reports whether zero or
some records had already committed. Cancelling a partial import never deletes
created students, staff or related records automatically. A future rollback
or compensation workflow must inspect downstream references, be separately
authorized and produce its own audit trail. Financial, exam and attendance
records must use their module correction workflows, not generic import undo.

## 9. Idempotency and duplicate strategy

Use three separate concepts:

1. **Upload/job submission idempotency:** a random confirmation token is bound
   to actor, category, file hash, mapping version and scope snapshot. A unique
   database key ensures a repeated confirmation returns the same job. File
   hash alone must not globally suppress a later intentional import.
2. **Row replay idempotency:** `(jobId, rowNumber)` has one durable outcome.
   A retry of the same job reads the prior outcome and cannot repeat its
   committed effect.
3. **Business identity uniqueness:** existing database unique constraints
   and category-specific identity comparison protect against a second job or
   another workflow. Exact same-record match may be reported as duplicate;
   partial or cross-record identity matches are conflicts requiring review.

Within a source file, validation detects duplicate keys before approval. At
write time, a unique-constraint collision is re-read and classified against
the specific entity keys. Do not blanket-retry or silently drop a collision.
Concurrent attempts from two jobs must yield one committed entity and an
explicit duplicate/conflict outcome for the other, proven on each supported
provider.

## 10. Authorization and security model

- Authenticate every create, upload, preview, approve, cancel, status, result
  and download request on the server. Hidden UI controls are not a boundary.
- Derive role and programme/department scope from the authenticated account
  and current server-side assignments. Never trust client-supplied role,
  `programmeId`, `departmentId`, HOD scope or target record IDs.
- Persist the initiating account and a scope evidence snapshot, but re-check
  current authorization at approval and before each execution/resume. If
  permissions changed, pause for review rather than broadening the job.
- Keep student imports scoped to the server-authorized programme set. Current
  importer already checks programme scope. Preserve all programme records;
  BSCIT, BSCDS-AI and BSCCS are validation priorities, not an allowlist.
- Faculty/Staff import is currently SYSTEM_ADMIN-only. Keep that rule until a
  separately authorized policy change.
- Define separate category/action permissions for each new handler. Faculty,
  student and HOD self-service roles should not gain general import authority.
- Require explicit confirmation after preview. For high-impact categories,
  determine whether independent maker-checker approval is required before
  implementation; do not invent that institutional policy.
- Validate file bytes and format, not just filename or MIME. Enforce byte,
  row, column, cell and processing limits; reject malformed encoding and
  structurally invalid CSV. Do not execute formulas or evaluate cell values.
- Escape formula-leading cells in downloadable CSV errors (existing CSV
  helper should be retained and covered by tests). Avoid raw input, passwords,
  or full stack traces in logs.
- Use opaque staged keys, deny static serving, prevent path traversal, enforce
  restrictive filesystem ACLs and verify the resolved storage path remains
  under the configured private root.
- Apply the same job ownership and scope filters to previews, history, error
  downloads and cancellation. A job ID is not authorization.
- Rate-limit job creation and bound concurrent uploads/queued storage. Add
  stale-file cleanup with a dry-run/manifest and audit trail before deletion.
- Record actor, role at action time, scope snapshot, file hash, category,
  mapping/validator version, confirmation/approver, timestamps and row
  outcomes. Retention, privacy access, and rejected-row retention require
  institutional policy.

## 11. Entity and module coverage plan

Each entity needs its own handler, permission matrix, dependency order,
identity keys, status rules, transaction group and approval requirements.
Do not expose one generic “import any model” operation.

| Category | Dependencies and validation | Initial design boundary |
| --- | --- | --- |
| Students | Programme, academic year, semester, division; unique PRN, roll number and email; active/archived status and enrolment relationships | First pilot after durable job infrastructure; current `MANAGE_ACADEMICS`/server scope is reused and freshly tested |
| Faculty/Staff | Department, employee ID, email, category and dates; staff/account identity matching | First or second pilot; preserve current SYSTEM_ADMIN-only action until authority changes are approved |
| Admissions | Applicant, application number, year/programme, stage, counsellor, duplicate applicant resolution and conversion relationships | Import application records without auto-converting or deciding admission; stage-transition and decision policy remain authoritative |
| Academic structures | Department/programme/year/semester/division/subject dependencies, uniqueness, timetable assignments and existing references | Admin-only controlled setup; load dependency order and avoid rewriting historical structures |
| Enrolments/progression | Student, year, programme, semester, division; source/destination consistency and valid lifecycle | Separate handler; use existing progression service/rules rather than direct unrestricted enrolment writes |
| Attendance | Student/enrolment/session/subject/date, record state, duplicate session-student key, finalization status | No generic edits to finalized records; corrections use attendance workflow and audit |
| Timetable/teaching assignments | Staff, subject, division, year, day/time, collision checks and nullable relation behavior | Import setup plans only after assignment/scheduling validation; detect conflicts before writes |
| Examinations and marks | Exam session, assessment component, student enrolment, marks scale, submission/moderation/approval/publication lifecycle | No mark/result import until official grading and approval rules are confirmed; never auto-publish |
| Finance | Fee structure/year/programme, invoice and receipt identities, exact-money representation, accounting reconciliation and audit | Block generic financial imports until finance policy, reconciliation and dedicated approval/rollback rules are approved |
| Notices/communications | Author, audience scope, programme/year targeting, publication, revisions and acknowledgement behavior | Import drafts only unless an authorized publisher explicitly approves publication; preserve revision and audience rules |
| Future datasets | Explicit dependency graph, schema version, identity and permission contract | Require a category-specific design review; no reflective ORM model import |

All currently supported programmes remain available. The strategic three are
used for deepest workflow validation, not as a system-wide restriction.

## 12. UI workflow specification

Design a focused workspace in the existing CampusOS visual language (navy and
crimson, readable dense data, selective glass, clear hierarchy), not a grid of
generic cards:

1. **Choose category:** show permission and prerequisites before file choice.
2. **Select file:** state accepted UTF-8 CSV shape, byte/row limits, template
   download and privacy/retention note; show upload progress and cancellation.
3. **Map columns:** auto-suggest headers, show required/optional fields, save
   a user-scoped mapping template and expose unresolved columns clearly.
4. **Resolve references:** show valid programme/year/department/division
   matches using server-resolved records; the user selects among authorized
   choices, but submitted IDs are revalidated server-side.
5. **Preview:** concise summary counts, conflict vs exact duplicate
   categories, representative row errors and a sortable/searchable row table.
6. **Confirm:** present target category/scope, file hash suffix, counts, and
   whether partial completion is possible. Require an explicit confirm action
   and second approver where policy requires it.
7. **Progress:** show job status, committed rows, rejected rows, chunk
   progress and last update. Poll with bounded interval/backoff or use an
   existing supported push channel; do not refresh the full dataset per row.
8. **Results/history:** show completed, partial, cancelled and failed states;
   allow authorized error CSV download and job inspection. Provide resume or
   requeue only when durable state proves it safe.

Empty, malformed-file, expired-stage, forbidden-scope, worker-offline,
partial-completion and storage-full states need explicit user messages. Do not
show “success” when only some chunks committed.

## 13. SQLite implementation considerations

- SQLite permits one writer at a time. Use one import worker per database and
  serialize write chunks; validation can be read-only and bounded.
- Keep chunk transactions short and bounded. Do not hold a transaction open
  while receiving or parsing a file.
- Job claim and lease updates must be conditional and transactional. A stale
  worker must not continue after losing its lease; verify lease before each
  chunk commit.
- Enable/verify foreign keys using the existing database connection setup;
  test all target paths on the actual test connection.
- Test WAL/checkpoint and `SQLITE_BUSY` behavior with controlled independent
  connections; do not assume the G.19.1 single-worker runs predict lock
  behavior.
- SQLite and filesystem staging are separate durability domains. On restart,
  reconcile job state with file existence/hash and mark missing or mismatched
  files as failed/reviewable; never process a different file at the same key.
- Back up the staging directory only if retention/backup policy requires it;
  protect it as sensitive data. Restore tests must verify staged-file/hash
  alignment as well as database state.
- Do not add a new DB file to production or modify `dev.db` during design.
  Future tests must use guarded fresh disposable databases and `PRAGMA
  database_list` checks.

## 14. Future PostgreSQL compatibility

Keep job transitions, row outcomes, and destination operations in Prisma or
provider-neutral repository methods where possible. Use portable scalar
types, explicit unique constraints, FK relations, bounded transactions, and
conditional state updates. Avoid SQLite-only `INSERT OR IGNORE`, implicit
collation assumptions, file-path semantics in database rows, and reliance on
Prisma error text for conflict classification.

The local worker and private file store remain host-local; a future
multi-instance deployment may require shared/object storage and a worker
claim strategy. PostgreSQL could support concurrent read/worker activity, but
the team must validate isolation, claim leases, constraint errors, collation,
timestamps, transaction retries, and restore behavior. The existing G.17
PostgreSQL staging exercise does not establish application-import compatibility
or performance.

## 15. Proposed performance targets and load-test plan

These are proposed acceptance targets, not current results. Establish and
record a named baseline machine, Node/Prisma/SQLite versions, database mode,
data distribution, and cold/warm conditions before using them as release
gates.

| Workload | Proposed single-job target | Measurement conditions |
| --- | --- | --- |
| 1,000 rows | Complete preview plus apply in ≤10 s | 5 runs; report p50/p95; no injected failures |
| 2,500 rows | ≤20 s | Same fixed synthetic schema/data and hardware |
| 10,000 rows | ≤60 s | HTTP upload and worker path, not direct function invocation |
| 25,000 rows | ≤180 s | Worker path; report upload and apply separately |
| 100,000 rows | ≤15 min where dataset size/file cap permits | Capacity test; not an ordinary interactive request |

Additional proposed gates:

- Peak worker RSS no more than 256 MiB for the 100k test on the declared
  baseline machine, excluding a separately recorded fixed server baseline;
  if the existing environment cannot meet this, report measured limits and
  obtain an approved target rather than weakening the test silently.
- Parse/validate in bounded batches (target up to 500 rows per in-memory
  batch); write chunks start at 100, test 50/100/250 and choose based on
  transaction p95, lock waits and throughput.
- p95 chunk write transaction under 2 seconds in the controlled local test;
  no unbounded lock wait and no lost/duplicated rows.
- SQLite: at most one active writer; multiple uploads may validate/queue, but
  a second write job waits and receives truthful progress.
- Progress becomes visible within 2 seconds of a committed chunk or at least
  every 10% of work, whichever occurs first.
- Restart recovery: after worker restart, an eligible job resumes within 60
  seconds; every committed chunk is recognized, no row is applied twice, and
  final DB/row-outcome reconciliation is exact.
- Inject failures before and after chunk commit, disk-full/upload interruption,
  process termination, `SQLITE_BUSY`, duplicate collision, invalid FK and
  cancelled jobs. Verify no orphaned Student/Enrolment pairs and reconcile
  actual entity rows to job outcomes.
- Run at least five repeat runs per performance point; report p50/p95 and
  memory samples. Separate upload, validation, waiting, DB write and report
  generation time.

G.19.1 measured one run each at 1k/2.5k/10k, with 2.079/5.376/22.453 seconds
and sampled RSS 105/129/190 MiB. Those are not repeated percentile results.
They do not establish the proposed acceptance targets.

## 16. Implementation phases and dependencies

1. **Policy and boundary decisions:** confirm file/row caps, staged-file and
   audit retention, first categories, approval model, privacy treatment,
   cancellation semantics, and finance/exam exclusions. No schema changes.
2. **Provider-neutral domain design:** formalize state transitions, error
   taxonomy, idempotency and reconciliation contracts; preserve current
   student/faculty validators and the G.19.1 duplicate fix.
3. **Schema and private staging approval:** separately authorize Prisma models
   and migration design, storage root/ACLs, backup/retention, and worker
   process operation. Do not add models before this gate.
4. **Reliability foundation:** create job/upload/status API, durable ledger,
   authorized error retrieval, private file cleanup and single SQLite worker.
5. **Pilot categories:** implement Students first; then Staff after permission
   review. Build the new upload/mapping/preview UI as a distinct Antigravity
   presentation responsibility, keeping server authorization and contracts
   owned here.
6. **Failure and scale acceptance:** fresh disposable SQLite tests for all
   proposed fault points, role/scope tests, large datasets, concurrency and
   exact reconciliation. Do not use canonical `prisma/dev.db`.
7. **Additional categories:** add each entity only after its dependency,
   lifecycle, audit and approval matrix is approved. Finance, marks/results,
   attendance corrections and historical reconstruction require separate
   institutional policy and validation gates.
8. **PostgreSQL provider validation:** when separately authorized, test the
   same job state, chunk and recovery invariants on the isolated PostgreSQL
   staging database; do not infer from SQLite success.

## 17. Risks, trade-offs and decisions requiring approval

| Decision / risk | Recommendation | Approval or evidence needed |
| --- | --- | --- |
| Private local staging vs object storage | Start with local restricted storage for a single-host SQLite deployment; do not provision paid services | Confirm deployment topology, disk capacity, backup and ACL owner |
| File cap | Propose 50 MiB initially and enforce a row/column cap too | Measure representative CSVs and approve operational limit |
| Job models and migrations | Durable DB ledger is needed for real resume/history | Separate schema/migration authorization and disposable rehearsal |
| Worker process | One worker for SQLite; persistent local Node process, no external queue | Confirm service supervision/start/stop/health conventions |
| Whole-file atomicity | Recommend chunk-atomic, explicitly partial-capable imports with truthful counts | Institutional owner confirms when partial completion is acceptable; all-or-nothing categories may need a separate stage-and-promote design |
| Maker-checker | Require independent approval for categories designated high impact | Institution defines who may approve which categories |
| PII retention | Keep source short-term and outcomes minimal; remove staged file after approved retention | Privacy/records authority sets retention, access and deletion rules |
| Finance and examination imports | Exclude from initial writer; keep current financial/result lifecycles | Finance/exam policy and accounting/result reconciliation decisions |
| Spreadsheet support | CSV first, continue rejecting XLS/XLSX | Approve a dependency and security review only if spreadsheet support is required |
| Multi-host availability | Local file storage and SQLite worker are single-host | Revisit object storage/shared queue only if a measured deployment need exists |
| Future provider choice | Keep domain contracts portable, validate PostgreSQL separately | Live provider-specific tests, not schema validation alone |

## Final scope and repository evidence

This milestone is design-only. No Prisma schema, migration, environment,
application, PostgreSQL, database, dependency, or UI change was made. No test
or benchmark was run for G.19.2. The report was based on source inspection and
the retained G.19.1 evidence; historical test results were not independently
repeated.

Pre-report baseline:

- Branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- Full working-tree status: 353 entries (90 tracked changed paths, 263
  untracked file paths), before adding this report.
- Canonical `prisma/dev.db` hash: unavailable in this check because Windows
  reported that another process was using the file. No process was stopped.
  The last recorded successful hash in G.19.1 matched the established
  baseline, but that is not a fresh G.19.2 measurement.

After adding this report, the only intended status-count change is one new
untracked report file. No other file was intentionally changed.

## Next gate

Review this design and decide the first categories, storage and retention
policy, upload limits, approval rules and schema/worker authorization boundary.
Only after those decisions should G.19.3 implementation be authorized.

## G.19.6 implementation follow-up — 28 December 2026

The G.19.6 follow-up added a one-shot server-side processor for approved
Student and Faculty jobs. It rechecks authorization, scope, approval and file
integrity; writes Student+Enrolment or Staff records in fenced chunks; and
persists final row outcomes/checkpoints atomically. Targeted disposable SQLite
tests covered retries, stale-worker fencing, cancellation boundaries and
1k/10k/25k synthetic Student workloads. No worker service, import UI, schema
migration or PostgreSQL application integration was introduced. See
`docs/G19_6_STUDENT_FACULTY_IMPORT_PROCESSING_REPORT.md` for test evidence and
remaining limitations, including the memory-heavy G.19.5 preview pass.

## G.19.5 implementation follow-up — 28 December 2026

The next stage added an authorized server-side preview/mapping endpoint over
the private G.19.4 CSV stream. It retains a ten-row sample for the initial
preview, validates mapped rows against existing Student/Staff identity rules,
resolves current programme/year/semester/division/department records, batches
existing-identity lookup, and atomically persists mapping, row outcomes,
counts and the fingerprint. Student scope is re-derived from the authenticated
actor; faculty preview remains SYSTEM_ADMIN-only. No destination records are
written. Validation was exercised on isolated 1k, 10k and 25k synthetic files;
the exact results and limitations are in
`docs/G19_5_IMPORT_PREVIEW_MAPPING_REPORT.md`.

## G.19.4 implementation follow-up — 28 December 2026

The subsequent G.19.4 work implemented an authenticated CSV staging route and
private streaming storage against the G.19.3 ledger. It adds file format,
validation-code and upload-time metadata; an upload is accepted only for an
existing `UPLOADING` job. Category and current job access are rechecked from
the persisted account. A changed file is not accepted after preview or
approval; the existing preview fingerprint is cleared when file metadata is
associated. Status verifies staged bytes, while cancellation/expiration clears
the ledger reference before unlinking the file.

The default upload limits are 50 MiB and 25,000 data rows, configurable through
`CAMPUSOS_IMPORT_MAX_FILE_BYTES` and `CAMPUSOS_IMPORT_MAX_ROWS`. These are
engineering defaults, not institutional retention or size policy. The storage
root uses `CAMPUSOS_IMPORT_STORAGE_DIR`; production startup fails closed when
it is unset. G.19.4 does not add a retention worker, file download, row-to-ERP
processor, or user interface. A clean disposable SQLite migration and 14
targeted checks passed; no PostgreSQL or browser integration was tested. See
`docs/G19_4_PRIVATE_FILE_STAGING_REPORT.md` for the evidence and limitations.

## G.19.7 implementation follow-up — bulk import workspace

The workspace is integrated at `/modules/imports` with authenticated job
creation/history/status and lifecycle actions, Student and SYSTEM_ADMIN-only
Faculty flows, CSV templates, upload progress, mapping, bounded issue paging,
approval and queue/cancel controls. Job ownership, authorization and scope
remain server-derived. Queueing does not invoke the one-shot processor; without
a managed worker the truthful state is waiting for a worker. Targeted disposable
SQLite route acceptance and G.19.4–G.19.6 regression runs passed, along with
TypeScript and focused ESLint. Manual Brave acceptance and a dedicated isolated
preview were not established. See
`docs/G19_7_BULK_IMPORT_WORKSPACE_REPORT.md` for exact evidence and limits.
