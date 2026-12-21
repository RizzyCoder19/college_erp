# RPIHM CampusOS — Milestone D.2.1 Closure Verification Report
## Finance Integrity Closure Verification

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD Commit:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Starting Working-Tree Entries:** `139` (unchanged operational DB; no commits, pushes, resets, or deployments)

---

## 1. Starting Git State & Database Fingerprints

- **Active Workspace:** `G:\rpihm-campusos`
- **Branch / HEAD:** `main` / `a86912c6282979f1c57750b3b085c2b94220ac05`
- **Operational DB (`prisma/dev.db`):** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE`
- **Immutable Backup (`prisma/dev.db.pre_notices_migration.bak`):** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26`
- **Isolated Dev DB (`prisma/isolated_dev.db`):** SHA-256 `68FABA97D9B16326881F90D9B48C8118554DEDEF9D8F4B42D01D2683356229B4`
- **Isolated Test DB (`prisma/isolated_test.db`):** `3,686,400` bytes — SHA-256 `ED6465E5B34B2B8ADDE0628701020EAB93E0D383A12C425D7B7287A6DB23C7D8` *(corrected during D.3 preflight on 2026-12-20; previous entry contained a duplicated-substring typo)*

---

## 2. Findings & Defects Discovered / Fixed

### A. Sequence Allocation Against Pre-Existing Records (Defect Found & Fixed)
- **Finding:** `allocateFinanceNumberTx` in `src/lib/dal/feeRepository.ts` previously used `upsert` with `create: { lastSequence: 1 }`. When `FinanceSequence` had no row yet for a `(docType, academicYearCode)` pair, it would start at `0001`/`000001` even if legacy records such as `INV-2026-27-0007` or `REC-2026-27-000012` already existed, risking unique-constraint collisions.
- **Minimal Fix Applied:** Updated `allocateFinanceNumberTx` to check `findUnique` first; when no sequence row exists yet, it scans existing `StudentFeeInvoice.invoiceNumber` / `FeeReceipt.receiptNumber` rows matching `INV-<AY>-` / `REC-<AY>-`, extracts the highest positive numeric suffix (`extractTrailingSequenceNumber`), and initializes `lastSequence = maxExisting + 1`. Updated `withSqliteRetry` to retry `P2002` initialization races on `FinanceSequence` (`docType_academicYearCode`) so concurrent first-time requests serialize safely without duplicate numbers.
- **Verified Cases:** Pre-existing `INV-2026-27-0007` → next `INV-2026-27-0008`; pre-existing `REC-2026-27-000012` → next `REC-2026-27-000013`; failed transactions do not advance `FinanceSequence`; concurrent 3x invoice and 3x receipt generation produce unique sequential numbers; independent AY (`2025-26`) starts at `0001`/`000001`; concurrent first-time AY (`2027-28`) init succeeds with `0001` and `0002`.

### B. Historical Financial Totals with Cancelled Invoices & Preserved Receipts (Defect Found & Fixed)
- **Finding:** During D.2.1 testing with coexisting active unpaid, partially paid, paid, and cancelled invoices (including a `CANCELLED` invoice with a preserved historical `₹2,500.25` receipt), `FeeRepository.getFinanceOverview` and `FeeRepository.getStudentFeeLedger` computed `outstanding = max(0, totalDemand - totalCollected)`. That subtracted the historical receipt on the cancelled invoice from the active outstanding balance of other non-cancelled invoices (`₹32,499.25` instead of `₹34,999.50` in overview, and `₹3,499.75` instead of `₹6,000.00` in student ledger). `FeeRepository.getStudentFeeLedger` also used total `paidPaise > 0` instead of `activePaidPaise > 0` for `feeClearanceStatus`.
- **Minimal Fix Applied:** Updated `getFinanceOverview` and `getStudentFeeLedger` in `src/lib/dal/feeRepository.ts` to sum `max(0, invDemandPaise - invPaidPaise)` per non-cancelled invoice for `totalOutstanding` / `outstandingBalance`, while preserving all historical receipts in `totalCollected` / `totalPaid`, and to use `activePaidPaise > 0` for `PARTIALLY_CLEARED`.
- **Verified Totals:** Active demand `₹52,000.00`, total collected `₹19,500.75` (preserving `₹2,500.25` on cancelled invoice), active outstanding `₹34,999.50` — matching identically across `FeeRepository.getFinanceOverview`, `ReportsRepository.getFinanceCollectionReport`, `ReportsRepository.getDefaultersReport`, `FeeRepository.getDefaulterList`, and `FeeRepository.getStudentFeeLedger`.

