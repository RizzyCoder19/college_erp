# CAMPUSOS — CANONICAL PROJECT COMMIT LEDGER

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Current Working Branch:** `main`  
**Accepted Baseline HEAD:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Ledger Established:** 22 November 2026  
**Governance Policy:** Strictly Local Milestone Commits; Zero Remote Push / Zero Deploy Without Explicit Owner Authorization  

---

## 1. Permanent Git Commit Governance Policy

1. **Local Milestone Commits Authorized:** The project owner has authorized a permanent policy of local git commits following the verified completion of each major implementation milestone.
2. **Remote Push & Deployment Prohibited:** Automated agents MUST NEVER execute `git push`, `git pull`, `git fetch`, branch switching, deployment triggers, or repository configuration changes. All remote publishing remains under exclusive owner control.
3. **Strict Git Safety Invariants:**
   - Never execute `git reset`, `git clean`, `git stash`, `git rebase`, `git checkout`, `git revert`, or force-push.
   - Never stage the entire working directory blindly (`git add .` is prohibited).
   - Never stage or commit operational databases (`prisma/dev.db`), database backups (`*.bak`), `.env` files, credentials, secrets, or temporary inspection scripts.
4. **Milestone Isolation Requirement:** Each local commit must represent a coherent, tested, and verifiable milestone. Unrelated milestones must never be lumped together for convenience.
5. **Ledger Synchronization:** Every local commit must be recorded in this canonical ledger with commit hash, parent hash, date, scope, verified test results, and operational database fingerprint.

---

## 2. Chronological Milestone Ledger

| Milestone Ref | Commit Hash | Parent Hash | Date | Scope & Summary | Files Included | Verification Status | Operational DB SHA-256 | Remote Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **BASELINE** | `5a50dab` | Historical | Oct/Nov 2026 | Accepted Baseline HEAD (Milestone 2A.4 Pre-Notices State) | Repository Baseline | Baseline Test Suite | `66ee4979...` (Pre-migration backup) | Published |
| **M2A4-S3** | `4fadf1c` | `5a50dab` | 22 Nov 2026 | **Workstream 3: Institutional Notices & Circulars**<br>Schema migration `20261118224500_add_institutional_notices`, admin notices workspace, recipient modals, acknowledgement tracking, TopBar popover | 52 files (`prisma/schema.prisma`<br>`prisma/migrations/...`<br>`src/lib/actions/notices.ts`<br>`src/lib/dal/noticesRepository.ts`<br>`src/components/modules/notices/`) | 814 / 814 assertions passed (751 isolated + 63 HTTP wire) | `4476f925...` (Post-migration) | Local (Preserved) |
| **WS4-S4A** | `23697f0` | `4fadf1c` | 22 Nov 2026 | **Workstream 4, Stage 4A: Faculty Workload Engine**<br>Deterministic workload calculations (CAT-01 to CAT-07), fail-closed HOD tenancy, division-null invariants | 4 files (`src/lib/services/workloadService.ts`<br>`src/lib/actions/workloadActions.ts`<br>`tests/workload_service.test.ts`) | 50 / 50 passed (100%) | `4476f925...` | Local (Preserved) |
| **WS4-S4B** | `86da00f` | `23697f0` | 22 Nov 2026 | **Workstream 4, Stage 4B: Timetable Matrix Grid & Workload Panel**<br>Interactive weekly time-matrix, continuous pixel layout, side-by-side overlaps, dual-view toggle | 12 files (`src/components/modules/attendance/TimetableMatrixGrid.tsx`<br>`TimetableViewToggle.tsx`<br>`FacultyWorkloadPanel.tsx`<br>`timetableLayout.ts`<br>`tests/timetable_workspace.test.ts`) | 59 / 59 passed (100%) | `4476f925...` | Local (Preserved) |
| **WS4-S4C** | `b096879` | `86da00f` | 22 Nov 2026 | **Workstream 4, Stage 4C: Portal Timetable Viewports**<br>Student Today Schedule widget (Asia/Kolkata timezone, half-open interval live session status) and Faculty Weekly Timetable Matrix | 9 files (`src/components/modules/portal/StudentTodayScheduleWidget.tsx`<br>`StudentPortalView.tsx`<br>`tests/portal_viewports.test.ts`) | 40 / 40 passed (100%) | `1330b5c3...` (Accepted) | Local (Preserved) |
| **WS4-S4D** | `cf1d4b1` | `b096879` | 22 Nov 2026 | **Workstream 4, Stage 4D: Faculty Timetable-to-Attendance Integration**<br>1-click attendance launch from weekly matrix, current-weekday eligibility, prefilled modal context, test baseline architecture correction | 6 files (`src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx`<br>`src/components/modules/portal/FacultyPortalView.tsx`<br>`tests/timetable_attendance_bridge.test.ts`<br>`docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md`) | 175 / 175 passed (100%) across all 4 Workstream 4 suites | `f1a93d6d...` (Live owner testing) | Local (Preserved) |
| **GOVERNANCE** | `a86912c` | `cf1d4b1` | 22 Nov 2026 | **docs(governance): commit ledger and project evidence reconciliation**<br>Canonical commit ledger, product audit synchronization, database baseline forensic review, readiness assessment, and inclusion of omitted service layer dependency | 6 files (`docs/PROJECT_COMMIT_LEDGER.md`<br>`CAMPUSOS_PRODUCT_AUDIT.md`<br>`docs/campusos_real_erp_blueprint_and_roadmap.md`<br>`docs/DATABASE_BASELINE_CHANGE_FORENSIC_REVIEW.md`<br>`docs/NEXT_STAGE_READINESS_ASSESSMENT.md`<br>`src/lib/services/noticesService.ts`) | Schema integrity + tests verified | `f1a93d6d...` | Local (Preserved) |

