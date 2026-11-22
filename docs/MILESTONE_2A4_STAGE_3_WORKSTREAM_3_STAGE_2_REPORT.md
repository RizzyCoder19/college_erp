# CAMPUSOS — MILESTONE 2A.4 STAGE 3
# WORKSTREAM 3: INSTITUTIONAL NOTICES & BROADCASTS
## STAGE 2 & 2.1 REPORT: REPOSITORY, BUSINESS SERVICE & INSTITUTIONAL AUTHORIZATION VALIDATION

**Document Version:** 2.1.0  
**Date:** 19 November 2026  
**Project Workspace:** `G:\rpihm-campusos`  
**Git Branch:** `main` (ahead of origin/main by 1 commit)  
**Accepted Baseline Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Operational Database:** `prisma/dev.db` (Strictly read-only; 749,568 bytes; zero operational notice mutations)  
**Target Environments:** SQLite 3.45.0+ (Development) / PostgreSQL 15+ (Target Production)  

---

## 1. PRE-FLIGHT VERIFICATION & GIT WORKING-TREE AUDIT

### Operational Database Integrity
- **File:** `prisma/dev.db`
- **Size:** Exactly 749,568 bytes.
- **Reference Hash (Pre-Workstream):** `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48`.
- **Integrity Status:** `PRAGMA integrity_check` $\to$ `ok`; `PRAGMA foreign_key_check` $\to$ `[]`.
- **Zero Notice Mutations:** Exactly 0 rows across `InstitutionalNotice`, `NoticeSequence`, `NoticeReadReceipt`, and `NoticeAcknowledgement`. Tables exist only in isolated test databases.

### Actual Git Working-Tree State
The repository was explicitly audited using Git porcelain commands to rectify previous documentation discrepancies:
- **Current Branch:** `main`
- **Current HEAD:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`
- **Tree Cleanliness:** **NOT clean** (Working tree contains pre-existing uncommitted modifications and untracked files from prior workstreams and current implementation).
- **Staged Changes:** None (`git diff --cached --stat` is empty).
- **Unstaged Modified Files (18 files, +2,458 / -563 lines):**
  - `CAMPUSOS_PRODUCT_AUDIT.md`, `docs/campusos_real_erp_blueprint_and_roadmap.md`
  - `package.json`, `package-lock.json`
  - `prisma/schema.prisma`
  - `scripts/run_isolated_regression_suite.mjs`, `scripts/test_real_http.cjs`, `scripts/test_targeted_correction_pass.ts`
  - `src/components/modules/attendance/AttendanceView.tsx`, `src/components/modules/portal/FacultyPortalView.tsx`, `src/components/modules/settings/SettingsView.tsx`
  - `src/lib/actions/academics.ts`, `src/lib/actions/portalFaculty.ts`, `src/lib/actions/settings.ts`
  - `src/lib/auth/roles.ts`, `src/lib/dal/facultyRepository.ts`, `src/lib/dal/studentRepository.ts`, `src/lib/dal/timetableRepository.ts`
- **Untracked Deliverables (11 files/directories):**
  - `docs/MILESTONE_2A4_STAGE_3_WORKSTREAM_3_STAGE_2_REPORT.md`
  - `docs/conversation-indexes/2026-11-18-milestone-2a4-stage-3-workstream-3-stage-1-index.md`
  - `docs/conversation-indexes/2026-11-19-milestone-2a4-stage-3-workstream-3-stage-2-index.md`
  - `prisma/migrations/20261118224500_add_institutional_notices/`
  - `prisma/migrations_postgresql/`
  - `scripts/test_administrative_hierarchy_and_deletion_boundaries.ts`, `scripts/test_faculty_attendance_workflow.ts`, `scripts/test_fresh_migration.ts`, `scripts/test_notices_workflow.ts`, `scripts/test_timetable_workflow.ts`
  - `src/lib/dal/noticesRepository.ts`, `src/lib/services/`
- **Branch Divergence:** Branch `main` is ahead of `origin/main` by 1 commit (`5a50dab0259cdb6dc6c49b73faa61303164f5f33`).
- **Correction Note:** Previous Stage 2 report text claiming "Clean on main" has been formally corrected to reflect actual working-tree state.

---

## 2. DATA ACCESS LAYER ARCHITECTURE & IMPLEMENTATION DETAILS

The Data Access Layer is implemented in [`src/lib/dal/noticesRepository.ts`](file:///g:/rpihm-campusos/src/lib/dal/noticesRepository.ts):
- **DTO Definitions:** `CreateDraftDTO`, `UpdateDraftDTO`, `NoticeDTO`, `NoticeRecipientStatusDTO`, `RecipientDetailItemDTO`, `AcknowledgementReportDTO`.
- **Entity Record Typing:** Uses strongly-typed `NoticeRecord` extending Prisma's generated `InstitutionalNotice` with optional relation mappings, completely eliminating `any` casts.
- **Draft Operations:** `createDraft()`, `updateDraft()`, `deleteDraft()`, `getDraftById()`. Strict guard `CANNOT_DELETE_NON_DRAFT` prevents deleting published or archived notices.
- **Query Operations:** `getNoticeById()`, `getPublishedNoticeById()`, `listPublishedNotices()`, `listActiveNoticesForRecipient()`, `getNoticeRevisionHistory()`, `listArchivedNotices()`, `listExpiredNotices()`.
- **Atomic Sequencing:** `allocateNoticeSequence()` atomically increments or creates sequence counters by academic year inside a transaction.
- **Idempotent Receipts & Acknowledgements:**
  - `createReadReceiptIdempotent()`: Catches unique collisions (`P2002`) and preserves initial `readAt` timestamp.
  - `createAcknowledgementIdempotent()`: Catches unique collisions (`P2002`) and preserves initial `acknowledgedAt` timestamp.
- **Cohort Analytics:** `getEligibleAcknowledgementReport()` calculates eligible recipients, verified readers, confirmed acknowledgements, and pending counts.

---

## 3. BUSINESS SERVICE LAYER ARCHITECTURE & INSTITUTIONAL POLICIES

Implemented in [`src/lib/services/noticesService.ts`](file:///g:/rpihm-campusos/src/lib/services/noticesService.ts):

### A. Author Attribution Policy
- **Linked Staff Account:** Resolves genuine Staff name and designation (e.g., Khushali Sharma $\to$ `"Head of the Department"`, Prof. Jeicy Sahaya $\to$ `"Assistant Professor"`).
- **Unlinked Administrative Account:** Resolves UserAccount full name and leaves title strictly `null`. No synthetic system roles (`"System Administrator"`, `"Academic Admin"`) are generated.

### B. Confirmed Institutional Responsibility — Khushali Sharma (HOD)
Khushali Sharma's HOD authority is explicitly represented and enforced:
1. **Administrative & Student Affairs:** Her assigned institutional department (`ADM`).
2. **Technology Department:** The Technology & Computing department (`TC`).
3. **All B.Sc. Programmes under HOD Oversight:** Complete oversight across all B.Sc. programmes in Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`).
4. **Boundary Restrictions:** Strictly excluded from accessing acknowledgement reports for unrelated departments (Hospitality & Culinary Arts `CUL`) and unrelated hospitality programmes (`BSC-HS`, `BA-CUL`, `DIP-FP`, `DIP-BC`).
5. **Dynamic Resolution:** Department IDs and programme relationships are evaluated via Prisma queries on department codes (`TC`, `ADM`) and degree attributes, avoiding hardcoded string IDs.

