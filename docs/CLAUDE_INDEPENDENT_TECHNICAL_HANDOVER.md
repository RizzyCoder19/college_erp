# RPIHM CampusOS — Independent Technical Handover for Claude Desktop

**Prepared:** 2026-12-25  
**Repository:** `G:\rpihm-campusos`  
**Remote:** `https://github.com/RizzyCoder19/college_erp.git`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` *(ahead 8 commits of `origin/main`)*  
**Working Tree:** **215 uncommitted entries** (`83` modified, `132` untracked)  
**Purpose:** Evidence-based independent technical review and strategic challenge. **No application source, database, `.env`, or Git state was modified to prepare this handover.**

---

## 1. Project Overview

**RPIHM CampusOS** is an institutional Academic & Administrative ERP prototype built for **R. P. Institute of Hospitality & Management, Vasai** (affiliated with University of Mumbai). It is designed to replace fragmented spreadsheets and manual registers with a unified, role-based, database-backed system covering student records, faculty, academics, attendance, timetable, examinations, fees/finance, notices, calendar, facilities, placements, reports, governance, and student/faculty self-service portals.

### Intended Users & Implemented Roles (`src/lib/auth/roles.ts`)

| Role | Scope & Permissions | Entry Route |
| --- | --- | --- |
| `SYSTEM_ADMIN` | Full institutional access (`ADMIN_ALL`) across all 13 supported admin modules, including deletions and system health | `/` |
| `ACADEMIC_ADMIN` | Provisional HOD role — academic/operational admin access **without delete privileges** (`DELETE_STUDENTS`, `DELETE_FACULTY`, `DELETE_ACADEMICS` omitted). Constrained by provisional `programmeScope.ts` (`ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`) | `/` |
| `FACULTY_MEMBER` | Self-service portal only (concealed from `/modules/*`). Reads assigned rosters, records attendance, enters marks, views timetable & academic resources | `/portal/faculty` |
| `STUDENT_VIEWER` | Self-service portal only (concealed from `/modules/*`). Views own profile, curriculum, timetable, attendance, published results, fee ledger, receipts, and uploads/replaces own documents | `/portal/student` |

**Explicitly excluded modules** (`EXCLUDED_MODULE_SLUGS` in `src/lib/auth/roles.ts`): `library`, `hostel`, `transport` (denied to all roles, including `SYSTEM_ADMIN`).

---

## 2. Architecture & Technology Stack

Verified from `package.json`:

- **Framework:** Next.js `16.4.6` (App Router, Turbopack in dev, Server Actions + Route Handlers)
- **UI:** React `19.3.0`, React DOM `19.3.0`, Tailwind CSS v4 (`@tailwindcss/turbopack`), `d3-hierarchy`, `d3-scale`, `d3-shape`
- **Database & ORM:** Prisma `5.22.0` (`@prisma/client`), **SQLite** (current runtime; PostgreSQL migration planned but **not executed**)
- **Storage Adapter:** `@supabase/supabase-js` `2.118.0` + local file storage fallback for student documents, profile photos, and faculty learning resources
- **Language & Tooling:** TypeScript `5.x`, ESLint `9` (`eslint-config-next 16.4.6`), `tsx 4.23.15`

### Layered Architecture (`src/`)

- **Routes (`src/app/` — 13 `page.tsx`, 8 API `route.ts`):**
  - Core: `/`, `/login`, `/forbidden`, `/modules/[slug]`, `/modules/students/[id]`, `/modules/faculty/[id]`, `/modules/finance/receipts/[receiptId]`, `/modules/help`
  - Portals: `/portal/student`, `/portal/student/receipts/[receiptId]`, `/portal/faculty`
  - Design utilities: `/design-system`, `/design-evidence`
  - APIs: `/api/auth/verify-role`, `/api/dev-login`, `/api/design-evidence/[filename]`, `/api/faculty/[id]/photo`, `/api/resources/[id]/download`, `/api/students/[id]/documents/[docId]/download`, `/api/students/[id]/photo`, `/api/verify-actions`
- **Server Actions (`src/lib/actions/` — 24 files):** Domain mutations & reads guarded by `getCurrentUser()`, `hasPermission()`, and (where wired) `programmeScope.ts`.
- **DAL Repositories (`src/lib/dal/` — 20 files):** Prisma query & transaction encapsulation (largest: `studentRepository.ts` ~103 KB, `feeRepository.ts` ~66 KB, `academicRepository.ts` ~55 KB).
- **Domain Services (`src/lib/services/` — 8 files):** `academicMasterService.ts`, `academicProgressionService.ts`, `assessmentDivisionService.ts`, `calendarService.ts`, `deletionRequestService.ts`, `noticesService.ts`, `resultCompilationService.ts`, `workloadService.ts`.
- **Shared Client Shell:** `AppShell.tsx`, `Sidebar.tsx`, `TopBar.tsx`, `WorkspaceIdentityContext.tsx` (single shared auth lookup per shell mount), `AcademicYearContext.tsx`, `ModulePlaceholder.tsx` (`next/dynamic` code-splitting for 14 module views).
- **Dashboard Helper (added G.7.1):** `src/lib/dashboard/policySummary.ts` (`Promise.allSettled` policy-count loader distinguishing `OK`, `PARTIAL`, `UNAVAILABLE`).

---

## 3. Module Inventory & Data Flow

| Area | Primary UI | Actions / DAL / Services | Key Relationships |
| --- | --- | --- | --- |
| **Dashboard** | `ExecutiveOverview.tsx` | `src/app/page.tsx` direct Prisma aggregates + `policySummary.ts` | Scoped by selected `AcademicYear` (`?ay=`); mixes global & year-scoped counts |
| **Students** | `StudentsView.tsx`, `StudentDossierView.tsx` | `students.ts`, `studentDocuments.ts`, `profilePhotos.ts`, `studentRepository.ts`, `academicProgressionService.ts` | Links `Student` → `Enrolment` → `Programme`/`Semester`/`Division`/`AcademicYear` |
| **Faculty & Staff** | `FacultyView.tsx`, `FacultyDossierView.tsx` | `faculty.ts`, `workloadActions.ts`, `facultyRepository.ts`, `workloadService.ts` | `Staff` → `TeachingAssignment` (multi-year unique `[staffId, subjectId, divisionId, academicYearId]`) |
| **Academics** | `AcademicsView.tsx` | `academics.ts`, `academicRepository.ts`, `academicMasterService.ts` | `AcademicYear` → `Department` → `Programme` → `Semester` → `Subject`/`Division` |
| **Attendance** | `AttendanceView.tsx` | `attendance.ts`, `attendanceRepository.ts` | `AttendanceSession` (`DRAFT`/`FINALIZED`) → `AttendanceRecord` (`PRESENT`/`LATE`/`ABSENT`/`EXCUSED`) |
| **Timetable** | `TimetableView.tsx` | `timetable.ts`, `timetableRepository.ts`, `workloadService.ts` | `TimetableEntry` linked to `Subject`, `TeachingAssignment`, `Division`, `AcademicYear` |
| **Examinations** | `ExaminationsView.tsx` | `examinations.ts`, `examRepository.ts`, `assessmentDivisionRepository.ts`, `assessmentDivisionService.ts`, `resultCompilationService.ts` | `ExamSession` → `AssessmentComponent` → `StudentAssessmentEntry` → `AssessmentDivisionSubmission` → `ExamResultSummary` / `SubjectResultEntry` |
| **Finance / Fees** | `FinanceView.tsx`, `PrintableReceipt` | `fees.ts`, `feeRepository.ts` | `FeeStructure` → `FeeHead`; `StudentFeeInvoice` → `FeeReceipt` + `FinanceSequence` + `FinanceAuditLog` |
| **Notices** | `NoticesView.tsx` | `notices.ts`, `noticesRepository.ts`, `noticesService.ts` | `InstitutionalNotice` + `NoticeSequence` + `NoticeReadReceipt` + `NoticeAcknowledgement` |
| **Calendar** | `CalendarView.tsx` | `calendar.ts`, `calendarRepository.ts`, `calendarService.ts` | `AcademicEvent` |
| **Facilities** | `FacilitiesView.tsx` | `facilities.ts`, `facilitiesRepository.ts` | `CampusResource` → `ResourceBooking` / `ResourceMaintenance` |
| **Placements** | `PlacementsView.tsx` | `placements.ts`, `placementsRepository.ts` | `Employer` → `PlacementDrive` → `PlacementApplication` |
| **Reports** | `ReportsView.tsx` | `reports.ts`, `reportsRepository.ts`, `src/lib/utils/csv.ts` | Read-only cross-module aggregations + formula-safe CSV helper |
| **Settings / Governance / Policies** | `SettingsView.tsx` | `settings.ts`, `policies.ts`, `governance.ts`, `deletionRequests.ts`, `auth.ts` | `UserAccount`, `Session`, `AcademicPolicy`, `Governance*`, `InstitutionalDeletionRequest` |
| **Student & Faculty Portals** | `portal/student`, `portal/faculty` | `portalStudent.ts`, `portalFaculty.ts`, `academicResources.ts` | Self-scoped views + academic resource upload/download API |
| **Help & Support** | `HelpSupportView.tsx` | *No backend action/DAL* | Static guidance page only |

---

## 4. Database Overview (`prisma/schema.prisma`)

- **58 Prisma models** on SQLite (`DATABASE_URL`), grouped into:
  - Academic core (7): `AcademicYear`, `AcademicTerm`, `Department`, `Programme`, `Semester`, `Subject`, `Division`
  - Identity & enrolment (6): `Student`, `Staff`, `Enrolment`, `TeachingAssignment`, `UserAccount`, `Session`
  - Operations (3): `TimetableEntry`, `AttendanceSession`, `AttendanceRecord`
  - Examinations & audit (10): `ExamSession`, `AssessmentComponent`, `StudentAssessmentEntry`, `ExamResultSummary`, `SubjectResultEntry`, `AssessmentRevisionAudit`, `AssessmentDivisionSubmission`, `AssessmentDivisionLifecycleAudit`, `AssessmentSubmissionIdempotency`, `ExamResultAmendmentAudit`
  - Finance (6): `FeeStructure`, `FeeHead`, `StudentFeeInvoice`, `FeeReceipt`, `FinanceSequence`, `FinanceAuditLog`
  - Documents, photos & notices (7): `StudentDocument`, `StudentDocumentVerification`, `StaffProfilePhoto`, `NoticeSequence`, `InstitutionalNotice`, `NoticeAcknowledgement`, `NoticeReadReceipt`
  - Governance, policies & deletion (10): `InstitutionalDeletionRequest`, `AcademicEvent`, `AcademicPolicy`, `AcademicPolicyAudit`, `GovernanceCouncil`, `GovernanceMember`, `GovernanceMeeting`, `GovernanceMeetingAttendance`, `GovernanceAgendaItem`, `GovernanceDecision`, `GovernanceAuditLog`, `AcademicMasterAudit` *(12 total incl. `AcademicEvent` & `AcademicMasterAudit`)*
  - Placements & facilities (6): `Employer`, `PlacementDrive`, `PlacementApplication`, `CampusResource`, `ResourceBooking`, `ResourceMaintenance`
- **No direct database contents were inspected or exported** for this handover. Schema-level review only.
- **Database proliferation risk:** Five protected local SQLite files exist (`prisma/dev.db`, `prisma/isolated_dev.db`, `prisma/isolated_test.db`, `prisma/g4_1_academic_disposable.db`, `prisma/g4_8_integration_runtime.db`), plus backups and a separate preview copy under `.next/campusos-product-preview-20261224-b/campusos_preview.db`. Database consolidation has **not** been executed.

---

## 5. Module Maturity Assessment

> Classifications strictly distinguish **code existence** from **verified runtime acceptance**.

| Module / Capability | Classification | Evidence & Key Gap |
| --- | --- | --- |
| **Disposable Test Harness (`scripts/run_g7_disposable_tests.mjs`)** | **Implemented and verified** | Guard self-test `11/11` passed (`G.7.1`). Blocks all 5 protected DBs & verifies SHA-256 before/after. |
| **Dashboard Policy Error Loader (`policySummary.ts`)** | **Implemented and verified** | Unit test `4/4` passed (`G.7.1`) for nonzero, genuine zero, total failure, and partial failure (`G62-04`). |
| **Reconciliation Engine (`src/lib/utils/reconciliationEngine.ts`)** | **Implemented and verified** | `scripts/test_reconciliation_engine.js` passed `30/30` assertions (pure/mocked). |
| **Academics Master Data** | **Implemented, not adequately verified** | Full CRUD + status transitions + audit trail in code; cascading-edit runtime acceptance pending. |
| **Students & Dossier / Docs / Photos** | **Partially implemented** | Full CRUD, docs, photos, progression (`G.6.3` fixed single→cohort delegation). Missing **distinct Admissions application/merit/decision lifecycle**. `G.7.1` fixed `profilePhotos.ts` HOD bypass; full authenticated scope matrix run still pending. |
| **Faculty & Staff** | **Implemented, not adequately verified** | Roster, dossier, photos, multi-year `TeachingAssignment`, workload engine exist. **No dedicated faculty attendance/leave workflow.** HOD department-scoping policy unconfirmed. |
| **Attendance** | **Implemented, not adequately verified** | Draft/finalize/amend/summary implemented; **no persisted leave-request/approval workflow.** End-to-end UI acceptance pending. |
| **Timetable** | **Implemented, not adequately verified** | Grid, conflict checks, multi-session rows, chooser, right-side drawer, `All Days` filter. `G.6.10` restored missing `slotChoices`, `IdentityPhoto`, `formatMinutesToTime` (`tsc`/`eslint` exit `0`), **but live click-through verification in Brave is still pending.** |
| **Examinations & Results** | **Blocked by institutional decisions** | Core session/component/submission/moderation/compile/approve/publish code exists. **Weighted grading formulas unsupported.** Official compilation/publication requires **ratified `AcademicPolicy`** (only prototype policies exist). Unified end-to-end run not executed. |
| **Fees, Finance, Invoices & Receipts** | **Blocked by institutional decisions** | Structures, demands, invoices (year-mismatch fixed in `G.6.3`), payments, receipts, ledger, defaulters exist. **`G.5.4.3` OPEN.** No immutable invoice-line snapshots or issue timestamp; money uses JS `Number`/Prisma `Float`; no payment refund/reversal workflow; **`D01–D10`** decisions pending owner approval. |
| **Notices & Calendar** | **Implemented, not adequately verified** | Draft/publish/revise/archive/ack + event CRUD exist; cross-role delivery acceptance pending. |
| **Facilities & Resources** | **Implemented, not adequately verified** | Inventory, bookings, approve/reject, maintenance exist; **no booking cancellation action**; overlap tests pending. |
| **Placements** | **Implemented, not adequately verified** | Employers, drives, applications, status updates exist; **no automated eligibility gates** or multi-stage interview records. |
| **Reports & Exports** | **Partially implemented** | 6 report actions + formula-safe CSV helper exist. **Missing dedicated Faculty/Workload and Placement reports.** Finance Overview vs. Collection Report scope alignment needs verification. |
| **Student & Faculty Portals** | **Implemented, not adequately verified** | Full portal routes + academic resource upload/download exist; full cross-role isolation acceptance pending. |
| **Settings / Governance / Policies** | **Partially implemented** | Health, audit, accounts, policy registry, governance councils, deletion requests exist. Limited editable institutional config; provisional policies only. |
| **Help & Support (`/modules/help`)** | **Missing (UI only)** | Static guidance UI; no backend ticket persistence or escalation. |
| **Library, Hostel, Transport** | **Intentionally excluded** | Blocked in `src/lib/auth/roles.ts` for all roles. |

---

## 6. Known Defects, Gaps & Technical Debt

### Confirmed Code / Architecture Gaps
1. **Unverified HOD scope matrix (`G62-01`):** `profilePhotos.ts` bypass was fixed in `G.7.1`, bringing all student routes under `programmeScope.ts`, **but** full authenticated runtime matrix testing against a disposable DB has not been run yet.
2. **Legacy regression runner unsafe:** `scripts/run_isolated_regression_suite.mjs` (referenced by 7 `npm run test:*` scripts in `package.json`) still hard-codes protected `prisma/isolated_test.db`!
3. **Immutable invoice snapshots & exact-money deferred (`G.5.4.3`):** Invoice line descriptions read live `FeeHead` rows; amounts stored as `Float` / JS `Number`.
4. **Heavy working-tree drift & doc sprawl:** `215` uncommitted entries (`83` modified, `132` untracked — including `80` untracked docs under `docs/`).
5. **Hero image resolution:** `public/images/campus-illuminated-sign.png` is intrinsically `810 × 594` px, causing softness on large/Retina screens.
6. **Duplicate/redundant test scripts:** `90+` ad-hoc scripts in `scripts/` (many milestone-specific, some `.js`/`.ts`/`.py` scratch files like `test.py`, `test_here.py`, `test_var.txt`, `test_write.txt`).
7. **In-flight UI/performance changes unverified in browser:** `G.6.8` (progressive Students loading, single-tree responsive lists), `G.6.9` (hero hover isolation, Timetable multi-session & `All Days`), and `G.6.10` (`slotChoices` fix + `backdrop-filter` blur reduction) have **TypeScript/ESLint passes** but **no automated authenticated browser screenshot/timing proof**.

### Important Distinction: Missing Evidence vs. Broken Code
- Most core CRUD modules are **not missing** — they suffer from **incomplete end-to-end authenticated acceptance evidence** and **unratified institutional policies**, not absence of code.

---

## 7. Outstanding Institutional Decisions (Pending Owner / HOD)

1. **`D01–D10` Finance Decisions** (`docs/G5_5_12_INSTITUTIONAL_OWNER_DECISION_PACK.md`): invoice line immutability, exact-money/rounding rules, refund/reversal policy, receipt numbering, academic-year carryover, concessions, late fees, historical reconciliation.
2. **HOD Programme Scope:** Confirm provisional list (`ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS` allowed vs. `BSC-HS`, `BA-CUL`, `CUL` excluded; no delete) and whether `faculty.ts` should be department-scoped.
3. **Examination & Grading Policy:** Ratify official `AcademicPolicy` records, weighted component formulas, pass/ATKT/grace thresholds.
4. **Admissions & Leave Scope:** Decide whether direct student registration suffices or a full Admissions funnel + Leave Management module are required for v1.
5. **Operational Database Authority:** Confirm which database represents the authoritative baseline before planning PostgreSQL migration.

---

## 8. Critical Review of Previous Development Strategy

| Assessment | Observation | Recommendation |
| --- | --- | --- |
| **What worked** | Strict protected-DB hashing, `programmeScope.ts`, integer-paise helpers, fail-closed reconciliation (`30/30`), modular DAL/service separation, and explicit separation of `G.7.1` disposable test guard. | **Keep** |
| **What was counterproductive** | **Repeated UI/visual/chart polishing cycles (`G.3.5`–`G.3.7.11`, `G.6.8`–`G.6.10`) before locking functional acceptance.** Also generated **80+ untracked milestone markdown files**, inflating review overhead and working-tree drift (`215` dirty entries). | **Stop spawning new milestone docs and pause UI redesigns** |
| **Highest-risk pattern** | Relying on `tsc`/`eslint` passes and synthetic unit tests without a **single automated, safe, end-to-end authenticated browser/API suite** running against a disposable copy of the app DB (as evidenced by the `G.6.10` `slotChoices` runtime crash slipping past partial checks). | **Consolidate immediately** around `scripts/run_g7_disposable_tests.mjs` + one production-mode Playwright/HTTP acceptance harness |
| **What to clean up later (only with owner approval)** | Commit/checkpoint the verified code in small logical slices, archive obsolete scratch scripts in `scripts/`, and remove stale reference ZIPs from the repo root. | **Consolidate after independent review** |

---

## 9. Recent Milestones & Actual Outcomes

- **F.1–F.2:** Multi-year academic-year scoping, `TeachingAssignment` multi-year uniqueness, private photo storage adapter, Student/Faculty dossiers, CSV sanitization. *(Mostly intact; live Supabase bucket verification & photo consent policy still open.)*
- **G.3.5–G.3.7.11:** Extensive Liquid Glass/tactile design system, module UX refreshes, Treasury chart iterations. *(Visually rich but introduced heavy blur/hover perf regressions later mitigated in G.6.9–G.6.10.)*
- **G.4–G.6.2:** Synthetic demonstration dataset, functional audits, defect register (`G62-01`–`G62-05`).
- **G.6.3–G.6.4:** Fixed invoice year-mismatch (`G62-02`) and single-student progression gate (`G62-03`), introduced `programmeScope.ts`, separated exam approval vs. publication. *(Partially verified; policy approval still pending.)*
- **G.6.6–G.6.10:** Repository profiling, UI restoration handoff, progressive Students/Faculty loading + logo `sizes`, Dashboard hero hover isolation + Timetable multi-session/day-filter UX, `slotChoices` crash fix + global glass blur reduction. *(Code-level passes; browser verification pending.)*
- **G.7.0–G.7.1:** Functional completion matrix, safe disposable test runner (`11/11`), `G62-04` policy-error fix (`4/4`), `profilePhotos.ts` HOD bypass fix.

---

## 10. Current Git & GitHub Publication Readiness Report

| Check | Actual Verified Value |
| --- | --- |
| **Branch** | `main` |
| **Local HEAD** | `52719a471e58fb7945824fbb3d9688e2d727708d` (`chore: checkpoint CampusOS state before Milestone G.3.5 design system`) |
| **Tracking Branch** | `origin/main` (**local is ahead by 8 commits**, 0 behind) |
| **Unpushed Commits** | `52719a4`, `a86912c`, `cf1d4b1`, `b096879`, `86da00f`, `23697f0`, `4fadf1c`, `5a50dab` |
| **Uncommitted Entries** | **215 total** (`83` modified, `0` staged, `0` deleted, `132` untracked) |
| **Untracked Breakdown** | `docs/` (80), `src/` (23), `scripts/` (19), `tests/` (6), `public/` (1), `"ui ux reference` (1), `Animated-Logout-Button.zip` (1), `Kinetic-Morph-Loading-Animtion.zip` (1) |
| **Sensitive Files in Git Index** | **None found** — only `.env.example` (template) and `public/images/campus-walkway.png`. Zero `.db`, `.bak`, `.env`, `.pem`, `.key`, `-wal`, `-shm`, or `-journal` files tracked. |
| **`.gitignore` Safety** | Blocks `*.db*`, `*.bak*`, `.env*` (except `.env.example`), `/storage/`, `backups/`, `dev-*-credentials.json`, `*.png`, `*.txt`, `scratch/`, `codes/`. |
| **Safe to Push Right Now?** | **NO (not blindly).** While no databases/secrets are tracked, pushing `main` right now would miss all 215 uncommitted entries, and doing a blind `git add -A` would commit **80 ad-hoc milestone docs**, **two reference ZIP files**, and an **untracked `ui ux reference` folder** without logical commit separation or authenticated E2E verification. **Recommendation:** First verify `G.6.10`/`G.7.1` in Brave, exclude ZIPs/reference folders, run a secret scan on the diff, then commit in clean logical batches. |

*(Note: Separate worktree `G:\rpihm-campusos-upgrade-worktree` is on `upgrade/nextjs-16-4-6` @ `5a50dab` and was **not** touched. Active preview server on `http://127.0.0.1:3037/login` was left running.)*

---

## 11. Protected Database & Safety Restrictions

All five protected databases remained **byte-for-byte identical**:

- `prisma/dev.db` — `1,486,848` B — `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443`
- `prisma/isolated_dev.db` — `1,564,672` B — `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658`
- `prisma/isolated_test.db` — `4,100,096` B — `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833`
- `prisma/g4_1_academic_disposable.db` — `4,128,768` B — `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb`
- `prisma/g4_8_integration_runtime.db` — `4,128,768` B — `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a`

Never modify `.env`, commit/push/reset/stash/delete existing files, run `scripts/run_isolated_regression_suite.mjs` directly against `prisma/isolated_test.db`, or touch `G:\rpihm-campusos-upgrade-worktree`.

---

## 12. Independent Questions & Evidence Claude Should Inspect Directly

Do **not** take this handover on trust. Independently inspect:

1. **`src/lib/auth/programmeScope.ts` + all callers** (`src/lib/actions/*.ts`, `src/lib/dal/*.ts`, `src/app/api/**`): Are there *any other* unscoped `ACADEMIC_ADMIN` paths (like `profilePhotos.ts` was), especially in `faculty.ts`, `fees.ts`, `examinations.ts`, `reports.ts`, `notices.ts`, or indirect ID lookups?
2. **`src/lib/dal/feeRepository.ts` & `src/lib/dal/reportsRepository.ts`:** How severe is the live `FeeHead` dependency on historical invoices and `Number`/`Float` money math? Should immutable invoice snapshots happen *before* PostgreSQL migration?
3. **`src/lib/services/resultCompilationService.ts` & `src/lib/services/academicProgressionService.ts`:** Is the examination → publication → progression pipeline structurally sound, or over-engineered for an institution that hasn't ratified weighted rules yet?
4. **`src/components/modules/timetable/TimetableView.tsx` (1,499 lines) & `StudentsView.tsx` (1,440 lines) & `FacultyView.tsx` (1,232 lines):** Are these monolithic client components creating recurring regressions (like the `G.6.10` `slotChoices` drop)? Should they be decomposed **before** further feature work?
5. **`package.json` `test:*` scripts + `scripts/run_isolated_regression_suite.mjs`:** Should we immediately repoint every script to `scripts/run_g7_disposable_tests.mjs` and delete dead scratch scripts?
6. **Strategic question:** With `215` uncommitted working-tree entries and `80` untracked milestone docs, should development **freeze new features** until: (a) clean Git baseline commit, (b) one real Playwright E2E suite against a disposable DB, and (c) owner sign-off on `D01–D10` + HOD scope?
7. **Live UI/UX vs. Scope:** Is the custom Liquid Glass + D3 + animated lamp login stack worth maintaining during functional completion, or should visual complexity be frozen/simplified until core institutional workflows pass E2E?

---

## What Could Not Be Inspected / Verified

- **Authenticated browser rendering & screenshots** (Brave/Chrome interactive flows for `G.6.8`–`G.6.10` and `G.7.1`).
- **Real database row contents** inside any protected SQLite file (intentionally untouched for privacy/safety).
- **Production build (`next build && next start`) performance** and PostgreSQL runtime behavior.
- **Live Supabase Storage bucket permissions/quotas.**
- **Full diff contents of all 83 modified files** against secret patterns (only filenames, `.gitignore`, and Git index were inspected — run a dedicated secret scan before pushing to GitHub).