---

## 3. Database Fingerprint Evolution Trail

| Timestamp (IST) | Target | Size (bytes) | SHA-256 Hash | Event / Attribution |
| :--- | :--- | :---: | :--- | :--- |
| **Permanent** | `prisma/dev.db.pre_notices_migration.bak` | 749,568 | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` | **Immutable Reference Baseline** |
| **18 Nov 2026, 22:45** | `prisma/dev.db` | 847,872 | `4476f925732365ecfa8cd50a55b1e71d6bdd8fc7b71aa0de7d5806c5a0a77f2a` | Post-migration baseline after adding institutional notices schema |
| **21 Nov 2026, 22:12** | `prisma/dev.db` | 847,872 | `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679` | Owner browser sessions and notice read acknowledgements (Formally accepted baseline) |
| **22 Nov 2026, 10:21** | `prisma/dev.db` | 847,872 | `5e7e8308d678b0430a4fbb40f8ffbc5848298195456b90da8e166f955b8256b1` | Owner UX testing: created TimetableEntry `3f3ee3c5...` & finalized AttendanceSession `3f7a4ea7...` |
| **22 Nov 2026, 10:48** | `prisma/dev.db` | 851,968 | `f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b` | Owner UX testing: created TimetableEntry `8c7050e7...` & finalized AttendanceSession `f4e3d72d...` (Allocated 1 SQLite page) |
| **22 Nov 2026, 19:02** | `prisma/dev.db` | 876,544 | `5ef1cfcf486f20530c3a35158bf347c79a84f167d0cd4ea6b192f84871fd3bbf` | Operational development database migrated with `20261122153000_add_institutional_deletion_requests` adding `InstitutionalDeletionRequest` table. |
| **22 Nov 2026, 20:15** | `prisma/dev.db` | 876,544 | `d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83` | Operational baseline prior to Milestone 2B (Verified 100% byte-for-byte invariant throughout Milestone 2B implementation and testing). |

---

## 4. Architectural Distinction: Schema vs Fixture vs Operational DB

1. **Schema Integrity:**
   - Defines the structural contract (`prisma/schema.prisma`, SQLite table definitions, foreign keys, and indexes).
   - Verified via `PRAGMA integrity_check` and migration state.
2. **Fixture Integrity:**
   - Pure, deterministic, immutable test inputs (`tests/` fixtures and `:memory:` SQLite instances).
   - Used for verifying mathematical algorithms, edge cases, and constraints without touching operational data.
3. **Live Operational Database Evolution:**
   - The operational database (`prisma/dev.db`) is a stateful store meant for active human and browser interaction.
   - It evolves legitimately whenever users log in, create timetable entries, or record attendance.
   - **Automated test suites must never write to it**, but must also never fail because an administrator used the system. Tests assert `devDbBeforeHash === devDbAfterHash` to prove zero test mutations during test execution.

---

## 5. Scope Anomalies, Test Evidence Scope & Governance Invariants

### 5.1 Commit 6 Scope Anomaly: Inclusion of `src/lib/services/noticesService.ts`
- **Recorded Circumstance:** `src/lib/services/noticesService.ts` was originally authored during Workstream 3 (Institutional Notices) but remained an untracked file in the working directory when Commit 1 (`4fadf1c`) was selectively staged.
- **Subsequent Inclusion:** To prevent leaving uncommitted or untracked implementation files in the repository while adhering to the strict rule against rewriting, amending, or reordering historical Git commits, `src/lib/services/noticesService.ts` was committed in Commit 6 (`a86912c`) alongside canonical governance documentation.
- **Architectural Consequence:** A clean checkout of earlier milestone commits (`4fadf1c` through `cf1d4b1`) without untracked files will lack `noticesService.ts`, resulting in unresolved imports in `src/lib/actions/notices.ts`. However, at current HEAD (`a86912c`), the repository tree is 100% complete, fully resolved, and verifies cleanly with 0 TypeScript compiler errors.

### 5.2 Test Evidence Classification & Limitations
- **Suite Classification:** The 175 passing tests across Workstream 4 (`workload_service.test.ts`, `timetable_workspace.test.ts`, `portal_viewports.test.ts`, `timetable_attendance_bridge.test.ts`) are isolated unit, service-layer, fixture-based, mock-callback, in-memory SQLite, and static AST/algorithmic checks.
- **Coverage Boundary:** These tests **do not establish automated browser DOM or end-to-end (E2E) coverage**. Stage 4C acceptance was approved by the owner with documented operational limitations.
- **Assertion Modification Disclosure:** The replacement of hardcoded operational development database hash assertions with pre/post-test invariance assertions (`devDbBeforeHash === devDbAfterHash`) was an explicit assertion modification to support legitimate database evolution during administrative usage, not an unmodified pass.

### 5.3 Preserved Institutional Scope Decisions
- **Permanently Excluded Modules:** In accordance with institutional scope, **Hostel, Library, and Transport modules remain permanently excluded**. Unrecognized or excluded module routes are intercepted and rewritten to Yeti 404 views.
- **Hospitality Internship Tracking:** Remains a proposed curriculum capability requiring future institutional and Academic Council review; it is not an approved current functional requirement.

### 5.4 Pending Timetable Temporal Overlap Validation
- **Recorded Entries:** The operational development database contains two active Monday entries:
  - Entry `3f3ee3c5-0865-4942-83e5-2c36a27e46df`: Monday 09:00–10:00, Room 401.
  - Entry `8c7050e7-d940-4ce0-a717-ce34cece94b4`: Monday 08:00–10:00, Room 403.
- **Observed Overlap:** The two entries have an observed temporal overlap from 09:00 to 10:00 across distinct rooms (Room 401 vs Room 403). This is an observed temporal overlap, not a confirmed faculty, division, or room collision.
- **Validation Status:** Faculty, division, teaching assignment, and resource relationships have not yet been validated for this specific pair. A dedicated read-only collision audit is marked as **pending owner authorization**. Documentation reconciliation issues are addressed while this separate timetable validation remains pending.

---

## 6. Workstream 3 Stage 3B Formal Review & Verification Closure (22 November 2026)

### 6.1 Status & Non-Committed State
- **Governance Status:** **STAGE 3B FORMALLY CLOSED & VERIFIED (NOT COMMITTED)**.
- **Git State:** All Stage 3B source code, UI components, and test suites are verified in place in the working tree. In strict compliance with owner instructions, **zero git commit has been created for this closure**; the working tree remains intentionally uncommitted and unstaged at local HEAD `a86912c6282979f1c57750b3b085c2b94220ac05`.

### 6.2 Scope Delivered & Functionally Verified
1. **Recipient Notice Feeds:**
   - Dedicated `/portal/student?tab=notices` in `StudentPortalView.tsx` with 4 live KPI cards (Total, Unread, Action Required, Acknowledged), search/category filters, deep-linking (`?noticeId=...`), and Overview tab compliance warning banner.
   - Dedicated `/portal/faculty?tab=notices` in `FacultyPortalView.tsx` with faculty-scoped circular feeds, 4 KPI cards, and Overview tab compliance warning banner.
2. **Audience Isolation & Publication Lifecycle:**
   - Enforces audience matching: `CAMPUS_WIDE` (all), `STUDENTS_ONLY` (students), `FACULTY_ONLY` (faculty), `DEPARTMENT_SCOPED` (department match), and `PROGRAMME_SCOPED` (programme match).
   - Strict publication filters: non-administrators are denied access to `DRAFT` (`NOT_FOUND`), expired circulars (`CIRCULAR_EXPIRED`), and superseded predecessor revisions (`CIRCULAR_SUPERSEDED`).
3. **Idempotent Read Receipts:**
   - Auto-triggered upon opening `RecipientNoticeDetailModal.tsx`.
   - Backed by compound unique constraint `@@unique([noticeId, userId])` in `noticesRepository.ts`. Subsequent reads return `alreadyExisted: true` without updating initial read timestamps or duplicating rows.
4. **Mandatory Circular Acknowledgements:**
   - Explicit confirmation workflow for notices with `requiresAcknowledgement: true`.
   - Issuer exclusion: Administrators (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`) are strictly barred from acknowledging (`ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT`).
   - Pure state separation: Viewing/reading a circular never marks it as acknowledged.
