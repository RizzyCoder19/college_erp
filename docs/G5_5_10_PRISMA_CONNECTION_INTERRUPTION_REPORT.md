# G.5.5.10 Prisma connection interruption and commit recovery

**PARTIALLY VERIFIED.** Controlled client-process termination and persisted-state recovery passed. Interruption inside commit was NOT REPRODUCED IN TEST ENVIRONMENT. No ERP integration or migration is authorized.

## Scope and environment

Reviewed G.5.5.8 and G.5.5.9 reports and scripts and the preceding decision register. Windows, Python 3.12.10, Python SQLite 3.49.1, Node 24.19.0, Prisma CLI/Client 5.22.0, TypeScript 5.9.3. Prisma engine `605197351a3c8bdd595af2d2a9bc3025bca48ea2`.

Fresh temporary databases were created at

- DELETE `C:\Users\ADMIN\AppData\Local\Temp\campusos-g55510-prisma-yogwjs94\synthetic.db`
- WAL `C:\Users\ADMIN\AppData\Local\Temp\campusos-g55510-prisma-8ny64r_s\synthetic.db`

The script checks canonical paths, file identity and link attributes. Prisma verifies database_list and foreign_keys on connection. Temporary schema, client, logs, evidence and fingerprint inventories remain alongside each database. The isolated URL is supplied through process environment. No existing database was used as a write target.

## Transaction and recovery

An interactive serializable transaction looks up the actor/operation/key, checks the payload fingerprint, increments the invoice version, reads receipt totals and validates the balance. It creates the receipt, updates status, inserts audit and persists the request result before commit. The result is returned after the transaction resolves. A fresh client looks up the original key and rejects a mismatched payload. The prototype does not implement automatic retries on arbitrary timeouts.

## Test results

Each journal mode ran 13 successful named cases and recorded three unreplicated conditions. The two modes produced the same final financial totals. The test harness terminates only its own child Node process after an IPC stage signal. This terminates the application client process; it does not prove the exact lifetime of the Prisma engine connection or the instant of a SQLite commit.

| Group / case | Result | Evidence |
|---|---|---|
| A1–A6 / before, begin, validated, receipt, audit, precommit | VERIFIED | Child stopped at each barrier. Fresh Prisma client found original pending invoice, no receipt, request or success audit. Same-key payment then succeeded once. |
| B1 / precommit | VERIFIED | Client terminated while callback was paused before returning to Prisma; no commit requested by the callback. |
| B2 / during commit | NOT REPRODUCED | No reliable commit-internal interruption point was available. |
| B3 / after commit before application response | NOT REPRODUCED | No separate observable commit-to-response interruption point was induced. |
| B4 / after acknowledgement | VERIFIED | Child reported the resolved transaction result then terminated. Fresh client found exactly one committed receipt, request and audit. |
| B5–B6 / active and acknowledged client termination | VERIFIED | Owned process termination at IPC barriers, with fresh-client state checks. No network transport was involved. |
| B7 / commit lock timeout | NOT REPRODUCED | No commit-specific timeout was induced. |
| C / recovery | VERIFIED | Rollback and committed lookups, original-key replay and changed-payload rejection checked. An in-flight transaction was invisible to a fresh lookup, then committed after release. |
| D / duplicate prevention | VERIFIED | Concurrent original/replay and multiple recovery clients returned the original receipt. Controlled rollback followed by same-key retry succeeded. |
| E / classification | PARTIALLY VERIFIED | Controlled rollback and known commit distinguished. An absent key while the original transaction is active is UNKNOWN. No general ambiguous-commit classifier was validated. |
| F / reconciliation | VERIFIED | Each run had 13 invoices, 130,000 demand, 52,000 paid, 78,000 outstanding paise, 13 receipts, requests and audits. integrity_check returned ok; foreign_key_check returned no rows. |

No Prisma error code or SQLite code was exposed for the killed client. The parent observed process exit and reopened the database. No real network failure occurred. Full stage and state evidence is in each retained evidence.json.

## Recovery decisions

| Classification | Required evidence | Action |
|---|---|---|
| CONFIRMED_ROLLBACK | Completed rollback or terminated controlled client plus reconciled persisted state | Original key may be retried in a fresh transaction. |
| CONFIRMED_COMMIT | Matching persisted request, receipt and audit | Return original result. |
| UNKNOWN_COMMIT_OUTCOME | Missing result while an earlier operation may still be active, or unavailable database | Preserve key, await resolution and reconcile; no blind new payment. Escalate if unresolved. |
| PERMANENT_BUSINESS_REJECTION | Invalid balance, status or changed payload | Stop. |
| PERMANENT_DATABASE_REJECTION | Confirmed constraint or validation failure | Stop and inspect; resolve matching existing request if relevant. |
| TRANSIENT_DATABASE_FAILURE | Evidence of a rolled-back transient conflict | Bounded fresh transaction with same key after lookup. A timeout alone is insufficient. |

The last three categories are design guidance, not new fault-injection results. SQLite is local and does not establish network or physical power-loss behavior.

## Failure history and safety

The first script execution failed Python parsing due to duplicated generated harness text. A subsequent run had seven child-stage failures because the stage environment variable was not passed. Both harness issues were corrected. Fresh DELETE and WAL runs passed the controlled cases. Failed run evidence was retained.

Before/after SHA-256 inventories matched for protected databases, source, schema, migrations, environment, package files and existing generated client.

| Protected database | Before and after SHA-256 |
|---|---|
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |

No production data, PostgreSQL connection, commit, push or deployment was used.

UNRESOLVED ARCHITECTURE LIMITATION — OUTSIDE G.5.5.10 SCOPE.

Direct SQL can alter lifecycle status without following the prototype's application-level audit protocol. This remains unresolved and was not investigated.

Previous statuses remain unchanged. Run `python scripts/g5510_prisma_commit_recovery.py DELETE` or `python scripts/g5510_prisma_commit_recovery.py WAL` for a new isolated run. No automatic cleanup occurs.
