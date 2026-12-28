# RPIHM CampusOS — Master Delivery Plan

**Maintained As:** Authoritative living delivery record (replaces spawning repetitive milestone docs).  
**Last Updated:** 2026-12-26 (**G.9** Master Feature Register & Roadmap consolidated; **G.8.6** portal navigation **COMPLETE & MANUALLY VERIFIED** by owner)  
**Repository:** `G:\rpihm-campusos` (`main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`, **230+** uncommitted entries)  
**Product Goal:** One coherent, secure, integrated, institution-ready ERP for R. P. Institute of Hospitality & Management, Vasai.

---

## Programme Phases & Status

| Phase | Objective | Status | Notes |
| --- | --- | --- | --- |
| **Phase 0** | Project & Database Recovery | **IN PROGRESS** | Inventory complete below. Awaiting owner sign-off before touching any protected DB. |
| **Phase 1** | One Unified ERP Data Architecture | **IMPLEMENTED** *(audit complete)* | 58 Prisma models; cross-module dependency map below. |
| **Phase 2** | Complete Approved v1 Functionality | **PARTIALLY VERIFIED** | Core CRUD + Batch 3 B1–B4 + G.7.2 UI wiring (Faculty Workload & Placement Summary tabs + CSV in `ReportsView`, Dashboard policy availability notice, duplicate action rename) + **G.7.3 Resource Booking de-scoped from `FacilitiesView.tsx`** (backend/schema/DB preserved as deferred). Admissions funnel, leave management, and Help & Support ticketing remain open pending v1 scope sign-off. |
| **Security (Continuous)** | Auth, RBAC, Ownership, Credential Hygiene | **IN PROGRESS** | **Batch 2 runtime matrix: `33/33` PASS** (`SEC-01`, `SEC-03`, `SEC-05`, `SEC-06`, `SEC-08`, search & invoice-year) on disposable copy of `prisma/dev.db`. Credential rotation (`SEC-07`) still pending owner action. |
| **Phase 3** | Integrated E2E Testing & Acceptance | **IN PROGRESS** | Safe disposable runner + all 7 `package.json` `test:*` scripts migrated. Automated Batch 3 suite passed **`11/11`** (defined integration checks, **not** all institutional journeys complete: Journey C **BLOCKED** on ratified `AcademicPolicy`; Journey D **PARTIALLY VERIFIED** pending `D01–D10`; manual Brave verification **NOT TESTED**). |
| **Phase 4** | Major UI/UX Transformation | **DEFERRED** *(intentional)* | Starts only after core workflows + security acceptance. Includes future dark charcoal/crimson Faculty & Staff redesign. |
| **Phase 5** | PostgreSQL & Performance Engineering | **DEFERRED** *(preferred prod direction)* | Do not migrate until schema, invoice snapshots, and exact-money decisions (`D01–D10`) are approved. |
| **Phase 6** | Multi-User Scalability & Reliability | **NOT STARTED** | Backups/restore drills, observability, concurrency hardening. |
| **Phase 7** | Production Release & Institutional Acceptance | **NOT STARTED** | Requires approved policies, security assessment, and institutional sign-off. |

---

## Phase 0 — Database Inventory & Recovery Plan (Read-Only)

### Current Primary Databases (Protected — Never Modified Automatically)

| File | Size (Bytes) | Last Modified | Type / Role | SHA-256 |
| --- | ---: | --- | --- | --- |
| **`prisma/dev.db`** | `1,486,848` | `2026-12-22 16:02` | **Recommended canonical non-bulk dev baseline candidate** (58 tables) | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `1,564,672` | `2026-12-22 15:54` | Non-bulk isolated dev copy (58 tables) | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `4,100,096` | `2026-12-22 00:27` | Bulk synthetic test DB (hard-coded in legacy runner) | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `4,128,768` | `2026-12-23 13:28` | Bulk synthetic G.4 academic snapshot | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `4,128,768` | `2026-12-23 15:11` | Bulk synthetic G.4.8 integration snapshot | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

Also retained: 18 historical `prisma/dev.db*.bak*` backups, 3 `backups/dev_db_*.db` files, 6 stale `*.db-journal` files, 1 `prisma/isolated_notices_migration_test.db`, and 1 `prisma/schema_repair_probe_20261222_153724_460409.db`.

### Recommended Baseline & Controlled Recovery Procedure (Awaiting Approval)
- **Recommended canonical dev baseline:** `prisma/dev.db` — verified **exact SHA-256 match** with `prisma/dev.db.g376_backup_20261222_164839.bak` (`ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443`); contains the non-bulk 58-table schema without the 4.1 MB bulk synthetic datasets.
- **Safe test execution:** Always use `scripts/run_g7_disposable_tests.mjs --db <disposable-copy-path>`. Never run `scripts/run_isolated_regression_suite.mjs` directly against `prisma/isolated_test.db`.
- **Backup & rollback rule:** Before any approved restoration or consolidation, create timestamped verified copies, record SHA-256 hashes, run SQLite `PRAGMA integrity_check` + `PRAGMA foreign_key_check`, and verify zero active processes hold handles.

---

## Phase 1 — Cross-Module Dependency Map

