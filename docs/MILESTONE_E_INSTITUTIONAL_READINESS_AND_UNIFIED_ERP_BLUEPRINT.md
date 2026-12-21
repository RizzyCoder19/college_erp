# RPIHM CampusOS — Milestone E
## Complete Institutional Readiness, Unified ERP Architecture & Product Audit Blueprint

**Date:** 2026-12-20  
**Mode:** Strictly **READ-ONLY** audit and architecture blueprint (no application code, schema, or database modified)  
**Workspace:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` / `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Preflight Working-Tree Entries:** `153`  
**Protected Database Fingerprints:**
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

---

## 1. Executive Readiness Assessment

RPIHM CampusOS has a substantial, well-structured operational core built on Next.js 16.4.6 App Router, React 19.3.0, TypeScript strict mode, Tailwind CSS 4, and Prisma 5.22 (`50` models across `9` formal migrations in `prisma/migrations/`). The **Finance** foundation (D.2, D.2.1, D.3, D.3.1, D.3.2), **Academics master-data lifecycle & audit** (B, C), **Institutional Governance & Academic Council** (2E.4), **Notices & Broadcasts**, **Academic Calendar**, **Student & Faculty Portals**, and **Auth/Security hardening** (A) are implemented and verified on isolated/disposable databases.

**Key Readiness Conclusion:** CampusOS is **ready for structured isolated demonstration**, but **not yet ready for live operational deployment with verified institutional records**. Three foundational gaps stand between the current prototype and a unified institutional ERP:
1. **Academic-Year Context Separation (P0):** `TopBar.tsx` renders a hardcoded `<option value="2026 – 27">` dropdown; `TimetableEntry`, `AttendanceSession`, and `TeachingAssignment` lack direct `academicYearId` foreign keys; and `AcademicYear.isCurrent` lacks a DB-level partial unique constraint.
2. **Operational Database & PostgreSQL Migration Readiness (P0):** `prisma/dev.db` remains intentionally untouched on its older migration baseline (6 migrations), while isolated DBs carry all 9 migrations and 14 SQLite triggers; PostgreSQL trigger definitions (`prisma/postgres/triggers.sql`) have not yet been executed against a live PostgreSQL runtime; monetary columns remain `Float` in SQLite.
3. **Institutional Data Provenance & Bulk Onboarding (P0):** No dedicated Import Centre exists yet for safe Excel/CSV onboarding of real students, faculty, enrolments, or historical finance records.

---

## 2. Complete Module Inventory & 3. Module Completion Matrix

Status definitions:
- **1 — Implemented & Connected:** Real DB models, DAL/actions, RBAC, UI, and isolated test evidence.
- **2 — Partially Implemented:** Core flows work, with concrete integration, UX, or scope gaps.
- **3 — UI-Only Placeholder:** Route renders `ModulePlaceholder` with no backing models/DAL.
- **4 — Backend Exists / UI Missing:** Not currently applicable to primary modules.
- **5 — Missing Entirely:** No route, no component, no schema.
- **6 — Policy/Data Blocked:** Functionality exists or is gated pending verified institutional policy/data.
- **7 — Operationally DB Blocked:** Tested in isolated DBs, awaiting authorized migration of operational DB / PostgreSQL.

