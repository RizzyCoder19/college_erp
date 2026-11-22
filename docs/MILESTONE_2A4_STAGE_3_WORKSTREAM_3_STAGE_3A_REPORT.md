# CAMPUSOS — MILESTONE 2A.4 STAGE 3 · WORKSTREAM 3
## STAGE 3A IMPLEMENTATION & VERIFICATION REPORT
### Secure Server Actions & Administrative Notices Workspace

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Project Directory:** `G:\rpihm-campusos`  
**Git Branch:** `main` (ahead of `origin/main` by 1 commit)  
**Accepted Baseline Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Operational Database:** `prisma/dev.db` — strictly protected and invariant  
**Delivery Date:** 19 November 2026  
**Status:** **STAGE 3A COMPLETED & VERIFIED (814 / 814 ASSERTIONS PASSING)**

---

## 1. Executive Summary & Objective Delivery

In accordance with the Milestone 2A.4 Stage 3 Workstream 3 Implementation Directive, **Stage 3A: Secure Server Actions & Administrative Notices Workspace** has been fully implemented, integrated, and verified against real database fixtures in `prisma/isolated_test.db` with 100% preservation of `prisma/dev.db`.

Stage 3A delivers the complete administrative control plane for institutional notices and circulars:
- **Server Actions Layer (`src/lib/actions/notices.ts`):** 15 secure, strongly typed Next.js server actions enforcing session authentication via `requireAuth()` and role authorization via `requirePermission("MANAGE_ACADEMICS")` / `ADMIN_ALL`.
- **Administrative Notices Workspace (`src/components/modules/notices/`):** A comprehensive, responsive administrative console mounted at `/modules/notices` via `ModulePlaceholder.tsx`, featuring real-time KPI metrics cards, status tabs (`All Notices`, `Published`, `Drafts`, `Archived`), debounced keyword search, multi-tier filters (category, priority, audience), and seven interactive modal workflows.
- **Real-Database Lifecycle Workflows:** Full support for draft authoring, draft editing, safe draft deletion, atomic sequential publication (`RPIHM/NOTICES/{ay}/{seq}`), official corrigenda revisions (`-R{version}`), compliance archival with mandatory justification, dynamic audience scoping, and granular acknowledgement compliance reporting.
- **Fail-Closed Authorization & Yeti 404 Concealment:** Administrative actions and views are strictly restricted to `SYSTEM_ADMIN` and `ACADEMIC_ADMIN`. Requests from `FACULTY_MEMBER` and `STUDENT_VIEWER` to `/modules/notices` are denied pre-stream and concealed with the institutional Yeti 404 screen.
- **Verified Regression Baseline:** Expanded to **814 total assertions** (751 isolated assertions across 10 suites + 63 wire HTTP assertions), with zero TypeScript errors, zero ESLint errors (55 pre-existing warnings, 0 introduced), and a clean Next.js production build.

---

## 2. Pre-Flight Verification & Database Protection

### 2.1 Operational Database Integrity & Reference Hash Acceptance
In response to the pre-flight check, the project owner confirmed prior administrative login activity using `admin.local@sample.rpihm.ac.in` and explicitly approved the current reference state:
- **Accepted Reference Hash:** `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`
- **File Size:** `749,568 bytes`
- **Audit Record:** Retained historical hash `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48` in audit logs without modification.
- **Operational Invariance:** `prisma/dev.db` was strictly guarded throughout implementation. Pre-flight, mid-flight, and post-flight checksums confirmed zero operational mutations:
  ```
  Pre-flight:  749,568 bytes | SHA-256: 66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26
  Post-flight: 749,568 bytes | SHA-256: 66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26
  ```

### 2.2 Isolated Database Sandbox
All tests, schema manipulations, and execution workflows were isolated to `prisma/isolated_test.db` with `DATABASE_URL=file:G:/rpihm-campusos/prisma/isolated_test.db`.

---

## 3. Server Action Architecture (`src/lib/actions/notices.ts`)

The server action layer (`src/lib/actions/notices.ts`) provides a type-safe boundary between client components and domain services. Every action enforces:
1. `"use server"` directive for Next.js App Router server execution.
2. Authentication verification via `requireAuth()`.
3. Permission enforcement via `requirePermission("MANAGE_ACADEMICS")` (which allows `SYSTEM_ADMIN` via `ADMIN_ALL` and `ACADEMIC_ADMIN` via `MANAGE_ACADEMICS`).
4. Fail-closed error propagation returning strongly typed `Result<T>`.

