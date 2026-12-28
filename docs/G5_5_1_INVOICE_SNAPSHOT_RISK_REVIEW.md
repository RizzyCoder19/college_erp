# G.5.5.1 Invoice snapshot architecture risk review

Design review only. G.5.4.3 remains OPEN / PARTIALLY VERIFIED. No schema or migration is approved.

## Findings and decisions

### CRITICAL — Reissuance has no supported identity model

`prisma/schema.prisma:653–677` uniquely constrains student and fee structure even after cancellation. `src/lib/dal/feeRepository.ts:893–915` rejects any existing pair; cancellation at 1064–1090 retains the row and number. A cancelled invoice therefore cannot be reissued through the current workflow. Deleting it or reusing its number would destroy history. Repeated cancellation is rejected.

Keep the current restriction until the owner approves a reissue policy. If required, design a distinct obligation and immutable issuance attempts, with explicit supersedes links, at most one live attempt per obligation and a new number for each issuance. Define scope across academic years, concurrency and cancellation eligibility before replacing the unique constraint. Preserve all old numbers, receipts and audit references. Never use a status change to reactivate the old document.

### CRITICAL — Snapshot lines alone do not guarantee immutability

The G.5.5 child model with a restrictive parent relation prevents some parent deletions but does not prevent line edits, deletions or extra lines. The live fee heads can be replaced before issuance or their structure renamed afterwards. The existing repository locks head changes once invoices exist but permits name and active-state changes (`feeRepository.ts:581–624`). Direct data maintenance can also bypass repository rules.

Use a single issuance transaction, immutable DTOs and no general snapshot update/delete methods. Seal the full line set at issuance, including order and header values. For stronger enforcement, propose database constraints and provider-specific triggers rejecting changes, deletion and late line insertion after sealing. Restrict database maintenance privileges and test both SQLite and PostgreSQL separately. Restrict parent deletion and avoid cascading snapshot relations. Administrative corrections should append an approved replacement, preserving originals. Database owners can still alter enforcement; operational controls and audit retention remain necessary. Define a controlled backfill path before enabling seals.

### HIGH — Historical evidence must be field-specific

The proposed single header evidence state can falsely imply every field is verified. A persisted total or current matching heads cannot prove original names, ordering, identity or issue time. `feeRepository.ts:1632–1685, 1823–1881` reads live heads for invoice and receipt output. Require an independently retained issued document or contemporaneous immutable record tied to the invoice number and identity, with verifiable provenance and matching amounts. Record source and verification per field or coherent document set. Distinguish verified at issuance, verified from retained evidence, reconstructed and unavailable. Reconstructed data must retain its source and be visibly labelled. Use persisted totals with unavailable-line notice when evidence is missing. Do not substitute createdAt for issuedAt.

### HIGH — Monetary serialization and range need a contract

Prisma BigInt is not directly JSON serializable. The current `src/lib/utils/money.ts:15–23` uses Number and Math.round, which can lose precision and mishandle decimal ties. Adopt canonical base-10 integer-paise strings in all transport DTOs, with currency INR and explicit null for unavailable values. Convert to BigInt only in server or shared exact arithmetic helpers. Use decimal-string formatting for React, print and CSV, never Number for unbounded values. Bound database signed 64-bit integers and application totals, including sums; validate nonnegative amounts and multiplication overflow. For CSV specify exact decimal rupees as text and safe cell escaping. Test JSON round trips, server/client boundaries and extremes. Keep legacy Float conversion exceptions separate from new exact inputs.

### HIGH — Concurrent issuance and payment need explicit guarantees

`feeRepository.ts:72–132, 862–925, 1140–1223` uses transactions, retries and unique numbers/references. A retry alone is not an idempotency protocol. Two requests can race on the same obligation or outstanding balance, and PostgreSQL isolation differs from SQLite. Define request idempotency keys with payload fingerprints and persisted results, unique constraints, and a bounded retry policy. Require row serialization or serializable transactions with conflict handling for payment and cancellation. Recalculate balance inside the protected transaction. A reused key with a different payload must fail. Test simultaneous payments, issuance, cancellation versus payment, timeouts after commit and sequence initialization. Never promise gapless numbering.

### HIGH — Audit success and rejection have different durability requirements

`feeRepository.ts:137–162` serializes audit payloads with JSON.stringify. Issuance audit is conditional on an actor at 939–954, payment writes receipt and invoice audit at 1225–1247, and cancellation writes audit at 1081–1090. Rejections such as cancelled payments, duplicate references and repeated cancellation throw before a durable audit entry. A transaction rollback also rolls back audit rows in that transaction.

Require a validated actor and transactional audit for successful financial mutations. If audit persistence fails, roll back the financial mutation. Define which rejected attempts require a separate durable attempt log after rollback, with correlation ID, outcome and minimal data. Never create a receipt or change status to log a rejection. Decide retention, duplicate suppression and failure handling for the separate log. Do not claim failed transactions are audited by the transaction-local log. Serialize paise as strings before audit JSON.

### MEDIUM — Allocation scope and settlement

`prisma/schema.prisma:679–703` gives each receipt one invoice and student; an invoice can have many receipts. `feeRepository.ts:1181–1223` sums linked receipts and rejects overpayment, supporting partial and full settlement. The student link is derived from the invoice on this write path, but separate foreign keys alone do not enforce their agreement. Validate agreement in reconciliation and consider a composite constraint in an approved design. Current model cannot split one payment across invoices, represent unallocated cash or model reversal/refund history. Retain it for current scope. A future allocation ledger needs explicit payment, allocation and reversal rules and reconciliation before introduction.

### MEDIUM — Context and legacy backfill

Snapshot student billing identity, programme, year and structure labels together with invoice number, due date and total. Define which fields are required and which remain live links. Capture source head IDs as historical values because head replacement can delete them. Validate year alignment between enrolment and structure and define whether inactive structures may be issued. Current issuance checks programme and semester at `feeRepository.ts:885–900`; year and active-state rules need explicit review. Prevent concurrent structure edits from creating mixed snapshots. Missing historical issue timestamps remain null. Backfills require per-row checkpoints, evidence and exception registers. Compare source totals and counts after each batch; retry without duplicating lines. Retain original records and legacy columns through rollback.

### LOW — Rendering and migration documentation

The G.5.5 model sketch omits concrete DTO versioning, line-level evidence and sealing mechanics. Define these before implementation. Use explicit availability labels on all views, printouts and exports. A current structure name or student name may be shown separately as current context. Do not infer original issue time from creation time. Migration rehearsals must cover interrupted batches and rollback after new writes.

## Owner decisions and sequence

1. Approve continued no-reissue behavior or specify obligation/attempt semantics, including numbering and cancellation.
2. Approve snapshot fields, evidence standards, retention, correction policy and database sealing approach.
3. Approve integer bounds, rounding exceptions, JSON contract and audit failure policy.
4. Confirm one-invoice-per-receipt scope and whether overdue rules need separate approval.
5. Design provider-specific constraints and idempotency, then review an isolated rehearsal plan.
6. Only after separate authorization expand schema on a copy, backfill with exception review, reconcile per row and aggregate, and test interrupted recovery.
7. Review dual-write and comparison evidence before read cutover. Keep rollback compatible with new transactions. Defer destructive cleanup to a separate approval.

## Validation scope

Read the G.5.5 proposal, Prisma financial models, `feeRepository.ts` issuance, update, cancellation, payment and audit paths, and the existing money helper. Referenced dossier, report and print paths from G.5.5. No database connection, migration, browser test or application change was performed.
