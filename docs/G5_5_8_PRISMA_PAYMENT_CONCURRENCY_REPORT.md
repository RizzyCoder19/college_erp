# G.5.5.8 Prisma payment concurrency

## Scope and status

Standalone synthetic financial validation with Prisma Client 5.22.0. G.5.5.8 — PARTIALLY VERIFIED. Core payment and idempotency scenarios passed in both journal modes. Prisma-specific SQLITE_BUSY_SNAPSHOT, P2034, and uncertain transport/commit failure were not reproduced. The retry classifier has not been validated for arbitrary P1008 failures. No application integration or migration is authorized.

G.5.4.3 — OPEN / PARTIALLY VERIFIED  
G.5.5.6 — PARTIALLY VERIFIED / BLOCKED  
G.5.5.7 — PARTIALLY VERIFIED

## Environment and isolation

Windows, Python 3.12.10, Python SQLite 3.49.1, Node 24.19.0, Prisma CLI and Client 5.22.0, TypeScript 5.9.3. Prisma engine `605197351a3c8bdd595af2d2a9bc3025bca48ea2`. The independent lock holder uses Node's bundled SQLite. Its SQLite version was not separately recorded.

Each invocation exclusively creates a new `campusos-g5558-prisma-<random>` directory under OS temp and a fresh synthetic.db. Python checks canonical location, file identity, link attributes and protected file identity before opening SQLite. Prisma checks database_list and foreign_keys on each of three clients before tests and checks the database path before each test. The temporary schema and generated client reside in the new directory. A temporary dependency junction points to installed packages. The process explicitly supplies the isolated URL as both G558_DATABASE_URL and DATABASE_URL. No operational database was opened for writing.

Successful retained runs

- DELETE `C:\Users\ADMIN\AppData\Local\Temp\campusos-g5558-prisma-ar2ppk28\synthetic.db`
- WAL `C:\Users\ADMIN\AppData\Local\Temp\campusos-g5558-prisma-9hd0_o2o\synthetic.db`

Each directory retains evidence.json, fingerprints.json, schema, generated client and logs. No cleanup was performed.

## Design and methodology

Synthetic Student and Structure reference Invoice. Receipt has one invoice and a positive BigInt amount. PaymentRequest has a composite actor/operation/key primary key, payload hash and unique receipt reference. Audit records the invoice, operation and receipt reference. The receipt reference on Audit is checked by test assertions rather than a database foreign key.

Each payment uses an interactive serializable Prisma transaction. It looks up the scoped request, rejects changed payloads, acquires a write through an invoice version update, reads the receipt sum, validates the remaining balance, then writes receipt, status, audit and request together. Cancellation conditionally updates only a pending invoice and writes its audit in the same transaction. A failed validation rolls back the version increment as well.

Three independent Prisma clients use a shared Promise start barrier. This synchronizes application dispatch, with actual lock acquisition determined by the engine and scheduler. Four competing-payment scenarios each ran 20 independent fixtures per mode. Duplicate requests ran 20 times per mode. Cancellation ran both ordered cases and 10 simultaneous races per mode. Each case reads persisted state and checks receipt, request, audit, status and balance.

## Results

Each successful run executed 140 named cases, 140 passed, 0 failed. Total 280 successful cases across DELETE and WAL. This counts named cases, some of which combine several requirements. The initial failed run is described below.

| Group | Cases per mode | Result | Evidence |
|---|---:|---|---|
| A | 5 | VERIFIED | Full, partial, multiple payments, overpayment and cancelled rejection; audit and state checks |
| B | 80 | VERIFIED | Four competing payment scenarios, 20 each; no overcollection |
| C | 22 | VERIFIED | Replay, changed payload, independent keys, 20 concurrent duplicate cases, rollback and lost-response lookup |
| D | 30 | VERIFIED | Ten payment-first, ten cancellation-first and ten simultaneous cases |
| E | 3 | PARTIALLY VERIFIED | Forced timeout, fresh retry, exhaustion and permanent rejection; Prisma snapshot-specific conflicts untested |
| F | 1 final reconciliation per run | VERIFIED | Per-invoice checks and aggregate reconciliation; not counted among the 140 cases |

In simultaneous cancellation races DELETE produced 8 paid and 2 cancelled; WAL produced 7 paid and 3 cancelled. Scheduling can change these outcomes. In B3 two 4,000-paise payments succeeded and the third was rejected, leaving 2,000 paise.

## Retry and failure history

An independent child process holds a SQLite write transaction until explicitly released. Prisma returned P1008 during forced contention. Each mode recorded three transient P1008 attempts across recovery and exhaustion. The recovery path checked the persisted request, released the lock and retried in a fresh transaction after 40 ms. Exhaustion stopped at two attempts with unchanged financial state. The small bound keeps the experiment finite. Business rejections are never retried.

The harness checks for a committed request before retrying a database error. A discarded response after a known commit was recovered by a new client. This is not a network failure simulation. P2034 is included in the experimental classifier but was not observed. SQLite error codes are not exposed by the observed Prisma P1008; no SQLite code is inferred. Direct SQLite busy snapshot behavior was tested in G.5.5.7, which does not prove Prisma behavior.

The first G.5.5.8 run had 140 failures at fixture creation and no financial records. Prisma rejected mixed scalar foreign keys and nested relation creation with PrismaClientValidationError. The fixture was corrected to use nested relations only. The failed run and evidence remain in `campusos-g5558-prisma-e_r_bj_1` under OS temp. Both subsequent journal-mode runs passed.

## Final reconciliation

All amounts are integer paise. Every invoice was checked against its receipts, requests, payment audits and status. Positive receipts and nonnegative outstanding were asserted. Foreign-key checks returned no rows and integrity_check returned ok in both runs.

| Mode | Invoices | Demand | Paid | Outstanding | Receipts | Requests | Audit |
|---|---:|---:|---:|---:|---:|---:|---:|
| DELETE | 140 | 1,400,000 | 957,000 | 443,000 | 168 | 168 | 181 |
| WAL | 140 | 1,400,000 | 947,000 | 453,000 | 167 | 167 | 181 |

The difference reflects the valid cancellation race outcomes. Cancelled invoices retain their original demand in this gross-demand reconciliation.

## Safety evidence

Both runs compared before/after SHA-256 inventories of protected databases, application source, project schema, migrations, environment files, package files and existing generated client. No changes were observed. The five protected database hashes at preflight were

| File | SHA-256 |
|---|---|
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |

No PostgreSQL connection, production operation, commit, push or deployment was performed.

## Limitations and reproduction

UNRESOLVED ARCHITECTURE LIMITATION — OUTSIDE G.5.5.8 SCOPE.

Direct SQL can alter lifecycle status without following the prototype's application-level audit protocol. This remains unresolved and was not investigated here. No database-level audit enforcement is claimed.

The tests do not establish physical durability, PostgreSQL compatibility, historical backfill or production readiness. P1008 is a broad timeout code. The prototype's limited retry policy needs further validation for ambiguous outcomes and other failure causes before adoption.

Run `python scripts/g558_prisma_payment_concurrency.py` from the repository root for DELETE. Set `G558_JOURNAL=WAL` in the process environment for WAL. Each invocation creates a new retained directory. Review evidence.json and fingerprints.json for individual outcomes.