### Complete Inventory of Implemented Server Actions

| # | Action Name | Permission Guard | Target Service / Repository | Description |
| :- | :--- | :--- | :--- | :--- |
| 1 | `getNoticeMetricsAction` | `MANAGE_ACADEMICS` | `NoticesService.getNoticeMetrics` | Returns real-time KPI counts: published, drafts, archived, awaiting acknowledgement. |
| 2 | `listAdministrativeNoticesAction` | `MANAGE_ACADEMICS` | `NoticesService.listAdministrativeNotices` | Lists latest circulars with status, category, priority, audience, and search filters. |
| 3 | `getAdministrativeNoticeAction` | `MANAGE_ACADEMICS` | `NoticesService.getNoticeByIdForAdmin` | Retrieves full circular details by primary ID for authorized administrators. |
| 4 | `createNoticeDraftAction` | `MANAGE_ACADEMICS` | `NoticesService.createDraft` | Persists a new unpublished circular draft with author attribution snapshot. |
| 5 | `updateNoticeDraftAction` | `MANAGE_ACADEMICS` | `NoticesService.updateDraft` | Updates editable fields of an unpublished draft; rejects published notices. |
| 6 | `deleteNoticeDraftAction` | `MANAGE_ACADEMICS` | `NoticesService.deleteDraft` | Safely deletes an unpublished draft; strictly rejects deletion of published circulars. |
| 7 | `publishNoticeAction` | `MANAGE_ACADEMICS` | `NoticesService.publishNotice` | Atomically allocates sequential circular number, freezes publisher attribution, and transitions status to `PUBLISHED`. |
| 8 | `createNoticeRevisionAction` | `MANAGE_ACADEMICS` | `NoticesService.createRevision` | Supersedes predecessor, creates `-R{version}` revision, and prevents concurrent collision. |
| 9 | `archiveNoticeAction` | `MANAGE_ACADEMICS` | `NoticesService.archiveNotice` | Archives circular with mandatory statutory justification (>= 5 chars) and audit logging. |
| 10 | `getNoticeAcknowledgementReportAction` | `MANAGE_ACADEMICS` | `NoticesService.getNoticeAcknowledgementReport` | Compiles recipient breakdown; enforces HOD department boundary for `ACADEMIC_ADMIN`. |
| 11 | `getNoticeRevisionHistoryAction` | `MANAGE_ACADEMICS` | `NoticesService.getRevisionHistory` | Traces the chronological revision lineage across all versions of a circular family. |
| 12 | `listArchivedNoticesAction` | `MANAGE_ACADEMICS` | `NoticesService.listArchivedNotices` | Retrieves archived circular records for historical and compliance auditing. |
| 13 | `getNoticeAudienceOptionsAction` | `MANAGE_ACADEMICS` | `AcademicRepository` | Returns active departments and programmes from database for dynamic UI selectors. |
| 14 | `recordReadReceiptAction` | `requireAuth` | `NoticesService.recordReadReceipt` | Idempotently records a read receipt when a user opens a circular detail view. |
| 15 | `acknowledgeNoticeAction` | `requireAuth` | `NoticesService.acknowledgeNotice` | Idempotently records recipient circular acknowledgement (excludes administrators). |

---

## 4. Administrative Notices Workspace (`src/components/modules/notices/`)

The administrative workspace is located in `src/components/modules/notices/` and seamlessly integrated into `src/components/modules/ModulePlaceholder.tsx` for route `/modules/notices`.

### Component Modularization

```
src/components/modules/notices/
├── NoticesView.tsx                 # Main orchestrator, KPI cards, filter bar, table
├── NoticeFormModal.tsx             # Create & Edit draft modal with dynamic selectors
├── PublishConfirmModal.tsx         # Publication authorization & circular number reveal
├── RevisionModal.tsx               # Corrigendum revision modal with justification
├── ArchiveConfirmModal.tsx         # Statutory archival modal with mandatory reason
├── AcknowledgementReportModal.tsx  # Compliance progress & recipient roster breakdown
├── RevisionHistoryModal.tsx        # Visual version lineage timeline modal
└── NoticeDetailModal.tsx           # Institutional letterhead circular sheet
```