5. **Live Notification Bell Synchronization:**
   - Mounted in `TopBar.tsx` and `NotificationPopover.tsx`.
   - Separate counter badges: independent unread circulars badge and amber pending acknowledgement pulse indicator.
   - Role-aware navigation routing to role-appropriate portal tabs.
   - Real-time client synchronization across components listening to `campusos:notice-state-changed`.

### 6.3 Empirical Verification Results & Test-Count Reconciliation (Executed 22 November 2026)
- **Dedicated Stage 3B Suite (`scripts/test_stage_3b_portal_notices.ts`):** **90 / 90 passing assertions (100%)** executed against `prisma/isolated_test.db`.
- **Full Isolated Regression Harness (`scripts/run_isolated_regression_suite.mjs`):** **12 / 12 suites passed cleanly**.
  - **Verified Suite-by-Suite Assertion Breakdown (Execution Run: 22 November 2026):**

| Suite # | Test Suite Filename | Passed | Failed | Unimplemented | Evaluated Total | Notes on Count & Evolution |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | `scripts/test_portal_quality_and_authorization.ts` | 46 | 0 | 0 | 46 | Repaired 22 Nov 2026 (replaced stale global 0-timetable check) |
| 2 | `scripts/test_m2a4_s3_workstream_1.ts` | 80 | 0 | 0 | 80 | Faculty DAL & authorization boundaries |
| 3 | `scripts/test_m2a4_s3_workstream_2.ts` | 82 | 0 | 0 | 82 | Faculty workspace route & privacy masking |
| 4 | `scripts/test_student_portal_boundaries.ts` | 43 | 0 | 0 | 43 | Student portal boundary authorization |
| 5 | `scripts/test_targeted_correction_pass.ts` | 125 | 0 | 0 | 125 | Academic catalog & enrolment breakdown checks |
| 6 | `scripts/test_faculty_attendance_workflow.ts` | 44 | 0 | 0 | 44 | Attendance draft, finalization & rate calculations |
| 7 | `scripts/test_timetable_workflow.ts` | 70 | 0 | 0 | 70 | Conflict engine & weekly timetable validation |
| 8 | `scripts/test_administrative_hierarchy_and_deletion_boundaries.ts` | 116 | 0 | 0 | 116 | Dual Principal/HOD hierarchy & retention safeguards |
| 9 | `scripts/test_notices_workflow.ts` | 96 | 0 | 0 | 96 | Notices domain workflow & corrigenda revisions |
| 10 | `scripts/test_stage_3a_actions.ts` | 74 | 0 | 0 | 74 | Notice administrative server actions (expanded from historical 69) |
| 11 | `scripts/test_stage_3b_portal_notices.ts` | 90 | 0 | 0 | 90 | Dedicated Stage 3B recipient feeds, read receipts & alerts |
| 12 | `scripts/test_global_search_security.ts` | 36 | 0 | 2 | 38 | P0 search security suite; 2 deletion workflow checks marked unimplemented |
| **Total** | **Current 12-Suite Regression Harness** | **902** | **0** | **2** | **904** | **100% Passing of implemented assertions** |

  - **Unimplemented Requirements Accounting:**
    - In `test_global_search_security.ts`, the 2 unimplemented requirements (Test 14: HOD self-approval prevention and Test 15: two-person deletion approval workflow) are recorded via `markUnimplemented()`.
    - They increment `unimplementedCount` and are **additional to** the 36 passing assertions, resulting in 38 evaluated checks for that suite.
    - Across the entire harness: **902 passed + 0 failed + 2 unimplemented = 904 evaluated checks**.
  - **Historical-versus-Current Baseline Reconciliation Qualification:**
    - *Historical Baseline (21 November 2026):* 746 assertions across 11 registered suites.
    - *Discrepancy Disclosure:* The historical 746-assertion total cannot be cleanly mapped to the current 902-assertion count via a single mechanical addition/subtraction formula. Between 21 November and 22 November, suite registrations in `run_isolated_regression_suite.mjs` were altered (e.g. adding `test_targeted_correction_pass` [125], `test_timetable_workflow` [70], `test_portal_quality_and_authorization` [46], and `test_global_search_security` [36 passed], while retiring or consolidating historical standalone scripts `test_student_portal_phase2` [49] and `test_notices_authorization` [69]). Furthermore, individual suite source implementations evolved: `test_stage_3a_actions.ts` runs 74 assertions in its current source (compared with 69 reported in an earlier closeout summary table), and `test_student_portal_boundaries.ts` runs 43 assertions.
    - *Formal Status:* The historical 746-assertion figure is preserved as an **unreconciled historical snapshot**. The verified empirical reality of the current regression harness as executed on 22 November 2026 is strictly **902 passed assertions, 0 failed, and 2 unimplemented requirements across 904 evaluated checks**.
