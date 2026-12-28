# G.5.4 Financial reconciliation and lifecycle

## Runtime gate

Port 3018 listens under PID 27628. The current process environment and live Prisma connection could not be independently established in this pass. The isolated file below was opened directly in SQLite read-only mode. Its contents cannot prove which database the listener uses. No authenticated UI acceptance or runtime writes were performed.

## Read-only reconciliation

Database prisma/g4_8_integration_runtime.db. SQLite database_list resolved the repository runtime file. Values below are INR. Amounts were converted individually to paise using decimal half-up rounding before summation.

| Measure | Result |
| --- | --- |
| Fee structures / heads | 12 / 37 |
| Sum of structure totals / head amounts | 551,374.75 / 551,374.75 |
| Issued active invoices | 357 |
| Active invoice demand | 16,331,432.25 |
| Receipts / payments received | 243 / 8,283,465.99 |
| Outstanding | 8,047,966.26 |
| Paid / partial / unpaid | 122 / 118 / 117 |
| Cancelled / overpaid invoices | 0 / 0 |
| Audit records | 595 |

Queries used

```sql
SELECT count(*), sum(totalAmount) FROM FeeStructure;
SELECT count(*), sum(amount) FROM FeeHead;
SELECT id, totalDemand, status FROM StudentFeeInvoice;
SELECT invoiceId, amountPaid FROM FeeReceipt;
SELECT entityType, action, count(*) FROM FinanceAuditLog GROUP BY 1,2;
SELECT count(*) FROM StudentFeeInvoice i JOIN FeeStructure f ON f.id=i.feeStructureId
 WHERE round(i.totalDemand*100)!=round(f.totalAmount*100);
SELECT count(*) FROM FeeReceipt r JOIN StudentFeeInvoice i ON i.id=r.invoiceId
 WHERE r.studentId!=i.studentId;
```

Per-invoice demand is the persisted total for non-cancelled invoices. Paid is the sum of linked receipt amounts in paise. Outstanding is max(0, demand minus paid), summed over active invoices. Paid, partial and unpaid counts are derived from those amounts. There were zero current structure-total mismatches, receipt student mismatches, orphan receipts or receipts on cancelled invoices. Each structure total matched its heads at paise precision. Structure totals sum distinct structures and are not the aggregate student demand. There is no separate payment allocation model. Audit counts were 7 structure creates, 350 invoice generates, 2 invoice payment actions and 236 receipt issues. Counts alone cannot establish audit completeness for pre-existing or generated records.

## Findings and workflow

Fees manages structures and current heads. Invoices persist number, student and enrolment links, total, due date, status and createdAt. Receipts persist invoice and student links, reference, date, method and amount. The invoice and payment tabs and printable receipt exist. Repository ledger and overview calculations convert amounts to paise. A search result computes one outstanding value by direct subtraction at feeRepository.ts:711; normalize this to paise in a focused fix. Invoice and receipt detail queries currently read fee heads from the current structure, so later edits can change historical descriptions and line amounts. No immutable invoice-line snapshot or dedicated issue timestamp exists. Current records reconcile in amount, but historical line integrity cannot be established. Authenticated screen comparisons remain unverified.

## Proposed lifecycle

Preserve the existing PENDING, PARTIALLY_PAID, PAID, OVERDUE and CANCELLED states. Treat issuance as an atomic snapshot creation and transition to PENDING. A future DRAFT requires explicit design and must not count as issued demand. Payment moves PENDING or OVERDUE to PARTIALLY_PAID or PAID according to the remaining balance. An overdue flag requires an approved due-date rule. Cancellation requires justification and an unpaid invoice under existing restrictions. Preserve cancelled records and audit history. Block further payments on cancelled or paid invoices. No tax or new institutional policy is assumed.

## Proposed migration, approval required

Add immutable invoice lines with description, amount in integer paise, ordering and optional source head ID. Snapshot billing identity, issue timestamp and total on issuance. Add integer paise columns alongside existing Float amounts for structures, heads, invoices and receipts. Validate ranges and precision, including values with more than two decimals. Backfill in a separate approved rehearsal on a copy, compare per-row and aggregate amounts and quarantine ambiguous historical lines for review. Current heads cannot prove original historical content. Dual-read and reconcile before switching writes. Retain original columns and backups through acceptance. Roll back application reads to legacy columns before any destructive cleanup; restore a tested backup if necessary. No migration was executed.

## Acceptance and next steps

Test exact paise, partial/full payments, balances, duplicate issuance, cancellation restrictions, receipt links, snapshot immutability and invalid transitions using isolated fixtures. Compare Fees, invoice details, student dossiers and reports under identical year/status filters. Add printable invoice documents based on snapshots. No new financial transactions or schema changes were made.