| Module | Status | Existing Route(s) | Key Component(s) | DAL / Service / Actions | Primary Prisma Models | Known Gaps / Defects | Priority |
|---|---|---|---|---|---|---|---|
| **Dashboard** | **1** (with AY gap) | `/` | `src/app/page.tsx` | Direct Prisma aggregates | `Student`, `Staff`, `StudentFeeInvoice`, `FeeReceipt`, `AttendanceSession` | D.2 aligned `PARTIALLY_PAID` & `CANCELLED` exclusion; lacks viewing-year scoping | **P1** |
| **Students** | **2** | `/modules/students`, `/modules/students/[id]` | `StudentsView`, `StudentDossierView`, `StudentDocumentsTab`, `CohortProgressionModal` | `studentRepository`, `students.ts`, `studentDocuments.ts`, `academicProgressionService` | `Student`, `Enrolment`, `StudentDocument`, `StudentDocumentVerification` | No `photoUrl` / linked avatar field on `Student`; dossier photo placeholder uses initials; progression policies awaiting ratification | **P1** |
| **Academics** | **1** | `/modules/academics` | `AcademicsView` | `academicRepository`, `academicLifecycleRepository`, `academicMasterService`, `academics.ts` | `AcademicYear`, `AcademicTerm`, `Department`, `Programme`, `Semester`, `Subject`, `Division`, `AcademicMasterAudit` | Operational DB migration pending (`7`); `isCurrent` enforced in app code rather than DB partial unique index | **P0** (DB) |
| **Faculty** | **2** | `/modules/faculty` | `FacultyView` | `facultyRepository`, `workloadService`, `faculty.ts`, `workloadActions.ts` | `Staff`, `TeachingAssignment`, `Department` | No dedicated `/modules/faculty/[id]` individual dossier page; no photo field on `Staff`; `TeachingAssignment` lacks direct `academicYearId` | **P1** |
| **Attendance** | **2** | `/modules/attendance` | `AttendanceView` (`initialTab="mark"`) | `attendanceRepository`, `attendance.ts` | `AttendanceSession`, `AttendanceRecord` | `AttendanceSession` lacks direct `academicYearId`; scoped via `division`/`enrolment` | **P1** |
| **Timetable** | **2** | `/modules/timetable` | `AttendanceView` (`initialTab="timetable"`) | `timetableRepository`, `timetable.ts` | `TimetableEntry` | Shared shell inside `AttendanceView`; `room` is free-text `String?` (no `FacilityRoom` FK); no direct `academicYearId` | **P1** |
| **Examinations** | **6** (engine 1) | `/modules/examinations` | `ExaminationsView` | `examRepository`, `assessmentDivisionRepository`, `resultCompilationService`, `policyRepository`, `governanceRepository`, `examinations.ts`, `policies.ts`, `governance.ts` | `ExamSession`, `AssessmentComponent`, `StudentAssessmentEntry`, `ExamResultSummary`, `SubjectResultEntry`, `AssessmentDivisionSubmission`, `AcademicPolicy`, `GovernanceCouncil`..`GovernanceAuditLog` | Official result compilation intentionally fail-closed until verified Academic Council charter & ratified policy supplied | **P0** (policy) |
| **Finance** | **1** (D.2–D.3.2 verified) | `/modules/finance`, `/modules/finance/receipts/[receiptId]` | `FinanceView` (7 tabs), `FinanceInvoicesTab`, `FinancePaymentsTab`, `FinanceReportsTab`, `PrintableReceipt` | `feeRepository`, `fees.ts`, `money.ts` | `FeeStructure`, `FeeHead`, `StudentFeeInvoice`, `FeeReceipt`, `FinanceSequence`, `FinanceAuditLog` | Concessions, refunds, reversals, installments deferred pending policy; `Float` columns in SQLite; operational DB migration pending | **P2** (policy) |
| **Placements** | **3** | `/modules/placements` | `ModulePlaceholder` | None | None | UI placeholder only; no recruiter/drive/application/offer models | **P2** |
| **Facilities** | **3** | `/modules/facilities` | `ModulePlaceholder` | None | None (`TimetableEntry.room` is `String?`) | UI placeholder only; no rooms/labs/assets/maintenance models | **P2** |
| **Calendar** | **1** | `/modules/calendar` | `CalendarView`, `PortalCalendarView` | `calendarRepository`, `calendarService`, `calendar.ts` | `AcademicEvent` (`academicYearId` FK) | Well-integrated with portals | **P3** |
| **Notices** | **1** | `/modules/notices` | `NoticesView`, `RecipientNoticeDetailModal` | `noticesRepository`, `noticesService`, `notices.ts` | `InstitutionalNotice`, `NoticeSequence`, `NoticeAcknowledgement`, `NoticeReadReceipt` | Uses `academicYearCode` string rather than `academicYearId` FK | **P3** |
| **Reports** | **1** | `/modules/reports` | `ReportsView` | `reportsRepository`, `reports.ts` | Read-only cross-module aggregates | 2E.1 server-action auth hardened; CSV export active; lacks viewing-year propagation across all reports | **P1** |
| **Settings** | **1** | `/modules/settings` | `SettingsView` | `settingsRepository`, `deletionRequestRepository`, `settings.ts`, `deletionRequests.ts` | `UserAccount`, `InstitutionalDeletionRequest`, `AcademicPolicy`, `Governance*` | Operational DB lacks latest 3 migrations | **P1** |
| **Help & Support** | **5** (modal trigger only) | None (`Sidebar.tsx` `onOpenHelp`) | Modal callback only | None | None | No route, no knowledge base, no ticket queue or lifecycle | **P2** |
| **Student Portal** | **1** | `/portal/student`, `/portal/student/receipts/[receiptId]` | `StudentPortalView`, `PrintableReceipt` | `portalStudent.ts`, `fees.ts` (`getPrintableReceiptAction`) | Self-scoped `Student`, `Enrolment`, `Attendance`, `ExamResultSummary`, `StudentFeeInvoice`, `FeeReceipt`, `InstitutionalNotice`, `AcademicEvent` | Self-scope verified in D.3/D.3.1/D.3.2 | **P1** (polish) |
| **Faculty Portal** | **1** | `/portal/faculty` | `FacultyPortalView`, `FacultyGradingWorkspace`, `FacultyWeeklyTimetableMatrix` | `portalFaculty.ts`, `workloadActions.ts` | Self-scoped `Staff`, `TeachingAssignment`, `TimetableEntry`, `AttendanceSession`, `AssessmentDivisionSubmission` | Teaching assignments lack direct `academicYearId` | **P1** |
| **Auth & Accounts** | **1** (A verified) | `/login`, `/forbidden`, `/api/dev-login`, `/api/auth/verify-role` | `AnimatedLampLogin` | `auth.ts`, `session.ts`, `guards.ts`, `roles.ts` | `UserAccount`, `Session` | In-memory login rate limiter is single-instance only (Redis/shared store needed for multi-instance production) | **P0** (prod) |
| **Notifications** | **2** | TopBar popover | `NotificationPopover` | Reuses `notices.ts` unread count | `InstitutionalNotice` / `NoticeReadReceipt` | No dedicated multi-source `Notification` table for finance/exam/ticket events | **P2** |

