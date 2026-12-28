# G.5.5 Invoice snapshot architecture — consolidated G.5.5.2

Design only. Awaiting owner approval. G.5.4.3 remains OPEN / PARTIALLY VERIFIED. See the decision register for dependencies and unresolved choices.

## Current contract

`prisma/schema.prisma:620–703` defines mutable fee structures and heads, invoices with persisted total and due date, and receipts linked to one invoice each. A student/structure pair and invoice number are unique. `src/lib/dal/feeRepository.ts:857–960` issues PENDING invoices, while 1040–1103 cancels unpaid invoices with justification. The existing pair remains reserved after cancellation. No reissue, deletion or reactivation is proposed. A future obligation with separate issuance attempts and supersession links requires a separate design and approval.

Invoice totals are persisted but invoice directory, ledger, student dossier and printable receipt read current heads and identity. The structure update path locks heads after invoices exist but allows structure name and activity changes. Current data cannot prove original historical lines. See feeRepository.ts:581–624, 1398, 1632–1685, 1823–1881, studentRepository.ts:1003–1025 and PrintableReceipt.tsx:260–299.

## Proposed snapshot contract

Expand with nullable versioned invoice snapshot metadata, issuedAt, totalDemandPaise and sealedAt, plus restricted child lines. Store invoice number, due date, structure reference and display name, student billing identity and identifiers, programme, enrolment and academic year IDs and labels at issuance. Use an owner-approved minimal billing allowlist. Keep live relationships for navigation. Protect existing number and due date as historical fields. Child lines contain invoice ID, optional historical source head ID, name, nullable description, quantity one under current rules, unit and total paise, display order and creation time. Do not infer optional charges or taxes. Enforce unique invoice/order and restrictive parent deletion. Store source head ID as historical data without cascading dependency.

Read consistent source values, validate student/enrolment/year/programme/semester alignment and approved active-state rules, validate line sum against total, allocate number, create header and lines, seal and audit in one transaction. Abort on any mismatch. A sealed snapshot cannot be edited, deleted or extended, including through admin tools. Expose immutable read DTOs and no generic write methods. Enforce the sealed state in database triggers for header historical fields and child insert/update/delete; allow only lifecycle status changes separately. A foreign key alone cannot seal children. Seal only after validating the complete set. Database owners can override controls, so privileged maintenance needs independent approval and audit.

SQLite requires tested triggers and foreign-key enforcement on every connection. PostgreSQL requires separate trigger functions, restricted roles and appropriate row locking or serializable transactions. Test provider-specific migrations independently. Historical backfill uses a restricted, separately audited path before sealing each record; never disable protection for ordinary application traffic. Corrections require approved cancellation where eligible. Replacement remains unsupported pending a separate policy and identity design.

## Evidence and rendering

Classify each field or coherent field set as VERIFIED_AT_ISSUANCE, VERIFIED_RETAINED_EVIDENCE, RECONSTRUCTED or UNAVAILABLE. Store source reference, evidence scope, verification actor/time and backfill time separately from issue time. Retained evidence must be an independently preserved issued document or contemporaneous immutable record tied to the invoice number and identity, with corroborated amounts and provenance. A current head, matching total or mutable audit description alone cannot prove original line details. Current-head reconstruction is explicitly labelled and never presented as original. Keep unknown issue time null; createdAt is not proof of issue time.

Invoice views, receipts, dossiers and exports use sealed values for verified fields. Show unavailable lines as unavailable with the persisted total. Show reconstructed values only with explicit labels and source where approved. Current contact or navigation context must be labelled separately. Preserve historical access to inactive structures without making them selectable for new issuance.

## Lifecycle and allocation

PENDING is issued under the existing model. No draft state is added. A valid receipt moves PENDING or OVERDUE to PARTIALLY_PAID or PAID, and further payments may settle PARTIALLY_PAID. OVERDUE timing requires approved policy. Cancellation requires justification and zero receipts, and retains the invoice and number. Reject repeated cancellation and payments on PAID or CANCELLED. No reversal, refund or reissue is authorized.

One invoice can have multiple receipts, each allocated to exactly one invoice. Derive student from invoice and validate matching links. Sum receipts per invoice in paise. Splitting one payment across invoices, unallocated payments or reversals requires a separately approved payment/allocation ledger and reconciliation rules.

