# WORKSTREAM 4, STAGE 4D: PRE-IMPLEMENTATION ARCHITECTURAL REVIEW & IMPLEMENTATION PROPOSAL

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Branch:** `main`  
**Accepted Baseline HEAD Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Accepted Operational DB SHA-256:** `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679`  
**Date:** 21 November 2026  
**Document Classification:** Stage 4D Engineering Pre-Authorization Gate  
**Implementation Status:** **PROPOSAL ONLY — STRICTLY UNSTARTED**  

---

## 1. Executive Summary

Stage 4D completes the integration loop between institutional timetable scheduling and statutory roll-call attendance recording.

Currently, the CampusOS faculty portal allows instructors to view their weekly timetable schedule in either an interactive matrix grid ([`FacultyWeeklyTimetableMatrix.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx)) or a structured card list. While the card list contains a working roll-call trigger ([`FacultyPortalView.tsx#L1178`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx#L1178)), the high-density matrix grid currently has **zero** attendance launch capability (deferred by owner decision during Stage 4B).

This review investigates the ground-truth architecture, evaluates reusability, proves that **zero database schema changes or migrations are needed**, details the exact frontend and backend integration paths, and outlines an efficient implementation plan prioritizing user experience and institutional compliance.

---

## 2. Verified Existing Architecture & Source References

An empirical inspection of the codebase confirms that the core backend mechanics for timetable-linked attendance are already implemented:

| Capability / Flow | Primary Implementation File | Ground-Truth Architectural State |
| :--- | :--- | :--- |
| **Faculty Timetable Actions** | [`src/lib/actions/portalFaculty.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalFaculty.ts#L430) | `getFacultySelfTimetable` queries `TimetableRepository.getTimetable({ staffId })` and returns active slots with full subject, division, and semester metadata. |
| **Faculty Attendance Recording Action** | [`src/lib/actions/portalFaculty.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalFaculty.ts#L727-L930) | `recordFacultyAttendanceSessionAction` validates teaching assignment ownership, enforces active enrolment cohort mapping, verifies slot existence and cancellation status, and validates `timetableEntryId`. |
| **Attendance DAL & Duplicate Prevention** | [`src/lib/dal/attendanceRepository.ts`](file:///g:/rpihm-campusos/src/lib/dal/attendanceRepository.ts#L108-L128) | `AttendanceRepository.recordAttendanceSession` checks `timetableEntryId_sessionDate` unique constraint. Updates existing `DRAFT` sessions or rejects already `FINALIZED` sessions with `DUPLICATE_ATTENDANCE_SESSION`. |
| **Database Schema Invariant** | [`prisma/schema.prisma`](file:///g:/rpihm-campusos/prisma/schema.prisma#L333-L359) | `AttendanceSession.timetableEntryId` (`String?`) with relation `TimetableEntry` (`onDelete: SetNull`) and unique constraint `@@unique([timetableEntryId, sessionDate])`. |
| **Faculty Portal Viewport Modal** | [`src/components/modules/portal/FacultyPortalView.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx#L238-L390) | State-driven `openRecordAttendanceModal(targetAssignmentId, prefillSlot)` loads class roster (`getFacultyClassRoster`), prefills slot time/type, and opens roll-call dialog. |
| **Card-List Roll-Call Wiring** | [`src/components/modules/portal/FacultyPortalView.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx#L1178-L1187) | Pre-existing `onInitiateAttendance={(entry) => openRecordAttendanceModal(...)}` passes slot data directly to the modal. |
| **Matrix Grid Viewports** | [`FacultyWeeklyTimetableMatrix.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx) & [`TimetableMatrixGrid.tsx`](file:///g:/rpihm-campusos/src/components/modules/attendance/TimetableMatrixGrid.tsx) | Renders slots with zero attendance buttons. Slot elements currently handle hover popovers or layout positioning only. |

---

## 3. Existing Reusable Functions & Components

Zero new architectural layers are required. Stage 4D will directly reuse:

1. **`openRecordAttendanceModal` ([`FacultyPortalView.tsx`](file:///g:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx#L238)):**
   Accepts `prefillSlot: { timetableEntryId, date, startTime, endTime, sessionType }`. When supplied, it locks the attendance session to the selected timetable slot and date.
2. **`recordFacultyAttendanceSessionAction` ([`portalFaculty.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalFaculty.ts#L727)):**
   Full server-side row-level security ensuring instructors can only record attendance for classes they teach.
3. **`getCohortForSession` ([`attendanceRepository.ts`](file:///g:/rpihm-campusos/src/lib/dal/attendanceRepository.ts#L62)):**
   Authoritatively loads active students enrolled in the semester/division cohort, preventing cross-cohort tampering.
4. **`AttendanceSessionStatusBadge` & Modal Roster Table:**
   Provides bulk status toggles (`Mark All Present`, `Mark All Absent`), individual roll-call rows, status badges, and statutory finalization confirmations.

---

## 4. Proposed User Journey (Faculty Persona)

```mermaid
journey
    title Faculty Weekly Timetable to Roll-Call Attendance Flow
    section 1. Schedule Inspection
      View Weekly Matrix: 5: Faculty opens /portal/faculty?tab=timetable
      Select Instructional Day: 4: Faculty locates current or upcoming teaching slot
    section 2. 1-Click Launch
      Click Slot Card / Launch Action: 5: Faculty clicks "Take Attendance" on eligible slot
      System Prefills Roll-Call Sheet: 5: Modal opens with subject, division, slot time, and live date prefilled
    section 3. Sheet Verification
      Review Cohort Roster: 4: System populates enrolled student roster in alphabetical roll order
      Mark Attendance: 5: Faculty marks Present, Absent, Late, or Excused with optional remarks
    section 4. Submission & Locking
      Save Draft or Finalize: 5: Faculty submits; system updates draft or seals finalized record
      Matrix Feedback: 5: Matrix slot reflects attendance status (e.g. Conducted / Pending)
```

---

## 5. Proposed Frontend Changes

### 5.1 `FacultyWeeklyTimetableMatrix.tsx`
- Add an optional callback prop: `onLaunchAttendance?: (entry: TimetableSlotDTO) => void`.
- In slot rendering, evaluate eligibility:
  - Slots with `status === "CANCELLED"` are disabled (cannot record attendance).
  - Slots belonging to active teaching assignments render a clean, high-contrast action button or click-to-launch trigger (e.g., an icon button with tooltip *"Record Roll-Call"*).
  - Styling adheres strictly to CampusOS design language: mature dark background (`#111215`), subtle border (`#2A2E37`), royal blue focus/accent (`#1657D9`), and crimson warning (`#D92534`).

### 5.2 `FacultyPortalView.tsx`
- Wire the `onLaunchAttendance` prop of `FacultyWeeklyTimetableMatrix` directly to `openRecordAttendanceModal`:
  ```typescript
  <FacultyWeeklyTimetableMatrix
    timetable={timetable}
    onLaunchAttendance={(entry) =>
      openRecordAttendanceModal(entry.teachingAssignmentId, {
        timetableEntryId: entry.id,
        startTime: entry.startTime,
        endTime: entry.endTime,
        sessionType: entry.sessionType,
      })
    }
  />
  ```
- Enhance the attendance modal header to display the linked timetable slot timing and division name, giving the instructor clear visual confirmation of the scheduled session being recorded.

### 5.3 Administrative Workspace: `TimetableMatrixGrid.tsx` & `AttendanceView.tsx`
- Re-introduce the administrative attendance launch action with appropriate role checks (`ACADEMIC_ADMIN` / `SYSTEM_ADMIN`).
- Allows academic administrators to view conducted attendance sheets or launch attendance on behalf of authorized faculty.

---

## 6. Proposed Backend Changes

1. **Session Status Query Action:**
   - Introduce a lightweight read action `getTimetableSlotAttendanceStatusAction(timetableEntryId: string, sessionDate: string)` in [`src/lib/actions/portalFaculty.ts`](file:///g:/rpihm-campusos/src/lib/actions/portalFaculty.ts).
   - Returns `{ exists: boolean, sessionId?: string, status?: "DRAFT" | "SUBMITTED" | "FINALIZED", presentCount?: number, totalCount?: number }`.
   - Allows matrix slots to visually display whether attendance for that slot and date has already been recorded or finalized.
2. **Reuse Existing Mutations:**
   - Zero changes to `recordFacultyAttendanceSessionAction` or `AttendanceRepository.recordAttendanceSession` — both already handle `timetableEntryId` and duplicate protection.

---

## 7. Authorization & Data Integrity Requirements

1. **Staff Profile Linkage:**
   Instructor accounts must be linked to an active `Staff` record (`user.staffId`). Unlinked accounts are rejected (`UNLINKED_STAFF_ACCOUNT`).
2. **Teaching Assignment Ownership:**
   The caller must be the assigned instructor for the slot's teaching assignment (`teachingAssignment.staffId === user.staffId`).
3. **Cohort Enrolment Scoping:**
   Students on the attendance sheet must be actively enrolled (`status === "ENROLLED"`) in the division/semester of the teaching assignment. Foreign student IDs are rejected (`CROSS_COHORT_STUDENT_REJECTED`).
4. **Cancelled Slot Rejection:**
   If `timetableEntry.status === "CANCELLED"`, attendance recording is strictly blocked (`TIMETABLE_SLOT_CANCELLED`).

---

## 8. Duplicate-Session Prevention Strategy

The system enforces multi-layered duplicate prevention:

1. **Database Schema Constraint:**
   `AttendanceSession` enforces `@@unique([timetableEntryId, sessionDate])` at the SQLite engine level. Duplicate inserts throw a database constraint violation.
2. **Repository Pre-Flight Check ([`attendanceRepository.ts#L110-L128`](file:///g:/rpihm-campusos/src/lib/dal/attendanceRepository.ts#L110-L128)):**
   - Queries `findUnique` on `timetableEntryId_sessionDate`.
   - If a record exists with status `DRAFT`: Updates the existing draft in-place without creating a duplicate row.
   - If a record exists with status `FINALIZED`: Fails cleanly with `code: "DUPLICATE_ATTENDANCE_SESSION"`, preserving the locked legal roll-call record.
3. **Client UI State:**
   If a slot's attendance is already finalized for today, the launch button updates to *"View Attendance Sheet"*, preventing accidental duplicate submissions.

---

## 9. Attendance History & Cancellation Safety

- **Cancellation Invariant:**
  Cancelling a timetable slot in the administrative scheduling matrix sets `TimetableEntry.status = "CANCELLED"`.
- **Historical Attendance Preservation:**
  The foreign key relationship is `TimetableEntry? @relation(..., onDelete: SetNull)`. Any pre-existing `AttendanceSession` records remain completely intact and tied to their academic records even if the timetable slot is cancelled or modified.
- **Audit Ledger Immutability:**
  Finalized attendance records are never deleted; any corrections require administrative approval via `amendAttendanceRecordAction` with mandatory statutory justifications.

---

## 10. Required Tests & Test Categories

Stage 4D verification will require 4 isolated test categories without writing to `prisma/dev.db`:

1. **Timetable-to-Attendance Unit Tests (Isolated Test DB):**
   - Verify launching attendance with valid `timetableEntryId`.
   - Verify attendance sheet correctly associates with `timetableEntryId` and `sessionDate`.
   - Verify draft updates reuse existing session ID without row duplication.
   - Verify finalized session prevents duplicate submissions.
2. **Authorization & Tamper Resistance Tests:**
   - Verify faculty cannot launch attendance for another instructor's timetable slot (`FORBIDDEN`).
   - Verify faculty cannot record attendance for a cancelled slot (`TIMETABLE_SLOT_CANCELLED`).
   - Verify student viewer is denied permission (`RECORD_ATTENDANCE` required).
3. **Matrix Grid Interaction & Prop Tests:**
   - Verify `FacultyWeeklyTimetableMatrix` invokes `onLaunchAttendance` with complete slot metadata.
   - Verify cancelled slots disable or hide the launch trigger.
4. **Static Code Analysis & Linting:**
   - `npx tsc --noEmit` $\to$ 0 errors.
   - ESLint on modified files $\to$ 0 errors, 0 warnings.

---

## 11. Database Migration Assessment

**EXPLICIT FINDING: ZERO DATABASE SCHEMA CHANGES OR MIGRATIONS ARE NECESSARY.**

- The `AttendanceSession` model in `prisma/schema.prisma` already defines:
  ```prisma
  timetableEntryId  String?
  timetableEntry    TimetableEntry?    @relation(fields: [timetableEntryId], references: [id], onDelete: SetNull)
  @@unique([timetableEntryId, sessionDate])
  ```
- This schema definition is already present in `prisma/dev.db` via migration `20261031000000_init`.
- Zero database writes, schema migrations, or SQLite file alterations will occur.

---

## 12. Risks & Unresolved Institutional Decisions

| Risk / Decision Point | Institutional Context | Recommended Resolution |
| :--- | :--- | :--- |
| **Future Slot Attendance** | Can an instructor record attendance in advance for tomorrow's class? | **Strictly Disallowed:** System restricts attendance recording to $\le$ current campus calendar date (`sessionDate <= today`). |
| **Past Slot Attendance Window** | How many days in the past can an instructor record missing roll-call without administrative approval? | **Recommended Window:** 7 calendar days back. Older slots require administrative override. |
| **Substitute Faculty Roll-Call** | If an instructor is on leave, can a substitute teacher record attendance? | Teaching assignments support secondary faculty or admin override; requires explicit owner policy confirmation. |

---

## 13. Exact Files to Create or Modify

### Files to Modify:
1. `src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx` — Add `onLaunchAttendance` callback and action button on eligible slot cards.
2. `src/components/modules/portal/FacultyPortalView.tsx` — Wire `onLaunchAttendance` to `openRecordAttendanceModal` and enhance modal slot headers.
3. `src/lib/actions/portalFaculty.ts` — Add `getTimetableSlotAttendanceStatusAction` for visual conducted/pending badges.
4. `src/components/modules/attendance/TimetableMatrixGrid.tsx` — Add administrative launch triggers.
5. `src/components/modules/attendance/AttendanceView.tsx` — Wire administrative launch handler.

### Files to Create:
1. `tests/timetable_attendance_bridge.test.ts` — Dedicated unit test suite verifying slot linking, duplicate prevention, and authorization boundaries.
2. `docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md` — Canonical stage closeout deliverable.

---

## 14. Explicit Out-of-Scope Items

To prevent scope creep, the following items are strictly out-of-scope for Stage 4D:
- Biometric hardware device synchronization or RFID card scanners.
- Automatic student push notifications or SMS alerts for absence.
- Automated timetable conflict rescheduling engines.
- New database tables or migration scripts.

---

## 15. Implementation Sequence & Acceptance Criteria

### Implementation Sequence:
1. **Step 1:** Create `tests/timetable_attendance_bridge.test.ts` with comprehensive mock/isolated fixtures.
2. **Step 2:** Implement `getTimetableSlotAttendanceStatusAction` in `portalFaculty.ts`.
3. **Step 3:** Update `FacultyWeeklyTimetableMatrix.tsx` with attendance launch triggers and status badges.
4. **Step 4:** Wire `FacultyPortalView.tsx` to handle matrix attendance launches.
5. **Step 5:** Re-enable administrative launch triggers in `TimetableMatrixGrid.tsx` and `AttendanceView.tsx`.
6. **Step 6:** Run tests, type checks, and linter; author closeout report.

### Acceptance Criteria:
- [ ] Clicking a timetable slot on the faculty portal opens the attendance roll-call modal prefilled with the correct subject, division, date, and timing.
- [ ] Submitting roll-call creates or updates an `AttendanceSession` row linked to `timetableEntryId`.
- [ ] Attempting to record attendance for another instructor's slot is rejected (`FORBIDDEN`).
- [ ] Attempting to record attendance for a cancelled slot is rejected (`TIMETABLE_SLOT_CANCELLED`).
- [ ] Submitting attendance for an already finalized slot rejects duplicates cleanly.
- [ ] All new tests pass (100%); zero TypeScript and ESLint errors.
- [ ] Operational database remains 100% bit-exact at accepted baseline SHA-256 `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679`.

---

## 16. Next User Experience Implementation Priority Proposal

### Strategic UX Context:
With Workstream 3 (Notices) and Workstream 4 (Timetables & Workload) functionally solid on the backend and viewports, the immediate product priority is **end-to-end user experience delivery**. The system must look and feel like an enterprise hospitality & management ERP, offering seamless navigation, immediate visual feedback, and zero dead ends.

### Priority 1: Unified Portal Experience & 1-Click Roll-Call (Stage 4D + Portal Usability)
- **User Problem Solved:** Faculty currently have to manually navigate tabs to find their class roster and record attendance; students need clear visual indication of what session is happening *right now* with direct links to subject materials.
- **Screens Involved:**
  - `/portal/faculty` (Schedule tab, Attendance modal, Notices tab).
  - `/portal/student` (Today's Schedule widget, Academic feed).
- **Visual Design Standard:**
  - Mature dark aesthetic (`#0A0B0D` background, `#16181D` surface cards, `#232730` borders).
  - Brand accents: Royal Blue `#1657D9` (primary active states, badges), Crimson `#D92534` (warnings, late/absent statuses, institutional flags).
  - Editorial typography: Clean tabular figures, high-legibility sans-serif, explicit state badges (`UPCOMING`, `LIVE`, `CONDUCTED`, `LOCKED`).
- **Readiness:** **Ready for owner implementation authorization.**