**Explicitly Excluded Modules (Confirmed in `src/app/modules/[slug]/page.tsx` via `isExcludedModule`):** `library`, `hostel`, `transport` return HTTP `404`.

---

## 4. Academic-Year Architecture Audit

### Current State (Verified)
- `AcademicYear` (`prisma/schema.prisma:17`) stores `code`, `name`, `startDate`, `endDate`, `isCurrent`, `status` (`ACTIVE` / `INACTIVE` / `ARCHIVED`), `archivedAt`.
- **Direct `academicYearId` Foreign Keys:** `AcademicTerm` (`Cascade`), `Enrolment` (`Restrict`), `ExamSession` (`Restrict`), `FeeStructure` (`Restrict`), `AcademicEvent` (`Restrict`), `AcademicPolicy` (`SetNull`), `GovernanceMeeting` (`SetNull`).
- **String-only `academicYearCode` (no FK):** `NoticeSequence`, `InstitutionalNotice`, `FinanceSequence`.
- **Missing Direct `academicYearId`:** `TimetableEntry`, `AttendanceSession`, `TeachingAssignment` (rely indirectly on `Division`/`Semester`, risking cross-year blending if divisions are reused).
- **UI Gap (`src/components/layout/TopBar.tsx:206`):** The header dropdown is hardcoded to `<option value="2026 – 27">2026 – 27</option>` and does not query `AcademicYear` or propagate context to modules.
- **DB Constraint Gap:** Only application code in `academicLifecycleRepository.ts` prevents multiple `isCurrent = true` rows; no SQLite/PostgreSQL partial unique index (`WHERE isCurrent = true`) enforces it at the DB level.

### Proposed Dual-Concept Architecture
1. **Active Academic Year (Institutional Operational Year):**
   - Stored in `AcademicYear.isCurrent = true` (backed by a DB partial unique index where supported).
   - Controlled exclusively by `SYSTEM_ADMIN` (Principal) via an audited lifecycle transition (`AcademicMasterAudit`).
   - Drives new admissions, default invoice/receipt sequencing, default notice numbering, and write operations.
