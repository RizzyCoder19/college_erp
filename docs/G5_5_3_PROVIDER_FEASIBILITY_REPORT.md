# G.5.5.3 Provider feasibility

Design validation only. G.5.4.3 remains OPEN / PARTIALLY VERIFIED. No provider execution or migration rehearsal was performed.

## Stack

VERIFIED — package.json, package-lock.json and installed package metadata agree on Next.js 16.4.6, React and React DOM 19.3.0, Prisma CLI and client 5.22.0. The lockfile and installed TypeScript are 5.9.3. The schema declares SQLite with env(DATABASE_URL); src/lib/db.ts constructs a PrismaClient without a datasource override. The generated client exposes Serializable isolation and transaction options. Its declarations describe the current SQLite client, not a generated PostgreSQL client.

## SQLite feasibility

| Requirement | Classification | Assessment |
|---|---|---|
| Header and line sealing | REQUIRES CUSTOM IMPLEMENTATION | SQLite BEFORE triggers can abort updates/deletes of sealed headers and inserts/updates/deletes of sealed lines. Check both old and new parent for moved lines. Permit only the initial seal after validating the full line set. Restrict parent deletion and protect seal fields. AFTER triggers can record effects, but cannot replace precondition checks. |
| Parent references | FEASIBLE BUT UNTESTED | Restrictive foreign keys require enforcement per connection. Verify PRAGMA foreign_keys through every actual Prisma and maintenance connection. SQLite RESTRICT and deferred NO ACTION have different timing. Test direct SQL and parent deletion. |
| Atomic issuance | FEASIBLE BUT UNTESTED | Interactive transactions can group number allocation, invoice, lines, seal and audit. The current repository already uses interactive transactions for issuance and payment. Consistent source reads and seal validation must be included in the same transaction. |
| Concurrent writers | REQUIRES CUSTOM IMPLEMENTATION | SQLite permits one writer at a time. Read-to-write upgrades may encounter busy or locked errors, including snapshot conflicts in WAL mode. Re-read state in a fresh transaction after confirmed transient conflicts. Test simultaneous payment and cancellation; retries alone do not establish correctness. |
| Migration | REQUIRES CUSTOM IMPLEMENTATION | Trigger SQL requires provider-specific migration SQL. Table rebuilds can drop triggers and affect foreign keys. Recreate and verify triggers after rebuilds; check foreign_key_check and integrity_check on a future isolated rehearsal. |

SQLite has no PostgreSQL-style row locks. A database owner can change triggers or connection settings. Application validation, controlled maintenance and tested backup recovery remain necessary. No project database was opened.

## PostgreSQL feasibility

| Requirement | Classification | Assessment |
|---|---|---|
| Trigger functions and constraints | FEASIBLE BUT UNTESTED | PostgreSQL supports row triggers calling functions and restrictive foreign keys. Use separate SQL for sealed header and child checks, including late inserts. Verify privileges and maintenance procedure. |
| Payment serialization | FEASIBLE BUT UNTESTED | Lock the invoice row with SELECT FOR UPDATE in the transaction before reading receipts, or use serializable transactions with whole-transaction retries. All payment and cancellation paths must follow the same protocol. Read Committed alone does not serialize a read-then-write balance check. |
| Idempotency and audit | REQUIRES CUSTOM IMPLEMENTATION | Unique actor/operation/key and payload fingerprint, result stored with mutation. Enforce unique invoice numbers and receipt references. Audit success in the same transaction. Resolve uncertain commits by looking up the key. |
| Provider migration | BLOCKED | Current schema and generated client target SQLite. A PostgreSQL datasource, reviewed SQL, regenerated client and isolated provider tests require separate approval. No PostgreSQL connection or runtime verification occurred. |

## Prisma and SQL

VERIFIED — the installed generated client exposes $transaction options and Serializable for the current provider. Prisma maps BigInt fields to JavaScript bigint; PostgreSQL bigint and SQLite integer storage support signed 64-bit values. Provider-specific mapping, generated client behavior and range checks still need rehearsal. Prisma relation declarations express restrictive foreign keys, not immutable rows.

REQUIRES CUSTOM IMPLEMENTATION — Prisma schema cannot express the proposed triggers. Future reviewed migrations need explicit trigger creation, replacement and removal SQL, database checks where supported, and provider-specific locking SQL if selected. Create tables and backfill under controlled conditions before sealing/enforcement. Prisma introspection does not reconstruct trigger logic into the schema. Preserve SQL in migration history and verify it after introspection, table rebuilds and client generation. Use parameterized raw queries for any necessary locking SQL.

## Money and transport

VERIFIED — src/lib/utils/money.ts uses Number and Math.round(amount * 100). src/lib/dal/feeRepository.ts uses that helper for ledger and payment calculations and JSON.stringify for audit payloads. The current helper has no safe-integer bound. JavaScript Number is exact for integers only through 2^53−1, below signed 64-bit maximum. Binary floating-point conversion may already have lost original decimal precision.

REQUIRES CUSTOM IMPLEMENTATION — use checked bigint arithmetic for new paise values, bounded to database range per stored value and checked sums. Parse canonical decimal input without Number. Serialize DTOs as INR plus base-10 paise strings, including server/client props and audit JSON. Native JSON.stringify rejects bigint. Format rupees using integer quotient and remainder; use the same exact formatter for React, printed receipts/invoices and reports. CSV should emit escaped decimal rupee text with two digits, preserving exact values. Legacy conversions require decimal inspection and exception handling. Adapt feeRepository.ts, reportsRepository.ts, studentRepository.ts, FinanceInvoicesTab.tsx, PrintableReceipt.tsx and finance export paths.

## Concurrency

VERIFIED — feeRepository.ts:41–73 contains bounded retries for selected conflicts, and 84–132 allocates document sequences. Issuance and payment use interactive transactions; cancellation also uses a transaction. No persisted idempotency result or explicit invoice row lock was established in these paths.

REQUIRES CUSTOM IMPLEMENTATION — retain student/structure uniqueness and cancelled rows. Add scoped request keys with canonical payload hashes and committed results. Reject mismatched payloads. Serialize payment and cancellation against the same invoice, recalculate inside the transaction and enforce receipt uniqueness. Retry whole transactions for confirmed transient conflicts only. On an uncertain outcome query the request result before retrying. SQLite contention and PostgreSQL locking/isolation require separate tests.

## Future validation and blockers

FEASIBLE BUT UNTESTED — after authorization, use disposable databases to test trigger sealing including late inserts, parent deletion, concurrent issuance and payments, cancellation races, audit failure rollback, duplicate keys, lost responses and exact-paise boundaries. Test Prisma serialization, generated clients, rendering and CSV round trips. Rehearse interrupted backfills, provider migrations and rollback with subsequent transactions preserved.

OWNER DECISION REQUIRED — approve billing fields and retention, historical evidence and rounding exceptions, audit retention and rejection scope, overdue policy and migration authorization. Keep no-reissue and one-invoice-per-receipt behavior pending separate decisions.

Recommended order is owner design approval, isolated provider harness authorization, provider-specific SQL and concurrency rehearsal, reconciliation review, then separate cutover approval. No harness, migration or database connection was run.

## Inspection evidence

Read the three G.5.5 design documents, package.json, package-lock.json, installed package metadata and generated Prisma declarations, prisma/schema.prisma, src/lib/db.ts, src/lib/utils/money.ts, src/lib/dal/feeRepository.ts and tsconfig.json. Static findings establish available interfaces and current code paths, not runtime provider behavior. No application, schema or database changes occurred.