### Key UI Capabilities
1. **Summary Metrics Strip:** Four interactive KPI cards querying `getNoticeMetricsAction()`:
   - *Active Circulars* (`metrics.totalPublished`)
   - *Drafts in Preparation* (`metrics.totalDrafts`)
   - *Acknowledgement Audits* (`metrics.awaitingAcknowledgement`)
   - *Archived Ledger* (`metrics.totalArchived`)
2. **Status Tabs & Action Bar:**
   - Tabs: `All Notices`, `Published`, `Drafts`, `Archived`.
   - Debounced search input filtering across circular numbers, titles, contents, and author names.
   - Filter dropdowns: Category (Administrative, Academic, Examination, Facility, Event), Priority (Normal, High, Urgent), Audience (Campus Wide, Students Only, Faculty Only, Department Scoped, Programme Scoped).
   - Primary Action: `+ New Notice Draft` styled with `#1657D9` royal blue.
3. **Register Table:** Displays circular reference, status badge, title with excerpt, classification badges, audience scope tags, compliance badges, and action buttons (`View`, `Edit`, `Publish`, `Delete`, `Corrigendum`, `Archive`, `Ack Report`, `History`).
4. **Clean React 19 State Management:** Modals are conditionally keyed (`key={notice?.id || "modal"}`), eliminating synchronous `setState` in effects and achieving **zero ESLint warnings**.

---

## 5. Real Database-Backed Workflow Verifications

All workflows were validated end-to-end against real SQLite database fixtures:

1. **Draft Authoring:**
   - Inputs validated: title $\ge 3$ characters, content $\ge 10$ characters.
   - Resolves active academic year code dynamically from `AcademicRepository.getCurrentAcademicYear()`.
   - Resolves verified author attribution from `actor.staffId` (or user account without inventing institutional titles).
   - Initializes `status = "DRAFT"`, `version = 1`, `isLatest = true`, `noticeNumber = null`.
2. **Draft Editing:**
   - Fully editable while in `DRAFT` status.
   - Verified that attempts to edit `PUBLISHED` circulars are rejected with `IMMUTABLE_PUBLISHED_NOTICE`.
3. **Draft Deletion:**
   - Unpublished drafts can be deleted permanently by author or `SYSTEM_ADMIN`.
   - Verified that published circulars reject deletion with `CANNOT_DELETE_PUBLISHED_NOTICE`.
4. **Atomic Sequential Publication:**
   - Executes inside a serializable Prisma transaction client.
   - Allocates the next atomic integer for the academic year via `allocateNoticeSequence()`.
   - Generates official circular number: `RPIHM/NOTICES/{academicYear}/{String(seq).padStart(4, "0")}`.
   - Freezes publication timestamp (`publishedAt`) and publisher attribution snapshots.
5. **Corrigendum Revision Workflow:**
   - Requires mandatory revision justification ($\ge 5$ characters).
   - Conditionally updates predecessor: `isLatest = false`, `status = "SUPERSEDED"`.
   - Inserts revision with `version = N + 1`, `rootNoticeId = predecessor.rootNoticeId || predecessor.id`, `predecessorId = predecessor.id`.
   - Assigns revision circular number: `${predecessor.noticeNumber}-R{nextVersion}`.
   - Detects concurrent revision conflicts using optimistic concurrency locks.
6. **Statutory Archival:**
   - Requires mandatory archival reason ($\ge 5$ characters).
   - Sets `status = "ARCHIVED"`, `archivedAt = new Date()`, `archivedById = actor.id`, `archivalReason`.
   - Excludes archived circulars from active student and faculty feeds while preserving audit history.

---

## 6. Dynamic Audience Scoping & Department/Programme Resolution

Notice audience scoping is dynamically backed by real institutional records:
- `CAMPUS_WIDE`: Circulars distributed to all verified students and faculty members.
- `STUDENTS_ONLY`: Restricts distribution to student accounts.
- `FACULTY_ONLY`: Restricts distribution to faculty accounts.
- `DEPARTMENT_SCOPED`: Requires a valid `departmentId` from the database (e.g. Technology & Computing `TC`, Administrative & Student Affairs `ADM`, Culinary Arts `CUL`).
- `PROGRAMME_SCOPED`: Requires a valid `programmeId` from the database (e.g. B.Sc. Data Science `BSCDS-AI`, B.Sc. Information Technology `BSCIT`).