2. **Viewing Academic Year (User Session / URL Scope):**
   - Stored in URL query param (`?ay=<academicYearCode>`) with fallback cookie/context defaulting to the Active Academic Year.
   - Read-only viewing filter available to Principal, HOD, Faculty, and Students for inspecting historical records without ever mutating `AcademicYear.isCurrent`.
   - Clearly displays a subtle **"Viewing Historical Year: `<code`>"** banner whenever `viewingYear !== activeYear`, and disables/guards creation of new records in archived years.
3. **Recommended Components & Changes:**
   - `AcademicYearContextProvider` (server-loaded list of `ACTIVE`/`ARCHIVED` years passed from `AppShell`) + live `TopBar` selector.
   - Add nullable `academicYearId` FK (backfilled via `Enrolment`/`ExamSession`/`AcademicYear`) to `TeachingAssignment`, `TimetableEntry`, and `AttendanceSession` in a future migration milestone.
   - Convert `InstitutionalNotice` to reference `academicYearId` alongside `academicYearCode` for referential integrity.

---

## 5. Unified Institutional Data Architecture

- **Canonical Identities:**
  - Student: `Student.id` (UUID internal PK), `Student.prn` (unique institutional key), `Student.rollNumber` (unique).
  - Staff / Faculty: `Staff.id` (UUID internal PK), `Staff.employeeId` (unique institutional key).
  - Auth link: `UserAccount.studentId` / `UserAccount.staffId` (1:1 optional links).
- **Identified Fragmentation / Duplication:**
  - `TimetableEntry.room` is free-text `String?` instead of FK to a structured `FacilityRoom`.
  - `Student.mentorFaculty` is free-text `String?` instead of FK to `Staff.id`.
  - `Student.attendanceRate` is a cached `Float?` column that can drift from `AttendanceRecord` aggregates.
  - `Student` and `Staff` lack `avatarDocumentId` / `photoUrl` links (even though `StudentDocument.category` already supports `"PHOTOGRAPH"`).
  - `NoticeSequence`, `InstitutionalNotice`, and `FinanceSequence` use `academicYearCode` string rather than `AcademicYear.id` FK.
- **Canonical Governance Principles:** Single source of truth for identity (`Student`, `Staff`), historical year linkage via `Enrolment` (never mutating historical enrolments in place), `onDelete: Restrict` on financial/academic history, and append-only audit tables (`AcademicMasterAudit`, `AcademicPolicyAudit`, `GovernanceAuditLog`, `FinanceAuditLog`).

---

## 6. Student Dossier UX Blueprint

- **Existing Foundation:** `/modules/students` (`StudentsView`) and `/modules/students/[id]` (`StudentDossierView`) already exist and link to `Student`, `Enrolment`, `StudentDocument`, attendance, fees, and exam records.
- **Target Dossier Sections & Existing Data Sources:**
  1. **Identity & Personal:** `Student` (add optional `avatarDocumentId` linking to verified `StudentDocument` with `category = "PHOTOGRAPH"`; tasteful initials placeholder when absent — never stock/AI photos).
  2. **Academic Information:** `Enrolment` → `AcademicYear`, `Programme`, `Semester`, `Division`.
  3. **Attendance:** `AttendanceRecord` + `AttendanceSession` (computed live per viewing year; retire stale `Student.attendanceRate` drift).
  4. **Finance & Fee Ledger:** `FeeRepository.getStudentFeeLedger` + direct `/modules/finance/receipts/[id]` print links (D.3.2).
  5. **Examinations & Results:** `ExamResultSummary`, `SubjectResultEntry` (published-only for students; policy gate intact).
  6. **Documents:** `StudentDocument` + `StudentDocumentVerification` (secure download route already hardened in Milestone A).
  7. **Academic Progression:** Historical `Enrolment` timeline (`ENROLLED`, `PROMOTED`, `DETAINED`).
  8. **History & Audit:** Read-only timeline scoped strictly to `SYSTEM_ADMIN` / `ACADEMIC_ADMIN`.
- **RBAC:** Students see only their own portal (`/portal/student`); Faculty see only assigned-division academic data (no Finance or private personal docs).

---

## 7. Faculty Dossier UX Blueprint