## Exact money and transport

Replace Float amounts in FeeStructure.totalAmount, FeeHead.amount, StudentFeeInvoice.totalDemand and FeeReceipt.amountPaid with parallel integer-paise fields during expansion. Snapshot lines use integer paise. Use signed 64-bit database integers with nonnegative amounts and checked sums and products. Bound application values to database range and reject overflow, invalid currency, non-finite inputs, negative values and unsupported precision. Apply positive-payment and existing business validations.

Use BigInt for exact arithmetic. JSON, React props, API DTOs, audit JSON and export DTOs carry `{ currency: "INR", amountPaise: "12345" }`. Canonical unsigned decimal integer strings have no exponent, decimal point or leading zeros except zero. Null represents unavailable. Validate at boundaries and avoid Number conversion. Format rupees by integer quotient and two-digit remainder, with Indian grouping for display. CSV uses exact decimal rupees and escaped cells; print uses the same formatter. Test JSON round trips and large values. Legacy Float conversion requires decimal inspection and exception handling for sub-paise values; no silent rounding.

## Audit and concurrency

Successful issuance, payment and cancellation require an authenticated actor and audit rows in the same transaction. Audit failure rolls back the mutation and number allocation. Rejections leave financial records unchanged. If approved, persist a separate minimal attempt record after rollback with correlation ID, actor, outcome and reason code. Define retention and failure alerting; a failed attempt log must never turn rejection into success. Transaction-local audit rows cannot survive rollback.

Scope idempotency keys to actor and operation, persist a canonical payload fingerprint and result atomically with the mutation. Identical retries return the prior result; changed payloads with the same key fail. Enforce unique keys and existing invoice and receipt references. Serialize payment and cancellation on the same invoice, re-read status and balance inside the transaction, reject overpayment, and protect issuance with the existing unique pair. SQLite requires write-conflict handling and bounded transaction retries; PostgreSQL needs explicit row locking or serializable isolation with bounded retries. Retry whole transactions only on confirmed transient conflicts. After uncertain commit, look up the idempotency result. Never promise gapless numbering.

## Migration and recovery

After separate approval, take a consistent backup and verify integrity, foreign keys and hashes. Rehearse on copies for SQLite and PostgreSQL. Expand nullable fields and tables while preserving legacy columns and constraints. Baseline 357 invoices and 243 receipts is historical evidence, not a fresh count. Preserve all IDs, numbers, amounts, statuses and receipt references.

Backfill exact amounts per row using decimal representations, record conversion evidence and quarantine ambiguous values. Backfill only evidence-supported snapshot fields. Maintain checkpoints and unique source mappings for restart without duplicate lines. Reconcile counts, per-record values, receipt ownership, balances and totals by year/status. Stop on unexplained differences. Compare dual reads and approved atomic dual writes before cutover. Retain legacy columns until separate approval. On failure stop writes, preserve a fresh backup and audit history, revert reads to compatible legacy columns and reconcile all post-cutover transactions. Restore only with a verified replay or reconciliation plan. Never overwrite new transactions with an old backup.

## Acceptance checklist

- Issue, change current student and structure data, and compare invoice, receipt, dossier and print output. Attempt header/line updates, deletes, late inserts and parent deletion through application and direct database paths.
- Cancel an unpaid invoice, retain its number and reject reissue and repeated cancellation. Race duplicate issuance, payments and cancellation across independent connections on both providers.
- Replay identical and conflicting idempotency keys, including a simulated lost response. Force audit failure and confirm no successful mutation survives.
- Test exact paise, boundary overflow, sub-paise exceptions, JSON and CSV round trips, partial/full settlement and rejected payments without side effects.
- Exercise each evidence classification and unavailable issue times in all renderers. Test interrupted backfill, repeat execution, mismatch quarantine and rollback after new transactions.
- Reconcile reports under identical year/status filters. Run provider-specific integration tests on isolated copies before approving cutover.

## Approval gates

See G.5.5.2 decision register. Owner approval is required for billing fields and retention, no-reissue policy changes, evidence and rounding exceptions, audit retention, overdue policy and any future allocation model. Technical choices require provider-specific validation. No schema, application or database changes are authorized here.