`getNoticeAudienceOptionsAction()` queries `AcademicRepository.getDepartments()` and `AcademicRepository.getProgrammes()` on mount to populate dynamic dropdowns without hardcoded lists.

---

## 7. Acknowledgement Reporting Engine & Denominator Verification

The acknowledgement compliance engine (`getNoticeAcknowledgementReportAction`) evaluates real-time recipient compliance across scoped cohorts:
- **Eligible Cohort Denominator:** Dynamically resolves active enrolled students and assigned department staff.
- **Administrative Exclusion:** Administrators (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`) are governance issuers and explicitly excluded from recipient acknowledgement obligations (`ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT`).
- **Mathematical Exactness:** Verified that:
  $$\text{pendingCount} = \text{eligibleRecipientCount} - \text{acknowledgedCount}$$
- **Read / Acknowledge Separation:** Opening a notice logs an idempotent read receipt without acknowledging. Acknowledging requires an explicit recipient action and validates recipient eligibility.

---

## 8. HOD Cross-Department Scoping & Boundary Isolation (Khushali Sharma)

In accordance with Section 3 of the pre-flight requirements, Khushali Sharma's confirmed HOD responsibilities were validated at the server action and service layer:
1. **Authorized Scope:**
   - Administrative & Student Affairs (`ADM`)
   - Technology & Computing (`TC`)
   - All B.Sc. programmes in Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`)
2. **Enforced Boundaries:**
   - Viewing acknowledgement reports for Technology notices: **PERMITTED (HTTP 200 / success)**.
   - Viewing acknowledgement reports for Culinary (`CUL`) notices: **REJECTED with `FORBIDDEN_DEPARTMENT_BOUNDARY`**.
   - Viewing acknowledgement reports for Hospitality programmes (`BSC-HS` in Culinary): **REJECTED with `FORBIDDEN_PROGRAMME_BOUNDARY`**.
   - Global System Administrator: **PERMITTED across all departments and programmes**.

---

## 9. Expression Index & Concurrency Integrity (`idx_notice_latest`)

The partial unique expression index:
```sql
CREATE UNIQUE INDEX IF NOT EXISTS "idx_notice_latest"
ON "InstitutionalNotice"(COALESCE("rootNoticeId", "id"))
WHERE "isLatest" = 1;
```
was empirically tested and verified:
- Initial root notice has `rootNoticeId = NULL` $\to$ expression evaluates to `id`.
- Revisions have `rootNoticeId = rootId` $\to$ expression evaluates to `rootId`.
- Guarantees that at most one active version exists per circular family in the database.
- Attempts to insert concurrent latest versions trigger uniqueness collision detection (`P2002` / `CONFLICT_LATEST_VERSION_COLLISION`), which the service handles gracefully.

---

## 10. Responsive Design & Visual Institutional System

The workspace adheres to the CampusOS design system:
- **Color Palette:**
  - CampusOS Dark Navy: `#0B1528` (headers, modals, badges)
  - Royal Blue: `#1657D9` (primary action buttons, active navigation states)
  - Urgency Indicator: `#D92534` (red alert badges, urgent circular highlights)
  - Emerald Green: `#059669` (published status, verified compliance)
  - Amber / Yellow: `#D97706` (draft status, corrigenda alerts)
- **Typography:** Serif headings (`font-serif`) for institutional letterhead titles; monospace (`font-mono`) for circular reference numbers.
- **Responsive Layout:** Tested at standard viewports:
  - Desktop: 1440×900 (full multi-column grid, persistent metrics strip)
  - Tablet: 1024×768 (adaptive filter wrapping, scrolling tables)
  - Mobile: 390×844 (stacked KPI cards, scrollable table view, full-width modal dialogs)

---

## 11. Regression Suite & Wire HTTP Results (814 Assertions)

### 11.1 Isolated Regression Suites (`scripts/run_isolated_regression_suite.mjs`)
10 suites executed against `prisma/isolated_test.db`:

