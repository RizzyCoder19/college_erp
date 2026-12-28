# G.5.5.5 Disposable SQLite prototype validation

**Runtime validation — BLOCKED — AWAITING OWNER AUTHORIZATION**

The milestone requests an authorization check before any harness creation. The current request describes a conditional prototype, and G.5.5.4 explicitly reserves separate authorization for the disposable SQLite harness. No explicit owner approval of that gate is recorded in the supplied decisions. Technical recommendations and this test plan do not grant approval.

G.5.4.3 remains OPEN / PARTIALLY VERIFIED. PostgreSQL validation remains separate.

## Proposed isolation

After authorization, create a fresh OS temporary directory named campusos-g555-sqlite-<random> and a new prototype.db inside it. Record the resolved absolute path. Build a minimal synthetic schema from scratch without copying project data. Do not use the application datasource or modify environment files.

Before opening any connection, resolve the path and parent directory, reject symlinks or aliases escaping the temporary directory, and reject any protected path. Protected files include prisma/dev.db, prisma/isolated_dev.db, prisma/isolated_test.db, prisma/g4_1_academic_disposable.db and prisma/g4_8_integration_runtime.db. Restrict all connections to the newly created file. Enable and inspect PRAGMA foreign_keys on each connection. Record SQLite and Prisma engine versions for each test runner.

## Proposed schema and enforcement

Use a minimal invoice header with unique number and student/structure pair, integer-paise total, nullable sealed timestamp, snapshot fields, and lifecycle status. Lines reference the header with restrictive deletion, unique display order and checked nonnegative amounts. A separate audit row records the seal. Use a separate request-key table with unique actor/operation/key and payload hash.

Propose BEFORE triggers guarding sealed header fields and deletion, and line insertion, update, deletion and reparenting when either parent is sealed. Seal once after checking required fields, nonempty lines and exact line sum. Protect the seal from reversal. Test direct SQL and Prisma operations independently. Seal and audit in one transaction. Design any backfill path separately. No reissue, refunds or split allocation.

## Planned tests

All cases below are NOT RUN. Record initial rows, operation, expected and actual results, final rows, rollback status and evidence when authorized.

| Case | Expected result |
|---|---|
| Initial snapshot | Unsealed header accepts valid fields and lines |
| Seal validation | Missing fields, empty lines and mismatched totals reject; exactly one valid seal succeeds |
| Sealed header | Historical field updates, unseal and deletion reject; permitted status changes preserve snapshot |
| Sealed lines | Insert, update, delete and move to or from sealed parents reject |
| Relationships | Orphan lines and restricted parent deletion reject on every connection |
| Transaction failures | Inject failures at invoice creation, line insertion, seal, audit and before commit; verify no partial rows or committed financial changes |
| Repeated issuance | Existing student/structure and number uniqueness prevent duplicates, including cancelled invoices |
| Request replay | Same key and payload returns committed result; changed payload rejects; uncertain commit resolves by lookup |
| Payment and cancellation | Concurrent operations on independent connections preserve status and balances, with bounded conflict retries |
| Simultaneous payments | Recheck balance within transaction; prevent overpayment and duplicate references |
| Exact money | Test zero, one paise, typical and large amounts, signed 64-bit maximum, negative and overflow rejection, checked sums |
| Transport | Validate canonical decimal strings, INR identification, JSON, exact rupee formatting and CSV round trips |

For concurrency, coordinate independent connections with barriers, record journal mode, errors and final rows, and repeat in relevant SQLite modes. Retry code alone is insufficient evidence. Test loss of response after commit separately from rollback. Prisma-specific validation requires a separately authorized isolated client setup that leaves project schema and generated application client untouched.

## Evidence and cleanup

No harness, database, fixtures or database tests were created or executed. No SQLite version was measured. All runtime cases remain BLOCKED. Trigger feasibility is a proposal pending execution. After authorization, retain commands, assertions and results in this report. Proposed cleanup is to close all handles and remove only the verified temporary directory after evidence review; never remove project database files.

## Safety

Only this report was created. No application, schema, migration, environment or protected database files were modified or opened for writing. No PostgreSQL connection, browser automation, commit or deployment occurred.

G.5.5.5 — TEST PLAN COMPLETE / AWAITING AUTHORIZATION
