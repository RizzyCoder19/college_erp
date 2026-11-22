# WORKSTREAM 4, STAGE 4C: FORMAL OWNER ACCEPTANCE RECORD

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Branch:** `main`  
**Accepted Baseline HEAD Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Acceptance Date:** 21 November 2026  
**Stage:** Workstream 4 — Stage 4C (Student & Faculty Portal Viewports)  
**Governance Authority:** Institutional Owner Delegation  
**Final Formal Decision:** **ACCEPTED WITH DOCUMENTED LIMITATIONS**  
**Acceptance Basis:** [`docs/STAGE_4C_OWNER_ACCEPTANCE_EVIDENCE_REVIEW.md`](file:///g:/rpihm-campusos/docs/STAGE_4C_OWNER_ACCEPTANCE_EVIDENCE_REVIEW.md)  

---

## 1. Executive Acceptance Summary

The institutional owner has formally accepted Workstream 4, Stage 4C (*Student & Faculty Portal Viewports*) into the project baseline, subject to the transparent disclosure of verified operational limitations.

This acceptance confirms that all authorized capabilities for exposing institutional timetable scheduling in the student and faculty portals have been implemented cleanly, strictly adhering to server-side tenancy scoping, campus timezone constraints, and the Stage 4D boundary invariant.

---

## 2. Accepted System Capabilities

The following verified capabilities are formally accepted into the CampusOS baseline:

1. **Student Today's Schedule Widget ([`StudentTodayScheduleWidget.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/StudentTodayScheduleWidget.tsx)):**
   - Renders a responsive, high-contrast timeline of the authenticated student's scheduled sessions for the current campus day.
   - Grounded room display (displaying explicit instructional room codes without invented registries).
   - Chronological sorting by start time with half-open continuous status intervals (`Upcoming`, `In Progress`, `Completed`, `Scheduled`).
   - Clean empty state and non-instructional presentation for Sundays.
   - Cancelled timetable slots are strictly filtered out on both the server and client.
2. **Faculty Weekly Timetable Matrix ([`FacultyWeeklyTimetableMatrix.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx)):**
   - High-density weekly timetable viewport displaying instructor-specific commitments across 6 instruction days (Monday through Saturday).
   - Dual-mode view switcher (Interactive Grid vs Structured Card List).
   - Continuous coordinate placement with side-by-side distribution for concurrent multi-division or lab sessions.
   - Support for cross-programme teaching assignments.
3. **Server-Side Authorization & Tenancy Scoping:**
   - Student queries ([`portalStudent.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalStudent.ts)) strictly resolve the caller's active academic enrolment; students cannot access another cohort's timetable.
   - Faculty queries ([`portalFaculty.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalFaculty.ts)) resolve through the authenticated staff profile; instructors cannot view or modify unauthorized commitments.
4. **Timezone & Temporal Accuracy:**
   - Time calculations evaluate in `Asia/Kolkata` using `Intl.DateTimeFormat` with `hourCycle: "h23"`. Midnight evaluates strictly to `00:00`.
   - Date and clock minutes are parsed in a single atomic instant evaluation.
   - Handled cross-UTC boundaries safely (e.g., Sunday 20:30 UTC $\to$ Monday 02:00 IST).
   - Non-Date inputs fail loudly with `RangeError: Invalid time value`.
5. **Freshness & Lifecycle Management:**
   - Midnight transitions dynamically update both the day-of-week and clock minutes in lockstep.
   - Unmount cleanup in `useEffect` guarantees zero interval timer memory leaks.
6. **Preservation of Pre-Existing Attendance Roll-Call Action:**
   - The faculty portal's card-list view retains its pre-existing roll-call initiation action ([`FacultyPortalView.tsx#L1178`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx#L1178)) wired to the multi-step attendance modal.
7. **Stage 4D Boundary Discipline:**
   - Both the administrative matrix grid ([`TimetableMatrixGrid.tsx`](file:///g:/rpihm-campusos/src/components/modules/attendance/TimetableMatrixGrid.tsx)) and the faculty portal matrix grid ([`FacultyWeeklyTimetableMatrix.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx)) contain strictly **zero** attendance triggers or buttons, fully honoring the deferral of matrix-to-attendance launching to Stage 4D.

---

## 3. Formally Documented Operational Limitations

Acceptance is granted subject to the following transparently documented operational boundaries:

| Limitation Category | Ground-Truth State | Impact on Production Operations |
| :--- | :--- | :--- |
| **Test Verification Nature** | All 149 assertions across Workstream 4 (40 in `portal_viewports.test.ts`, 59 in `timetable_workspace.test.ts`, 50 in `workload_service.test.ts`) are **headless unit/algorithmic tests and static AST inspections** executed in Node.js. | No browser DOM mounting, React interaction testing, or Cypress/Playwright E2E suites have been executed. |
| **Production Build Status** | Next.js production build (`npm run build`) is **NOT VERIFIED**. | The active development server daemon (Task 4102) maintains persistent file-system locks on `.next/` on the Windows host, preventing full ahead-of-time compilation during development. |
| **Operational Data Population** | Operational database `prisma/dev.db` contains **0 rows in table `TimetableEntry`**. | Populated UI rendering has been validated against comprehensive test fixtures, but production UI viewing with live institutional timetable schedules remains unperformed. |
| **Widget Refresh Latency** | Interval timer runs every 30 seconds. | Live-status badges (`Upcoming` $\to$ `In Progress` $\to$ `Completed`) may lag physical clock time by up to **30 seconds**. |
| **Static Code Quality** | TypeScript: 0 errors (`npx tsc --noEmit`). ESLint: 0 errors and 0 warnings on reported affected files. | Pure code hygiene is maintained across the working tree. |

---

## 4. Operational Database Baseline Accounting

In accordance with institutional governance directives and [`docs/DATABASE_BASELINE_CHANGE_FORENSIC_REVIEW.md`](file:///g:/rpihm-campusos/docs/DATABASE_BASELINE_CHANGE_FORENSIC_REVIEW.md):

- **New Accepted Operational Baseline:**
  - File: `prisma/dev.db`
  - Byte Size: `847,872 bytes`
  - SHA-256: `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679`
- **Historical Post-Migration Fingerprint:**
  - SHA-256: `4476f925732365ecfa8cd50a55b1e71d6bdd8fc7b71aa0de7d5806c5a0a77f2a` (Pre-user-session state).
- **Historical Pre-Migration Backup:**
  - File: `prisma/dev.db.pre_notices_migration.bak`
  - Byte Size: `749,568 bytes`
  - SHA-256: `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (Preserved bit-exact).
- **Accounting Explanation:**
  The baseline evolution was verified by read-only forensic inspection to be caused exclusively by legitimate user browser authentication sessions and notice read/acknowledgement receipts on `localhost:3000`. All 26 domain master tables remain 100% bit-exact and untouched.

---

## 5. Workstream 4 Progress Ledger

| Stage | Subsystem | Status | Acceptance Document |
| :---: | :--- | :---: | :--- |
| **4A** | Faculty Workload Engine & Tenancy Actions | **Complete** | `docs/STAGE_4A_FINAL_IMPLEMENTATION_CLOSEOUT.md` |
| **4B** | Administrative Timetable Matrix Grid & Workload Panel | **Complete** | `docs/STAGE_4B_SCOPE_FINALIZATION.md` |
| **4C** | Student & Faculty Portal Viewports | **Accepted with Documented Limitations** | `docs/STAGE_4C_FORMAL_OWNER_ACCEPTANCE.md` |
| **4D** | 1-Click Attendance Sheet Launching & Bridging | **Not Authorized / Not Started** | Awaiting owner review of `docs/STAGE_4D_PRE_IMPLEMENTATION_REVIEW.md` |

---
*Signed and recorded into canonical CampusOS project governance on 21 November 2026.*
