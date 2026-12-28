# RPIHM CampusOS — Manual Brave Acceptance Checklist

**Preview URL:** `http://127.0.0.1:3037/login` *(verified live `HTTP 200`, `661 ms`, PID `6704`, sanitized synthetic preview DB — do not enter real student/staff data)*  
**Status:** **NOT TESTED** — execute manually in Brave and record `PASS` / `FAIL` / `BLOCKED` below.

### Recommended 5-Area Start Sequence
1. **Admin login & dashboard** (`#1`)
2. **Student & faculty directories** (`#3`, `#4`)
3. **Timetable interactions** (`#5`)
4. **Attendance & examination navigation** (`#6`, `#7`)
5. **Facilities cancellation & finance/report consistency** (`#8`, `#9`, `#10`)

Then complete `#2` (Global Search), `#11` (Notices & Calendar), and `#12` (Portals & Role Isolation).

| # | Area / Route | What To Do | Expected Successful Behaviour | Evidence / Screenshot | Result |
| --- | --- | --- | --- | --- | :---: |
| **1** | **Login & Dashboard** (`/login` → `/`) | Log in as synthetic admin. Hover slowly on/off the campus greeting hero. Check 5 KPI cards & charts. | Smooth, lag-free hover reveal (no full-page stutter), readable hero & KPIs, Treasury/Treemap/Workforce charts render, no console errors. | Desktop `1440×900` screenshot + Console check | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **2** | **TopBar Search** (`Ctrl/Cmd+K`) | Open search, type a student/programme name, navigate with arrow keys, press `Escape`. | Animated glow works, modal opens cleanly without extra console/network errors, results match role scope, `Escape` closes. | Open modal screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **3** | **Students Directory** (`/modules/students`) | Load register, watch progressive loading badge (`Loading remaining records…` if >100), search/filter, open a dossier, resize desktop ↔ mobile. | First page renders quickly without blocking whole page, filters work, dossier opens, mobile switches cleanly to cards with no horizontal overflow. | Desktop + `390×844` mobile screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **4** | **Faculty Directory** (`/modules/faculty`) | Load roster, filter by department, open a faculty dossier, resize desktop ↔ mobile. | Portraits/monograms render, department filter & workload metrics display cleanly, mobile card layout readable. | Desktop screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **5** | **Timetable** (`/modules/timetable`) | Click a **single** slot, then click a **multi-class** slot → `"Classes at this time"` chooser → select a class → close right-side drawer. Click a day chip (`Mon`), click `Mon` again, then click `All Days`. | Zero `ReferenceError`; multi-class slots show distinct stacked rows; chooser clearly separates classes; right-side drawer opens/closes; other days stay visible in strip; `All Days` restores week without resetting Faculty/Room filters. | Multi-class slot + chooser + drawer screenshots | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **6** | **Attendance** (`/modules/attendance`) | Open attendance register for a division, review sessions & summaries. | Draft/Finalized sessions clearly distinguished; no console errors; student summary reflects finalized records. | Screenshot of register/summary | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **7** | **Examinations** (`/modules/examinations`) | Browse exam sessions, components, division submissions, and approval/publication states. | Sessions load cleanly; official compilation/publication clearly indicates policy requirement where unratified (mark official publish `BLOCKED` if no ratified `AcademicPolicy`). | Screenshot of session view | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **8** | **Facilities Cancellation** (`/modules/facilities`) | Create or pick a `PENDING` booking, cancel it, confirm it remains visible as `CANCELLED` and cannot be re-approved. | Booking transitions to `CANCELLED`, historical record retained, re-approval rejected, slot available for new booking. | Booking list screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **9** | **Reports** (`/modules/reports`) | Check attendance, exam, finance collection, defaulters, enrolment, and (when wired in UI) workload/placement exports. | Figures load cleanly and match dashboard totals for the same academic year; CSV download triggers without formula-injection risk. | Finance report screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **10** | **Finance** (`/modules/finance`) | Compare Finance overview `Total Demand` & `Total Collected` against Dashboard (`/`) and Collection Report (`/modules/reports`) for the same academic year. | Totals match exactly; cancelled invoices are excluded from demand/outstanding; receipts remain intact. | Side-by-side totals note | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **11** | **Notices & Calendar** (`/modules/notices`, `/modules/calendar`) | Open a published notice and check read/acknowledgement state; navigate Calendar months/events. | Draft notices not visible to recipients; read state persists on reload; Calendar opens cleanly. | Screenshot | ☐ PASS / ☐ FAIL / ☐ BLOCKED |
| **12** | **Portals & Isolation** (`/portal/student`, `/portal/faculty`) | If testing with student/faculty accounts: confirm each sees only their own profile, attendance, timetable, and published results. | No cross-student/unassigned data visible; `/modules/*` blocked for portal roles; DevTools Console free of red errors. | Screenshot + role note | ☐ PASS / ☐ FAIL / ☐ BLOCKED |

### Overall Notes & Defect Triage Log
- Record any visual blur on `campus-illuminated-sign.png` (`810×594` px native resolution) and attach a `>= 1600px` campus photo if upgrading later.
- Capture any red DevTools Console errors or failed (`4xx`/`5xx`) network requests verbatim.
- Classify any issue found as:
  - **P0** — Critical data loss, unauthorized access, or severe integrity failure
  - **P1** — Major workflow broken or incorrect cross-module data
  - **P2** — Significant usability or functional defect
  - **P3** — Cosmetic or minor usability issue

| Defect ID | Severity | Route | Role | Reproduction Steps | Actual vs. Expected | Evidence |
| --- | :---: | --- | --- | --- | --- | --- |
| *(none yet)* | — | — | — | — | — | — |
