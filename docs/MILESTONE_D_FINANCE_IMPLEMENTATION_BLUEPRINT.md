# RPIHM CampusOS — Milestone D: Finance Module Functional Audit, Institutional Readiness & Implementation Blueprint

> **Document Type:** Technical Audit & Implementation Blueprint (Planning Only — Zero Code/Schema/DB Changes Executed)  
> **Primary Workspace:** `G:\rpihm-campusos` (`main` @ `a86912c6282979f1c57750b3b085c2b94220ac05`, `132` modified/untracked entries)  
> **Operational DB (`prisma/dev.db`):** `909,312` bytes, SHA-256 `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de` (**Unchanged**)  
> **Immutable Backup (`prisma/dev.db.pre_notices_migration.bak`):** `749,568` bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (**Unchanged**)  
> **Isolated DBs:** `prisma/isolated_dev.db` (`1,306,624` bytes, `fe4bbf2a...`), `prisma/isolated_test.db` (`3,510,272` bytes, `9603f1c6...`)  
> **Migrations:** 8 formal directories (`20261031000000_init` through `20261218010000_add_academic_lifecycle_and_master_audit`)

---

## 1. Executive Assessment

The existing CampusOS Finance module provides a **working foundational fee-collection loop** (Fee Structures with Fee Heads → Single/Batch Student Invoices → Transactional Payment Receipts → Student Ledger & Defaulter List → Student Portal Ledger/Receipt View → Finance Reports with CSV export). However, it is **not yet ready for real institutional accounting or bursar operations** due to:
1. **Concrete correctness defects** in existing code (payments allowed against `CANCELLED` invoices, dashboard `PARTIAL` vs `PARTIALLY_PAID` status mismatch, `CANCELLED` invoices included in overview/report totals, random 4/6-digit invoice/receipt numbers prone to collision, floating-point `Float` arithmetic, and unguarded `updateFeeStructure` head replacement).
2. **Missing institutional workflows:** Fee Concessions/Waivers, Refunds & Payment Reversals, Installment Schedules, Printable/PDF Receipts, and an immutable `FinanceAuditLog`.
3. **Unconfirmed institutional policies:** Concession categories, approval authorities, refund eligibility, installment rules, late fees, and HOD vs. Bursar separation of duties all require confirmation from RPIHM management before implementation.

---

## 2. Existing Finance Architecture (Verified in Source)

| Layer | Files Inspected | Verified Responsibilities |
|---|---|---|
| **Prisma Schema** | `prisma/schema.prisma` (`L594-L674`) | `FeeStructure` (`@@unique([academicYearId, programmeId, semesterNumber])`), `FeeHead` (`onDelete: Cascade`), `StudentFeeInvoice` (`@@unique([studentId, feeStructureId])`, `status` default `"PENDING"`), `FeeReceipt` (`receiptNumber @unique`, `transactionReference @unique`, `onDelete: Restrict`). |
| **DAL** | `src/lib/dal/feeRepository.ts` (`1,099` lines) | `searchStudentsForFees`, `updateFeeStructure`, `getStructureEligibleStudents`, `createFeeStructure`, `getFeeStructures`, `generateStudentInvoice`, `generateBatchInvoices`, `recordFeePayment`, `getStudentFeeLedger`, `getDefaulterList`, `getFinanceOverview`. |
| **Server Actions** | `src/lib/actions/fees.ts` (`164` lines) | 11 exported actions guarded by `MANAGE_FEES`, `COLLECT_FEES`, `VIEW_FEES`, or `requireAuth()` (for `getStudentFeeLedgerAction`). |
| **Student Portal** | `src/lib/actions/portalStudent.ts` (`L936-L1105`) | `getStudentSelfFeeLedger` and `getStudentSelfReceipt` (strictly scoped to `sessionResult.data.studentId`). |
| **Reports** | `src/lib/dal/reportsRepository.ts` (`L537-L679`), `src/lib/actions/reports.ts` (`L350-L370`), `ReportsView.tsx` | `getFinanceCollectionReport` and `getDefaultersReport` (guarded by `MANAGE_FEES`, RFC-4180 CSV export in `ReportsView.tsx`). |
| **Dashboard** | `src/app/page.tsx` (`L50-L52, L77-L80`) | Aggregates `studentFeeInvoice.totalDemand`, `feeReceipt.amountPaid`, and `pendingInvoicesCount`. |
| **UI** | `src/components/modules/finance/FinanceView.tsx` (`1,388` lines) | 3 tabs: `overview` (student search, payment collection form, ledger, digital receipt banner), `structures` (create/edit structure + batch invoicing), `defaulters` (programme filter + quick link to collect). |
| **RBAC** | `src/lib/auth/roles.ts` | `SYSTEM_ADMIN` and `ACADEMIC_ADMIN` both hold `MANAGE_FEES`, `COLLECT_FEES`, `VIEW_FEES`; `FACULTY_MEMBER` holds none; `STUDENT_VIEWER` holds `VIEW_FEES`. |

