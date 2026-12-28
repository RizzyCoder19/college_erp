# G.5.5.9 Prisma retry and ambiguous commit recovery

**PARTIALLY VERIFIED.** Targeted payment replay and rollback tests passed in both SQLite journal modes. A Prisma stale-snapshot write upgrade and an actual connection loss during commit were not reproduced.

G.5.4.3 — OPEN / PARTIALLY VERIFIED  
G.5.5.6 — PARTIALLY VERIFIED / BLOCKED  
G.5.5.7 — PARTIALLY VERIFIED  
G.5.5.8 — PARTIALLY VERIFIED

## Scope and environment

Windows, Python 3.12.10, Python SQLite 3.49.1, Node 24.19.0, Prisma CLI and Client 5.22.0, TypeScript 5.9.3. Prisma engine hash `605197351a3c8bdd595af2d2a9bc3025bca48ea2`. No application integration or migration.

Each run creates a fresh OS temporary directory, exclusive synthetic.db and a temporary Prisma schema and generated client. Path, link attributes and protected file identity are checked before SQLite setup. Prisma checks database_list and foreign_keys on four clients, and checks the path before each case. A process-level datasource override points to the temporary file. No existing prototype database was reused.

- DELETE `C:\Users\ADMIN\AppData\Local\Temp\campusos-g5559-prisma-qe9r_fkz\synthetic.db`
- WAL `C:\Users\ADMIN\AppData\Local\Temp\campusos-g5559-prisma-mu81tg3s\synthetic.db`

Evidence and fingerprint inventories are retained beside each database.

## Prior implementation reviewed

Read G.5.5.7 and G.5.5.8 reports and scripts, including the G.5.5.6 schema definitions. G.5.5.8 looks up the actor/operation/key and payload hash inside a serializable interactive transaction, increments the invoice version to acquire a write, reads the receipt sum, validates the balance, and writes receipt, status, audit and request together. Its experimental retry loop checked the request before retrying P1008/P2034 up to three attempts with 40 ms delays. A discarded known response was recoverable. These prototype paths do not establish the behavior of the ERP repository.

## Method and results

Four independent Prisma clients and a separate Node SQLite lock-holder process were used. Promise barriers coordinate dispatch or hold an interactive transaction at a known stage. Prisma determines actual lock acquisition. Each run executed 14 named cases, all passed, with a final persisted-state reconciliation.

| Group | DELETE | WAL | Evidence |
|---|---|---|---|
| A | PARTIALLY VERIFIED | PARTIALLY VERIFIED | Reader held a transaction while another client attempted a write. Writer returned P1008; reader completed. Version was 1, then a fresh payment succeeded. The writer did not commit before reader upgrade. Two concurrent standalone updates both committed. |
| B | VERIFIED | VERIFIED | Observed validation, P2002 unique, P2003 FK, business rejection and P2010 query error. P1008 forced lock observed. P2034 decision evaluated as a synthetic policy input only. |
| C | VERIFIED for controlled outcomes | VERIFIED for controlled outcomes | Failures before begin, after begin, after receipt and after audit left state unchanged; fresh payment succeeded. Discarded committed response was recovered by another client, replay returned same result and changed payload was rejected. |
| D | VERIFIED | VERIFIED | Identical and changed concurrent requests, committed and rolled-back first transaction. One receipt and audit remained per request. |
| E | VERIFIED for controlled lock | VERIFIED for controlled lock | P1008 on held write lock; released lock allowed second attempt. Sustained lock exhausted two attempts without financial changes. |
| F | VERIFIED | VERIFIED | 15 invoices per run, demand 150,000, paid 42,000, outstanding 108,000 paise. integrity_check returned ok, foreign_key_check returned no rows. |

## Classification

| Error | Decision | Evidence and limits |
|---|---|---|
| P1008 | Resolve request first; stop unless a controlled, confirmed rollback is established | Observed for lock contention. Timeout alone cannot identify commit outcome. Two attempts maximum, 40 ms delay. |
| P2034 | Retry only after confirmed rollback and request lookup | Policy example only, not reproduced through Prisma SQLite. |
| P2002 / P2003 | Stop; resolve matching request if appropriate | Actual unique and foreign-key failures. |
| Validation / cancelled / changed payload | Stop | Actual Prisma validation and prototype business errors. |
| P2010 / unknown | Stop and investigate; resolve uncertain outcome | Actual invalid read query. Other unknown failures were not reproduced. |

The harness enables timeout retry only for the explicitly controlled lock experiment after the transaction promise rejects and state is checked. This is not a general P1008 retry policy. A fresh transaction is used for each attempt. A missing request alone does not prove rollback when a commit is still in flight.

## Unverified conditions

Prisma did not expose SQLITE_BUSY_SNAPSHOT or P2034. The attempted write while the read transaction was open timed out in both modes. Consequently the stale-read upgrade with a committed intervening write remains NOT REPRODUCED. SQLite codes were not exposed in the Prisma P1008 error.

The response-discard test follows a known successful commit. A real network failure, connection loss during commit and an unknown commit still in progress were NOT TESTED. Recovery must retain the original key, resolve committed results and avoid blind reissue while the outcome remains uncertain.

UNRESOLVED ARCHITECTURE LIMITATION — OUTSIDE G.5.5.9 SCOPE.

Direct SQL can alter lifecycle status without following the prototype's application-level audit protocol. This remains unresolved and was not investigated.

## Failure history

The first run failed before execution with a JavaScript syntax error in the classification example. A later run failed because the test state helper did not account for a deliberately cancelled fixture. Both harness errors were corrected and the full targeted tests rerun in both modes. Earlier temporary directories remain retained.

## Safety evidence

Both final runs compared SHA-256 inventories of protected databases, application source, project schema, migrations, environment files, package files and existing generated client. No changes were observed.

| Protected file | Before and after SHA-256 |
|---|---|
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |

No production records, PostgreSQL connections, commits, pushes or deployments were used. Run `python scripts/g559_prisma_retry_recovery.py DELETE` or `python scripts/g559_prisma_retry_recovery.py WAL` to create a fresh retained environment.