- **Existing Foundation:** `/modules/faculty` (`FacultyView`) lists `Staff`, `Department`, and `TeachingAssignment`; `/portal/faculty` serves self-service. No `/modules/faculty/[id]` dossier route exists yet.
- **Proposed Editorial Profile Directory & Individual Dossier (`/modules/faculty/[id]`):**
  - Clean editorial profile cards (appropriate for a compact college faculty roster) with initials placeholder or verified uploaded photograph (`Staff.photoDocumentId` — never fabricated images).
  - Sections: Verified Name & Designation (`Staff`), Department (`Department`), Teaching Subjects & Assigned Divisions (`TeachingAssignment`), Weekly Timetable (`TimetableEntry`), Workload Summary (`workloadService`), Employment Status (`Staff.status`), Authorized Contact Info (role-gated), and Academic Responsibilities (e.g., `GovernanceMember` where authorized).

---

## 8. Help & Support Blueprint

- **Current Status:** **Missing (Modal trigger only).** `Sidebar.tsx` renders a `Help & Support` button invoking `onOpenHelp`, with no route, no schema, and no ticket backend.
- **Proposed Models (Future Milestone):**
  - `SupportArticle` (category, title, content, audience, isPublished, updatedAt)
  - `SupportTicket` (ticketNumber via sequence, requesterId, role, category, priority, subject, description, status, assignedToId, resolvedAt, closedAt)
  - `SupportComment` (ticketId, authorId, body, isInternal, createdAt)
  - `SupportAuditLog` (append-only status/assignment history)
- **Lifecycle:** `OPEN → IN_PROGRESS → WAITING_FOR_REQUESTER → RESOLVED → CLOSED` (server-side validated transitions).
- **Views:** Student/Faculty submit & track own tickets + browse FAQ; Admins manage queue, assign, respond with internal/public notes, resolve/close. No invented SLAs or fictional support department names.

---

## 9. Placements & Facilities Assessment

- **Placements (`/modules/placements`):** Currently renders `ModulePlaceholder` only. Real institutional implementation requires: `PlacementCompany`, `PlacementDrive`, `PlacementApplication`, `PlacementOffer` — **blocked on college confirmation** of eligibility rules, placement coordinator role, and actual recruiter records.
- **Facilities (`/modules/facilities`):** Currently renders `ModulePlaceholder` only; `TimetableEntry.room` is free text. Real implementation requires: `FacilityRoom` (integrating with `TimetableEntry`), `FacilityAsset`, `MaintenanceRequest` — **blocked on college confirmation** of actual room/kitchen/lab inventory and maintenance workflow.
- **Other Modules Checked:**
  - `Settings`: Active, backed by `settingsRepository` and `deletionRequestRepository`.
  - `Reports`: Active, 2E.1 hardened, Finance totals reconciled in D.2/D.2.1/D.3.
  - `Calendar`: Active and integrated with portals.
  - `Notices`: Active with acknowledgements & read receipts.
  - `Notifications`: Currently a popover reading unread `InstitutionalNotice` records; can evolve into a unified `Notification` feed later (P2).

---

## 10. Institutional Bulk Import Strategy

Dedicated **Import Centre** (`/modules/settings/import` or `/modules/academics/import`, `SYSTEM_ADMIN` only, audited):
1. **Excel/CSV Upload** (file size/MIME validation, staged in disposable import batch).
2. **Column Mapping** (map source headers to canonical Prisma fields).
3. **Schema & Business Validation** (PRN uniqueness, email format, valid dates, positive paise amounts).
4. **Duplicate Detection** (match against `prn`, `rollNumber`, `employeeId`, `invoiceNumber`, `transactionReference`).
5. **Foreign-Key Resolution** (strict order: `AcademicYear → Department → Programme → Semester → Division → Subject → Staff → Student → Enrolment → FeeStructure → Invoice → Receipt`).
6. **Dry-Run Preview** (summary of inserts, skips, conflicts — zero DB writes).
7. **Inline Error Correction** & **Error Report CSV Export**.
8. **Administrator Approval Gate** (explicit confirmation before commit).
9. **Transactional Controlled Import** (tagged with `importBatchId` and `sourceProvenance` so imports are traceable and distinguishable from synthetic demo data).
10. **Post-Import Reconciliation & Rollback** (record counts, financial totals in paise, and batch rollback prior to downstream mutation).
11. **Audit History** (`ImportBatchAudit`).

---

## 11. Operational Readiness & 12. Security / RBAC Findings

