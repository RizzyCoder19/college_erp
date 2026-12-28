# G.5.4.3 Financial cross-module acceptance

Status — OPEN / PARTIALLY VERIFIED. The live preview and fixture checks below provide evidence for the four acceptance areas. Screenshot files could not be saved through the available Windows screenshot interface. No invoice snapshot or schema work was performed.

## Runtime

The dedicated preview at [localhost:3018](http://localhost:3018) was launched from G:/rpihm-campusos with `npm run start -- --port 3018`, process-level `DATABASE_URL=file:G:/rpihm-campusos/prisma/g4_8_integration_runtime.db` and `APP_ENV=test`. `netstat` identified listener PID 16248 and `Get-Process` identified node. CIM command-line inspection was denied. Authenticated Brave Settings > System Health displayed `prisma/g4_8_integration_runtime.db`. A separate Prisma process using the same configuration returned the absolute path via `PRAGMA database_list` and 357 invoices. The application diagnostic resolves the environment path, so it is corroboration rather than an in-process PRAGMA proof.

## Dossiers and reports

Read-only SQLite queries joined receipts to invoices by invoice ID and checked student IDs. All 243 receipts match their invoice's student. The database has 122 paid, 118 partially paid and 117 pending invoices, with no cancelled invoices. No student has multiple invoices in this dataset; two students have multiple receipts.

For all years and programmes, the sum of non-cancelled invoice demand is 1633143225 paise, receipts total 828346599 paise, and the sum of nonnegative per-invoice balances is 804796626 paise. The Finance overview and Finance > Reports displayed ₹1,63,31,432.25, ₹82,83,465.99 and ₹80,47,966.26. The Reports workspace Fee Collections used All Programmes and viewing year 2026-27. The Finance overview is unfiltered, while the report filters by fee structure academic year and enrolment programme. The matching totals here do not establish equivalence for other years. Both preserve historical receipt collections on cancelled invoices while excluding cancelled demand and balances.

The authenticated dossier for DEMO-26DS002 displayed ₹55,000 billed, ₹30,000 paid, ₹25,000 outstanding, one invoice and one receipt. The SQL values are 5500000, 3000000 and 2500000 paise. The invoice detail view also displayed demand, paid, outstanding and a linked receipt for a partially paid invoice. Additional dossier/ledger comparisons cover paid, partial, pending and multiple-receipt examples in the isolated test. Multiple-invoice student coverage remains unavailable in the current data.

## Cancellation and inactive structure

The focused test uses SQLite's read-only backup API to copy the integration database to a fresh temporary fixture before Prisma import, then asserts `PRAGMA database_list` matches that fixture. It rejects a short cancellation reason, cancels an unpaid invoice with justification, verifies CANCELLED, rejects a subsequent payment with `INVOICE_CANCELLED`, rejects repeated cancellation, and compares complete invoice, receipt and finance audit rows before and after rejection. Only the temporary copy receives writes.

The inactive structure is `SEM_3`, ID `0c4a2179-8e04-40e1-8acc-459161e7bed4`, with `isActive=0`. Finance overview counts `isActive=true` and displayed 11 structures from 12 total. The ledger's applicable-structure query also requires `isActive=true`. No historical invoices reference this inactive structure in the current database, so historical access for that specific structure cannot be demonstrated. Invoice queries do not filter by structure activity.

## Validation and limitations

`scripts/test_financial_acceptance.ts` now exercises cancellation rejection, unchanged rows, dossier/ledger comparisons and all-scope and per-year report totals. The focused test passed with 357 source invoices. Browser inspection used the existing system administrator session. Windows screenshots were inspected live; persistent screenshot capture was unavailable. No payment was entered through the browser.

Protected file hashes observed during verification were dev.db `BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443`, isolated_dev.db `CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658`, isolated_test.db `C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833`. Python file reading also returned runtime SHA-256 `BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A`. No protected database writes or migrations were performed.

The focused test, `npx tsc --noEmit --incremental false` and `npx eslint --no-ignore scripts/test_financial_acceptance.ts` passed. The test covers all-year and per-year report totals using matching SQL scope. The initial cancellation fixture used a nonexistent audit actor and failed a foreign-key constraint. It was corrected to use an existing fixture account and the rerun passed. Browser screenshots were inspected in Brave for overview, structure listing, invoice detail, one partial dossier and Fee Collections. Paid and pending dossiers and multiple receipts were verified through repository tests, with no multiple-invoice student available. Persistent screenshot evidence remains outstanding.

Acceptance status — dossier reconciliation PASS for available examples, report reconciliation PASS for tested scopes, cancelled payment rejection PASS, inactive structure identification PASS. Browser evidence is PARTIAL. Keep the milestone OPEN / PARTIALLY VERIFIED until screenshot evidence and any required multiple-invoice fixture coverage are resolved.

Invoice snapshots, issue timestamps and exact-money schema migration remain deferred pending owner approval.

## G.5.4.4 — Financial acceptance evidence completion

Status — G.5.4.3 OPEN / PARTIALLY VERIFIED. Multiple-invoice coverage passed. Persistent authenticated screenshots remain BLOCKED, so the completion gate remains open.

### Quota and runtime

PC control is available. Exact quota consumption and a reliable comparison with terminal work were unavailable. We elected to avoid PC control and use repository inspection, read-only SQL and automated fixture tests. Existing older screenshots are not fresh acceptance evidence. No CDP endpoint responded on ports 9222, 9223 or 9615. The existing screenshot scripts either target other environments or create sessions or modify environment files. They were not run. No new screenshots were saved under docs/evidence/g5-4-4/.

Port 3018 responded HTTP 200. netstat and Get-Process identified node PID 16248. A separate Prisma process with the intended datasource returned G:\rpihm-campusos\prisma\g4_8_integration_runtime.db via PRAGMA database_list and 357 invoices. This confirms the independently configured connection, not an in-process PRAGMA on the listener. The live application diagnostic was observed in G.5.4.3; current process command-line inspection was unavailable. Current live datasource binding is therefore corroborated, not independently proven by the terminal alone.

### Multiple-invoice fixture

The focused test uses a read-only SQLite backup into a fresh temporary directory and verifies the Prisma database path before writes. It creates a matching future-year enrolment and fee structure in the copy, issues the second invoice through the existing repository and records a partial payment in the mixed case. The original integration dataset remains unchanged.

| Scenario | Invoices | Receipts | Demand paise | Collected paise | Outstanding paise |
|---|---:|---:|---:|---:|---:|
| Two unpaid | 2 | 0 | 8275050 | 0 | 8275050 |
| Paid and partial | 2 | 2 | 10000000 | 5012345 | 4987655 |

Both dossier and ledger totals matched the invoice and receipt sums. Tests checked statuses, invoice and student associations, unique receipt IDs and invoice counts.

### Validation

The focused financial acceptance script passed, including both new scenarios. TypeScript (npx tsc --noEmit --incremental false) and focused ESLint (npx eslint --no-ignore scripts/test_financial_acceptance.ts) passed. Before and after SHA-256 values matched for each file

- dev.db BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443
- isolated_dev.db CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658
- isolated_test.db C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833
- integration runtime BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A

SEM_3 remains inactive, excluded from active counts and selectors, and unreferenced by historical invoices in this dataset. Its historical invoice access cannot be demonstrated here. Fresh authenticated screenshots remain necessary for completion. No production readiness, schema migration, invoice snapshots or issue timestamp implementation is claimed.
