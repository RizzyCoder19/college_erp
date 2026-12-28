# G.5.5.7 SQLite edge and Prisma validation

## Scope and outcome

The owner authorized standalone disposable prototype testing in G.5.5.6 and explicitly continued that authorization for G.5.5.7. No ERP integration, migration, policy approval or PostgreSQL validation is included.

G.5.4.3 — OPEN / PARTIALLY VERIFIED  
G.5.5.6 — PARTIALLY VERIFIED / BLOCKED

G.5.5.7 — PARTIALLY VERIFIED. The tested financial transaction paths passed. Prisma payment concurrency, bounded application retry under sustained contention, and physical power-loss durability remain unverified. No production-readiness conclusion follows.

## Environment and isolation

Windows, Python 3.12.10, SQLite 3.49.1, Node 24.19.0, Prisma Client/CLI 5.22.0. The generated client's reported engine hash was `605197351a3c8bdd595af2d2a9bc3025bca48ea2`. Prisma was generated from a temporary schema with an explicit temporary output. The temporary directory contains a dependency junction to the existing node_modules on Windows. No dependency installation was performed.

Each invocation creates a new OS-temp directory and exclusively creates a fresh database. The Python connection helper checks canonical paths, link attributes, protected file identity and link count, enables and checks foreign keys, and checks database_list. Prisma uses the explicitly supplied temporary file URL and checks database_list and foreign_keys on its first connection. The final retained run used

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g5557-sqlite-r91_eh6w\prototype.db`

Evidence is alongside the database in `evidence.json`. The preceding successful repeat is in `campusos-g5557-sqlite-8pk4tsyf` under the same temp root. Earlier attempts were also retained.

## Results

Each final run executed 10 Python test methods with 10 passed and 0 failed, plus the Prisma test program with exit 0. Two consecutive fresh runs passed. Assertions inside the Prisma program are not counted as Python test methods. The retained final database passed integrity_check and foreign_key_check with 29 invoices, 29 lines, 13 receipts, 44 audit entries and 11 payment request rows. Counts include independent synthetic cases and the Prisma issuance.

| Test ID | Requirement / setup and expected result | Actual and evidence | Result |
|---|---|---|---|
| P1 | First payment, exact replay, changed payload and separate key on a 10,000-paise invoice | One 4,000-paise receipt and one payment audit/request after replay; changed amount rejected unchanged; separate 6,000-paise payment settled invoice | VERIFIED |
| P2 | Inject failure before commit, retry, discard committed response and look up request | Rollback retained original state; retry committed one 1,000-paise receipt, outstanding 9,000; replay returned stored result | VERIFIED |
| C1 | Two independent connections synchronized at payment start, DELETE and WAL | Identical requests returned same receipt; competing 8,000-paise requests produced one receipt and 2,000 outstanding | VERIFIED |
| C2 | Concurrent issuance in both modes | One issuance succeeded, one uniqueness rejection; one issue audit | VERIFIED |
| C3 | Hold first write transaction, then attempt payment/cancellation in both orders and modes | Payment-first ended PAID with one receipt; cancellation-first ended CANCELLED with no receipt | VERIFIED |
| L1 | Hold write lock, second connection with 120 ms timeout | SQLITE_BUSY (5), no active transaction on second connection and no state change; one fresh attempt after release succeeded | VERIFIED |
| L2 | WAL reader snapshot followed by another connection's committed write | SQLITE_BUSY_SNAPSHOT (517); rollback and fresh transaction succeeded | VERIFIED |
| X1 | Kill only spawned child at seven synchronized payment stages, in DELETE and WAL | 14 process terminations; reopened database passed integrity and FK checks. Pre-commit state unchanged; post-commit receipt, audit and request recovered and replayed | VERIFIED |
| M1 | Checked integer arithmetic, strict decimal input, 2^53 and signed 64-bit boundaries, JSON and escaped CSV | Exact values retained; invalid, negative and overflow inputs rejected | VERIFIED |
| R1 | Temporary Prisma client, BigInt and FK checks, sealed mutations and transaction rollback | 5.22.0 persisted 0, 1, 2^53+1 and 2^63−1; overflow rejected. Trigger and FK rejections, rollback and reopening passed | VERIFIED |
| R2 | Two independent Prisma clients insert the same unique probe | One committed, one P2002, one row retained. This tests uniqueness only | PARTIALLY VERIFIED |

Payment uses BEGIN IMMEDIATE, a scoped actor/operation/key and canonical payload hash. Receipt, status, success audit and request result are committed together. The replay lookup precedes balance validation. The uncertain outcome test discards a known committed response and reads the request on a new connection; it does not simulate an actual network failure. The ordered race tests deliberately hold the first writer lock. Race winners may vary.

Forced timeouts in the inspected final evidence returned SQLITE_BUSY in both modes. One fresh retry was explicitly performed after release. No general automatic retry policy under sustained contention was tested. SQLITE_LOCKED was not observed. WAL snapshot upgrade returned 517. See the retained evidence JSON for timings and final states.

The crash tests terminate child processes at payment stages before begin, after begin, after validation, after receipt, after audit, before commit and after commit. They do not simulate power failure or storage failure. Issuance-specific crash stages were not tested in this milestone.

Prisma uses a temporary mapped schema and explicit generated output. The test exercises invoice/header/line/audit creation and sealing in a transaction, rollback, trigger rejection, foreign keys and client reopening. Native BigInt JSON throws; the tested DTO carries a decimal string and INR. Prisma transaction contention and payment-specific concurrent transactions remain untested. Python concurrency results cannot establish Prisma behavior.

## Failure history

Initial Prisma generation could not resolve the installed client from the temp directory. The harness was adjusted to resolve existing dependencies through a temporary junction. An initial Prisma run failed with P2023 because the prototype probe column was declared INTEGER rather than BIGINT; the synthetic column declaration was corrected and the complete suite rerun twice. Windows console decoding also failed on diagnostic text in the first attempt; subprocess output now explicitly uses UTF-8 with replacement. Earlier failed directories are retained. No application schema was altered.

## Remaining limitations

UNRESOLVED ARCHITECTURE LIMITATION — OUTSIDE G.5.5.7 SCOPE.

The prior report documents that direct SQL can alter lifecycle status without the application's audit protocol. This milestone did not investigate or verify database-level audit enforcement. Separate architecture review and authorization are required.

No actual ERP integration, PostgreSQL compatibility, physical durability, historical backfill or production approval was established. Prisma-specific payment races and retry classification need future isolated validation.

## Reproduction

From the repository root run `python scripts/g557_sqlite_edge_validation.py`. The script creates a fresh temporary directory, prints its path and retains the database, generated client and evidence. It imports only the standalone G.5.5.6 prototype definitions. The tests need the existing installed Prisma packages and Node. No migrations or seeds run.

For cleanup, after reviewing evidence and closing all handles, target only the exact printed directory. Remove the node_modules junction itself first without traversing its target, then remove the verified temporary directory. Do not use recursive deletion through a junction.

## Protected file fingerprints

SHA-256 before and after testing matched. The integration file required a shared read handle for hashing because the ordinary hash command encountered a sharing violation. No SQLite connection was opened to a protected file.

| File | Before and after SHA-256 |
|---|---|
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |

Only the new test script and this report were intentionally added to the repository. Existing application, schema, migrations, environment and dependency changes were preserved. No commit, push, deployment or PostgreSQL connection was performed.
