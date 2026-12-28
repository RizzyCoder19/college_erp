# G.5.3 Environment, identity and completion roadmap

## Environment map

| Layer | Location | Purpose |
| --- | --- | --- |
| Shared source | G:/rpihm-campusos, main, HEAD 52719a4 | ERP application; G.5.1 and G.5.2 changes are present in this working tree, largely uncommitted |
| Preview | http://localhost:3018, Next production start, listening PID 27628 at inspection | Browser testing |
| Preview datasource | G:/rpihm-campusos/prisma/g4_8_integration_runtime.db | Isolated integration copy |
| Protected | prisma/dev.db, prisma/isolated_dev.db, prisma/isolated_test.db, prisma/g4_1_academic_disposable.db | Preserve |
| Future production | Not established | Verified institutional data, separately authorized onboarding |

The preview was launched in the recorded session with a process-level DATABASE_URL pointing to the integration copy and APP_ENV=test. Prisma reads env(DATABASE_URL) in prisma/schema.prisma. The default .env references dev.db. The process override takes precedence. The running process environment was not independently inspected, so its effective value is supported by the launch record. No production connection or data transfer was performed.

Git lists another worktree at G:/rpihm-campusos-upgrade-worktree on upgrade/nextjs-16-4-6. The G.5 component and mapping files are present in the main working tree. That does not establish that every historical change has been committed.

## Identity

IdentityPhoto prioritizes verified photo URLs, then explicitly mapped stock illustrations, then initials. Four faculty and four student IDs currently have distinct licensed stock assets. No gender inference is used. Mapping metadata now exposes identity ID, category, asset URLs, source URL and licence URL. The source inventory is in G5_1_PORTRAIT_ASSET_INVENTORY.md. Timetable dimensions remain 46×58 and 36×46, with a larger detail portrait. Coverage remains limited by available licensed assets. No new images or identity records were created.

## Finance assessment

Fees manages structures, heads, student demands and balances in feeRepository.ts. FinanceView exposes separate invoice and payment tabs through FinanceInvoicesTab and FinancePaymentsTab. StudentFeeInvoice persists the unique invoice number, enrolment, structure, demand and lifecycle status. FeeReceipt persists a payment reference and amount. The repository implements transactional issuance, payment validation, cancellation restrictions and audit entries. PrintableReceipt and the receipt route exist. The current schema stores amounts as Float; repository calculations use paise. Invoice totals reference fee heads through the structure, and the schema has no immutable invoice-line model. Historical item snapshots and a distinct invoice document lifecycle need design and acceptance before production. Browser and end-to-end finance acceptance were not rerun here.

## Completion roadmap

Status reflects available code and historical evidence, with fresh runtime acceptance still required.

| Workstream | Status | Next acceptance |
| --- | --- | --- |
| Fees and financial management | Implemented, incompletely verified | Reconcile persisted paise, ledger and collection reports |
| Invoices and receipts | Partial | Define immutable issued line snapshots and document lifecycle; approve schema work separately |
| Student and faculty identity | Implemented, incompletely verified | Accept authenticated screens and expand licensed or verified coverage |
| Academic operations | Implemented, incompletely verified | Accept hierarchy and enrolment filters |
| Attendance and examinations | Implemented, incompletely verified | Verify draft, approval and publication boundaries |
| Timetable | Implemented, incompletely verified | Accept responsive grid and scheduling conflicts |
| Student and faculty portals | Implemented, incompletely verified | Verify representative signed-in workflows |
| Documents and assignments | Partial | Verify storage, submission and review lifecycle |
| Notices and approvals | Implemented, incompletely verified | Verify audience and publication workflow |
| Facilities and events | Implemented, incompletely verified | Verify booking and maintenance transitions |
| Placements | Partial | Verify eligibility, applications and outcome governance |
| Reports and analytics | Partial | Reconcile report definitions to source data |
| Database and PostgreSQL readiness | Partial | Plan provider migration and rehearsal with approval |
| Verified institutional onboarding | Not implemented as an approved import | Obtain authorized source exports and validation rules |
| Security and audit governance | Partial | Review role scope, audit retention and operational controls |
| AI assistant | Not implemented in this milestone | Define approved scope after core acceptance |
| Deployment and operational readiness | Partial | Establish deployment, backup and recovery acceptance |

Recommended next milestone is invoice lifecycle and financial reconciliation. Begin with read-only reconciliation and explicit approval of any required schema changes. Preserve existing receipts and keep production onboarding separate.