- **Migration History:** 9 formal SQLite migrations exist (`20261031000000_init` .. `20261218020000_add_finance_sequence_and_audit`). `prisma/dev.db` remains untouched on its earlier baseline (`6` migrations) pending explicit authorization.
- **PostgreSQL Compatibility:** `prisma/postgres/triggers.sql` contains 14 PL/pgSQL triggers (reviewed statically only; live PostgreSQL testing required before production cutover).
- **Currency Columns:** Prisma retains `Float` in SQLite; application calculations use integer paise (`src/lib/utils/money.ts`). Migrate to `Decimal` / integer minor units during PostgreSQL production transition.
- **Auth & Rate Limiting:** Session hashing, RBAC guards, `/api/dev-login` production block, and document download auth verified (Milestone A). **Production gap:** login rate limiter is in-memory (needs Redis/shared store for serverless/multi-instance Vercel deployment).
- **Lint Status:** `0` errors, `80` warnings (primarily `unused-vars` and React Compiler `set-state-in-effect` warnings).
- **Test & Safety Guard:** `db:test-guard` (26/26), Milestone A (15/15), B (35/35), C (31/31), 2E.4 (30/30), M6 (59/59), D.2 (47/47), D.2.1 (26/26), D.3 (26/26), D.3.2 Chrome CDP receipt/PDF verified.

---

## 13. Missing Institutional Information & Decisions

See companion document: `docs/MILESTONE_E_INSTITUTIONAL_DECISIONS_REQUIRED.md`.

---

## 14. Dependency-Aware Milestone Roadmap & 15. Priorities

| Priority | Milestone | Focus | Key Dependencies |
|---|---|---|---|
| **P0** | **E.1 — Operational DB & Production Readiness Prep** | Plan authorized PostgreSQL migration testing, `Float → Decimal` mapping, shared rate-limiter design (Redis), and partial unique index for `AcademicYear.isCurrent` | PostgreSQL runtime & institutional sign-off |
| **P0** | **F.1 — Dual Academic-Year Context** | Live `TopBar` Viewing-Year selector backed by `AcademicYear`, `?ay=` context, historical banner, and `academicYearId` backfill on `TeachingAssignment` / `TimetableEntry` / `AttendanceSession` | Existing `AcademicYear` lifecycle (Milestone C) |
| **P1** | **F.2 — Unified Student & Faculty Dossiers** | Add optional `photoDocumentId` (initials fallback), build `/modules/faculty/[id]` dossier, replace free-text `Student.mentorFaculty` link | F.1 |
| **P1** | **F.3 — Safe Bulk Import Centre** | Staged CSV/XLSX import with dry-run preview, duplicate/FK checks, provenance tagging, and reconciliation | Verified institutional source files |
| **P2** | **G.1 — Help & Support Centre** | `SupportArticle`, `SupportTicket`, `SupportComment`, `OPEN → CLOSED` lifecycle, portal & admin queues | Institutional support routing decisions |
| **P2** | **G.2 — Placements & Facilities (Modular)** | Replace `ModulePlaceholder` with real models (`FacilityRoom` linked to `TimetableEntry`, `PlacementDrive`, etc.) | Institutional requirements & room inventory |
| **P2** | **D.4 — Policy-Dependent Finance** | Concessions, waivers, refunds, reversals, installments | Ratified college finance policies |
| **P3** | **H.1 — Unified Notifications & Lint Cleanup** | Multi-source `Notification` table + resolving React effect/unused-var lint warnings | F.1, G.1 |

---

## 16. Risks & Acceptance Criteria

- **Primary Risk:** Mixing synthetic demo records with real college records during onboarding. *Mitigation:* Mandatory `sourceProvenance` / `importBatchId` tagging in F.3 before importing live data.
- **Primary Risk:** Silent cross-year data contamination when activating a new Academic Year. *Mitigation:* Complete F.1 (`academicYearId` scoping + DB unique constraint) prior to the next academic cycle rollover.
- **Primary Risk:** Official result publication or fee concessions without ratified policies. *Mitigation:* Keep existing fail-closed governance gates active until genuine institutional documents are ratified.
- **Acceptance Criteria for Milestone E:** This read-only audit accurately reflects current code, schema, migrations, and verified test/browser evidence, with zero modifications to application code, `prisma/dev.db`, or `prisma/dev.db.pre_notices_migration.bak`.
