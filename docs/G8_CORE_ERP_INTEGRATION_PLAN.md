# RPIHM CampusOS — G.8 Core ERP Integration Plan

**Status:** **CATEGORY A AUTOMATED COMPLETE** — G.8.1 (`13/13`), G.8.2 (`14/14`), G.8.3 (`15/15`), G.8.4 (`8/8`) **PARTIALLY VERIFIED** (automated **PASS**; G.8.5 **IN PROGRESS** — read-only Phase 1 ready, write Phase 2 **DEFERRED** pending offline rollback copy; **Category B** institutional decisions open)  
**Date:** 2026-12-26  
**Repository:** `G:\rpihm-campusos` (`main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`)  
**Scope Note:** **Resource Booking** is formally **DEFERRED** per owner decision (G.7.3). Its UI was removed from `FacilitiesView.tsx` while backend services, database schema, and historical records remain preserved.

---

## 1. Existing Implemented Capabilities (Verified Baseline)

The repository currently exposes **58 Prisma models** and the following working core modules:

| Domain | Implemented Backend / Schema | Active UI | Notes |
| --- | --- | --- | --- |
| **Auth, RBAC & Sessions** | `UserAccount`, `Session`, `src/lib/auth/roles.ts`, `programmeScope.ts` | `/login`, shell guards | 4-role matrix (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`) verified **33/33** in Batch 2. |
| **Academic Master Hierarchy** | `AcademicYear`, `Department`, `Programme`, `Semester`, `Subject`, `Division`, `AcademicPolicy` | `/modules/academics` | Authoritative source for all scopes. Official ratified `AcademicPolicy` values still pending. |
| **Students & Enrolment** | `Student`, `Enrolment`, documents, `ProfilePhoto` | `/modules/students`, Student Portal | Progressive loading; photo scope verified (`SEC-08`, `6/6`). |
| **Faculty & Assignments** | `Staff`, `TeachingAssignment` (unique `[staffId, subjectId, divisionId, academicYearId]`), workload | `/modules/faculty`, Faculty Portal | Multi-year safe; workload report action (`getFacultyAssignmentWorkloadReportAction`) wired in `ReportsView`. |
| **Timetable** | `TimetableEntry` linked to teaching assignments & academic year | `/modules/timetable` | Multi-session slot rows, `All Days` filter, `slotChoices` restored (G.6.10). |
| **Attendance** | `AttendanceSession`, `AttendanceRecord` | `/modules/attendance`, portals | `SEC-03` & `SEC-05` fixed and verified (`9/9`, 0 DB writes on denied). |
| **Examinations & Results** | `ExamSession`, `AssessmentComponent`, `StudentAssessmentEntry`, `AssessmentDivisionSubmission`, `ExamResultSummary`, `SubjectResultEntry` | `/modules/examinations`, portals | `SEC-01` & `SEC-06` fixed and verified (`12/12`, `4/4`). Official compilation gated on ratified `AcademicPolicy`. |
| **Finance & Fees** | `FeeStructure`, `FeeHead`, `StudentFeeInvoice`, `FeeReceipt`, `FinanceSequence`, `FinanceAuditLog` | `/modules/finance` | Core reconciliation matches `FinanceCollectionReport` (`B4`). Invoice year guard (`DEF-01`) verified. |
| **Notices & Calendar** | `InstitutionalNotice`, `AcademicEvent` | `/modules/notices`, `/modules/calendar` | Draft isolation & read receipts verified at DB/lifecycle layer. |
| **Placements** | `Employer`, `PlacementDrive`, `PlacementApplication` | `/modules/placements`, `ReportsView` | Placement Summary tab + formula-safe CSV wired (G.7.2). |
| **Facilities (Active Scope)** | `CampusResource`, `ResourceMaintenance` *(ResourceBooking preserved in backend/DB as **DEFERRED**)* | `/modules/facilities` | Active UI covers Overview, Campus Spaces, Maintenance, and Reports & Exports (G.7.3). |
| **Reports & Settings** | `reportsRepository.ts`, `reports.ts`, `buildCsvDocument`, audit settings | `/modules/reports`, `/modules/settings` | Faculty Workload & Placement Summary tabs + CSV exports wired (G.7.2). |
| **Executive Dashboard** | `policySummary.ts`, `ExecutiveOverview.tsx` | `/` | Policy availability indicator (`PARTIAL`/`UNAVAILABLE`) wired (G.7.2); hidden when `OK`. |

---

## 2. Missing Core Capabilities

1. **Admissions Funnel:** No applicant, enquiry, document verification, merit list, or offer-to-enrolment conversion workflow.
2. **Leave Management:** No student or staff leave request, approval, or attendance-reconciliation workflow.
3. **Help & Support Persistence:** `/modules/help` is static UI only — no ticket model, routing, SLA, or admin response workflow (`DEF-07`).
4. **Ratified Academic Policy & Weighted Grading:** `AcademicPolicy` model exists, but official passing thresholds, ATKT/re-exam rules, grace marks, and weighted internal/external compilation formulas are not yet ratified.
5. **Finance Immutable Snapshots & Reversals:** No immutable line-item snapshots on `StudentFeeInvoice`, no exact-money (`Decimal`/integer paise) storage, and no receipt reversal/credit-note workflow (`DEF-04`, blocked on `D01–D10`).
6. **Student/Staff Bulk Import & Onboarding Verification:** No validated institutional CSV import pipeline with dry-run reconciliation and duplicate/PRN collision reporting.
7. **Credential Rotation Completion:** `scripts/provision_targeted_accounts.ts` is sanitized in the working tree, but credentials committed in `e1d41af` on `origin/main` still require rotation (`SEC-07`).

---

## 3. Broken or Incomplete Cross-Module Relationships

1. **Student Progression → Enrolment / Finance / Exams (`DEF-02`):** Single-student progression guards were implemented in G.6.3, but end-to-end automated verification across cohort promotion, new-year fee invoice generation, and historical exam transcript preservation is incomplete.
2. **Timetable → Attendance Session Generation:** Timetable slots reference `TeachingAssignment`, but attendance sessions are not automatically verified against scheduled room/division/day slots with conflict detection.
3. **Exam Result Compilation → Student Portal & Progression:** Compilation and publication remain blocked until `AcademicPolicy` thresholds and weighted rules are ratified by the institution.
4. **Finance Live `FeeHead` Coupling (`DEF-04`):** Historical invoice descriptions resolve through live `FeeHead` records instead of immutable snapshots; editing a fee head name or structure can retroactively distort historical invoice views.
5. **Student Profile Visibility in Search (`SEC-04`):** Peer PRN enumeration is blocked, but institutional confirmation is pending on whether staff `employeeId` should be visible to `STUDENT_VIEWER`.
6. **HOD Programme Scope (`DEC-HOD-01/02`):** `programmeScope.ts` enforces provisional scoping (`SEC-08` passes `6/6`), but final multi-department/programme HOD ownership rules are not yet formally signed off.

---

## 4. Duplicate, Conflicting, or Stale Data Risks

| Risk Area | Current Evidence | Mitigation Required |
| --- | --- | --- |
| **Multiple Local Databases** | 5 protected DBs (`dev.db`, `isolated_dev.db`, `isolated_test.db`, `g4_1_academic_disposable.db`, `g4_8_integration_runtime.db`) plus historical `.bak` files and stale `.db-journal` files. | Designate a single canonical dev baseline (`prisma/dev.db` matches its backup `ba4fb896...`) only after owner sign-off. Keep all tests on disposable copies via `scripts/run_g7_disposable_tests.mjs`. |
| **Floating-Point Money Representation** | `StudentFeeInvoice` / `FeeReceipt` use `Float` / JS `Number`. | Migrate to integer paise or fixed `Decimal(12,2)` during approved `D01–D10` work (prerequisite for PostgreSQL migration). |
| **Mutable Fee Head Descriptions** | Live joins on `FeeHead` can alter historical invoice labels. | Snapshot `feeHeadCode`, `feeHeadName`, and `amount` at invoice creation. |
| **Monolithic UI Components** | `TimetableView.tsx` (~1,499 L), `StudentsView.tsx` (~1,440 L), `FacultyView.tsx` (~1,232 L) increase regression risk when editing shared state. | Defer refactoring until G.8 functional flows are locked with E2E tests; decompose incrementally only when touching a module for functional changes. |
| **Uncommitted Working Tree Hygiene** | `225+` uncommitted entries including historical docs, ZIPs, and reference folders (`DEF-10`). | Audit and separate deliverables from scratch/reference artifacts before any GitHub push. |
| **Stale Deferred Resource Booking Data** | `ResourceBooking` table & backend remain in DB/codebase (`G.7.3`). | Clearly mark as `DEFERRED` in developer docs; do **not** drop tables or delete historical records without explicit owner approval. |

---

## 5. Required End-to-End Integration Workflows

1. **Journey A — Academic Setup → Student Onboarding → Enrolment → Portal:** Create `AcademicYear`, `Department`, `Programme`, `Semester`, `Division`, `Subject` → create `Student` + `Enrolment` → link `UserAccount` → verify Student Portal reflects exact cohort, subjects, and fails closed when unlinked.
2. **Journey B — Faculty → Assignment → Timetable → Attendance → Summary:** Create `Staff` → assign `TeachingAssignment` (scoped by year/division/subject) → schedule `TimetableEntry` → take attendance (verify assigned succeeds, spoofed/unassigned/cross-year fails with 0 writes) → verify student attendance summary matches session records.
3. **Journey C — Exam Setup → Marks Entry → Moderation → Publication → Progression:** Create `ExamSession` + `AssessmentComponent` → enter marks (`FACULTY_MEMBER` scoped to assigned year & division) → submit/moderate → compile using ratified `AcademicPolicy` → publish → verify Student Portal transcript and next-year progression eligibility.
4. **Journey D — Fee Structure → Immutable Invoice → Payment → Receipt → Reconciliation:** Create `FeeStructure` + `FeeHead` → issue snapshot-backed `StudentFeeInvoice` (reject year mismatch) → record exact-money `FeeReceipt` → verify reversal/credit-note audit trail → confirm `FinanceDashboard`, `FinanceCollectionReport`, and student ledger agree to the exact paisa.
5. **Journey E — Notice Draft → Target Audience → Publish → Read Receipt:** Save draft notice (hidden from students/faculty) → publish to targeted programme/division → verify authorized users see & acknowledge → out-of-scope users denied.
6. **Journey F — Cross-Module Reporting & Dashboard Integrity:** Verify Executive Dashboard KPIs, policy availability indicator, Faculty Workload Report, Placement Summary Report, and CSV exports reconcile 1:1 against underlying transactional tables for each role scope.

---

## 6. Dependencies & Blockers

| Blocker | Blocks | Owner / Source |
| --- | --- | --- |
| **Official `AcademicPolicy` Ratification** | Journey C (exam compilation, grading, ATKT, progression gates) | Institution / HOD / Exam Controller |
| **Finance Decisions `D01–D10`** | Journey D (immutable snapshots, exact-money migration, reversal/refund rules, late-fee policy) | Institution / Accounts / Owner |
| **HOD Scope Sign-off (`DEC-HOD-01/02`)** | Final multi-programme authorization acceptance | Institution / Principal / Owner |
| **Credential Rotation (`SEC-07`)** | Production security readiness (leaked literals in `e1d41af` on `origin/main`) | Repository / Infra Owner |
| **Manual Brave Acceptance Walkthrough** | Replacing `NOT TESTED` status on interactive UI flows | Product Owner / QA |
| **Canonical DB Consolidation Approval** | Retiring duplicate local/isolated DBs safely | Product Owner |

---

## 7. Prioritized Implementation Sequence (Category A vs Category B)

Institutional decisions in **Category B** must **not** block independent technical integration work in **Category A**.

### Category A — Ready Now (No Schema or Institutional-Policy Changes Required)
- **G.8.1 — Timetable ↔ TeachingAssignment ↔ Attendance Relational Integrity** *(**PARTIALLY VERIFIED** 2026-12-26 — automated **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**, `tsc` `exit 0`, ESLint `exit 0`; manual Brave acceptance **`NOT TESTED`**)*: Enforces cross-year `TeachingAssignment` checks, academic-year-scoped timetable conflict detection, division-to-cohort assignment matching, validated `timetableEntryId` linkage on `AttendanceSession` (exists, not `CANCELLED`, matching year/weekday/semester/division/subject/faculty), and `academicYearId`-scoped cohort loading in `getCohortForSession`, `getCohortForSessionAction`, `AttendanceView.tsx`, and `portalFaculty.ts`. **Known limitation:** `TimetableEntry` is recurring-weekday only (no one-off rescheduling/exception table in current schema).
- **G.8.2 — Student → Enrolment → Progression → Student Portal Integrity** *(**PARTIALLY VERIFIED** 2026-12-26 — automated **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**, ESLint `exit 0`; manual Brave acceptance **`NOT TESTED`**)*: Hardened `StudentRepository.executeCohortProgression` (deduplicated `studentIds`, `destinationAcademicYearId`-scoped capacity check, `CONFLICTING_ACTIVE_ENROLMENT` guard, atomic exact-row source archival) and fixed `portalStudent.ts` year scoping (`getStudentSelfTimetable` and `getStudentSelfAttendance` now always pass `academicYearId: ayFilterId ?? activeEnrolment.academicYearId`).
- **G.8.3 — Faculty → TeachingAssignment → Timetable → Faculty Portal** *(**PARTIALLY VERIFIED** 2026-12-26 — automated **`15/15` G.8.3**, **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**; manual Brave acceptance **`NOT TESTED`**)*: Fixed `portalFaculty.ts` so `getFacultySelfTeachingAssignments`, `getFacultySelfTimetable`, and `getFacultyAttendanceSessions` default omitted year to `resolveViewingAcademicYear`, `enrolledStudentsCount` filters by assignment/viewing `academicYearId`, `getFacultySelfTimetable` never drops `academicYearId` for current year, and `recordFacultyAttendanceSessionAction` passes `academicYearId: assignment.academicYearId` and scopes `existingAdHoc` by `academicYearId`.
- **G.8.4 — Cross-Module Reporting & Dashboard Reconciliation** *(**PARTIALLY VERIFIED** 2026-12-26 — automated **`8/8` G.8.4**, **`15/15` G.8.3**, **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**; manual Brave acceptance **`NOT TESTED`**)*: Fixed draft/cancelled attendance leaks in `ReportsRepository.getAttendanceSummaryReport` (`status: "FINALIZED"`) and `src/app/page.tsx` dashboard attendance aggregates; aligned `averageAttendanceRate` denominator to exclude `EXCUSED` (matching `AttendanceRepository.getAttendanceSummary`); verified Faculty Workload, Placement Summary, Attendance, Finance read-only reconciliation (`toPaise`/`sumPaise`/`fromPaise`, 0 DB writes), and RBAC/programme scoping.

### Category B — Requires Institutional Decisions (Do Not Invent Rules)
- Official examination grading, ATKT, grace marks, and publication rules (**`AcademicPolicy`** ratification).
- Finance **`D01–D10`** (immutable invoice snapshots, exact-money `Decimal`/paise migration, receipt reversal/credit-note policy).
- Final HOD programme & department authority scope (**`DEC-HOD-01/02`**).
- Optional v1 module scope decisions (**Admissions**, **Leave Management**, **Help & Support ticketing**).
- Credential rotation (**`SEC-07`**, owner action on `origin/main` history from `e1d41af`).
- Canonical dev DB consolidation & pre-PostgreSQL migration cutover.

---

## 8. Disposable-DB Test Strategy

- **Mandatory Safety Guard:** All automated DB tests run **exclusively** via `node scripts/run_g7_disposable_tests.mjs --db <temp-disposable.db> -- <command>` or `npm run test:*` (routed through `scripts/run_safe_package_test.mjs`, which fails closed with `exit 2` when `CAMPUSOS_DISPOSABLE_DB` is unset).
- **Protected DB Verification:** Record SHA-256 hashes of all 5 protected databases before and after every integration run; any mismatch is a hard stop.
- **Test Layers:**
  1. **Unit / Pure Logic:** Policy summary (`g7_1_policy_summary.test.ts`), reconciliation engine, CSV escaping, exact-money math.
  2. **Authenticated Auth Matrix (Positive + Negative):** Extend `batch2_auth_matrix.test.ts` (currently **33/33**) to assert both allowed in-scope access and **0 DB writes** on every denied mutation across all 4 roles.
  3. **Cross-Module Journeys (A–F):** Extend `batch3_integration_journeys.test.ts` (currently **11/11**) to cover progression, snapshot immutability, reversals, and ratified exam compilation.
  4. **Manual Browser Acceptance:** Run `docs/MANUAL_BRAVE_ACCEPTANCE_CHECKLIST.md` against the sanitized preview DB (`http://127.0.0.1:3037/login`). Never claim browser verification without executing it.

---

## 9. Acceptance Criteria for G.8 Exit

- [ ] All 6 end-to-end journeys (**A–F**) pass automated integration checks on a fresh disposable DB copy.
- [ ] `batch2_auth_matrix.test.ts` passes **100%** with 0 DB writes on every negative authorization test.
- [ ] Finance dashboard, `FinanceCollectionReport`, and student ledgers reconcile to exact paisa with immutable invoice snapshots.
- [ ] Exam compilation/publication runs strictly from ratified `AcademicPolicy` (zero hardcoded institutional thresholds).
- [ ] `tsc --noEmit --incremental false` and focused ESLint pass with **0 errors**.
- [ ] All 5 protected database SHA-256 hashes remain unchanged throughout testing.
- [ ] Credential rotation (`SEC-07`) confirmed by owner.
- [ ] Manual Brave acceptance checklist completed and signed off for all core modules.

---

## 10. Institutional Decisions Required Before G.8 Implementation

1. **`D01–D10` Finance Policies:** Exact-money unit, invoice snapshot fields, receipt numbering format, reversal/void/credit-note authorization, concession & scholarship rules, and late-fee policy.
2. **Official `AcademicPolicy`:** Passing marks (internal, external, combined), practical/theory weights, ATKT/re-exam eligibility, grace marks, and promotion rules.
3. **HOD Programme Scope (`DEC-HOD-01/02`):** Exact mapping of `ACADEMIC_ADMIN` accounts to departments/programmes and cross-department read permissions.
4. **Student Directory Privacy (`SEC-04`):** Whether staff `employeeId` should be hidden from `STUDENT_VIEWER`.
5. **Optional v1 Scope:** Confirm whether **Admissions**, **Leave Management**, and **Help & Support ticketing** are required in v1 or deferred alongside **Resource Booking**.
6. **Canonical Dev Baseline & Repo Hygiene:** Confirm approval to retire duplicate local DBs/backups and clean up reference ZIPs/folders prior to GitHub sync.