- **`AcademicYear` → `Department` → `Programme` → `Semester` → `Subject` / `Division`** (Master hierarchy — authoritative source for all scopes)
- **`Student` → `Enrolment`** (`academicYearId`, `programmeId`, `semesterId`, `divisionId`, `status`) → drives Attendance cohorts, Exam eligibility, Fee invoices, Results, Portal access, Reports
- **`Staff` → `TeachingAssignment`** (multi-year unique `[staffId, subjectId, divisionId, academicYearId]`) → drives Timetable slots, Attendance authorization, Marks-entry authorization, Workload calculation, Faculty Portal
- **`ExamSession` → `AssessmentComponent` → `StudentAssessmentEntry` → `AssessmentDivisionSubmission` → `ExamResultSummary` / `SubjectResultEntry`** → governed by `AcademicPolicy` → drives Student Portal results & Cohort Progression
- **`FeeStructure` → `FeeHead` → `StudentFeeInvoice` → `FeeReceipt`** + `FinanceSequence` + `FinanceAuditLog` → drives Finance Ledger, Defaulters, Printable Receipts, Collection Reports
- **Cross-cutting:** `UserAccount` / `Session` (RBAC + ownership), `InstitutionalNotice` (audience targeting), `AcademicEvent`, `CampusResource` / `ResourceBooking` / `ResourceMaintenance`, `Employer` / `PlacementDrive` / `PlacementApplication`

---

## Module v1 Classification

- **Essential v1:** Auth/RBAC, Academics, Students/Enrolment/Docs/Photos, Faculty/Assignments/Workload, Timetable, Attendance, Examinations/Marks/Results, Finance/Invoices/Receipts, Notices, Calendar, Reports/Exports, Settings/Audit, Student Portal, Faculty Portal, Dashboard.
- **Important / Optional (Confirm Scope):** Facilities information & maintenance (active), Placements, Governance Councils, Help & Support ticketing.
- **Deferred (Owner Decision — G.7.3):** **Resource Booking** (removed from active `FacilitiesView.tsx` UI; backend actions, repository, `ResourceBooking` schema, and historical records preserved intact).
- **Institution-Dependent:** Admissions applicant funnel, Leave request/approval workflow, Weighted exam grading formulas, Finance `D01–D10` policies.
- **Excluded:** Library, Hostel, Transport (explicitly denied in `src/lib/auth/roles.ts`).

---

## Next Execution Batches

1. **Completed — Batch 1:** Fixed `SEC-01`, `SEC-03`, `SEC-05`, `SEC-06`, sanitized `SEC-07`.
2. **Completed — Batch 2:** Verified 4-role runtime auth matrix (**33/33 PASS** on disposable copy of `prisma/dev.db`, 0 DB writes on denied mutations).
3. **Completed — Batch 3:** Repointed all 7 `package.json` `test:*` scripts to `scripts/run_safe_package_test.mjs`, added Facilities booking cancel lifecycle guards (`B1`), Faculty Workload report (`B2`), Placement Summary report (`B3`), verified Finance dashboard↔report reconciliation (`B4`), and passed cross-module Journeys A–F (**11/11 PASS**, Batch 2 regression **33/33 PASS**).
4. **Completed — G.7.3 (Resource Booking De-scoped):** Removed Resource Booking UI from `FacilitiesView.tsx` (backend, schema, and historical records preserved as deferred).
5. **Partially Verified — G.8.1 (Timetable ↔ TeachingAssignment ↔ Attendance):** Enforced cross-year `TeachingAssignment` checks, academic-year-scoped conflict detection, division-to-cohort matching, validated `timetableEntryId` linkage (exists, not `CANCELLED`, matching year/weekday/semester/division/subject/faculty), and `academicYearId`-scoped cohort loading across `AttendanceView` and `portalFaculty.ts`. Automated checks: **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**, `tsc` `exit 0`, ESLint `exit 0`. Manual Brave acceptance: **NOT TESTED**.
6. **Partially Verified — G.8.2 (Student Enrolment, Progression & Portal Integrity):** Deduplicated `studentIds`, scoped division capacity to `destinationAcademicYearId`, added `CONFLICTING_ACTIVE_ENROLMENT` guard, and switched source archival to exact-row atomic update in `executeCohortProgression`; fixed missing default `academicYearId` scoping in `getStudentSelfTimetable` and `getStudentSelfAttendance`. Automated checks: **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**, ESLint `exit 0`. Manual Brave acceptance: **NOT TESTED**.
7. **Partially Verified — G.8.3 (Faculty → TeachingAssignment → Timetable → Faculty Portal):** Fixed default `resolveViewingAcademicYear` scoping across `getFacultySelfTeachingAssignments`, `getFacultySelfTimetable` (fixed current-year drop bug), and `getFacultyAttendanceSessions`; scoped `enrolledStudentsCount` and `existingAdHoc` by `academicYearId`; forwarded `academicYearId: assignment.academicYearId` in `recordFacultyAttendanceSessionAction`. Automated checks: **`15/15` G.8.3**, **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**. Manual Brave acceptance: **NOT TESTED**.
8. **Partially Verified — G.8.4 (Cross-Module Reporting & Dashboard Reconciliation):** Filtered `ReportsRepository.getAttendanceSummaryReport` and `src/app/page.tsx` attendance KPIs to `status: "FINALIZED"` (excluding `DRAFT`/`CANCELLED`), aligned `averageAttendanceRate` denominator to exclude `EXCUSED`, and verified Faculty Workload, Placement Summary, Finance read-only reconciliation (exact paise, 0 DB writes), and RBAC/programme scope. Automated checks: **`8/8` G.8.4**, **`15/15` G.8.3**, **`14/14` G.8.2**, **`13/13` G.8.1**, **`11/11` Batch 3**, **`33/33` Batch 2**. Manual Brave acceptance: **NOT TESTED**.
9. **In Progress — G.8.5-R2 (Manual Brave Acceptance, `http://127.0.0.1:3037/login`):** Guide updated at [G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md](G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md). `PID 6704` holds an exclusive lock on `campusos_preview.db` (no WAL/SHM), so **writes are NOT permitted** in Phase 1. Execute **read-only Phase 1** first (`SYSTEM_ADMIN`, two-account `FACULTY_MEMBER` cross-faculty isolation, `STUDENT_VIEWER`); **write Phase 2** (Timetable/Attendance create & finalize) is **DEFERRED** until an offline backup copy + SHA-256 baseline is taken. Category B decisions (`SEC-07`, `D01–D10`, `DEC-HOD-01/02`, `AcademicPolicy`) remain open.
10. **Partially Verified — Functional Completion Batch FC-1 (Reports Register & Programme Enrolment Integrity):** Fixed `ReportsRepository.getStudentAttendanceRegister` to filter `session.status === "FINALIZED"` (excluding `DRAFT`/`CANCELLED`), scope records to both `semesterId` and `academicYearId`, and exclude `EXCUSED` from the denominator (aligned with `AttendanceRepository.getAttendanceSummary` and `ReportsRepository.getAttendanceSummaryReport`). Fixed `ReportsRepository.getProgrammeEnrolmentReport` (+ action & `ReportsView` caller) to accept optional `academicYearId` filtering and count `activeEnrolments` strictly for `enrolment.status === "ENROLLED" && student.status === "ACTIVE"`. Automated checks: **`4/4` FC-1**, **`8/8` G.8.4**, **`33/33` Batch 2**, **`11/11` Batch 3**, focused ESLint **`exit 0`** (`0` errors, `1` pre-existing warning). Manual Brave acceptance: **NOT TESTED**. Visual redesign remains **frozen**.
11. **Partially Verified — Functional Completion Batch FC-2 (Notices Integrity + Examinations Workflow Integrity):**
    - **FC-2A (Notices):** Fixed Global Search (`src/lib/actions/search.ts`) to use `CAMPUS_WIDE` (not `"ALL"`), `isLatest: true`, expiry filtering, and `DEPARTMENT_SCOPED`/`PROGRAMME_SCOPED` affiliation scoping. Hardened `NoticesService.publishNotice` to reject expired drafts and execute an atomic `updateMany({ where: { id, status: "DRAFT" } })` preventing concurrent double-publish races. Hardened `NoticesService.recordReadReceipt` to require `isLatest: true` and non-expired circulars.
    - **FC-2B (Examinations):** Fixed `getStudentResultSummariesAction` (`src/lib/actions/examinations.ts`) so `FACULTY_MEMBER` fails closed when unlinked and is strictly restricted to **published** results of assigned-cohort students. Hardened `ExamRepository.publishSessionResults` to require `approvedCount > 0` and zero unapproved summaries. Added finite-number validation in `moderateStudentMarks` / `amendPublishedMark` and `PUBLISHED`/`ARCHIVED` session lock in `moderateStudentMarks`. Preserved `POLICY_UNCONFIGURED` guard.
    - Automated checks: **`9/9` FC-2**, **`33/33` Batch 2**, **`11/11` Batch 3**, **`8/8` G.8.4**. Manual Brave acceptance: **NOT TESTED**. All 5 protected DB hashes unchanged.