---

## 3. Implemented vs. Missing Functionality Matrix

| Capability | Status | Evidence / Notes |
|---|---|---|
| Fee Structure Create & List | **Implemented** | `createFeeStructure`, `getFeeStructures`, `FinanceView` (`structures` tab). |
| Fee Structure Edit | **Implemented (Flawed)** | `updateFeeStructure` replaces `FeeHead`s without checking existing invoices. |
| Single & Batch Invoice Generation | **Implemented (Flawed)** | `generateStudentInvoice`, `generateBatchInvoices` (random 4-digit invoice #, non-atomic batch loop). |
| Payment Recording & Receipt | **Implemented (Flawed)** | `recordFeePayment` runs in `$transaction`, enforces `transactionReference @unique` and `amountPaid <= outstandingBalance`, but fails to block `CANCELLED` invoices and uses random 6-digit receipt #. |
| Student Fee Ledger (Admin & Portal) | **Implemented** | `getStudentFeeLedger` + `getStudentSelfFeeLedger` + `getStudentSelfReceipt`. |
| Defaulter List & Finance CSV Export | **Implemented** | `getDefaulterList`, `ReportsView.tsx` CSV export. |
| Concessions / Waivers | **Missing** | No schema model, DAL, action, or UI. |
| Refunds & Payment Reversals | **Missing** | No schema model, DAL, action, or UI; no receipt status (`ISSUED`/`REVERSED`/`REFUNDED`). |
| Installment Plans & Due Schedules | **Missing** | Single `dueDate` on `StudentFeeInvoice` only; no installment breakdown. |
| Printable / PDF Receipts | **Missing** | Digital banner in `FinanceView.tsx` only; no `@media print` voucher or PDF export. |
| Persistent Finance Audit Trail | **Missing** | No `FinanceAuditLog` model or SQLite/PG append-only triggers. |

---

## 4. Financial Correctness Findings (Concrete Weaknesses)

1. **`CANCELLED` Invoices Accept Payments (`feeRepository.ts:721`) — HIGH:** `recordFeePayment` checks `if (invoice.status === "PAID")` but **never checks `invoice.status === "CANCELLED"`**. A cancelled invoice can still receive payments.
2. **Dashboard Pending Invoice Status Mismatch (`src/app/page.tsx:52` vs `feeRepository.ts:765`) — MEDIUM:** `recordFeePayment` sets partial status to `"PARTIALLY_PAID"`, whereas `src/app/page.tsx:52` queries `status: { in: ["PENDING", "PARTIAL", "OVERDUE"] }`, silently omitting all partially paid invoices from the Executive Overview count.
3. **`CANCELLED` Invoices Included in Overview & Collection Totals (`feeRepository.ts:1061`, `reportsRepository.ts:541`) — MEDIUM:** Neither `getFinanceOverview` nor `getFinanceCollectionReport` filters out `status: "CANCELLED"`, inflating institutional `totalDemand` and lowering `collectionRate`.
4. **Random Invoice & Receipt Numbering (`feeRepository.ts:597-598, 745-746`) — MEDIUM:** `INV-YYYY-XXXX` (4 random digits) and `REC-YYYY-XXXXXX` (6 random digits) are non-sequential and will throw `@unique` collision errors as volume grows. Must be replaced with an atomic `FinanceSequence` table inside `$transaction` (matching `NoticeSequence`).
5. **Floating-Point (`Float`) Currency Arithmetic (`schema.prisma:602,619,636,660`, `feeRepository.ts:735-765`) — MEDIUM:** Binary floating-point drift can misclassify `newBalance <= 0` or reject exact final payments. Should normalize to integer paise or explicit `Math.round(x * 100) / 100` tolerance checks until PostgreSQL `DECIMAL(12,2)` migration.
6. **Unguarded `updateFeeStructure` (`feeRepository.ts:323-349`) — MEDIUM:** Deleting and recreating `FeeHead` rows and changing `totalAmount` on a `FeeStructure` that already has issued `StudentFeeInvoice` records causes structural mismatch between invoice `totalDemand` and `feeStructure.feeHeads`. Must block head/amount edits once invoices exist (or require versioning).
7. **Non-Atomic `generateBatchInvoices` (`feeRepository.ts:659-673`) — LOW:** Iterates outside a single transaction and silently drops non-duplicate errors without reporting failure reasons.
8. **No Immutability / Audit Trail on Financial Records:** `FeeReceipt` and `StudentFeeInvoice` have `updatedAt` and no `FinanceAuditLog` or database append-only triggers.

---

## 5. Security & RBAC Findings

- **Verified Safe Boundaries:**
  - `FACULTY_MEMBER` has zero fee permissions and is explicitly rejected with `FORBIDDEN` in `getStudentFeeLedgerAction`.
  - `STUDENT_VIEWER` is strictly scoped to `session.user.studentId` in `getStudentFeeLedgerAction`, `getStudentSelfFeeLedger`, and `getStudentSelfReceipt` (cross-student receipt IDs return `403`/`FORBIDDEN`).
- **Gaps Requiring Confirmation:**
  - `ACADEMIC_ADMIN` (HOD) currently holds `MANAGE_FEES`, `COLLECT_FEES`, and `VIEW_FEES` institution-wide (no `ADM`/`TC` scoping), identical to `SYSTEM_ADMIN` (Principal). There is no separate Bursar/Accounts role or dual-control approval boundary for concessions, refunds, or invoice cancellations.
  - `updateFeeStructure` and `recordFeePayment` lack persistent audit logging of actor, before/after state, and justification.

---

## 6. UX Redesign Recommendations (CampusOS Design System)

Preserve the dark navy sidebar (`#0B1528`), light workspace (`#F8FAFC`), royal-blue primary actions (`#1657D9`), and restrained red (`#D92534`) warnings/reversals. Avoid decorative charts or unverified stats.

**Proposed 10-Section Finance Navigation (distinguishing existing vs. proposed):**
1. **Finance Overview** *(Existing — enhance with accurate `PARTIALLY_PAID` / excluding `CANCELLED` metrics)*
2. **Fee Structures** *(Existing — add invoice-lock indicator & versioning)*
3. **Student Invoices** *(Proposed dedicated tab — currently buried in `structures` batch modal & `overview`)*
4. **Payments & Receipts** *(Existing in `overview` — promote to dedicated tab + printable receipt trigger)*
5. **Installments** *(Proposed — pending institutional policy)*
6. **Concessions & Waivers** *(Proposed — pending institutional policy)*
7. **Refunds & Reversals** *(Proposed — pending institutional policy)*
8. **Student Ledgers** *(Existing in `overview` — promote to dedicated 360° ledger tab)*
9. **Reports & Reconciliation** *(Existing in `/modules/reports` — link/embed finance reconciliation)*
10. **Finance Settings** *(Proposed — sequence prefixes, approval thresholds, policy references)*

---

## 7. Feature Specifications (Missing Capabilities)

### A. Fee Concessions & Waivers
- **Design:** Support `FIXED_AMOUNT` and `PERCENTAGE` reductions linked to a `StudentFeeInvoice` (and optionally a specific `FeeHead` or `AcademicYear`), with lifecycle `REQUESTED -> APPROVED / REJECTED / REVOKED`.
- **Calculation:** `netPayable = totalDemand - sum(APPROVED concessions)`. Never mutate `totalDemand` directly; preserve gross demand, approved waiver, and net balance separately.
- **Audit & Docs:** Mandatory reason, supporting document reference, requester ID, and approver ID/timestamp.

### B. Refunds & Payment Reversals
- **Distinction:**
  - **Payment Reversal (Accounting Correction):** Marks a `FeeReceipt` as `REVERSED` (e.g., bounced cheque, wrong student/UTR entry) with mandatory reason code and approver; **never deletes the `FeeReceipt` row**; recalculates invoice balance and creates a negative ledger entry / `FinanceAuditLog`.
  - **Refund (Actual Outflow):** Linked to an overpaid/withdrawn/concession-adjusted `StudentFeeInvoice` or `FeeReceipt`, tracks `REFUND_REQUESTED -> APPROVED -> DISBURSED` with refund mode, bank/voucher reference, and prevents cumulative refunds from exceeding `totalPaid`.

### C. Installment Management
- **Design:** Optional `FeeInstallment` schedule per `StudentFeeInvoice` (`installmentNumber`, `label`, `dueDate`, `amountDue`, `status`: `PENDING | PARTIALLY_PAID | PAID | OVERDUE | WAIVED`).
- **Allocation:** Explicit installment allocation or FIFO oldest-due allocation inside `recordFeePayment`'s `$transaction`. Do not hardcode installment counts, late fees, or grace periods without RPIHM rules.

### D. Printable Receipts
- **Design:** Dedicated print-friendly voucher component (`@media print` CSS + browser Print-to-PDF) rendered from verified DB records only:
  - RPIHM name & official crest (`/images/rpihm-logo-transparent.webp`), Receipt #, Invoice #, Student Name / Roll # / PRN, Academic Year & Programme, Fee Heads breakdown, Amount Received, Payment Method & Transaction Reference, Payment Date, Remaining Invoice Balance, Collected By name.
  - **Zero invented metadata:** Omit registration numbers, GSTIN, bank account details, or statutory signatory titles unless officially supplied.

---

## 8. Institutional Policy Dependencies (RPIHM Management Decisions Required)

| Policy Question | Current State |
|---|---|
| Who is authorized to create/edit Fee Structures? | *Verified from existing implementation:* `SYSTEM_ADMIN` & `ACADEMIC_ADMIN` (`MANAGE_FEES`). Needs confirmation if Bursar/Accounts role is required. |
| Who approves Concessions/Waivers & what categories exist? | *Not currently implemented — Requires institutional confirmation.* |
| Are Refunds allowed, under what conditions, and who approves? | *Not currently implemented — Requires institutional confirmation.* |
| Are Payment Reversals dual-control (Principal/Bursar)? | *Not currently implemented — Requires institutional confirmation.* |
| Are Installment plans permitted, and are late fees/grace periods charged? | *Not currently implemented — Requires institutional confirmation.* |
| What happens to invoices when a student transfers programme or withdraws? | *Not currently implemented — Requires institutional confirmation.* |
| Should HOD (`ACADEMIC_ADMIN`) have institution-wide Finance access or `ADM`/`TC` scope? | *Verified from existing implementation:* Institution-wide. *Requires institutional confirmation.* |
| Official financial record retention period & official receipt signatory text? | *Requires institutional confirmation.* |

---

## 9. Proposed Data Model Changes (Planning Only — Not Applied)

- **`FinanceSequence`:** `id`, `prefix` (`INV`, `REC`, `CON`, `REF`), `academicYearCode`, `nextValue` (`@@unique([prefix, academicYearCode])`).
- **`FeeReceipt` additions:** `status` (`ISSUED | REVERSED`), `reversedAt`, `reversedById`, `reversalReason`.
- **`FeeConcession`:** `id`, `invoiceId`, `studentId`, `concessionType` (`FIXED | PERCENTAGE`), `value`, `computedAmount`, `category`, `reason`, `documentRef`, `status` (`REQUESTED | APPROVED | REJECTED | REVOKED`), `requestedById`, `approvedById`, `approvedAt`.
- **`FeeRefund`:** `id`, `invoiceId`, `receiptId?`, `studentId`, `amount`, `reasonCode`, `reason`, `refundMethod`, `refundReference`, `status` (`REQUESTED | APPROVED | DISBURSED | REJECTED`), `requestedById`, `approvedById`, `disbursedAt`.
- **`FeeInstallment`:** `id`, `invoiceId`, `installmentNumber`, `label`, `dueDate`, `amountDue`, `status`.
- **`FinanceAuditLog`:** Append-only (`id`, `entityType`, `entityId`, `action`, `actorId`, `actorRole`, `justification`, `beforeJson`, `afterJson`, `createdAt`) protected by SQLite + PostgreSQL `BEFORE UPDATE` / `BEFORE DELETE` triggers.

---

## 10. Phased Implementation Roadmap

- **Stage D.2 — Financial Correctness & Audit Foundation (No Policy Dependencies):**
  - Fix `CANCELLED` invoice payment block, `PARTIAL` vs `PARTIALLY_PAID` dashboard bug, `CANCELLED` exclusion in overview/reports, `updateFeeStructure` lock when invoices exist, sequential `FinanceSequence` numbering, integer-paise rounding safety, and `FinanceAuditLog` + append-only triggers.
- **Stage D.3 — Printable Receipts & Dedicated Navigation Tabs:**
  - Promote Student Invoices, Payments & Receipts, and Student Ledgers tabs; add clean `@media print` Receipt Voucher using verified DB fields only.
- **Stage D.4 — Concessions, Refunds, Reversals & Installments (Requires Section 8 Policy Sign-Off):**
  - Implement `FeeConcession`, `FeeRefund`, `FeeReceipt` reversal, and `FeeInstallment` behind approved RBAC & approval thresholds.

---

## 11. Test Strategy

Create `scripts/test_milestone_d_finance.ts` against `prisma/isolated_test.db` covering:
- Duplicate invoice & duplicate `transactionReference` prevention.
- Partial payment, exact final payment (with float edge cases), overpayment rejection, and `CANCELLED` invoice payment rejection.
- Sequential `INV-YYYY-XXXX` / `REC-YYYY-XXXXXX` generation under concurrent `Promise.all` submissions.
- Ledger consistency (`totalDemand - concessions - netPaid == outstandingBalance`).
- Concession & refund approval RBAC (Finance/Principal vs HOD vs Faculty/Student `FORBIDDEN`).
- Payment reversal preserving original `FeeReceipt` row and recalculating invoice balance.
- Installment status transitions & overdue detection.
- `FinanceAuditLog` SQLite append-only trigger enforcement (`UPDATE`/`DELETE` rejected).
- Student portal isolation (`STUDENT_VIEWER` own receipts only, `FACULTY_MEMBER` blocked) and CSV/print data accuracy.

---

## 12. Risks & Unresolved Questions

1. **Operational DB Sync:** Remember Milestone C's finding—`prisma/dev.db` still awaits approved migration deployment before running the current schema against it.
2. **Rounding/Currency:** SQLite `Float` vs PostgreSQL `DECIMAL` precision must be normalized in Stage D.2.
3. **Policy Ambiguity:** Stage D.4 cannot safely hardcode concession types, late fees, or refund eligibility without RPIHM management confirmation.

---

## 13. Recommended First Implementation Stage

Begin with **Milestone D.2 — Financial Correctness, Sequential Numbering, Printable Receipts & Append-Only Audit Foundation**, because it fixes concrete financial bugs and delivers immediate operational value (printable receipts + audit trail + bug fixes) **without waiting on unconfirmed concession/refund/installment policies**.