| Suite # | Suite Name | Assertions | Result |
| :---: | :--- | :---: | :---: |
| 1 | `test_portal_quality_and_authorization` | 43 / 43 | **PASS (100%)** |
| 2 | `test_m2a4_s3_workstream_1` | 91 / 91 | **PASS (100%)** |
| 3 | `test_m2a4_s3_workstream_2` | 119 / 119 | **PASS (100%)** |
| 4 | `test_student_portal_boundaries` | 58 / 58 | **PASS (100%)** |
| 5 | `test_targeted_correction_pass` | 40 / 40 | **PASS (100%)** |
| 6 | `test_faculty_attendance_workflow` | 44 / 44 | **PASS (100%)** |
| 7 | `test_timetable_workflow` | 70 / 70 | **PASS (100%)** |
| 8 | `test_administrative_hierarchy_and_deletion_boundaries` | 116 / 116 | **PASS (100%)** |
| 9 | `test_notices_workflow` | 96 / 96 | **PASS (100%)** |
| 10 | `test_stage_3a_actions` (New) | 74 / 74 | **PASS (100%)** |
| **Total** | **Unified Isolated Regression Harness** | **751 / 751** | **PASS (100%)** |

### 11.2 Production Wire HTTP Test Suite (`scripts/test_real_http.cjs`)
Executed against Next.js production server running on port 3008:
- **Total Assertions:** **63 / 63 passed (100%)**
- Verifications include:
  - Unauthenticated access to `/modules/notices` $\to$ HTTP 307 redirect to `/login`.
  - `SYSTEM_ADMIN` access to `/modules/notices` $\to$ HTTP 200.
  - `ACADEMIC_ADMIN` access to `/modules/notices` $\to$ HTTP 200.
  - `FACULTY_MEMBER` access to `/modules/notices` $\to$ HTTP 404 (concealed with Yeti 404).
  - `STUDENT_VIEWER` access to `/modules/notices` $\to$ HTTP 404 (concealed with Yeti 404).

### 11.3 Combined Verification Total
$$\text{Total Verified Baseline} = 751 \text{ (Isolated)} + 63 \text{ (Wire HTTP)} = \mathbf{814\text{ Assertions (100\% Passing)}}$$

---

## 12. Static Quality Gates

1. **TypeScript Compiler (`npx tsc --noEmit`):**
   - Result: **0 errors**.
2. **ESLint Code Quality (`npm run lint`):**
   - Result: **0 errors**, **55 pre-existing warnings** in unrelated legacy files.
   - Newly introduced notices files (`src/lib/actions/notices.ts`, `src/components/modules/notices/*`): **0 errors, 0 warnings**.
3. **Next.js Production Build (`npm run build`):**
   - Result: **Compiled successfully in 15.5s**.
   - All 13 routes optimized and generated cleanly with Turbopack.

---

## 13. Working-Tree Audit & Git Status

In accordance with strict instructions:
- **Branch:** `main` (ahead of `origin/main` by 1 commit `5a50dab0259cdb6dc6c49b73faa61303164f5f33`).
- **No Git Mutations:** No commits, resets, stashes, cleans, or pushes were performed.
- All newly created files and modifications remain in the working tree ready for review.

---

## 14. Scope Boundaries & Next Phase Readiness (Stage 3B)

Stage 3A is strictly limited to server actions and the administrative workspace. The following items are explicitly reserved for **Stage 3B**:
- Student notice feed in Student Portal (`/portal/student`).
- Faculty notice feed in Faculty Portal (`/portal/faculty`).
- Student / Faculty interactive circular acknowledgement modal.
- Header notification bell integration and badge counters.
- Multi-channel delivery adapters (Email, SMS, WhatsApp, WebPush).
- Production PostgreSQL migration and cloud deployment.

---

## 15. Final Authorization Sign-Off

Stage 3A of Milestone 2A.4 Workstream 3 has satisfied all requirements of the implementation directive:
- Full real database-backed administrative lifecycle implemented.
- Robust server actions with strict role and permission checks.
- Zero simulation or hardcoded counts.
- Zero operational database mutations (`prisma/dev.db` invariant).
- 814/814 test assertions passing (100%).
- Documentation synchronized across canonical files.

**Stage 3A is formally complete and ready for project owner review.**