12. **Partially Verified — Functional Completion Batch FC-3 (Finance, Calendar, Facilities & Placements Integrity):**
    - **FC-3A (Finance):** Scoped `totalStructures` and `totalReceipts` in `FeeRepository.getFinanceOverview` when `ProgrammeScope` is provided; made `cancelStudentInvoice` status transition atomic via `updateMany({ where: { id, status: { in: ["PENDING", "OVERDUE"] } } })`. `D01–D10` policies remain unresolved/preserved.
    - **FC-3B (Calendar, Facilities, Placements):** Blocked cancelling `ARCHIVED` events and validated `eventType`/`departmentId` on update in `CalendarService`. Verified resource existence, blocked `RETIRED` maintenance creation, and blocked reopening `RESOLVED` maintenance tickets in `FacilitiesRepository` (Resource Booking remains deferred). Restricted `createApplication` to `OPEN` drives, blocked terminal drive (`CANCELLED`/`COMPLETED`) and terminal application (`WITHDRAWN`/`REJECTED`) transitions, and mapped `P2002` duplicate applications cleanly in `PlacementsRepository`.
    - Automated checks: **`8/8` FC-3**, **`4/4` FC-1**, **`9/9` FC-2**, **`33/33` Batch 2**, **`11/11` Batch 3**, **`8/8` G.8.4**. Manual Brave acceptance: **NOT TESTED**. All 5 protected DB hashes unchanged.
13. **Blocked — G.8.5-R3 / G.8.5-R4 (Automated Authenticated Read-Only Browser Acceptance):** Preview `http://127.0.0.1:3037` (`PID 6704`) confirmed live (`/login` → `HTTP 200`; all 15 protected routes → `HTTP 307` unauthenticated redirect). Isolated Chrome (`Chrome/159.0.8154.113`, temp profile) responded on `http://127.0.0.1:9222/json/version`, confirming CDP works locally, **but the Chrome DevTools MCP server is pinned to the default Chrome profile path** (`C:\Users\ADMIN\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`) and cannot discover the isolated instance. Default profile intentionally untouched. Authenticated journeys for `SYSTEM_ADMIN`, `FACULTY_MEMBER` (A/B), and `STUDENT_VIEWER` remain **`NOT TESTED`** interactively; write tests **`DEFERRED`**. All 5 protected DB hashes unchanged.
14. **COMPLETE & VERIFIED — G.8.6 (Faculty & Student Portal Navigation Recovery):** Fixed root cause in `FacultyPortalView.tsx` and `StudentPortalView.tsx`: added `valid*Tabs` allowlist, `ensureTabData()` helper, `useEffect` syncing `searchParams.get("tab")` → `activeTab` + lazy loading, and `window.history.pushState` (replacing `replaceState`). Automated checks: **`14/14` G.8.2**, **`15/15` G.8.3**, **`33/33` Batch 2**, `ESLINT_EXIT=0`, `TSC_EXIT=0`. **Owner manually confirmed in browser that Faculty and Student portal navigation now works correctly.** Do not reopen without evidence. Student portal horizontal overflow, compressed welcome panel, and clipped section navigation remain logged in Phase E (UI/UX backlog).

