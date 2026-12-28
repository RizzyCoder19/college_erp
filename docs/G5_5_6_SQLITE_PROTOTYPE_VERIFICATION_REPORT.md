# G.5.5.6 SQLite prototype verification

## Executive summary

The standalone synthetic SQLite prototype passed seven automated test methods on each of two fresh runs. It demonstrates sealing guards, transactional rollback and serialized writer behavior through the prototype interface. Direct SQL can still change lifecycle status without an audit; production enforcement needs a separate design. No ERP integration, Prisma or PostgreSQL behavior was validated.

G.5.4.3 remains OPEN / PARTIALLY VERIFIED.

## Authorization and isolation

The G.5.5.6 request explicitly authorizes a disposable SQLite prototype, synthetic records, triggers, tests and evidence. It does not authorize application integration, schema migration or operational writes. Earlier owner decisions remain unresolved.

The repository resolved to `G:\rpihm-campusos`. Protected files and the repository, prisma and OS temporary directories had no reparse-point attributes. The temporary root resolved to `C:\Users\ADMIN\AppData\Local\Temp`, outside the repository. No prior matching prototype directories existed at the initial check. The script creates a unique directory and exclusively creates a new file. Each connection checks canonical location, protected file identity, link count and reparse attributes, uses SQLite mode=rw, enables and checks foreign keys and verifies database_list. No project database is connected.

Final retained database

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g5556-sqlite-ltsjnw8h\prototype.db`

The preceding final repeat used `C:\Users\ADMIN\AppData\Local\Temp\campusos-g5556-sqlite-enzq827j\prototype.db`. Earlier development runs also created fresh disposable directories. They were retained for evidence.

## Tools

Python 3.12.10, SQLite runtime 3.49.1. Node 24.19.0, TypeScript 5.9.3 and installed Prisma CLI package 5.22.0 were inspected. No SQLite CLI was found. Python sqlite3 executed all tests. Prisma CLI, engine and client were not used for database tests.

## Prototype

The schema contains synthetic students, structures and eligibility pairs, invoice headers, ordered lines, receipts, audit rows and scoped request keys. Foreign keys restrict parent deletion. Invoice numbers and student/structure pairs are unique. Receipt references are unique. Integer type and nonnegative checks guard amounts and line multiplication.

BEFORE triggers protect sealed historical header fields, forbid sealed deletion and unsealing, reject repeated seal writes, and block line insertion, update, deletion and moves involving either sealed parent. Initial sealing validates required fields, nonempty lines and exact sum. Status changes remain possible. The application interface uses BEGIN IMMEDIATE, validates balances, writes receipts and audit rows in the same transaction, and stores issuance request fingerprints and results atomically.

## Results

| Test ID | Requirement | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|
| test_sealing | Header, lines, initial seal | Reject incomplete or modified sealed data | Empty/mismatch rejected; historical edits, deletion, unseal, repeated seal and both reparent directions rejected; partial payment allowed | VERIFIED | Direct SQL assertions |
| test_relationships | Foreign keys and uniqueness | Reject orphans and duplicates | Orphans, parent deletion and duplicate receipt rejected; second connection checked | VERIFIED | Independent connection checks |
| test_rollback | Failure injection | No partial changes | Header, line, validation, seal, audit, receipt, status and pre-commit failures left identical full table state; actual SQL trigger failures injected | VERIFIED | State comparison before/after |
| test_idempotency | Request replay | Same result, changed payload rejected | Replay after commit and retry after rollback passed; changed payload rejected | VERIFIED | Request and row state assertions |
| test_concurrent | Independent connections | One payment or issuance wins | Competing 8000-paise payments on 10000-paise demand yielded one success; duplicate issuance and receipt reference rejected | VERIFIED | Barrier and final row assertions |
| test_ordered_races | Payment versus cancellation | One valid outcome | Payment-first ended PAID/10000; cancellation-first ended CANCELLED/0 | VERIFIED | Events and independent connections |
| test_money | Exact amounts and transport | Preserve boundaries and reject invalid values | Zero, paise, typical values, 2^53 boundary and signed 64-bit maximum round-tripped; overflow and negatives rejected; JSON and escaped CSV passed | VERIFIED | Integer arithmetic assertions |

Journal mode DELETE, busy timeout 5000 ms. Both final runs passed 7 methods, with zero unexpected failures. Each ended with integrity_check ok and empty foreign_key_check. Final run retained 13 invoices, 13 lines, 5 receipts, 19 audit rows and 2 request rows. Race winners may vary. The ordered races explicitly held a write transaction before the competing operation.

## Failure history and limitations

The first six-method run passed. Review found the repeated identical seal was skipped, so a seal-once trigger and assertion were added. Subsequent runs included actual SQL failure injection and ordered races. All final runs passed. A patch application failed on an unmatched context before the corrected patch; it did not execute a test or alter the database.

The prototype models application-mediated success audit atomicity. Direct SQL can bypass the application audit and status transition protocol; enforce or constrain those write paths before any integration. Request replay is implemented for issuance only. Payment idempotency, response loss over a real transport, SQLite WAL mode, process crashes and forced lock-timeout recovery remain NOT TESTED. The simultaneous tests observed business/uniqueness rejections, with no lock failures or retries reported. No Prisma-specific tests, historical backfill or PostgreSQL validation occurred.

## Reproduction and cleanup

From the repository root run `python scripts/g5556_sqlite_prototype.py`. Each run creates a new directory, prints its path and retains it. Review the printed path and close all handles before cleanup. For the final retained run only, the following PowerShell command targets its exact directory after checking its resolved location.

```powershell
$p = 'C:\Users\ADMIN\AppData\Local\Temp\campusos-g5556-sqlite-ltsjnw8h'
$r = (Resolve-Path -LiteralPath $p).Path
if ($r -eq $p -and (Get-Item -LiteralPath $r).LinkType -eq $null) {
  Remove-Item -LiteralPath $r -Recurse
}
```

## Protected fingerprints

Before and after SHA-256 matched for all five files.

| File | SHA-256 |
|---|---|
| dev.db | ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443 |
| isolated_dev.db | cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658 |
| isolated_test.db | c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833 |
| g4_1_academic_disposable.db | 7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb |
| g4_8_integration_runtime.db | bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a |

Files added were scripts/g5556_sqlite_prototype.py and this report. No application, schema, migration or environment changes were made. No commit, push, deployment or external database connection occurred.

G.5.5.6 — PARTIALLY VERIFIED / BLOCKED
