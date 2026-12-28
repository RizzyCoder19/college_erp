# RPIHM CampusOS — G.8.5-R2 Manual Brave Acceptance Guide

**Status:** **IN PROGRESS** *(read-only Phase 1 ready; write-based Phase 2 **DEFERRED** until offline rollback copy exists)*  
**Preview URL:** `http://127.0.0.1:3037/login`  
**Verified Server PID:** `6704` (`127.0.0.1:3037`, `HTTP 200`)  
**Verified Preview DB:** `G:\rpihm-campusos\.next\campusos-product-preview-20261224-b\campusos_preview.db` (`3,973,120` bytes — sanitized synthetic DB, separate from all 5 protected databases)  
**Academic Years Present:** `2025-26` (`ACTIVE`), `2026-27` (**Current**, `ACTIVE`), `2027-28` (`ACTIVE`)  
**Synthetic Data Counts:** `531` enrolments, `90` timetable entries, `94` teaching assignments, `81` attendance sessions

> **Credential Note:** Passwords are intentionally **not** stored in this guide. Retrieve the synthetic preview password from your prior session handover / local preview setup documentation.

---

## Rollback & Write-Safety Assessment (Read-Only Check)

| Check | Observed Result |
| --- | --- |
| Open handle / OS lock | **YES** — `PID 6704` holds an exclusive lock (`Get-FileHash` failed with *"being used by another process"*). |
| SQLite WAL / SHM / journal files | **NONE** present in `.next\campusos-product-preview-20261224-b\`. |
| Consistent offline copy while running? | **NO** — cannot read or hash `campusos_preview.db` while `PID 6704` holds the lock. |
| Restart against verified copy feasible? | **YES (future session)** — only after stopping `PID 6704`, creating a timestamped backup copy, recording its SHA-256, and restarting. |

### Verdict: **WRITES ARE NOT PERMITTED IN PHASE 1**
- **Allowed now (Phase 1):** Strictly **read-only** navigation, inspection, filtering, and negative access checks.
- **Deferred (Phase 2):** All Timetable create/duplicate writes, Attendance record/finalize/duplicate writes, and any mutation tests.

### Safe Rollback Procedure (Required Before Phase 2 Writes)
1. Stop preview process `PID 6704`.
2. Copy `.next\campusos-product-preview-20261224-b\campusos_preview.db` to a timestamped backup file and record its SHA-256 hash.
3. Run SQLite `PRAGMA integrity_check` on the backup copy.
4. Restart the preview against a fresh disposable copy (or keep the original backup untouched for instant restore).
5. After Phase 2 testing, restore the backup if rollback is needed and verify SHA-256 matches the pre-test baseline.

---

## Verified Synthetic Test Accounts

| Role | Account Identifier (Email) | Linked Entity |
| --- | --- | --- |
| `SYSTEM_ADMIN` | `preview-system_admin-1@example.test` | System Administrator |
| `ACADEMIC_ADMIN` | `preview-academic_admin-1@example.test` | Linked staff |
| `FACULTY_MEMBER` (Faculty 1) | `preview-faculty_member-1@example.test` | Linked staff `24ae0549-...` |
| `FACULTY_MEMBER` (Faculty 2) | `preview-faculty_member-2@example.test` | Linked staff `a1f9b662-...` |
| `STUDENT_VIEWER` (Student 1) | `preview-student_viewer-1@example.test` | Linked student `a82797f8-...` |
| `STUDENT_VIEWER` (Student 2) | `preview-student_viewer-2@example.test` | Linked student `98ebf629-...` |

---

## Phase 1 — Read-Only Manual Brave Acceptance (Execute Now)

### 1A. `SYSTEM_ADMIN` (`preview-system_admin-1@example.test`)
1. **Login & Executive Dashboard (`/`):**
   - Verify clean load with default academic year **`2026-27`**.
   - Record displayed KPIs: Students, Faculty/Staff, Programmes, Divisions, Attendance, Fee Collection.
   - Check DevTools Console and Network tabs for zero app-code runtime errors or failed requests.
2. **Timetable (`/modules/timetable`) — READ-ONLY:**
   - Confirm **`2026-27`** slots display cleanly on the weekly grid with no blank/crash state.
   - Inspect one existing slot and verify Academic Year, Programme, Semester, Division, Subject, Faculty, Day/Time, and Room.
   - **Do NOT click Create / Save / Delete.**
3. **Attendance (`/modules/attendance`) — READ-ONLY:**
   - Select **`2026-27`**, a semester, division, and existing timetable slot.
   - Record displayed cohort count and confirm students belong to that active cohort.
   - **Do NOT record or finalize attendance.**
4. **Reports (`/modules/reports`) — READ-ONLY:**
   - Open **Attendance Summary** (verify `FINALIZED` counts only), **Faculty Workload** (`2026-27` assignments & weekly hours), **Placement Summary** (employers, drives, applications — note institution-wide scope), and **Finance Collection Report** (Total Demand, Collected, Outstanding — zero writes).
5. **Facilities (`/modules/facilities`) — READ-ONLY:**
   - Confirm only **Overview**, **Campus Spaces**, **Maintenance**, and **Reports & Exports** appear (zero Resource Booking tabs/buttons/KPIs/exports).
6. Sign out cleanly.

### 1B. `FACULTY_MEMBER` — Cross-Faculty Isolation (Read-Only)
Use two distinct non-admin faculty accounts with verified linked staff identities:
- **Faculty 1:** `preview-faculty_member-1@example.test`
- **Faculty 2:** `preview-faculty_member-2@example.test`

1. Sign in as **Faculty 1** → confirm redirect to **`/portal/faculty`**.
   - Record Faculty 1's own **`2026-27`** teaching assignments, timetable slot IDs/subjects, and class roster count.
   - Switch to **`2025-26`** (if supported) and confirm historical separation.
   - Copy one Faculty 1 assignment/session identifier (for negative check below).
   - Sign out cleanly.
2. Sign in as **Faculty 2** → confirm redirect to **`/portal/faculty`**.
   - Verify Faculty 2 sees only Faculty 2's own assignments, timetable, and roster (none of Faculty 1's).
   - **Server-side negative test:** Using a supported route/action (never relying on hidden UI controls alone), attempt to open Faculty 1's protected roster or attendance session detail identifier.
   - **Expected:** Access denied (`FORBIDDEN`), zero leaked student/attendance rows, and **0 DB writes**.
   - Sign out cleanly.

### 1C. `STUDENT_VIEWER` (`preview-student_viewer-1@example.test`) — Read-Only
1. Sign in → confirm redirect to **`/portal/student`**.
2. Verify profile identity, current enrolment, programme, semester, division.
3. Verify **`2026-27`** timetable, **Attendance Summary** (conducted, present, %), **Published Exam Results**, and **Fee Ledger** (read-only, self-only).
4. Switch to historical academic year (where supported) and confirm clean year separation.
5. Navigate directly to **`/modules/reports`** and **`/modules/finance`** → confirm denied/redirected away from admin pages.
6. Sign out cleanly.

---

## Phase 2 — Write-Based Acceptance (**DEFERRED Until Rollback Copy Exists**)

Do **not** execute Phase 2 until the Safe Rollback Procedure above is completed.

### 2A. Timetable Creation & Duplicate Rejection (Precision Checklist)
Before creating any entry, record all 8 fields:
- Academic Year, Programme, Semester, Division, Subject, Assigned Faculty Member, Day & Time, Room.
1. Confirm the chosen slot has **zero existing conflict** for faculty, room, division, or assignment.
2. Create the valid entry in **`2026-27`**, reload, and confirm **exactly 1** matching record exists.
3. Re-submit the **exact same 8-field allocation**.
4. Confirm duplicate rejection message and confirm **still only 1** matching record exists (no duplicate created).
5. *(Keep historical/overlapping experiments strictly inside isolated disposable DB tests unless separately backed up.)*

### 2B. Attendance Recording, Finalization & Duplicate Rejection (Precision Checklist)
Before finalizing:
1. Confirm the selected timetable entry belongs to the **active academic year (`2026-27`)**.
2. Confirm the chosen date's **weekday matches** the slot's scheduled weekday.
3. Confirm the loaded cohort matches the exact active enrolment **year, programme, semester, and division**.
4. Record the **cohort count** before submission.

After finalizing:
1. Verify the session exists **exactly once**.
2. Verify the attendance record count matches the recorded cohort count.
3. Verify the session appears in finalized **Attendance Summary** reporting.
4. Re-submit the exact same slot and date → confirm duplicate rejection and **no extra session row**.

---

## Cross-Module Consistency Matrix (Record Actual Displayed Values)

| Relationship | Module A Value | Module B Value | Match? (`YES` / `NO`) |
| --- | --- | --- | --- |
| Student → Enrolment → Programme → Division | | | |
| Faculty → Teaching Assignment → Timetable | | | |
| Timetable → Attendance Session → Attendance Records | | | |
| Attendance → Dashboard → Attendance Report | | | |
| Student → Published Results → Student Portal | | | |
| Student → Fee Records → Student Portal | | | |
| Faculty → Workload → Reporting | | | |

---

## Status Log

| Phase / Workflow | Status | Notes |
| --- | --- | --- |
| **G.8.1–G.8.4** | **PARTIALLY VERIFIED** | Automated **`94/94` PASS**; manual Brave **`NOT TESTED`** |
| **G.8.5 Phase 1 (Read-Only Brave)** | **NOT TESTED** | Safe to execute now |
| **G.8.5 Phase 2 (Write/Finalize Tests)** | **DEFERRED** | Blocked on offline rollback copy (`PID 6704` lock) |