---

## G.9 — Complete ERP Domain Inventory (All 19 Intended Domains)

*Out of Scope (explicitly denied in `src/lib/auth/roles.ts` line 130 for ALL roles including `SYSTEM_ADMIN`):* **`library`**, **`hostel`**, **`transport`**.

| # | Domain | Primary Route / Location | Overall Status |
| ---: | --- | --- | --- |
| 1 | Students & Admissions | `/modules/students` | **PARTIALLY IMPLEMENTED** *(SIS/enrolment/progression/docs strong; Admissions Funnel NOT IMPLEMENTED — scope pending)* |
| 2 | Academics & Programmes | `/modules/academics` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(Ratified `AcademicPolicy` blocked)* |
| 3 | Faculty & Staff | `/modules/faculty` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(Leave workflows NOT IMPLEMENTED)* |
| 4 | Attendance & Leave | `/modules/attendance` | **PARTIALLY IMPLEMENTED** *(Attendance strong & reconciled; Student/Faculty Leave NOT IMPLEMENTED)* |
| 5 | Timetable & Scheduling | `/modules/timetable` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** |
| 6 | Examinations & Results | `/modules/examinations` | **BLOCKED BY INSTITUTIONAL DECISION** *(Auth/isolation/guards pass; official compilation/publish blocked on `AcademicPolicy`)* |
| 7 | Fees & Finance | `/modules/finance` | **BLOCKED BY INSTITUTIONAL DECISION** *(Core paise math, concurrency & scoping pass; snapshots/exact-money schema/reversals blocked on `D01–D10`)* |
| 8 | Placements & Industry | `/modules/placements` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(FC-3 lifecycle locks pass)* |
| 9 | Hospitality Labs & Facilities | `/modules/facilities` | **PARTIALLY IMPLEMENTED** *(Spaces & maintenance pass; Resource Booking **DEFERRED** per G.7.3)* |
| 10 | Events & Calendar | `/modules/calendar` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(FC-3 guards pass)* |
| 11 | Notices & Circulars | `/modules/notices` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(FC-2 concurrency/search/expiry pass)* |
| 12 | Reports & Analytics | `/modules/reports` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(G.8.4 & FC-1 reconciled)* |
| 13 | Settings, Administration & Governance | `/modules/settings` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(HOD scope `DEC-HOD-01/02` pending approval)* |
| 14 | Global Shell, Auth/RBAC & Search | `/login`, `search.ts`, `Sidebar`, `TopBar` | **PARTIALLY IMPLEMENTED** *(`SEC-07` credential rotation & `SEC-04` `employeeId` policy open)* |
| 15 | Executive Dashboard & Command Centre | `/` | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(Visual redesign frozen to Phase E)* |
| 16 | Student & Faculty Portals + Learning Resources | `/portal/student`, `/portal/faculty` | **COMPLETE (Navigation)** / **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** *(Full data walkthrough)* |
| 17 | Help & Support (Persistent Ticketing) | `/modules/help` | **NOT IMPLEMENTED** *(Static UI only; `DEF-07`)* |
| 18 | Future ERP-Wide UI/UX & Portrait/Media System | Cross-cutting | **DEFERRED TO FUTURE PHASE** *(Phase E)* |
| 19 | Future Role-Aware AI Assistant & Escalation | Cross-cutting | **DEFERRED TO FUTURE PHASE** *(Phase F — strictly after ERP + ticketing + policy ratification)* |

---

## G.9 — Master Feature Register (Workflow-Level)