### C. Campus-Wide Recipient Contract & Administrative Exclusion
- **Feed Visibility:** All authenticated roles (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`) can view campus-wide circulars.
- **Acknowledgement Eligibility:** Restricted strictly to recipient cohort members (`STUDENT_VIEWER`, `FACULTY_MEMBER`).
- **Administrative Accounts:** Classified as governance issuers and overseers, NOT recipient subjects. Invocations of `acknowledgeNotice()` by administrators are rejected with `ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT`.
- **Reporting Denominator:** Includes all active students and faculty in the target cohort. Excludes administrative accounts.
- **Mathematical Invariant:** `pendingCount = eligibleRecipientCount - acknowledgedCount` is strictly maintained.

---

## 4. REGRESSION TEST BASELINE & HISTORICAL AUDIT

Historical test baselines are preserved and clearly differentiated from Stage 2.1 verified results:

| Milestone / Phase | Date | Isolated Assertions | HTTP Wire Assertions | Combined Baseline | Operational DB Integrity |
| :--- | :---: | :---:| :---:| :---:| :---: |
| **Stage 1 Historical Baseline** | 18 Nov 2026 | 664 / 664 (100%) | 60 / 60 (100%) | **724 assertions** | Invariant (dev.db protected) |
| **Stage 2 Reported Baseline** | 19 Nov 2026 | 685 / 685 (100%) | 60 / 60 (100%) | **745 assertions** | Invariant (dev.db protected) |
| **Stage 2.1 Current Baseline** | 19 Nov 2026 | **699 / 699 (100%)** | **60 / 60 (100%)** | **759 assertions** | Invariant (dev.db protected) |

### Unified Isolated Regression Breakdown (All 9 Suites)
1. `test_portal_quality_and_authorization`: **43 / 43** (100%)
2. `test_m2a4_s3_workstream_1`: **80 / 80** (100%)
3. `test_m2a4_s3_workstream_2`: **82 / 82** (100%)
4. `test_student_portal_boundaries`: **43 / 43** (100%)
5. `test_targeted_correction_pass`: **125 / 125** (100%)
6. `test_faculty_attendance_workflow`: **44 / 44** (100%)
7. `test_timetable_workflow`: **70 / 70** (100%)
8. `test_administrative_hierarchy_and_deletion_boundaries`: **116 / 116** (100%)
9. `test_notices_workflow` (Extended Stage 2.1): **96 / 96** (100%)
- **Total Isolated Assertions:** **699 / 699 passing (100%)**
- **Production Wire HTTP Tests:** **60 / 60 passing (100%)** on port 3008.
- **Total Verified Baseline:** **759 assertions**.

---

## 5. STATIC ANALYSIS & COMPILER HEALTH

- **TypeScript Typecheck:** `npx tsc --noEmit` $\to$ **0 errors**.
- **ESLint Code Quality:** `npm run lint` $\to$ **0 errors** (55 pre-existing warnings in legacy components).

---

## 6. PRODUCTION READINESS & REMAINING LIMITATIONS

- **PostgreSQL Empirical Validation:** The PostgreSQL migration script (`prisma/migrations_postgresql/20261118224500_add_institutional_notices.sql`) is syntactically prepared with `BOOLEAN` types and expression-index clauses (`WHERE "isLatest" = true`). However, empirical execution against a live PostgreSQL 15+ container remains an outstanding production-readiness milestone. Passing SQLite tests do NOT constitute production deployment readiness.
- **Strict Stop Condition:** Stage 2.1 is complete. No Admin UI, student/faculty feeds, server actions, notification bell integration, or Git commits were made. Awaiting explicit owner authorization.