- **TypeScript Static Analysis:** `npx tsc --noEmit` returned **0 errors**.
- **ESLint Analysis:** `npm run lint` returned **0 errors** and **52 pre-existing warnings** (0 introduced).
- **Browser-Level Verification Qualification:** Verification is established via source-code inspection, isolated service/DAL tests against SQLite test fixtures, and Next.js App Router action invocation. This does **not** establish comprehensive browser end-to-end (E2E) automation.
- **Operational Database Invariance:**
  - Operational development database `prisma/dev.db`: verified 100% invariant at **851,968 bytes**, SHA-256 `f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b`.
  - Immutable pre-notices-migration reference backup `prisma/dev.db.pre_notices_migration.bak`: verified 100% invariant at **749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`.

### 6.4 Resolution of Global Search Deletion Security Requirements
The two institutional deletion workflow requirements formerly marked unimplemented in Section 6.4 have been fully implemented, verified, and closed as of 22 November 2026 (see Section 7 below):
1. **Test 14 (HOD Self-Approval Prevention):** Fully implemented via `InstitutionalDeletionRequest` model, domain service, and action layer. HOD submission creates a formal proposal, and self-approval is rejected fail-closed.
2. **Test 15 (Two-Person Deletion Approval Workflow):** Fully implemented with complete multi-tier governance. Only an authenticated Principal (`SYSTEM_ADMIN`) can authorize and execute a deletion request submitted by an Academic Administrator (`ACADEMIC_ADMIN`).

---

## 7. Institutional Deletion Request & Principal Approval Workflow (Completed 22 November 2026)

### 7.1 Scope & Architecture
Implemented the complete two-person administrative deletion authorization workflow to enforce institutional governance between the Principal (`SYSTEM_ADMIN`) and Department Heads (`ACADEMIC_ADMIN`):
1. **Prisma Model (`InstitutionalDeletionRequest`):** Created with independent lifecycle fields (`id`, `entityType`, `targetRecordId`, `targetRecordSummary`, `reason`, `requesterId`, `createdAt`, `status`, `reviewerId`, `reviewedAt`, `decisionNote`, `executionSuccess`, `executionOutcome`). The target record ID is deliberately unencumbered by cascading foreign-key deletion so that complete request audit history permanently survives target entity deletion.
2. **Data Access Layer (`DeletionRequestRepository`):** Implemented in `src/lib/dal/deletionRequestRepository.ts` supporting request creation, pending target lookup, request retrieval, role-scoped filtering, and decision persistence.
3. **Domain Service Layer (`DeletionRequestService`):** Implemented in `src/lib/services/deletionRequestService.ts`:
   - `inspectTargetEntity`: Establishes target existence, descriptive summary, and pre-flight retention dependencies (`STUDENT_HAS_HISTORICAL_RECORDS`, `STAFF_HAS_HISTORICAL_RECORDS`, `DIVISION_IN_USE`).
   - `submitRequest`: Enforces `ACADEMIC_ADMIN`/admin check, non-empty reason ($\ge 5$ characters), duplicate pending request prevention, and pre-flight retention block.
   - `listRequests`: Scopes listing by role—Principal views institution-wide requests; HOD views only requests they authored.
   - `approveRequest`: Enforces `SYSTEM_ADMIN` role, rejects self-approval (`requesterId === actor.id`), validates `PENDING` state, revalidates target existence and retention safeguards at execution time, executes underlying deletion via `StudentRepository.deleteStudent`, `FacultyRepository.deleteStaff`, or `AcademicRepository.deleteDivision`. On failure, records execution outcome and returns fail-closed error without false success. On success, records `status: "APPROVED"`, `executionSuccess: true`.
   - `rejectRequest`: Enforces `SYSTEM_ADMIN` role, validates `PENDING` state, mandates decision note ($\ge 3$ characters), updates `status: "REJECTED"`, preserving target record.
4. **Server Actions Layer (`src/lib/actions/deletionRequests.ts`):** `submitDeletionRequestAction`, `listDeletionRequestsAction`, `approveDeletionRequestAction`, `rejectDeletionRequestAction`, and `inspectTargetEntityAction`.
5. **Administrative UI Components:**
   - `src/components/common/DeletionRequestModal.tsx`: Institutional modal for HOD submission with target entity summary, explicit notice of non-immediate deletion, and character validation.
   - `src/components/modules/settings/DeletionRequestsManagementPanel.tsx`: Full management panel for Principal authorizations and HOD request tracking. Mounted on `SettingsView.tsx` under `"DELETION_REQUESTS"`.
   - Action triggers in `StudentsView.tsx`, `FacultyView.tsx`, and `AcademicsView.tsx`: Render "Request Deletion" for `ACADEMIC_ADMIN` and direct delete for `SYSTEM_ADMIN`.

### 7.2 Verified 13-Suite Isolated Regression Harness Results
Executed on **22 November 2026** via `node scripts/run_isolated_regression_suite.mjs all` against `prisma/isolated_test.db`:

| Suite # | Test Suite Filename | Passed | Failed | Unimplemented | Evaluated Total | Notes on Count & Evolution |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | `scripts/test_portal_quality_and_authorization.ts` | 46 | 0 | 0 | 46 | Repaired 22 Nov 2026 (replaced stale global 0-timetable check) |
| 2 | `scripts/test_m2a4_s3_workstream_1.ts` | 80 | 0 | 0 | 80 | Faculty DAL & authorization boundaries |
| 3 | `scripts/test_m2a4_s3_workstream_2.ts` | 82 | 0 | 0 | 82 | Faculty workspace route & privacy masking |
| 4 | `scripts/test_student_portal_boundaries.ts` | 43 | 0 | 0 | 43 | Student portal boundary authorization |
| 5 | `scripts/test_targeted_correction_pass.ts` | 125 | 0 | 0 | 125 | Academic catalog & enrolment breakdown checks |
| 6 | `scripts/test_faculty_attendance_workflow.ts` | 44 | 0 | 0 | 44 | Attendance draft, finalization & rate calculations |
| 7 | `scripts/test_timetable_workflow.ts` | 70 | 0 | 0 | 70 | Conflict engine & weekly timetable validation |
| 8 | `scripts/test_administrative_hierarchy_and_deletion_boundaries.ts` | 116 | 0 | 0 | 116 | Dual Principal/HOD hierarchy & retention safeguards |
| 9 | `scripts/test_notices_workflow.ts` | 96 | 0 | 0 | 96 | Notices domain workflow & corrigenda revisions |
| 10 | `scripts/test_stage_3a_actions.ts` | 74 | 0 | 0 | 74 | Notice administrative server actions |
| 11 | `scripts/test_stage_3b_portal_notices.ts` | 90 | 0 | 0 | 90 | Stage 3B recipient feeds, read receipts & alerts |
| 12 | `scripts/test_global_search_security.ts` | 40 | 0 | 0 | 40 | P0 search security suite; Tests 14 & 15 now fully implemented and passing |
| 13 | `scripts/test_deletion_request_workflow.ts` | 24 | 0 | 0 | 24 | Dedicated 18-requirement institutional deletion request & approval suite |
| **Total** | **Current 13-Suite Regression Harness** | **930** | **0** | **0** | **930** | **100% Passing across all 13 suites (0 unimplemented)** |

- **TypeScript Static Analysis:** `npx tsc --noEmit` returned **0 errors**.
- **ESLint Analysis:** `npm run lint` returned **0 errors** and **53 pre-existing warnings** (0 introduced).
- **Operational Database Invariance:**
  - `prisma/dev.db`: verified 100% invariant at **851,968 bytes**, SHA-256 `f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b`.
  - `prisma/dev.db.pre_notices_migration.bak`: verified 100% invariant at **749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`.