| Domain | Feature | Current Status | Evidence | Missing Work | Dependencies | Priority | Phase |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Students & Admissions | Applicant registration, review, merit, offer & conversion | **NOT IMPLEMENTED** | No applicant/admission models in `prisma/schema.prisma` | Full admissions funnel or formal v1 deferral | Owner v1 scope decision | High | A / B |
| Students & Admissions | Student identity, enrolment, progression & documents | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.2 **`14/14`**, Batch 2 `SEC-08` **`6/6`** | Manual Brave walkthrough of create/edit/dossier/docs | None | High | C |
| Faculty & Staff | Staff profiles, dept/programme links, assignments & workload | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.3 **`15/15`**, Batch 3 B2 | Manual Brave walkthrough; portrait upgrade | None | High | C |
| Faculty & Staff | Faculty & Student Leave (apply, approve, balance, policy) | **NOT IMPLEMENTED** | No leave models/actions in repo | Complete DB-backed leave workflow or formal v1 deferral | Owner v1 scope + leave policy | High | A / B |
| Academics & Programmes | Years, departments, programmes, semesters, subjects, divisions | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.1–G.8.3, FC-1 **`4/4`** | Ratified `AcademicPolicy` integration | `AcademicPolicy` | High | B / C |
| Attendance & Leave | Session create, mark, finalize, duplicate guard, corrections | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.1 **`13/13`**, G.8.3 **`15/15`**, Batch 2 | Phase 2 write acceptance after offline backup | Offline backup of preview DB | High | C |
| Timetable & Scheduling | Grid, conflict detection, assignment validation, attendance link | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.1 **`13/13`**, G.8.3 **`15/15`** | Phase 2 write acceptance; teacher portraits in Phase E | Offline backup | High | C |
| Examinations & Results | Session/component config, marks entry, moderation, locks | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | Batch 2 **`12/12`**, FC-2 **`4/4`** | Manual Brave walkthrough | None | High | C |
| Examinations & Results | Official compilation, weighted grading, approval & publication | **BLOCKED BY INSTITUTIONAL DECISION** | `POLICY_UNCONFIGURED` guard verified (FC-2 #9) | Ratified grading/ATKT/publication policy | `AcademicPolicy` | Critical | B |
| Fees & Finance | Structures, invoices, paise math, concurrency, cancel & receipts | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | FC-3 **`8/8`**, Batch 3 B4, G.8.4 | Defaulters search check in browser; Phase 2 write pass | None | High | C |
| Fees & Finance | Immutable invoice snapshots, exact-money schema, refunds/reversals | **BLOCKED BY INSTITUTIONAL DECISION** | `DEF-04`, `G5_5_12` decision pack | Schema migration + reversal/refund workflows | `D01–D10` | Critical | B / D |
| Notices & Calendar | Draft/publish/corrigendum/archive, audience scope, expiry, ack | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | FC-2 **`5/5`**, Batch 3 Journey E | Manual Brave check of `getNoticeMetrics` expiry nuance | None | Medium | C |
| Notices & Calendar | Calendar events, date validation, archive/cancel locks | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | FC-3 #6 | Manual Brave walkthrough | None | Medium | C |
| Facilities & Resources | Campus spaces & maintenance lifecycle (`OPEN`→`IN_PROGRESS`→`RESOLVED`) | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | FC-3 #7 | Manual Brave walkthrough | None | Medium | C |
| Facilities & Resources | Resource / Room Booking | **DEFERRED TO FUTURE PHASE** | UI removed in G.7.3; backend/DB preserved | Re-enable UI only if approved | Owner scope decision | Deferred | Post-v1 |
| Placements & Industry | Employers, drives, applications, duplicate/terminal locks | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | FC-3 #8, Batch 3 B3 | Interview scheduling workflow if required | Owner scope | Medium | C |
| Reports & Analytics | Attendance Summary, Register, Enrolment, Workload, Placement, Finance | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | G.8.4 **`8/8`**, FC-1 **`4/4`**, CSV safe | Actual browser CSV download click check | None | High | C |
| Administration & Settings | RBAC, HOD scope (`programmeScope.ts`), governance, deletion requests | **IMPLEMENTED — BROWSER ACCEPTANCE PENDING** | Batch 2 **`33/33`** | Institutional approval of `DEC-HOD-01/02` | `DEC-HOD-01/02` | Critical | B |
| Auth & Global Search | Session auth, role guards, Global Search (`CAMPUS_WIDE` + scope) | **PARTIALLY IMPLEMENTED** | FC-2 #3/#4, Batch 2 | Rotate `SEC-07` credentials from `e1d41af`; confirm `SEC-04` `employeeId` visibility | Owner action | Critical | A / B |
| Student & Faculty Portals | Navigation (`?tab=` sync, `pushState`, Back/Forward, refresh) | **COMPLETE AND VERIFIED** | G.8.6 + **owner manual confirmation** | None (do not reopen) | None | Complete | Done |
| Help & Support | Persistent ticketing (categories, priority, assignment, notes, threads, SLA, escalation, reports) | **NOT IMPLEMENTED** | `/modules/help` static UI only (`DEF-07`) | Full DB-backed ticketing module & reception handoff | Owner v1 scope confirmation | High | A |
| UI/UX & Media | Design system, liquid glass, dark charcoal/crimson Faculty redesign, portraits, student portal overflow/clipping, `>=1600px` campus photo | **DEFERRED TO FUTURE PHASE** | Preserved C1–C2-A + G.8.6 backlog | Full Phase E transformation after functional closure | Owner design references | Deferred | E |
| AI Assistant | Role-aware FAQ, policy/DB retrieval, workflow guidance, reception escalation & ticket creation | **DEFERRED TO FUTURE PHASE** | Specification preserved below | Build strictly after Phases A–D | Phases A–D + approved KB | Deferred | F |

---

## G.9 — Prioritized Execution Roadmap (Phases A–F)

- **Phase A — Core ERP Functional Closure:** Close `DEF-07` (persistent Help & Support ticketing with reception escalation) **if confirmed in v1 scope**; build Admissions Funnel & Leave Management **if confirmed in v1 scope**; complete any minor secondary-panel search/UX gaps.
- **Phase B — Institutional Decisions (Owner Required):** Rotate `SEC-07` credentials from `e1d41af`; ratify `AcademicPolicy`; approve Finance `D01–D10`; approve `DEC-HOD-01/02`; decide v1 scope for Admissions Funnel, Leave Management, Help & Support ticketing, and `SEC-04` (`employeeId` visibility).
- **Phase C — Full ERP Integration & Acceptance:** Complete manual Brave Phase 1 read-only acceptance (`SYSTEM_ADMIN`, Faculty A/B, Student), take verified offline preview backup, run Phase 2 write acceptance (Timetable/Attendance/Finance/Exam/Notice mutations), and verify CSV downloads.
- **Phase D — Production Engineering:** PostgreSQL staging migration & reconciliation, backup/restore drills, observability & error monitoring, concurrency/load testing, production `.env`/secrets validation, security assessment, and institutional sign-off.
- **Phase E — Complete ERP UI/UX Transformation:** Navy/crimson liquid-glass design system, Dashboard refinement, Faculty & Staff dark charcoal/crimson redesign, Student portal overflow/welcome-panel/clipped-tab fixes, verified identity portraits (consent/distinction from demo images), `>=1600px` RPIHM campus imagery, skeleton loaders, accessible states, and responsive polish.
- **Phase F — Role-Aware AI Assistant:** Grounded on Phases A–D + approved institutional FAQs/policies + persistent Help & Support ticketing. Supports students, faculty, HOD, academic/system admins, and reception strictly within server-side RBAC/scope; never invents fees, academic rules, or results; audits permitted actions; supports human handoff and ticket escalation.

### Single Recommended Next Development Milestone
**Owner Decision Gate + Batch FC-4 (`DEF-07` Help & Support Persistent Ticketing):** Confirm v1 scope for **Help & Support ticketing**, **Admissions Funnel**, and **Leave Management** (and kick off **`SEC-07` credential rotation** in parallel), then immediately implement **persistent Help & Support ticketing** (which also unblocks future Phase F AI escalation).


---

## G.10 — Original Database Identification, Provenance & HOD Demo Data Strategy (`COMPLETE — Planning Only`)

- **Recommended source-of-truth baseline:** `prisma/dev.db` (`1,486,848` B, `58` tables, `integrity: ok`, exact SHA-256 match with `dev.db.g376_backup_20261222_164839.bak`). Contains all 4 named identities and the full 58-table schema. `backups/dev_db_pre_targeted_provisioning_20261103.db` (`745,472` B, `29` tables) is an older pre-provisioning snapshot missing half the schema, `Prof. Jeicy Sahaya`, and `Khan Umar`'s `UserAccount`. `prisma/isolated_dev.db` (`1,564,672` B, `58` tables) carries extra synthetic test records (`39` students, `25` staff, `3` AYs).
- **4-Identity findings (`prisma/dev.db`):** `Khan Umar` is dual/conflicting (`Student` `RPIHM-2026DS041` linked to `STUDENT_VIEWER` + unlinked `Staff` `RPIHM-FAC-041` Dean); `Komal Soni` (`RPIHM-2026DS042`, `BSCDS-AI`, Sem 3 `Div A`, **unlinked** — no `Division 1` exists); `Khushali Sharma` (`RPIHM-FAC-999`, `ACADEMIC_ADMIN`, `ADM`, 1 TA); `Prof. Jeicy Sahaya` (`RPIHM-FAC-075`, `FACULTY_MEMBER`, `TC`, 1 TA).
- **3-Programme scope conflicts:** All DB candidates contain **7** programmes (`BSCIT`, `BSCDS-AI`, `BSCCS` + out-of-scope `BA-CUL`, `BSC-HS`, `DIP-BC`, `DIP-FP`), and `src/lib/auth/programmeScope.ts:7` lists `["ADM", "TC", "BSCDS-AI", "BSCIT", "BSCCS"]` (department codes mixed into programme codes).
- **Bulk-import readiness:** Only pure validation helpers exist (`src/lib/utils/dataProvenance.ts`: `validateStudentImportBatch`, `validateFacultyImportBatch`, duplicate/placeholder checks). Missing: CSV/XLSX parser, column mapping UI, dry-run preview, batch/chunked transactional import, idempotent retry, row-level error report, and import audit history.
- **Zero database/source/schema modifications performed in G.10.** All 5 protected DB SHA-256 hashes unchanged.


---

## G.11 — Isolated HOD Demo Database & Reusable Bulk Import (`PARTIALLY VERIFIED` — Automated PASS)

- **Isolated demo DB:** `prisma/campusos_hod_demo_g11.db` (copied byte-for-byte from `prisma/dev.db`; all 5 protected DBs unchanged).
- **Identity preservation:** Verified separate records for **Khan Umar** (Student `RPIHM-2026DS041`, `BSCDS-AI` Sem 3 `Div A`), **Kane Umar** (Staff/Dean `RPIHM-FAC-041`), **Komal Soni** (Student `RPIHM-2026DS042`), **Khushali Sharma** (HOD `RPIHM-FAC-999`), and **Prof. Jeicy Sahaya** (Faculty `RPIHM-FAC-075`). All 7 source programmes retained; demo records scoped strictly to `BSCIT`, `BSCDS-AI`, `BSCCS` and tagged `[DEMO-G11]` / `@demo-g11.invalid`.
- **Connected demo records created (`scripts/seed_g11_hod_demo.ts`):** `72` demo students (`24`/prog), `9` demo faculty, `4` TAs, `5` timetable entries, `10` finalized attendance sessions, `168` attendance records, `6` campus resources, `4` maintenance tickets, `4` employers, `3` placement drives, `12` applications, `6` notices, `5` calendar events. Zero invented official exam results, policies, or financial transactions.
- **Reusable bulk import (`src/lib/utils/bulkImport.ts`, `src/lib/actions/bulkImport.ts`):** Zero new dependencies. Native RFC-4180 CSV parser, column mapping, hierarchy resolution, dry-run preview (0 writes), duplicate/conflict checks (reusing `dataProvenance.ts`), chunked transactional writes, explicit `partialSuccess`, idempotent retries, downloadable CSV error report (`csv.ts`), RBAC + HOD programme scoping, and structured audit event logging. **Deferred (requires approval):** binary XLSX parser (no approved dependency — fails closed with clear message), persisted `ImportAuditLog` table (schema migration), and bulk-import upload UI panel.
- **Verification:** `tests/g11_demo_db_and_bulk_import.test.ts` **`8/8` (`exit 0`)**. All roadmap items preserved (Admissions Funnel, Leave Management, Help & Support ticketing `DEF-07`, Resource Booking, Phase E UI/UX & portraits, Phase F AI assistant & escalation, PostgreSQL staging, backup/restore, security/observability/load).


---

## G.14 — Full Authenticated Browser Acceptance on `prisma/dev.db` (`PARTIALLY VERIFIED`)

- **Method:** Isolated headless Chrome (`Chrome/159.0.8154.113`, OS-temp profile, native Node v24 CDP WebSocket, zero external deps, zero touch to default Chrome/Brave profiles) against live `http://127.0.0.1:3037` bound directly to `prisma/dev.db` (`PRAGMA integrity_check = ok`, `0` FK violations).
- **4-Role, 34-Route Authenticated Sweep (`0` console errors, `0` horizontal overflow):**
  - **`SYSTEM_ADMIN`:** Login **PASS** → ALL `15/15` routes (`/`, `students`, `faculty`, `academics`, `timetable`, `attendance`, `examinations`, `finance`, `notices`, `calendar`, `facilities`, `placements`, `reports`, `settings`, `help`) loaded cleanly, `0` console errors, `0` failed requests, `0` overflow. Settled `admin_faculty_settled.png` confirmed `14/14` staff including `Khan`, `Khushali`, `Jeicy`.
  - **`ACADEMIC_ADMIN` / HOD (`Khushali Sharma`):** Login **PASS** → `/`, `/modules/students`, `/modules/reports`, `/modules/finance` loaded cleanly, `0` console errors, `0` overflow. **Policy/scope finding flagged:** HOD dashboard (`/`) displays institution-wide totals (`13` students across `7` programmes incl. `BSC-HS`, `BA-CUL`, `DIP-BC`, `14` staff, `₹80,000` fee collection) pending `DEC-HOD-01/02`.
  - **`FACULTY_MEMBER` (`Prof. Jeicy Sahaya`):** Login **PASS** (`/portal/faculty`) → ALL `5/5` views (`overview`, `classes`, `timetable`, `roster`, `attendance`) loaded distinct content, `0` console errors, `0` overflow. Direct `/modules/finance` & `/modules/reports` returned **`HTTP 404` denied**.
  - **`STUDENT_VIEWER` (`Khan Umar`):** Login **PASS** (`/portal/student`) → ALL `6/6` views (`overview`, `academics`, `timetable`, `attendance`, `examinations`, `fees`) loaded distinct content, `0` console errors, `0` overflow. Direct `/modules/finance` & `/modules/reports` returned **`HTTP 404` denied**.
- **Defect discovered & fixed:** `TopBar` flashed `"GS Guest Session / Unauthenticated"` while `WorkspaceIdentityContext` loaded. Added `useWorkspaceIdentityLoading()` in `src/components/layout/WorkspaceIdentityContext.tsx` and rendered `"Loading session..."` / `"Verifying..."` in `src/components/layout/TopBar.tsx`. Verified via re-capture (`hasGuest: false`), **`ESLINT_EXIT=0`**, **`TSC_EXIT=0`**.
- **Open visual/UI backlog confirmed from screenshots:**
  - `student_portal.png` & `faculty_portal.png`: clipped horizontal section-tab strip scrollbar (`Learning Resources` / `Curriculum`).
  - `admin_students_settled.png`: still showed `0 of 0` after `7s` cold dev load (verify `getStudentsAction` client timing / hydration separately from `StudentRepository`).
  - `prisma/dev.db` SHA-256 changed from G.12 `BA4FB896...` to `7B783567...` due to live `Session` login records (`172` sessions); zero institutional records altered (`integrity: ok`, `0` FK errors).
- **Only `prisma/dev.db`** remains as the operational ERP database.


---

## V1 Functional Expansion & Forward Roadmap Addendum (2026-12-27)

### Local Runtime Standard
- **Canonical Port:** `3000` (`http://localhost:3000`, `next dev -p 3000 -H 127.0.0.1` against `prisma/dev.db`). Obsolete port `3037` process (`PID 14044`) retired.
- **Canonical Database:** `prisma/dev.db` remains the sole operational SQLite database (no schema changes or migrations applied).

### Forward Product Roadmap (Phases A–E)
- **Phase A (Schema-Gated V1 Core — In Progress):**
  1. Persistent Help & Support Ticketing (`OPEN → ASSIGNED → IN_PROGRESS → WAITING_FOR_REQUESTER → RESOLVED → CLOSED` + reopen).
  2. Admissions Funnel (`ENQUIRY` through `OFFERED` / `REJECTED` / `WITHDRAWN`, restricted to `BSCIT`, `BSCDS-AI`, `BSCCS`, duplicate detection, controlled Student/Enrolment conversion).
  3. Student & Faculty Leave Management (separate workflows, date/overlap checks, non-destructive to finalized attendance/exams/payroll).
- **Phase B:** Institutional policy & governance completion (AcademicPolicy, Fee reversal/ledger rules, SLA policies).
- **Phase C:** Production hardening, PostgreSQL readiness & security assessment.
- **Phase D:** Controlled ERP-wide UI/UX polish & visual upgrades.
- **Phase E:** AI capabilities (only after explicit approval and grounded data readiness).

### Schema Governance Gate (Awaiting Approval)
- Prepared additive-only schema & SQLite migration proposal in `prisma/proposed_v1_expansion.prisma` and `prisma/proposed_v1_expansion.sql` (8 new tables, 0 changes to existing 58 models). **Not applied to `prisma/dev.db`** pending owner review/approval.
- Schema-independent domain/lifecycle modules implemented and verified (`tests/v1_expansion_domain_lifecycle.test.ts`: `5/5 PASS`, ESLint `0`, `tsc --noEmit --incremental false` `0`).

### V1 Schema Migration & Functional Implementation Executed (2026-12-27)
- **Migration Applied:** `20261227133000_add_v1_support_admissions_leave` applied cleanly to `prisma/dev.db` (`58 → 66` tables, `30` new indexes, `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0` violations, all `57` existing data tables preserved with identical row counts).
- **External Backup:** `C:\Users\ADMIN\.gemini\antigravity\brain\b6bf5141-f61b-4a77-b8ec-29d7bb88a49b\scratch\dev.db.pre_v1_migration.bak` (pre-migration SHA-256 `8AAACFE79FF36949F847E4C18E1BD7FE3AEEAA5E7174C562BDF21053017342B6`).
- **Implemented Modules:**
  - **Help & Support Ticketing:** `supportTicketRepository.ts`, `supportTickets.ts`, `SupportTicketingPanel.tsx` in `/modules/help`.
  - **Admissions Funnel:** `admissionsRepository.ts`, `admissions.ts`, `AdmissionsFunnelPanel.tsx` in `/modules/students` (restricted to `BSCIT`, `BSCDS-AI`, `BSCCS`, duplicate protection, transactional Student/Enrolment conversion).
  - **Leave Management:** `leaveRepository.ts`, `leave.ts`, `LeaveManagementPanel.tsx` in `/modules/attendance` (overlap detection, separate student/faculty workflows, non-destructive to finalized attendance/exams/payroll).
  - **Cross-Module Integration:** Global Search (`search.ts`) and V1 Operational Summary (`v1Operations.ts`).
- **Verification:** `v1_expansion_domain_lifecycle.test.ts` (`5/5 PASS`), `v1_expansion_db_integration.test.ts` (`3/3 PASS`), ESLint (`0` errors), `tsc --noEmit --incremental false` (`EXIT 0`).

### V1 Integration Completion — Dashboard, Reports & Portals (2026-12-27)
- **Executive Dashboard:** `src/app/page.tsx` + `src/components/dashboard/ExecutiveOverview.tsx` now render scoped V1 operational summary cards (`loadV1OperationalSummaryForActor`) for Help & Support, Admissions Funnel, and Leave Management with direct navigation links.
- **Reports Module:** `src/components/modules/reports/V1OperationalReportsPanel.tsx` integrated into `ReportsView.tsx` using `getV1OperationalSummaryAction` (strictly factual counts; no invented SLA/success/entitlement rates).
- **Student & Faculty Portals:** Both `StudentPortalView.tsx` and `FacultyPortalView.tsx` now include `Leave` (`LeaveManagementPanel`) and `Support` (`SupportTicketingPanel`) self-service tabs with server-enforced ownership.
- **Hook & Type Quality:** Eliminated all `react-hooks/set-state-in-effect` warnings in the 4 new V1 client components; `tsc --noEmit --incremental false` exited `0`.
- **Browser Automation Note:** Playwright is not installed (`PW=MISSING`), so isolated automated browser E2E was not executed in this turn; all V1 E2E workflows were verified at the DAL/Prisma transaction level against an isolated OS `%TEMP%` disposable copy of `prisma/dev.db` (`tests/v1_expansion_db_integration.test.ts`: `5/5 PASS`), and unauthenticated route guards (`HTTP 307`) + `/login` (`HTTP 200`) were verified on `http://127.0.0.1:3000`.

### SEC-07 & SEC-04 Security Remediation (2026-12-27)
- **SEC-07 (Historical Credential Exposure & Runtime Secret Hygiene):**
  - **Code Remediation Implemented:** Added `src/lib/config/envValidation.ts` (`validateRuntimeEnvironment`, `assertProductionEnvironment`, `redactSecrets`) and wired `assertProductionEnvironment()` into `src/lib/db.ts`. Verified `.gitignore` protects `.env*` (`!.env.example`) and `dev-*-credentials.json`, and verified zero `.env` or credential JSON files are tracked by Git.
  - **Historical Exposure Status:** Commit `e1d41af` exposed provisioning passwords in Git history (`scripts/provision_targeted_accounts.ts`, `scripts/test_targeted_provisioning_verification.ts`). Cleaning current HEAD does **not** purge Git history; **external credential rotation remains required** for any environment or account that used those historical credentials before SEC-07 is operationally closed.
- **SEC-04 (Employee-ID Exposure in Student Search):**
  - **Code Remediation Implemented:** Updated `src/lib/actions/search.ts` (`unifiedGlobalSearchAction`) and `src/components/common/GlobalSearchModal.tsx` so `STUDENT_VIEWER` never receives or queries `employeeId`, and `FACULTY_MEMBER` receives only their own `employeeId` (never peer staff `employeeId`s), while `SYSTEM_ADMIN` and `ACADEMIC_ADMIN` retain full faculty search.
- **Verified Regressions:** `sec07_sec04_security_regression.test.ts` (`5/5 PASS`), `batch2_auth_matrix.test.ts` (`33/33 PASS`), `g8_2` (`14/14 PASS`), `g8_3` (`15/15 PASS`), `g8_4` (`8/8 PASS`), `v1_expansion_domain_lifecycle.test.ts` (`5/5 PASS`), `v1_expansion_db_integration.test.ts` (`5/5 PASS`), ESLint (`0` errors), `tsc --noEmit --incremental false` (`EXIT 0`).

### Database Backup, Verification & Disaster Recovery (2026-12-27)
- **Implemented:** `src/lib/backup/sqliteEngine.ts`, `backupService.ts`, `verifyService.ts`, `restoreService.ts`, and CLI scripts `scripts/backup_database.ts`, `scripts/verify_backup.ts`, `scripts/restore_database_staging.ts`.
- **Documentation:** Created `docs/DATABASE_BACKUP_AND_DISASTER_RECOVERY.md` with architecture, scheduling templates, manual recovery procedure, DR scenarios, and **provisional** RPO/RTO proposals (`<= 24h`/`<= 4h` RPO, `<= 2h` RTO — awaiting institutional approval).
- **Drill & Regressions:** `tests/backup_restore_drill.test.ts` (`7/7 PASS`) + all 7 existing security/V1/ERP regression suites passing; `prisma/dev.db` unchanged.