### C. Integer-Paise Arithmetic (`src/lib/utils/money.ts`)
- **Verified:** `₹0` (non-negative, rejected as positive), `₹0.01` and `₹12345.67`, negative values (`-0.01`, `-100`), `NaN`/`Infinity`/`-Infinity`, string inputs rejected, `0.1 + 0.2 === 0.3`, >2 decimal rounding (`10.004 → 1000`, `10.005 → 1001 → 10.01`), 100x `+0.01` / `-0.01` returning exact `0`, and `toFixed(2)` display/CSV consistency (`"120.50"`).
- **Schema Limitation Documented:** Prisma `StudentFeeInvoice.totalDemand`, `FeeHead.amount`, `FeeStructure.totalAmount`, and `FeeReceipt.amountPaid` remain `Float` in SQLite for backward compatibility; `money.ts` eliminates calculation/comparison drift in application code rather than replacing database column types.

### D. Finance Audit Completeness & Atomicity
- **Verified Write Paths:** Every Finance write operation in `FeeRepository` (`createFeeStructure` → `CREATE`, `updateFeeStructure` → `UPDATE`, `generateStudentInvoice` & `generateBatchInvoices` → `GENERATE_INVOICE`, `recordFeePayment` → `RECORD_PAYMENT` + `ISSUE_RECEIPT`, `cancelStudentInvoice` → `CANCEL_INVOICE`) executes inside `prisma.$transaction` and writes `FinanceAuditLog` with `actorId`, `actorRole`, `entityType`, `entityId`, `action`, and `beforeJson`/`afterJson`.
- **Atomicity & Immutability:** Failed validations create zero audit rows; an audit-insert failure (simulated FK failure) rolls back the parent `StudentFeeInvoice` creation atomically; SQLite triggers `trig_prevent_update_finance_audit_log` and `trig_prevent_delete_finance_audit_log` block `UPDATE` and `DELETE`.
- **PostgreSQL Note:** `prisma/postgres/triggers.sql` was reviewed statically; live PostgreSQL execution was **not** run because no PostgreSQL runtime is configured in this environment.

### E. Legacy Regression Adaptation (`scripts/test_milestone6_fees.ts`)
- **Adapted Safely:** Updated `scripts/test_milestone6_fees.ts` to run exclusively against a disposable migrated database (`prisma/disposable_m6_fees.db`) with explicit `DATABASE_URL` and `prisma/dev.db` SHA-256 invariance verification, preserving all 59 original RBAC, validation, partial/full payment, ledger, and unauthenticated boundary assertions.

---

## 3. Verification Matrix (Executed Results)

| Check | Result | Scope / Notes |
|---|---|---|
| `npx tsx scripts/test_milestone_d2_1_closure.ts` | **26 passed, 0 failed** | Disposable migrated DB + SQLite triggers |
| `npx tsx scripts/test_milestone_d2_finance_integrity.ts` | **47 passed, 0 failed** | `prisma/isolated_test.db` + disposable migration copies |
| `npx tsx scripts/test_milestone6_fees.ts` | **59 passed, 0 failed** | Adapted disposable DB (`prisma/disposable_m6_fees.db`) |
| `npx tsx scripts/test_milestone_c_lifecycle_audit_migration.ts` | **31 passed, 0 failed** | `prisma/isolated_test.db` + disposable migration copies |
| `npx tsx scripts/test_milestone_2e4_governance_corrections.ts` | **30 passed, 0 failed** | `prisma/isolated_test.db` |
| `npx tsx scripts/test_milestone_b_academics.ts` | **35 passed, 0 failed** | `prisma/isolated_test.db` |
| `npx tsx scripts/test_milestone_a_security.ts` | **15 passed, 0 failed** | `prisma/isolated_test.db` |
| `npm run db:test-guard` | **26 passed, 0 failed** | Safety guard policy & spawn interception |
| `npx tsc --noEmit` | **Exit 0** | Zero TypeScript errors |
| `npm run lint` | **Exit 0** | 0 errors, 78 pre-existing warnings |
| `$env:DATABASE_URL="file:G:/rpihm-campusos/prisma/isolated_test.db"; npx next build` | **Exit 0** | Isolated production build succeeded |

**Not Executed:** Live PostgreSQL trigger/migration execution (no PostgreSQL runtime) and automated browser E2E walkthrough of Finance UI screens (deferred to manual / D.3 acceptance).

---

## 4. Final Operational Database & Backup Hashes

- `prisma/dev.db`: `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

Confirmed: **No operational database migration, seed, write, or deployment occurred.**
