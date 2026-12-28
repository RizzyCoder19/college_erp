# CampusOS PostgreSQL migration acceptance plan

## Scope and current evidence

The candidate is an offline PostgreSQL baseline derived from the current
Prisma datamodel plus custom SQL. It has not been applied to PostgreSQL.
SQLite history is not directly executable on PostgreSQL. The canonical
`prisma/dev.db` must remain unchanged and is excluded from migration.
Use only an explicitly approved synthetic snapshot and a dedicated staging target.

## Baseline comparison

The 14 SQLite migration files were replayed in an in-memory SQLite database.
Static comparison with the candidate found 65 matching tables, matching column
sets and required/null fields, and 149 matching foreign-key relationships and
delete/update actions. Prisma validation and offline generation passed.
These checks do not establish PostgreSQL execution or runtime equivalence.
The historical replay had 212 ordinary indexes and five custom partial indexes.
The candidate includes the historical index semantics, with two lookup indexes
added during this review and additional current-datamodel constraints. Index
names can differ where Prisma truncates them. The comparison covered indexed
columns and uniqueness, not query plans.

| Historical behavior | Candidate treatment |
| --- | --- |
| TeachingAssignment nullable composite uniqueness | Full composite unique index plus three partial unique indexes for null combinations, from migration 20261220180000. |
| One current academic year | Partial unique index on true `isCurrent`, from 20261220000000. |
| Latest notice per root | Partial expression unique index on `COALESCE(rootNoticeId, id)` where latest, from 20261118224500. |
| Assessment status, action, operation and success checks | Four explicit CHECK constraints from 20261125000000. |
| Assessment audit immutability | Update/delete triggers corresponding to the four triggers in SQLite history. |
| Additional academic policy, governance, academic master and finance audits; locked decisions | PostgreSQL trigger proposal corresponding to `scripts/apply_isolated_triggers.mjs`. Verify behavior on the server. These were not all present in the migration-only SQLite replay. |
| Deletion-request lookup indexes | Historical reviewer and target indexes retained alongside the current composite index. |
| Four updatedAt defaults | Explicit database defaults retained for SupportTicket, AdmissionApplicant, AdmissionApplication and LeaveRequest. Prisma `@updatedAt` still supplies updates through the client. |

The current datamodel has additional indexes/unique constraints absent from the
historical SQLite replay, including admissions converted IDs and numbers, leave
request and support ticket numbers. Check duplicate values before loading.
Some generated index names are shortened for PostgreSQL identifier limits.
UUID defaults and updatedAt behavior supplied by Prisma do not necessarily
exist as server defaults. Compare direct SQL writers separately. SQLite dynamic
typing, PostgreSQL timestamp/boolean semantics, collation, numeric precision,
and trigger behavior require live validation.

## Acceptance gates

1. Obtain authorization for an isolated PostgreSQL 15/16 server, database and
   synthetic snapshot. Confirm target identity and backup policy. Preserve source
   provenance, hashes and a consistent SQLite online backup including WAL data.
2. Apply the candidate chain to an empty approved target. Check migration
   status and inspect `pg_catalog` for tables, columns, defaults, constraints,
   indexes and triggers. Verify the separate Prisma client connects to that
   target. Test all null combinations for teaching assignments, current-year
   uniqueness, notice roots, assessment checks, audit update/delete rejection,
   locked decisions and FK deletion actions.
3. Map columns and IDs from the approved snapshot. Exclude SQLite internals and
   migration bookkeeping. Load in FK order, handling cycles explicitly.
   Preserve nulls, timestamps and historical references. Reject incompatible
   values rather than silently rounding. Review Float money separately from
   grades, credits and percentages.
4. Compare per-table counts, primary-key sets, normalized values, FK integrity,
   uniqueness and financial totals by status/year. Reconcile money in checked
   paise with exceptions reviewed per record. Stop for unexplained differences.
5. Run synthetic authentication/role, search, academic, attendance, examination,
   finance and report regressions using the PostgreSQL client. Exercise competing
   payments, cancellation races, duplicate requests, rollback and uncertain
   commits using independent connections. Record actual errors, retry bounds,
   final balances and audit consistency. SQLite results cannot establish these.
6. Take a custom-format PostgreSQL backup and restore to a separate authorized
   empty database. Reconcile counts, constraints, triggers and financial totals
   again. Verify access restrictions and backup retention. On failure preserve
   evidence and restore into a new staging target. Never overwrite the source.
7. Obtain a separate decision before application integration or production
   cutover. No staging test has passed until actual results are recorded.

## Outstanding risks

Provider-specific search and backup adapters, exact-money policy, transaction
isolation and retry behavior, direct-SQL lifecycle audit enforcement, historical
invoice evidence and immutable snapshots remain open. PostgreSQL SQL syntax,
permissions, performance, migration execution, restoration and concurrency are
untested. G.5.4.3 remains OPEN / PARTIALLY VERIFIED.
