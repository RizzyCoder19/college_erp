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
| **GOVERNANCE** | *Pending* | `cf1d4b1` | 22 Nov 2026 | **docs(governance): commit ledger and project evidence reconciliation**<br>Canonical commit ledger, product audit synchronization, database baseline forensic review, readiness assessment | 6 files (`docs/PROJECT_COMMIT_LEDGER.md`<br>`CAMPUSOS_PRODUCT_AUDIT.md`<br>`docs/campusos_real_erp_blueprint_and_roadmap.md`<br>`docs/DATABASE_BASELINE_CHANGE_FORENSIC_REVIEW.md`<br>`docs/NEXT_STAGE_READINESS_ASSESSMENT.md`<br>`src/lib/services/noticesService.ts`) | Schema integrity + tests verified | `f1a93d6d...` | Local (Preserved) |

---

## 3. Database Fingerprint Evolution Trail

| Timestamp (IST) | Target | Size (bytes) | SHA-256 Hash | Event / Attribution |
| :--- | :--- | :---: | :--- | :--- |
| **Permanent** | `prisma/dev.db.pre_notices_migration.bak` | 749,568 | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` | **Immutable Reference Baseline** |
| **18 Nov 2026, 22:45** | `prisma/dev.db` | 847,872 | `4476f925732365ecfa8cd50a55b1e71d6bdd8fc7b71aa0de7d5806c5a0a77f2a` | Post-migration baseline after adding institutional notices schema |
| **21 Nov 2026, 22:12** | `prisma/dev.db` | 847,872 | `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679` | Owner browser sessions and notice read acknowledgements (Formally accepted baseline) |
| **22 Nov 2026, 10:21** | `prisma/dev.db` | 847,872 | `5e7e8308d678b0430a4fbb40f8ffbc5848298195456b90da8e166f955b8256b1` | Owner UX testing: created TimetableEntry `3f3ee3c5...` & finalized AttendanceSession `3f7a4ea7...` |
| **22 Nov 2026, 10:48** | `prisma/dev.db` | 851,968 | `f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b` | Owner UX testing: created TimetableEntry `8c7050e7...` & finalized AttendanceSession `f4e3d72d...` (Allocated 1 SQLite page) |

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
