# RPIHM CampusOS ? Product Reality Audit & Engineering Roadmap

**Document Version:** 1.0.0  
**Date:** October 19, 2026  
**Auditor:** Senior ERP Product Manager & UX Architect  
**Project Workspace:** `G:\rpihm-campusos`  
**Git Commit Baseline:** `master` @ `f894e9ec1d6e72b82108ea5b6298a758b64292f3`  
**Active Production Server:** Next.js 16.4.2 (Turbopack) on `http://localhost:3000`  
**Database:** `prisma/dev.db` (SQLite)  

---

## 1. Product Snapshot

> [!NOTE] Historical Baseline Snapshot (October 2026 Baseline)
> The functional overview, user personas, and gap classifications in Sections 1 and 2 represent the initial product audit baseline established on 19 October 2026 (Commit `f894e9e`). For subsequent completed workstreams, live SQLite schema integrations (Workstream 1 Attendance, Workstream 3 Institutional Notices, and Workstream 4 Timetable & Workload Engine), and current operational development database reality, refer to [Section 14](#14-workstream-1-interactive-faculty-attendance-recording--finalization-workflow-completed-18-november-2026), [Section 15](#15-workstream-2-administrative-timetable-workload-management--portal-integration), and [Section 16](#16-post-upgrade-operational-baseline--milestone-2a4-stage-4-evidence-reconciliation-21-november-2026).

### What CampusOS Is Today
R.P. Institute of Hospitality & Management (RPIHM) **CampusOS** is a specialized institutional ERP prototype designed to administer academic operations across dual academic streams: **Hospitality & Culinary Arts** and **Technology & Applied Sciences (Data Science/AI, IT, Computer Science)** affiliated with the University of Mumbai.

### Who It Serves
1. **Registrar & Student Affairs:** Managing student enrollment dossiers, verification, PRN generation, semester promotion, and student master records.
2. **Academic Council & Heads of Department:** Overseeing curriculum structures, programmes, course credits, divisions, and teaching allocations.
3. **Faculty & Instructors:** Viewing rosters, teaching assignments, student profiles, and personal directories.
4. **Campus Administration & Finance:** Tracking fee statuses, academic facilities, examination cycles, and institutional circulars.

### What It Demonstrably Can Do Today (Verified Working)
- **Secure Authentication & Session Guarding:** Full login lifecycle with Argon2 password hashing, HTTP-only IronSession cookies, and role-based permissions (`READ_STUDENTS`, `WRITE_STUDENTS`, `DELETE_STUDENTS`, `MANAGE_STAFF`, etc.).
- **Live Student Master Database:** Complete CRUD lifecycle for student records backed by SQLite. Live search across name, PRN, roll number, programme, and email. Filter by live academic programmes, semester, status, and fee status.
- **Student Dossier Management:** Deep student inspection modal with academic enrollment history, parent/guardian relationships, contact info, blood group, and date of birth.
- **Live Faculty Directory:** Complete CRUD lifecycle for staff records backed by SQLite. Staff directory search and detail inspection.
- **Fail-Closed Prototype Reconciliation & Safe Pruning:** Administrative tool that compares browser prototype storage against the live database, strictly classifies records (duplicate, conflict, importable), prevents overwrite through collision detection, and aborts pruning if database refresh fails.
- **Institutional Branding & Design System:** Deep navy sidebar (`#0B1528`), clean workspace (`#F4F6F9`), royal blue primary actions (`#1657D9`), RPIHM crest, and genuine campus photography.

### What Remains Mostly Presentation / Prototype Today
- **Executive Dashboard:** Displays hardcoded metric counts (e.g. 1,284 students vs. 11 actual DB students; 68 faculty vs. 12 actual DB faculty). Static activity feeds and circulars.
- **Academics Module:** Visually rich curriculum cards and credit matrices, but disconnected from the database `Programme`, `Semester`, `Division`, and `Subject` tables.
- **Global Search (Ctrl+K):** Searches only static module names and mock programmes; cannot find real students or faculty members.
- **Operational Modules (Attendance, Exams, Finance, Library, Placements, Facilities, Notices, Reports, Settings):** Present as structured "Active Preview" placeholders displaying 5 mock rows and planned capability roadmaps without database persistence.

---

## 2. Module-by-Module Reality Inventory

| Module Name | Route | Current Status | Backing Data Source | Available User Actions | Most Critical Product Gap |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Dashboard** | `/` | **Partially working** | Hybrid (Static `mockData.ts` metrics, dynamic switchboard links) | View metrics, view recent activities, view schedule, navigate via module switchboard | Hardcoded metrics (1,284 students, 68 faculty) contradict live database reality (11 students, 12 faculty). |
| **Students & Admissions** | `/modules/students` | **Verified working** | Live SQLite (`Student`, `Enrolment`, `Programme`) | Search (Name/PRN/Roll/Email), Filter (Programme/Sem/Status/Fee), Add Student, View Dossier, Edit Record, Delete Record, Reconcile Prototypes | Reconciliation warning banner intrudes into normal daily registrar workflow; fee status cannot be updated from enrollment modal. |
| **Faculty & Staff** | `/modules/faculty` | **Partially working** | Live SQLite (`Staff`, `Department`) | Search, Add Staff, View Profile, Edit Staff, Delete Staff, Reconcile Prototypes | Department filter uses mock IDs (`dept-tech`) instead of database UUIDs, causing 0 results when filtered. |
| **Academics & Programmes** | `/modules/academics` | **UI Only / Prototype** | Disconnected `mockData.ts` (`ACADEMIC_PROGRAMMES`) | Filter by degree type (UG/Diploma/Cert), search courses, inspect curriculum & credits | Disconnected from the 7 programmes, 34 semesters, and 14 divisions in SQLite; no ability to edit or add courses. |
| **Attendance & Leave** | `/modules/attendance` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search mock table rows, inspect planned NEP 2020 capabilities | No attendance tracking model or daily marking sheet UI exists in the application. |
| **Examinations & Results** | `/modules/examinations` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search mock schedules, view evaluation specifications | No examination grading ledger, GPA calculator, or hall-ticket workflow. |
| **Fees & Accounts** | `/modules/finance` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search fee challan mock rows, inspect billing specifications | Disconnected from student records; cannot generate receipts or record fee payments. |
| **Library & Resources** | `/modules/library` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search book accession mock records | Purely informational placeholder; no book circulation or cataloging system. |
| **Placements & Internships**| `/modules/placements` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search placement partner mock rows | No student placement tracking or company interview logging. |
| **Campus Facilities** | `/modules/facilities` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search kitchen/lab mock records | No room allocation or maintenance scheduling workflow. |
| **Academic Calendar** | `/modules/calendar` | **Full Stack Implemented / Formally Verified (Milestone 2B)** | Live SQLite (`AcademicEvent`, `Department`, `AcademicYear`, `AcademicTerm`) | 7-column monthly grid, agenda view, event scheduling, half-open interval semantics, audience scoping (campus-wide / department-scoped), cancellation audit provenance, Principal direct delete, HOD institutional deletion request workflow | Fully implemented under Milestone 2B. 58/58 regression test assertions passing; 26/26 database safety guard assertions passing; operational DB invariant. |
| **Notices & Communication**| `/modules/notices` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search circular mock rows | Notices cannot be drafted, targeted by department, or published. |
| **Reports & Analytics** | `/modules/reports` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search report catalog mock rows | No report generator or CSV/PDF export for statutory compliances. |
| **System Settings** | `/modules/settings` | **UI Only / Prototype** | `mockData.ts` (Static 5 rows) | Search configuration mock rows | Role permissions and system preferences cannot be edited from the UI. |
| **Student Self-Service Portal** | `/portal/student` | **Verified working (Polished & Optimized)** | Live SQLite (`Student`, `TimetableEntry`, `AttendanceRecord`, `ExamScorecard`, `StudentFeeInvoice`, `FeeReceipt`) | View personal identity, schedule, raw attendance opportunities, published exam scorecards, fee ledger, receipt voucher | Delivered and verified under Milestone 2A.4 Stage 2; polished in Quality & Experience Workstream. Client-side 0ms tab switching via `history.replaceState`, parallelized profile queries, custom branded `AccessDeniedView` authorization denial, zero student IDOR. |
| **Faculty Self-Service Portal** | `/portal/faculty` | **Verified working (Polished & Optimized)** | Live SQLite (`Staff`, `TeachingAssignment`, `TimetableEntry`, `AttendanceSession`) via server actions (`portalFaculty.ts`) | Dedicated 6-tab faculty workspace (Overview, Teaching, Timetable, Rosters, Attendance History, Course Specs); root redirection; strict session derivation; FERPA roster privacy; read-only attendance ledger | Delivered in Workstream 2; polished in Quality & Experience Workstream. Client-side 0ms tab switching via `history.replaceState`, parallelized profile queries, custom branded `AccessDeniedView`, strict administrative boundary gating. |

---

## 3. User Journey Review

### Journey 1: Registrar Student Search & Dossier Inspection
- **User Goal:** Registrar needs to find student Aarav Sharma, check enrollment status, and verify guardian phone number.
- **Workflow Steps:**
  1. User navigates to `/modules/students`.
  2. Types `2026DS041` or `Aarav` into the roster search bar.
  3. Table filters instantly to Aarav Sharma's row (`FY - Div A`, `Active`, `Paid`).
  4. Clicks row: `StudentDetailModal` opens smoothly with complete dossier (PRN `2026DS041`, Roll `RPIHM-2026DS041`, guardian Sunil Sharma, phone `+91 98201 11200`).
  5. Clicks "Close" or presses Escape: Modal dismisses cleanly.
- **Experience Evaluation:** **Verified Working & Production Grade.** Fast, responsive, intuitive, and accurate.

### Journey 2: Student Record Update & Refresh Persistence
- **User Goal:** Update student Rohan K. Verma's phone number and division.
- **Workflow Steps:**
  1. Registrar searches `2025IT112` in `/modules/students`.
  2. Clicks pencil icon (Edit Record).
  3. `StudentFormModal` opens pre-populated with Rohan's details.
  4. Updates phone number to `+91 98210 99881` and selects Division.
  5. Clicks "Save Changes".
  6. Button shows loading state; invokes `updateStudentAction`.
  7. Success toast appears: `"Student record for Rohan K. Verma updated successfully in database."`
  8. Table updates immediately; reloading the page confirms persisted database state.
- **Experience Evaluation:** **Verified Working.** Fully reactive and persisted.

### Journey 3: Prototype Reconciliation Experience (Critical UX Evaluation)
- **User Goal:** Admin wants to ensure newly imported prototype data does not duplicate database records.
- **Current Experience:**
  - When prototype records exist in `localStorage`, a large amber banner (`border-amber-200 bg-amber-50/80`) occupies the entire width at the top of `/modules/students`.
  - The banner displays: `"Prototype Browser Records Detected ... 3 un-reconciled student record(s) detected in browser storage."` with a primary `"Review & Reconcile"` button.
  - Clicking opens the modal, providing field-by-field diff comparison and duplicate pruning.
- **UX Audit Finding:** **Intruding into Normal Operations.**
  - For a registrar performing day-to-day enrollment, this banner looks like an active error or system defect.
  - It pushes the table filters down and creates unnecessary visual anxiety.
- **Recommendation:**
  - Move the prototype reconciliation trigger into a secondary administrative menu or utility badge in the table action bar (e.g., `"Data Tools (3 Pending)"` or an `"Import Manager"` button).
  - Retain the full fail-closed and backup safeguards, but remove the alarming full-width warning banner from the everyday roster view.

### Journey 4: Global Search (Ctrl+K)
- **User Goal:** Admin on the dashboard presses Ctrl+K and searches `2026DS041` or `Aarav Sharma` to jump directly to his profile.
- **Workflow Steps:**
  1. User presses Ctrl+K or clicks glowing search bar in TopBar.
  2. Search modal opens with focus.
  3. User types `Aarav`.
  4. **Result:** Displays `"No matching modules or programmes found."`
- **UX Audit Finding:** **Broken Workflow Expectation.**
  - The search input placeholder explicitly promises: `"Search students, faculty, programmes, notices? (Ctrl+K)"`.
  - In reality, it only searches `MODULES_LIST` and mock `ACADEMIC_PROGRAMMES`.
  - Users expect global ERP search to locate real students, faculty members, and programmes.

---

## 5. Top 10 Product Gaps (Ranked by User Impact)

1. **Global Search Mismatch (High User Disappointment):**
   - The TopBar search bar promises institutional search across students, faculty, and programmes, but only matches module titles. Real students and faculty cannot be found from the header.
2. **Dashboard Fabricated Metrics:**
   - Executive Dashboard displays hardcoded figures ("1,284 students", "68 faculty") while the database contains 11 students and 12 faculty. Creates an immediate loss of trust for administrators.
3. **Faculty Department Filter Mismatch:**
   - The Department dropdown in Faculty Management uses hardcoded IDs (`dept-culinary`, `dept-tech`) that do not match database department UUIDs, returning 0 records whenever a department is chosen.
4. **Intrusive Reconciliation Banner on Operational Rosters:**
   - Full-width amber warning banners dominate the top of the Student and Faculty rosters, treating an administrative migration utility as a permanent emergency alert.
5. **Academics Module Disconnected from Database:**
   - The Academics view displays static mock curriculum cards while 7 active degree programmes, 34 semesters, and 14 divisions already exist in SQLite. Changes in the database are invisible in the academic view.
6. **Absence of Student Enrollment Fee Mutation:**
   - While fee status (`Paid`, `Pending`, `Partial`) is displayed in the student roster, there is no ledger or payment modal to record a tuition receipt or update fee clearance status.
7. **Complete Lack of Daily Attendance Tracking:**
   - Affiliated institutes under Mumbai University require 75% mandatory attendance. Currently, attendance is a static placeholder with no ability to mark daily lectures, practicals, or kitchen sessions.
8. **Inability to Export Filtered Rosters:**
   - Export buttons in Student and Faculty views either trigger static CSVs or mock toasts, preventing registrar staff from generating exam eligibility or division lists.
9. **No Course-to-Faculty Subject Allocation UI:**
   - While `TeachingAssignment` exists in the database schema, there is no interface for Heads of Department to assign faculty members to specific subjects, batches, or practical labs.
10. **Static Notices & Circulars:**
    - The notices module and notification popover display hardcoded announcements from `mockData.ts` without an administration screen to publish new advisories or exam schedules.

---

## 6. Recommended Engineering Roadmap

```
  +-----------------------------------------------------------------------------+
  | MILESTONE 1: Core Institutional Foundations & Navigation Consistency        |
  | Target: Synchronize filters, live dashboard counts, and unified search      |
  +-----------------------------------------------------------------------------+
                                       |
                                       v
  +-----------------------------------------------------------------------------+
  | MILESTONE 2: Academics & Department Management Integration                  |
  | Target: Connect AcademicsView to SQLite Programme, Semester & Division DAL  |
  +-----------------------------------------------------------------------------+
                                       |
                                       v
  +-----------------------------------------------------------------------------+
  | MILESTONE 3: Registrar & Student Lifecycle Enhancements                     |
  | Target: Fee clearance tracking, unobtrusive data tools, roster CSV export   |
  +-----------------------------------------------------------------------------+
                                       |
                                       v
  +-----------------------------------------------------------------------------+
  | MILESTONE 4: Daily Attendance & Practical Session Ledger                    |
  | Target: Class rosters, 75% attendance compliance, lab session marking       |
  +-----------------------------------------------------------------------------+
                                       |
                                       v
  +-----------------------------------------------------------------------------+
  | MILESTONE 5: Institutional Communications & Notices                         |
  | Target: Notice drafting, department broadcasting, real-time circular feeds  |
  +-----------------------------------------------------------------------------+
```

### Detailed Milestone Breakdown

#### Milestone 1: Core Institutional Foundations & Navigation Consistency
- **User Problem:** Users are disoriented by mismatched filters in Faculty, fabricated counts on the Dashboard, and a global search that fails to locate actual people.
- **Affected Workflows:** Dashboard `/`, Faculty Management `/modules/faculty`, Global TopBar search.
- **Expected Finished Experience:**
  - Executive Dashboard displays live database counts (querying `prisma.student.count()`, `prisma.staff.count()`, and `prisma.programme.count()`).
  - Faculty department filter loads live departments from `DepartmentRepository` and filters accurately.
  - Global Search (Ctrl+K) queries live students and faculty members alongside system modules, allowing immediate navigation to a student dossier.
- **Demonstration Criteria:** Search `Aarav` in TopBar $
ightarrow$ Select Aarav Sharma $
ightarrow$ Navigates directly to student dossier. Select "Technology & Computing" in Faculty $
ightarrow$ Displays live faculty in that department.

#### Milestone 2: Academics & Department Management Integration
- **User Problem:** Academic heads cannot see or manage real degree programmes, credit schemes, or division assignments in the Academics view.
- **Affected Workflows:** Academics `/modules/academics`, Programme inspection, Teaching assignments.
- **Expected Finished Experience:**
  - `AcademicsView` renders the 7 real database programmes (B.Sc. Data Science, B.Sc. Hospitality, B.Sc. IT, B.A. Culinary, B.Sc. CS, etc.).
  - Shows real semester structures (34 semesters) and active divisions (Div A, Div B, Div C).
  - Ability to view subjects associated with each semester and see assigned faculty instructors.
- **Demonstration Criteria:** Adding a subject or division in the database immediately reflects in the curriculum view.

#### Milestone 3: Registrar & Student Lifecycle Enhancements
- **User Problem:** Registrar staff cannot update fee payment status, are distracted by prominent prototype reconciliation alerts, and cannot export student rosters.
- **Affected Workflows:** Students `/modules/students`, Enrollment dossiers, Reconciliation utility.
- **Expected Finished Experience:**
  - Prototype reconciliation banner converted into an unobtrusive `"Data Tools (N)"` button in the roster action bar.
  - Student detail modal includes a `"Update Fee Status"` action (`Paid`, `Pending`, `Partial`) with challan number notes.
  - Export Roster button generates a real CSV containing filtered students with PRN, roll number, programme, and contact details.
- **Demonstration Criteria:** Roster renders cleanly without warning banners. Exporting CSV downloads genuine database records.

#### Milestone 4: Daily Attendance & Practical Session Ledger
- **User Problem:** Faculty cannot record attendance or track the 75% Mumbai University mandatory attendance threshold.
- **Affected Workflows:** Attendance `/modules/attendance`, Faculty timetable views.
- **Expected Finished Experience:**
  - Introduce `AttendanceSession` and `AttendanceRecord` schema models.
  - Faculty can select Programme $
ightarrow$ Semester $
ightarrow$ Division $
ightarrow$ Date $
ightarrow$ Subject.
  - Renders student list with quick "Present / Absent / Late" toggles.
  - Automatic calculation of cumulative attendance percentage shown in student dossier.
- **Demonstration Criteria:** Marking a division absent for a lecture reduces their attendance rate in real time.

#### Milestone 5: Institutional Communications & Notices
- **User Problem:** Announcements and exam notifications are static mock text and cannot be created by administrators.
- **Affected Workflows:** Notices `/modules/notices`, TopBar notification popover.
- **Expected Finished Experience:**
  - Introduce `Notice` database model with title, content, target department/programme, urgency, and publish date.
  - Simple notice authoring modal for administrators.
  - TopBar notification bell reads unread notices from the database.
- **Demonstration Criteria:** Publishing a notice appears immediately in the TopBar notification popover for all logged-in staff.

---

## 7. Quick Wins (Immediate Value, Low Risk)

1. **Relocate Reconciliation Alert to Action Bar (1 hour):**
   - Replace the large amber hero banner in `StudentsView.tsx` and `FacultyView.tsx` with a compact badge button (`"Sync Utility (3)"`) in the secondary action toolbar. Eliminates visual anxiety while keeping all data-safety protections intact.
2. **Align Faculty Department Filter IDs (1 hour):**
   - Update `FacultyView.tsx` to load live department entities from `academicRepository` (matching the Unit 1 Programme filter fix), enabling working department filtering.
3. **Live Counter Integration on Dashboard (2 hours):**
   - Replace hardcoded `1,284` and `68` in `ExecutiveOverview.tsx` with a lightweight server action returning live counts from `prisma.student.count()` and `prisma.staff.count()`.
4. **Wire Global Search to Database (3 hours):**
   - Add a debounced server action `searchGlobalRecordsAction(query)` that queries `Student` and `Staff` tables, enabling Ctrl+K to jump directly to any student or faculty record.
5. **Real CSV Export for Students (2 hours):**
   - Connect the `"Export Roster"` button to generate a real CSV payload from the active `filteredStudents` array.

---

## 8. Risks and Unknowns

1. **University of Mumbai Regulatory Invariants:**
   - PRN (Permanent Registration Number) formatting rules and enrollment eligibility schemas must be officially validated before hardcoding validation rules.
2. **Multi-Tenancy & Role Permissions:**
   - Currently, all users authenticate as `SUPER_ADMIN`. When faculty and student logins are introduced, strict row-level security must ensure students can only view their own attendance, grades, and fees.
3. **Dual-Discipline Curriculum Complexity:**
   - Hospitality curricula require recipe kitchen logs and practical lab hours, whereas Technology curricula require coding lab credit tracking. The academic model must accommodate both without bifurcation.

---

## 9. Definition of Done for a Cohesive ERP Prototype

CampusOS will be considered a complete, coherent institutional ERP prototype when:
1. **Zero Disconnected Metrics:** Every number on the executive dashboard reflects live database state.
2. **End-to-End Core Workflows:** A student can be enrolled, assigned to a programme/division, marked present in attendance, audited for fee clearance, and exported in a roster.
3. **Unified Navigation:** Global search (Ctrl+K) resolves real people, courses, and modules instantly.
4. **No Dead-End Placeholders:** Modules without full implementation display clear capability scopes and read live contextual records where available.
5. **Data Safety & Integrity:** Zero silent failures, fail-closed server actions, and complete audit logging on all administrative mutations.

---

## 10. Visual Redesign Directive & Major UX Transformation (November 2026)

Following user feedback on the initial polish pass, a major visual transformation was executed for both portals:

1. **Student Portal — Academic Command Centre:**
   - Transformed overview from generic profile form fields to a high-prestige academic command console.
   - Highlights student identity (PRN, Roll No, SY 2026-27), core KPI cards (5 Curricular Load, ₹0 Fee Due, 1 Verified Compliance, Assigned Mentor Prof. Snehal Kulkarni).
   - 2-Column layout: Today's Academic Schedule & Agenda with day-by-day pills and Room 304 home classroom indicator; Registered Academic Curriculum table displaying all 5 BSCDS-AI core courses; Official Bursar Tuition Clearance Voucher (INV-2026-7759 & REC-2026-121403); Compliance Vault; Ordinance 6086 examination standing.
   - Fixed unpopulated timetable state to render an institutional notice that Central Administration is finalizing slot allocations.

2. **Faculty Portal — Teaching Workspace:**
   - Preloaded assignments, timetable, and attendance on mount to eliminate empty skeleton boxes on the overview.
   - Upgraded header to prestige dark-navy institutional faculty badge (Prof. Jeicy Sahaya, Employee ID `RPIHM-FAC-075`, Department of Technology & Computing).
   - 4 Workload metric cards (1 Active Section, 16 Hrs/Wk Prescribed, 4.0 Hrs Timetable, 0 Attendance Logged).
   - Course Allocation Spotlight card for `USDS301 (Design & Analysis of Algorithms)` (Core Theory + Lab, 4.0 Credits, 4.0 Contact Hrs/Wk, Division A, Room 304, 1 Enrolled Student `Khan Umar`, direct action buttons).
   - Weekly Teaching Schedule Matrix with day pills and classroom locator.
   - Active Class Cohorts & Roster Summary table with strict FERPA masking.
   - Workload allocation distribution breakdown (Lectures 25%, Labs 25%, Research/Office 50%) and Attendance Ledger Standing.

3. **Sidebar & Navigation Synchronization:**
   - Active navigation item now derives dynamically from `useSearchParams().get("tab") || "overview"`.
   - Distinctive royal blue indicator (`bg-gradient-to-r from-[#1657D9] to-[#2563EB]`) with badges (`5` courses, `PAID` fees, `1` class section, `FERPA` protected rosters).
   - Suspense boundary wrapped around `Sidebar` to guarantee 100% Next.js 16 Partial Prerendering build compatibility.

4. **Visual Evidence & Quality Gate Verification:**
   - 18 Genuine BEFORE and 18 Genuine AFTER screenshots captured via Edge CDP at 1440×900 desktop and 390×844 mobile viewports.
   - Full regression suite passed: `test_portal_quality_and_authorization.ts` (43/43), `test_m2a4_s3_workstream_1.ts` (80/80), `test_m2a4_s3_workstream_2.ts` (69/69), `test_student_portal_boundaries.ts` (43/43).
   - Zero operational database mutations (`prisma/dev.db` hash invariant).

## 11. Data Integrity and Error Handling Addendum — 3 November 2026

The November visual redesign values documented above are a historical description of that implementation and are superseded where they describe synthetic dashboard content. A focused correction pass now reads curriculum, fee, document, attendance, assignment, and timetable values from existing server data sources. Student curriculum is labeled as semester curriculum because the source does not establish each student's individual subject registrations. The Student and Faculty timetable views show empty states when no timetable rows exist. Faculty prescribed assignment hours and scheduled timetable hours are displayed as separate measures; unsupported room, workload-category, and attendance-policy claims were removed.

The operational database and `src/data/canonicalCurriculumManifest.ts` agree for USDS301: Theory, 2 credits. Prof. Jeicy Sahaya's active assignment records 4 weekly hours; the faculty timetable query returns zero entries. No operational curriculum or assignment records were changed.

The existing Yeti 404 presentation is reused for authenticated role-denied routes through Next.js `forbidden()` handling. Unknown module slugs continue through `notFound()`. The protected routes complete auth checks before streaming, and no test-only trigger, portal section, or workflow was added. Verification outcomes for this correction pass are recorded in the implementation task's consolidated report; historical test results above refer to the original redesign only.

The recorded operational database baseline at the start of this correction pass was 745,472 bytes, SHA-256 `49b56325bb4a0a7c3599df9c2bd82329cbaa632d7c757cb3ad18c8f055cd2236`. The final read-only hash check returned 749,568 bytes, SHA-256 `b40a1f89fef7b0fa0977503bd150fa40c4a6b34e961fc3a780481e3c93e07e07`. No migration, seed, test suite, or direct write to `prisma/dev.db` was run during this correction pass, but byte invariance cannot be confirmed; the size/hash difference remains unexplained and was not repaired.

## 12. Institutional Correction Pass Completion Addendum — 3 November 2026

The outstanding correction pass addressing 9 identified product and architectural defects has been fully implemented, verified against the isolated test database, and validated with complete regression suites:

1. **Elimination of Fabricated Dashboard Records:**
   - Removed imports of `RECENT_ACADEMIC_ACTIVITY`, `TODAY_ON_CAMPUS`, and `NOTICES_AND_CIRCULARS` from `src/components/dashboard/ExecutiveOverview.tsx`.
   - Replaced synthetic 3-column mock activity feeds with three authentic institutional consoles:
     - *Academic Standing & Term Calendar:* Documents AY 2026–27, Term I (Odd Semesters) in session, CBCS pattern, and University of Mumbai affiliation.
     - *System Architecture & Database Engine:* Documents SQLite transactional core with strict foreign keys (`onDelete: Restrict`) and portal boundary isolation.
     - *Official Circulars & Broadcasts:* Displays honest institutional state ("No Unread Campus Broadcasts") with verified links to administrative archives.

2. **Shared Notification Popover Mock Removal:**
   - Decoupled `src/components/common/NotificationPopover.tsx` from `NOTICES_AND_CIRCULARS` mock data.
   - Introduced dynamic `CampusNotification` interface with an honest default empty state ("No Unread Broadcasts") for zero mock broadcast leakage.

3. **Hardcoded Fallback Metric Removal:**
   - Eliminated hardcoded string fallbacks (`"11"`, `"7"`, `"12"`, `"14"`) in `ExecutiveOverview.tsx`.
   - All summary metric cards derive strictly from live database counts via `initialMetrics`, gracefully rendering `"0"` or `"—"` if queries are unavailable.

4. **Integrity Diagnostic False All-Clear Resolution:**
   - Enhanced `StudentRepository.diagnoseEnrolmentIntegrity()` to detect contradictory simultaneous active enrolments for the same student.
   - Restructured diagnostic pipeline to supply `diagnosticReport` with explicit status codes (`VERIFIED_CLEAN`, `ANOMALIES_DETECTED`, `DIAGNOSTIC_FAILED`).
   - If an error occurs during integrity verification, `ExecutiveOverview.tsx` displays an explicit amber warning box rather than a false green checkmark.

5. **Module Placeholder Mock Data Removal:**
   - Cleaned `src/components/modules/ModulePlaceholder.tsx`: removed `mockRecords` table rendering, table row filtering, simulated client alerts (`alert('Simulated Action...')`), and fake stats strips.
   - Subsystem placeholders now present clean institutional capability roadmaps and University of Mumbai architectural feature specifications. Preserved authentic Vasai West campus photography in facilities showcase.

6. **Enforced Exclusion of Library, Hostel, and Transport:**
   - Centralized `EXCLUDED_MODULE_SLUGS` (`library`, `hostel`, `transport`) in `src/lib/auth/roles.ts`.
   - Pre-authentication proxy check in `src/middleware.ts` rewrites to `/_not-found` with genuine HTTP 404 status before streaming begins.
   - Hardened `hasModuleAccess()` to strictly deny access for all roles including `SYSTEM_ADMIN`.

7. **Pre-Stream HTTP 403 / 404 Semantics via Next.js Proxy/Middleware:**
   - Addressed Next.js 16.4.2 Partial Prefetching / Cache Components streaming behavior where App Shell streaming flushes HTTP 200 headers prior to dynamic Server Component auth interrupts.
   - Migrated pre-stream boundaries into `src/middleware.ts` (Proxy):
     - For `/modules/:slug`: Unrecognized or institutionally excluded module slugs (`library`, `hostel`, `transport`) are rewritten before streaming to `/_not-found` with genuine **HTTP 404** status while preserving the Yeti 404 experience (`not-found.tsx` / `YetiErrorView.tsx`).
     - For `/portal/faculty` and `/portal/student`: Middleware executes a pre-stream role verification check against `/api/auth/verify-role`. Unauthorized roles (e.g. `STUDENT_VIEWER` requesting `/portal/faculty`, or `FACULTY_MEMBER` requesting `/portal/student`) are served a genuine **HTTP 403** response rendering the authentic Yeti access-denied view (`AccessDeniedView.tsx` / `YetiErrorView.tsx`).
     - Unauthenticated requests continue returning genuine **HTTP 307** redirect to `/login`.
     - Permitted administrative and portal access continues functioning normally with **HTTP 200**.
   - Verified with real HTTP client requests against a running production build (`next start -p 3008`).

8. **Yeti Cinematic Error Experience Preservation:**
   - Maintained shared canvas Yeti animation across `404 Not Found` (`src/app/not-found.tsx`) and `403 Access Denied` (`src/app/forbidden.tsx`, `AccessDeniedView.tsx`, `src/app/forbidden/page.tsx`).

9. **Regression & Isolation Verification:**
   - All 5 regression test suites passed with 100% success rate across isolated test suites (297 total assertions):
     - `test_portal_quality_and_authorization.ts`: 43/43 PASS
     - `test_m2a4_s3_workstream_1.ts`: 80/80 PASS
     - `test_m2a4_s3_workstream_2.ts`: 82/82 PASS
     - `test_student_portal_boundaries.ts`: 43/43 PASS
     - `test_targeted_correction_pass.ts`: 49/49 PASS
   - Production Build & Quality: `npx tsc --noEmit` passed with 0 errors; `npm run lint` passed with 0 errors; `npm run build` completed successfully.
   - Operational Database Hash Invariance: `prisma/dev.db` hash verified invariant at `bf742390c0cbee3ea46ef79e94d9559adcdf0bdfa544ff8b72ae9f80f8465f22` (749,568 bytes) before and after all test executions.

---

## 11. Targeted Acceptance Correction Pass (3 November 2026) Summary

Following an independent Codex audit review, an authorized targeted correction pass resolved six technical issues across HTTP status semantics, dashboard data authenticity, enrolment diagnostics, navigation indicators, centralized module exclusion, and regression coverage:

1. **Genuine HTTP 403 & 404 Semantics via Next.js Proxy/Middleware:**
   - Solved Next.js 16.4.2 Partial Prefetching / Cache Components streaming constraint: on matched routes, the static App Shell begins streaming headers (`HTTP/1.1 200 OK`) before dynamic Server Component auth interrupts can modify the response code.
   - Migrated pre-stream boundaries into `src/middleware.ts` (Proxy):
     - For `/modules/:slug`: Unrecognized or institutionally excluded module slugs (`library`, `hostel`, `transport`) are rewritten before streaming to `/_not-found` with genuine **HTTP 404** status while preserving the Yeti 404 experience (`not-found.tsx` / `YetiErrorView.tsx`).
     - For `/portal/faculty` and `/portal/student`: Middleware executes a pre-stream role verification check against `/api/auth/verify-role`. Unauthorized roles (e.g. `STUDENT_VIEWER` requesting `/portal/faculty`, or `FACULTY_MEMBER` requesting `/portal/student`) are served a genuine **HTTP 403** response rendering the authentic Yeti access-denied view (`AccessDeniedView.tsx` / `YetiErrorView.tsx`).
     - Unauthenticated requests continue returning genuine **HTTP 307** redirect to `/login`.
     - Permitted administrative and portal access continues functioning normally with **HTTP 200**.
   - Verified with real HTTP client requests against a running production build (`next start -p 3008`).

2. **Dashboard Data Authenticity & Metric Alignment:**
   - In `ExecutiveOverview.tsx`, aligned metric labels to exact underlying query semantics: changed "Enrolled Students" to "Registered Students" with caption "Student master records in database" (reflecting raw `prisma.student.count()`).
   - Term status updated to accurately reflect that active student enrolments are recorded exclusively in Semester I and Semester III cohorts (operational database contains 0 enrolments in Semester V).
   - Qualified Institutional Affiliation as "Configured CBCS syllabus guidelines and credit framework" to distinguish static curriculum frameworks from live student enrolments.
   - Updated Official Circulars & Broadcasts console to "Notice Integration Pending" with badge "Feed Unavailable", replacing unsupported claims of "No Unread Campus Broadcasts" / "All Clear".

3. **Enrolment Diagnostic Hierarchy & Status Verification:**
   - Fixed domain status mismatch in `StudentRepository.diagnoseEnrolmentIntegrity()`: checking `e.status === "ENROLLED"` (Enrolment model enum) rather than `e.status === "ACTIVE"` (Student model status).
   - Ensured catch block consistently reports failure with `code: "DIAGNOSTIC_FAILED"`.
   - Created dedicated regression suite (`scripts/test_targeted_correction_pass.ts`) verifying: (1) valid ENROLLED record baseline, (2) completed/inactive enrolment non-interference, (3) contradictory simultaneous active enrolments detection, and (4) simulated query failure reporting `DIAGNOSTIC_FAILED`.

4. **Navigation Indicator Cleanliness:**
   - Removed misleading static badges from `src/components/layout/Sidebar.tsx`:
     - Removed static `PAID` badge from the student fee ledger navigation item.
     - Removed static `FERPA` badge from the faculty class roster navigation item.

5. **Centralized Excluded-Module Enforcement:**
   - Centralized `EXCLUDED_MODULE_SLUGS = ["library", "hostel", "transport"] as const` and `isExcludedModule()` helper in `src/lib/auth/roles.ts`.
   - Hardened `hasModuleAccess()`:
     - Strictly returns `false` for `library`, `hostel`, and `transport` across ALL roles (including `SYSTEM_ADMIN`).
     - Strictly returns `false` for any unknown module slug across ALL roles.
     - Strictly restricts portal roles (`STUDENT_VIEWER`, `FACULTY_MEMBER`) from administrative modules.
     - Verified with 33 dedicated authorization matrix assertions covering all four roles and all excluded/unknown slugs.

6. **Regression Verification & Database Invariance:**
   - All 5 regression test suites pass with 100% success rate (297 total assertions):
     - `test_portal_quality_and_authorization.ts`: 43/43 PASS
     - `test_m2a4_s3_workstream_1.ts`: 80/80 PASS
     - `test_m2a4_s3_workstream_2.ts`: 82/82 PASS
     - `test_student_portal_boundaries.ts`: 43/43 PASS
     - `test_targeted_correction_pass.ts`: 49/49 PASS
   - Production Build & Code Quality: `npx tsc --noEmit` passed with 0 errors; `npm run lint` passed with 0 errors; `npm run build` completed successfully.
   - Operational Database Hash Invariance: `prisma/dev.db` verified 100% invariant before and after all test runs at SHA-256 `bf742390c0cbee3ea46ef79e94d9559adcdf0bdfa544ff8b72ae9f80f8465f22` (749,568 bytes).

---

## 12. Role-Specific Access Model Correction & Real HTTP Semantics (November 2026 Audit Response)

Following the comprehensive Codex audit review of the initial correction pass, this authoritative correction pass resolved the middleware allowlist regression, enforced role-specific access semantics, achieved authentic pre-stream HTTP status codes, and verified provenance for all dashboard and enrolment diagnostics.

### 12.1 Authoritative Role Access Model

| User Role | Supported Modules (13) | Settings (`/modules/settings`) | Faculty Portal (`/portal/faculty`) | Student Portal (`/portal/student`) | Excluded / Unknown Slugs |
|---|---|---|---|---|---|
| **SYSTEM_ADMIN** | **HTTP 200** (Full Access) | **HTTP 200** (Full Access) | **HTTP 307** (`/modules/faculty`) | **HTTP 307** (`/modules/students`) | **HTTP 404** (Genuine Not Found) |
| **ACADEMIC_ADMIN** (HOD) | **HTTP 200** (12 Modules) | **HTTP 403** (Forbidden, Yeti View) | **HTTP 307** (`/modules/faculty`) | **HTTP 307** (`/modules/students`) | **HTTP 404** (Genuine Not Found) |
| **FACULTY_MEMBER** | **HTTP 404** (Concealed Resource) | **HTTP 404** (Concealed Resource) | **HTTP 200** (Authorized Portal) | **HTTP 404** (Concealed Resource) | **HTTP 404** (Genuine Not Found) |
| **STUDENT_VIEWER** | **HTTP 404** (Concealed Resource) | **HTTP 404** (Concealed Resource) | **HTTP 404** (Concealed Resource) | **HTTP 200** (Authorized Portal) | **HTTP 404** (Genuine Not Found) |
| **Unauthenticated / Expired / Revoked** | **HTTP 307** (`/login`) | **HTTP 307** (`/login`) | **HTTP 307** (`/login`) | **HTTP 307** (`/login`) | **HTTP 307** (`/login`) |

### 12.2 Key Architectural & Functional Corrections

1. **Elimination of Middleware Module Regression:**
   - Removed the legacy 5-slug `VALID_MODULE_SLUGS` Set in `src/middleware.ts` that previously blocked 8 legitimate modules (`students`, `attendance`, `timetable`, `examinations`, `placements`, `facilities`, `calendar`, `notices`).
   - Derived all module routing from `SUPPORTED_MODULE_SLUGS` (`students`, `academics`, `faculty`, `attendance`, `timetable`, `examinations`, `finance`, `placements`, `facilities`, `calendar`, `notices`, `reports`, `settings`) in `src/lib/auth/roles.ts` as the single authoritative source of truth.
   - Restored unrestricted access for `SYSTEM_ADMIN` (all 13 modules) and `ACADEMIC_ADMIN` (12 academic modules).

2. **Pre-Stream HTTP 404 Concealment & Cross-Portal Semantics:**
   - Under Next.js 16.4.2 streaming (`cacheComponents: true`, `partialPrefetching: true`), Server Component `notFound()` or `forbidden()` cannot alter response headers once the static shell is flushed (rendering an HTTP 200 response with error body).
   - In `src/middleware.ts`, implemented pre-stream role verification via internal `/api/auth/verify-role`:
     - Cross-portal unauthorized access (`/portal/student` by faculty or `/portal/faculty` by students, direct and nested) is rewritten to `/_not-found` with `{ status: 404 }`, delivering the authentic branded Yeti 404 page inside a genuine HTTP 404 status header.
     - Student and faculty attempts to access administrative `/modules/*` (direct and nested) are rewritten to `/_not-found` with `{ status: 404 }`.
     - Academic Administrator attempts to access system-only `/modules/settings` receive a pre-stream `Response(forbiddenHtml, { status: 403 })`, delivering the authentic Yeti 403 page inside a genuine HTTP 403 status header.

3. **Administrator Portal Route Redirection:**
   - Administrators navigating to self-service portals (`/portal/student` or `/portal/faculty`) are seamlessly redirected (HTTP 307) to their respective administrative workspaces (`/modules/students` and `/modules/faculty`) without artificial access-denial errors, maintaining intuitive administrative navigation without inventing synthetic portal profiles.

4. **Genuinely Query-Derived Enrolment Breakdowns:**
   - Implemented `StudentRepository.getEnrolmentBreakdownSummary()` in `src/lib/dal/studentRepository.ts`, which dynamically queries database enrolments, academic years, and semesters.
   - Fully distinguishes `ENROLLED`, `COMPLETED`, `WITHDRAWN`, and `SUSPENDED` statuses.
   - Dynamically derives term distribution text (e.g. active academic year, active cohorts, and empty semesters) without any hardcoded counts or fixed semester claims.
   - Passed from `src/app/page.tsx` into `src/components/dashboard/ExecutiveOverview.tsx`.

5. **Diagnostic Scope Clarification & Non-Interference:**
   - Labeled specifically as *"Academic Placement Consistency & Active Enrolment Diagnostic"* (checking curricular placement hierarchies and detecting contradictory active enrolments).
   - Validated that historical, completed, withdrawn, and suspended records are strictly excluded from contradictory active checks.
   - Verified with isolated test fixtures covering clean baseline, completed historical records, withdrawn records, suspended records, and genuine contradictory active enrolments.

6. **Substantiated Institutional Claims:**
   - Qualified institutional framework statement as: *"University of Mumbai baseline guidelines & CBCS credit schemes (Configured in system curriculum; formal university circular verification pending)"*.
   - Maintained distinction between unconfigured external notification feeds and institutional notice records.

7. **Secured Internal Role-Verification API:**
   - In `src/app/api/auth/verify-role/route.ts`, eliminated internal identifiers (`userId`, `staffId`, `studentId`).
   - Returned strictly minimal `{ success: true, role }`.
   - Added `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`, `Pragma: no-cache`, and `Expires: 0` headers to all responses.

8. **Offline/Airgapped Production Build & Font Self-Hosting:**
   - Replaced Google Fonts external network fetching in `src/app/layout.tsx` with self-hosted `next/font/local` using Geist and Geist Mono WOFF2 font binaries in `src/app/fonts/`.
   - Eliminates external network dependency, ensuring reproducible offline and containerized production builds.

### 12.3 Verification Outcomes

- **Automated Regression Suites (373 / 373 Assertions Passing, 100%):**
  - `test_targeted_correction_pass.ts`: **125 / 125 PASSED** (All 13 supported modules, 4-role matrix, enrolment diagnostic non-interference with completed/withdrawn/suspended records, duplicate active detection, query-derived breakdown summary).
  - `test_portal_quality_and_authorization.ts`: **43 / 43 PASSED**.
  - `test_m2a4_s3_workstream_1.ts`: **80 / 80 PASSED**.
  - `test_m2a4_s3_workstream_2.ts`: **82 / 82 PASSED**.
  - `test_student_portal_boundaries.ts`: **43 / 43 PASSED**.
- **Real HTTP Client Suite (`scripts/test_real_http.cjs` against Next.js production build on port 3008):**
  - **60 / 60 HTTP assertions PASSED (100%)** verifying genuine wire status codes:
    - Unauthenticated, expired, revoked, and tampered sessions -> HTTP 307 to `/login`
    - System Administrator accessing all 13 supported modules -> HTTP 200
    - System Administrator accessing `/portal/student` -> HTTP 307 to `/modules/students`
    - System Administrator accessing `/portal/faculty` -> HTTP 307 to `/modules/faculty`
    - Academic Administrator accessing 12 academic modules -> HTTP 200
    - Academic Administrator accessing `/modules/settings` -> HTTP 403 (Yeti 403 verified)
    - Academic Administrator accessing `/portal/student` -> HTTP 307 to `/modules/students`
    - Academic Administrator accessing `/portal/faculty` -> HTTP 307 to `/modules/faculty`
    - Faculty Member accessing `/portal/faculty` -> HTTP 200
    - Faculty Member accessing `/portal/student` (direct & nested) -> HTTP 404 (Yeti 404 verified)
    - Faculty Member accessing administrative `/modules/*` (direct & nested) -> HTTP 404 (Yeti 404 verified)
    - Student Viewer accessing `/portal/student` -> HTTP 200
    - Student Viewer accessing `/portal/faculty` (direct & nested) -> HTTP 404 (Yeti 404 verified)
    - Student Viewer accessing administrative `/modules/*` (direct & nested) -> HTTP 404 (Yeti 404 verified)
    - Excluded modules (`library`, `hostel`, `transport`) -> HTTP 404 (Yeti 404 verified)
    - Unknown modules (`unknown-slug`, `sports`) -> HTTP 404 (Yeti 404 verified)
- **TypeScript & Linting:** `npx tsc --noEmit` passed with 0 errors; `npm run lint` passed with 0 errors (55 non-fatal React warnings).
- **Production Build:** `npm run build` compiled cleanly with 13/13 static and dynamic routes.
- **Operational Database Integrity:** `prisma/dev.db` verified 100% invariant at SHA-256 `fedff9a4a5e075a580594bf51faab3c7723100a0e7902e61994b4bf9e63554d6` (749,568 bytes).

---

## 13. Formal Closure of Milestone 2A.4 (18 November 2026)

On 18 November 2026, the comprehensive reconciliation and re-verification of the post-Codex correction pass was reviewed and accepted by institutional leadership and systems architecture:

- **Full Automated Baseline (433 / 433 Assertions Passing, 100%):**
  - All 5 isolated regression test suites: 373 / 373 PASS (`test_targeted_correction_pass.ts` [125], `test_m2a4_s3_workstream_1.ts` [80], `test_m2a4_s3_workstream_2.ts` [82], `test_portal_quality_and_authorization.ts` [43], `test_student_portal_boundaries.ts` [43]).
  - Real wire HTTP test suite: 60 / 60 PASS (`test_real_http.cjs` against production Next.js server on port 3008).
- **Code Quality & Build:** `npx tsc --noEmit` passed with 0 errors; `npm run lint` passed with 0 errors (55 non-fatal React warnings, 49 pre-existing); `npm run build` compiled all 13 routes cleanly in 15.5s.
- **Operational Database Integrity:** `prisma/dev.db` verified with SQLite engine checks (`PRAGMA integrity_check` = ok, `PRAGMA foreign_key_check` = 0 violations). All 4 user accounts, 13 students, 14 staff, and 6 teaching assignments are 100% intact.
- **Milestone 2A.4 Officially Closed:** The self-service portals milestone is formally complete and locked. Development proceeds to interactive faculty attendance mutations and finalization.

---

## 14. Workstream 1: Interactive Faculty Attendance Recording & Finalization Workflow (Completed 18 November 2026)

On 18 November 2026, following the formal closure of Milestone 2A.4, Workstream 1 was fully implemented, verified, and audited:

- **Complete Interactive Roll-Call Workflow:** Faculty members can launch roll-call attendance recording for any of their authorized teaching assignments via `RecordAttendanceModal` within `/portal/faculty?tab=attendance`.
- **Assignment Ownership & Server-Side Security:** `recordFacultyAttendanceSessionAction()` strictly validates teaching assignment ownership (`assignment.staffId === session.staffId`). Unauthenticated callers receive `UNAUTHORIZED`; non-faculty roles receive `FORBIDDEN`. Cross-faculty assignment submissions, invalid time boundaries (`endTime <= startTime`), and cross-cohort student tampering are completely blocked.
- **Draft Session Support & Atomic Persistence:** Supports `status: "DRAFT"` with `finalizedAt: null`. Subsequent edits update the session in place within an atomic database transaction without creating duplicate or orphan records.
- **Finalization Lock & Aggregate Recalculation:** Submitting with `status: "FINALIZED"` immutably locks the session (`finalizedAt: new Date()`). Any future overwrite attempt is strictly blocked with `SESSION_FINALIZED_LOCKED`. Student overall attendance rate (`attendanceRate`) is automatically updated following the standard formula: `(PRESENT + LATE) / (TOTAL - EXCUSED) * 100`.
- **Read-Only Historical Sheets & Auditable Administrative Corrections:** Archived sessions can be reviewed in `SessionDetailsModal` in Read-Only Mode. Cross-faculty inspection is strictly prohibited. Faculty cannot tamper with finalized records; modifications require Academic Admin credentials via `amendAttendanceRecordAction()`, which audits `amendedById`, `amendedAt`, and preserves amendment justification remarks.
- **Verification Baseline:**
  - Dedicated Workstream 1 suite (`scripts/test_faculty_attendance_workflow.ts`): **44 / 44 assertions passed (100%)**.
  - All 6 isolated regression suites: **417 / 417 assertions passed (100%)** (125 + 43 + 80 + 82 + 43 + 44 = 417), combining with 60 wire HTTP tests for 477 total verified assertions.
  - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
  - ESLint (`npm run lint`): **0 errors** (55 non-fatal pre-existing warnings).
  - Production build (`npm run build`): All 13 application routes compiled cleanly.
  - Operational database `prisma/dev.db` hash invariant: `ee2388aa38a5eb0e351779352a7573ae28ca1421c05311cfcb662d20a687e985` (749,568 bytes).

---

## 15. Workstream 2: Timetable Management & Live Schedule Integration (Completed 18 November 2026)

On 18 November 2026, Workstream 2 was fully engineered, verified, and audited:

- **End-to-End Conflict Detection Engine:** `TimetableRepository.validateAndCheckConflicts()` enforces strict server-side validation against duplicate exact slot allocations (`DUPLICATE_TIMETABLE_ALLOCATION`), faculty schedule overlaps (`FACULTY_SCHEDULE_CONFLICT`), facility room clashes (`ROOM_SCHEDULE_CONFLICT`), division cohort overlaps (`DIVISION_SCHEDULE_CONFLICT`), and cohort-wide schedule conflicts (`COHORT_SCHEDULE_CONFLICT`).
- **Relational Integrity Guarantees:** Validates entity consistency: `subject.semesterId === semester.id`, `division.semesterId === semester.id`, and `assignment.subjectId === subject.id`. Rejects invalid time ranges (`endTime <= startTime`) and non-standard day identifiers.
- **Administrative Timetable Management (`AttendanceView.tsx` Tab 3):** Administrative dashboard includes Day filters (Monday–Saturday) and Faculty instructor filters, slot provisioning modal, edit modal with conflict notifications, and safe cancellation (`cancelTimetableEntryAction`) that distinguishes clean deletion (`DELETED`) from soft cancellation (`CANCELLED`) for historical attendance preservation.
- **Faculty Portal Integration (`FacultyPortalView.tsx` Tab 3):** Displays only authenticated faculty slots (`getFacultySelfTimetable()`). Features Day vs. Weekly Grid toggle and direct **"Initiate Attendance"** action that pre-populates attendance roll-call with `timetableEntryId`. Server-side validation guarantees that attendance cannot be recorded on cancelled or cross-faculty timetable slots.
- **Student Portal Integration (`StudentPortalView.tsx` Tab 3):** Timetable entries derived strictly from student's active semester and division enrolment (`getStudentSelfTimetable()`). Displays subject code, title, faculty instructor, room, and time pills with honest empty states.
- **Automated Verification Baseline & Operational Integrity:**
  - Dedicated Workstream 2 suite (`scripts/test_timetable_workflow.ts`): **70 / 70 assertions passed (100%)**.
  - All 7 isolated regression test suites: **487 / 487 assertions passed (100%)** (125 + 43 + 80 + 82 + 43 + 44 + 70 = 487), combining with 60 wire HTTP tests for **547 total verified assertions**.
  - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
  - ESLint (`npm run lint`): **0 errors** (55 non-fatal pre-existing warnings).
  - Production build (`npm run build`): All 13 application routes compiled cleanly.
  - Operational database `prisma/dev.db`: Exactly **0 timetable entries** (`TimetableEntry: 0`). Referential integrity confirmed (`PRAGMA integrity_check` = `ok`, `PRAGMA foreign_key_check` = `[]`). File size invariant at 749,568 bytes, current SHA-256 `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48`. (Note: Since no separate pre-Workstream snapshot was preserved, byte-for-byte historical comparison against the earlier `ee2388aa` record cannot be independently established; application record counts and integrity are 100% verified).
  - Status: Workstream 2 is functionally complete and accepted.

---

## 16. Administrative Authorization Hardening, Settings Separation & Deletion Audit (Completed 18 November 2026)

On 18 November 2026, a comprehensive authorization hardening pass was executed across the administrative hierarchy, module accessibility, and entity lifecycle boundaries:

- **Executive Administrative Hierarchy (Principals & HOD):**
  - Clarified and formalized dual Principal executive authority under \SYSTEM_ADMIN\ (Miss Ragini and Pramod Sir) as co-equal system administrators possessing ultimate institutional privileges (\ADMIN_ALL\, \DELETE_ACADEMICS\, \MANAGE_USERS\, \MANAGE_OPERATIONAL_SETTINGS\).
  - Confined Head of Department authority under \ACADEMIC_ADMIN\ (Khushali Sharma) strictly to academic operations without permanent deletion, user administration, or audit log tampering privileges.
  - Documented that neither Principal has an active account in \prisma/dev.db\; prepared non-executing onboarding specification requiring verified institutional email credentials before account creation.

- **HOD Operational Settings Separation:**
  - Introduced granular permission \MANAGE_OPERATIONAL_SETTINGS\ granted to \SYSTEM_ADMIN\ and \ACADEMIC_ADMIN\.
  - Re-routed module authorization for \/modules/settings\ to require \MANAGE_OPERATIONAL_SETTINGS\ or \ADMIN_ALL\.
  - Partitioned server actions: HOD can invoke \getAcademicCalendarSettingsAction()\ to manage academic calendars, terms, and batches. Security-critical actions (\getUserAccountsAdminAction\, \getSystemHealthAndBackupsAction\, \getSystemAuditLogsAction\) remain strictly fail-closed under \ADMIN_ALL\, returning \FORBIDDEN\ for HOD.
  - \SettingsView.tsx\ renders role-aware operational workspace: HOD sees only the Academic Years tab and an informational scope banner, with health, user administration, and audit tabs completely suppressed.

- **Entity Deletion Boundaries & Historical Retention Safeguards:**
  - Introduced \DELETE_ACADEMICS\ permission restricted solely to \SYSTEM_ADMIN\. Replaced \MANAGE_ACADEMICS\ on \deleteDivisionAction\.
  - Division deletion blocked if enrolled students exist (\DIVISION_IN_USE\).
  - Staff deletion blocked if historical teaching assignments or attendance sessions exist (\STAFF_HAS_HISTORICAL_RECORDS\).
  - Student deletion blocked if historical fee invoices, attendance records, or assessment entries exist (\STUDENT_HAS_HISTORICAL_RECORDS\).
  - Teaching assignment removal blocked if timetable entries exist (\ASSIGNMENT_HAS_TIMETABLE_DEPENDENCY\).

- **Automated Verification Baseline & Operational Integrity:**
  - Dedicated hardening suite (`scripts/test_administrative_hierarchy_and_deletion_boundaries.ts`): **116 / 116 assertions passed (100%)** (70 permission/hierarchy model + 41 authenticated server action invocations + 5 database retention safeguards).
  - All 8 isolated regression test suites: **603 / 603 assertions passed (100%)** (43 + 80 + 82 + 43 + 125 + 44 + 70 + 116 = 603).
  - Real wire HTTP test suite (`scripts/test_real_http.cjs`): **60 / 60 assertions passed (100%)** on Next.js 16.4.6 production build.
  - Combined verified regression baseline: **663 assertions**.
  - Operational database `prisma/dev.db` SHA-256 invariant: `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48` (749,568 bytes, `PRAGMA integrity_check` = `ok`, `foreign_key_check` clean).

### Workstream 3: Institutional Notices & Broadcasts (Completed: Stages 1, 2, 2.1, 3A & 3B)
- **Stage 1: Database Models & Relations (`prisma/schema.prisma`):**
  - Added models: `NoticeSequence`, `InstitutionalNotice`, `NoticeAcknowledgement`, `NoticeReadReceipt`.
  - Reverse relations established on `Department`, `Programme`, `Staff`, and `UserAccount`.
  - SQLite compatibility enforced via string representation and application union guards.
  - Audit trail integrity enforced via `onDelete: Restrict` on acknowledgements and read receipts.
  - Validated partial expression unique index `idx_institutional_notice_latest` on `COALESCE("rootNoticeId", "id") WHERE "isLatest" = 1`.
- **Stage 2: Repository, Business Service & Data Access Layer:**
  - Implemented `src/lib/dal/noticesRepository.ts`: Typed data access layer providing draft persistence, sequence allocation, published notice queries, revision logs, archival, expired notice audit, and scoped recipient analytics.
  - Implemented `src/lib/services/noticesService.ts`: Domain service enforcing role permissions, uninvented author snapshots, atomic sequential publication, corrigendum revision workflows with collision prevention, fine-grained audience scoping, idempotent read receipts, and explicit acknowledgements.
- **Stage 2.1: Institutional Correctness, Authorization & Final Closeout Validation:**
  - Validated Khushali Sharma's confirmed HOD responsibilities across Administrative & Student Affairs (`ADM`), Technology (`TC`), and all B.Sc. programmes in Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`), with strict boundaries isolating unrelated hospitality programmes and departments.
  - Formalized campus-wide recipient contract: administrative accounts are governance issuers and excluded from recipient acknowledgement obligations (`ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT`), preserving `pendingCount = eligibleRecipientCount - acknowledgedCount`.
- **Stage 3A: Secure Server Actions & Administrative Notices Workspace:**
  - Implemented `src/lib/actions/notices.ts`: Server actions enforcing authentication and role guards (`MANAGE_ACADEMICS` / `ADMIN_ALL`) for draft creation, updates, deletion, atomic publication, corrigendum revisions, compliance archival, acknowledgement reporting, revision lineage, and dynamic audience options.
  - Implemented administrative workspace in `src/components/modules/notices/`:
    - `NoticesView.tsx`: Main administrative dashboard with summary KPI cards (Active Circulars, Drafts in Preparation, Acknowledgement Audits, Archived Ledger), status tabs (`All Notices`, `Published`, `Drafts`, `Archived`), keyword search, and multi-tier filters (category, priority, target audience).
    - `NoticeFormModal.tsx`: Create and update draft circulars with real dynamic department and programme options.
    - `PublishConfirmModal.tsx`: Official publication confirmation and immediate display of allocated circular number.
    - `RevisionModal.tsx`: Official corrigendum revision with mandatory justification, auto-superseding predecessor and generating `-R{version}` identifier.
    - `ArchiveConfirmModal.tsx`: Compliance archival with mandatory justification and audit preservation.
    - `AcknowledgementReportModal.tsx`: Real-time compliance breakdown with cohort denominator, read receipts, verified acknowledgements, pending counts, and searchable recipient table.
    - `RevisionHistoryModal.tsx`: Visual timeline chain displaying linear corrigenda lineage.
    - `NoticeDetailModal.tsx`: Official institutional circular sheet with formal letterhead layout, circular ref, and uninvented author sign-off.
  - Wired into `src/components/modules/ModulePlaceholder.tsx` for route `/modules/notices`.
  - Enforced permission boundaries: `SYSTEM_ADMIN` and `ACADEMIC_ADMIN` have full management access, while `FACULTY_MEMBER` and `STUDENT_VIEWER` are denied access and pre-stream concealed with Yeti 404.
- **Stage 3B: Student & Faculty Notice Feeds, Circular Acknowledgements and Live Notification Bell:**
  - Implemented recipient server actions in `src/lib/actions/notices.ts` (`getRecipientNoticesAction`, `getRecipientNoticeDetailAction`) with strict audience matching, department/programme scoping, non-expiry, and superseded revision detection.
  - Implemented shared `RecipientNoticeDetailModal.tsx` in `src/components/modules/portal/` with formal letterhead, automatic read-receipt dispatch on open, and explicit mandatory acknowledgement workflow with `campusos:notice-state-changed` event dispatch.
  - Integrated Student Portal notice feed at `/portal/student?tab=notices` in `StudentPortalView.tsx` with 4 KPI cards, filter/search bar, card list with status pills, and Overview tab compliance alert banner for pending acknowledgements.
  - Integrated Faculty Portal notice feed at `/portal/faculty?tab=notices` in `FacultyPortalView.tsx` with 4 KPI cards, faculty audience scoping, and Overview tab compliance alert banner.
  - Connected live notification bell in `TopBar.tsx` and `NotificationPopover.tsx` with separate badges for unread circulars and pending acknowledgements, event-driven live update, and role-aware deep routing.
- **Verification Baseline Expansion:**
  - Dedicated Stage 3B recipient test suite (`scripts/test_stage_3b_portal_notices.ts`): **90 / 90 assertions passed (100%)**.
  - Combined isolated regression harness (11 suites in `scripts/run_isolated_regression_suite.mjs`): **746 / 746 assertions passed (100%)**.
  - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
  - ESLint (`npm run lint`): **0 errors** (53 warnings, improved from 55 baseline, 0 new warnings).
  - Next.js Production Build (`npm run build`): Compiled cleanly in 18.3s with all routes verified.
  - Operational database verification: Historical pre-notices-migration reference backup preserved at 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (`prisma/dev.db.pre_notices_migration.bak`). Current post-migration accepted operational development database (`prisma/dev.db`) verified 100% byte-for-byte invariant at 851,968 bytes, SHA-256 `f1a93d6d0b4c9031e4449d814a977d601cf58fd0b43cf7f1c0ac44c05d112e9b`.
  - Git working-tree audit: Strictly zero commits, resets, stashes, or pushes. Production PostgreSQL deployment remains pending.

### Workstream 4: Institutional Timetable Scheduling & Faculty Workload Engine (Master Blueprint Version 2.1 Completed 21 November 2026)
- **Current Architecture Audit & Ground-Truth Verification:**
  - Verified existing Prisma models: `TimetableEntry`, `TeachingAssignment`, and `AttendanceSession` linking directly to `Semester`, `Division`, `Subject`, and `Staff`.
  - Verified DAL `src/lib/dal/timetableRepository.ts`: 424 lines implementing `getTimetable`, `validateAndCheckConflicts` (enforcing 7 conflict validations: time range, division/semester match, subject/semester match, assignment match, duplicate allocation, faculty clash, division cohort clash, semester cohort clash, and room collision), `createTimetableEntry`, `updateTimetableEntry`, and `cancelTimetableEntry`.
  - Reconciled lifecycle states: Database stores `ACTIVE` and `CANCELLED`. If unreferenced by attendance, slots are hard-deleted (`DELETED`); if referenced by conducted attendance sessions, slots are soft-cancelled (`CANCELLED`) to preserve statutory attendance audit trails.
  - Verified existing UI in `src/components/modules/attendance/AttendanceView.tsx` under the `timetable` tab, rendering day card columns (Mon–Sat), day and faculty filters, Add Slot Modal, Edit Slot Modal, and live conflict feedback banners.
  - Verified existing automated test suite `scripts/test_timetable_workflow.ts`: **70 / 70 assertions passing (100%)**.
- **Identified Operational Gap & Missing Capabilities:**
  - Operational void: 0 timetable records in `prisma/dev.db` despite 3 departments, 7 programmes, 34 semesters, 57 subjects, 20 divisions, and 14 staff members.
  - Practical batch reality: Current schema lacks a `batch` column; division-level scheduling is verified, but sub-division practical batches are deferred as a future capability requiring HOD data confirmation.
  - Unstructured room modeling: Room locations are free-text strings without normalized registry validation; non-destructive normalizer planned with zero database migrations.
  - Un-opinionated workload engine: Pure mathematical aggregator planned with `policyThreshold: null` and `status: "NOT_CONFIGURED"` fallback; zero hardcoded caps.
  - HOD import architecture: 10-step staging, mapping, validation, and reconciliation workflow documented as a future integration milestone.
- **Master Blueprint Deliverable:**
  - Formally consolidated Version 2.1 in `docs/WORKSTREAM_4_MASTER_IMPLEMENTATION_BLUEPRINT.md`. Stage 4A holds at owner review gate.

---

## 17. Dated Product Baseline Re-Alignment (21–22 November 2026)

### Historical Audit Baseline (Preserved for Audit Trail Integrity)
- **Baseline Date:** October 19, 2026
- **Git Commit:** `master` @ `f894e9ec1d6e72b82108ea5b6298a758b64292f3`
- **Database Schema:** 29 tables, SQLite `prisma/dev.db` (749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`)
- **Historical Gaps Recorded:** Notices, Attendance, Exams, and Settings existed as active preview prototypes; student portal lacked circular feeds.

### Current Accepted Operational Baseline
- **Audit Date:** 22 November 2026
- **Git Branch:** `main` (Accepted baseline commit `5a50dab0259cdb6dc6c49b73faa61303164f5f33`; Current HEAD `a86912c6282979f1c57750b3b085c2b94220ac05`, ahead 7 commits locally, 0 remote pushes)
- **Operational Development Database (`prisma/dev.db`):** 34 tables (expanded from 33 via migration `20261122153000_add_institutional_deletion_requests`), 876,544 bytes, active runtime SHA-256 `5ef1cfcf486f20530c3a35158bf347c79a84f167d0cd4ea6b192f84871fd3bbf` (contains all 13 students, 14 faculty, 20 divisions, 5 notices, 2 fee invoices, and active `InstitutionalDeletionRequest` table; historical fingerprints `4476f925...`, `1330b5c3...`, `5e7e8308...`, and `f1a93d6d...` preserved in canonical ledger `docs/PROJECT_COMMIT_LEDGER.md`). Note: this is the local operational development database, not a production database.
- **Pre-Migration Backup (`prisma/dev.db.pre_notices_migration.bak`):** 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (Preserved intact).
- **Workstream 3 Closure:** Formally closed with 100% verified evidence (814 total assertions: 751 isolated + 63 HTTP wire; 0 TypeScript errors). Note on commit provenance: `src/lib/services/noticesService.ts` was captured in Commit 6 (`a86912c`) due to untracked selective staging in Commit 1.
- **Workstream 4 Status & Evolution:**
  - *Stage 4A (Faculty Workload Engine):* Complete. Verified by 50/50 passing tests in `tests/workload_service.test.ts`.
  - *Stage 4B (Administrative Timetable Matrix Grid & Workload Presentation):* Complete. Verified by 59/59 passing tests in `tests/timetable_workspace.test.ts`.
  - *Stage 4C (Student & Faculty Portal Viewports):* Formally accepted by owner with documented limitations (`docs/STAGE_4C_FORMAL_OWNER_ACCEPTANCE.md`). Verified by 40/40 passing tests in `tests/portal_viewports.test.ts`. Automated browser DOM/E2E coverage was not established.
  - *Stage 4D (Faculty Timetable-to-Attendance Integration):* Fully implemented, live UX tested by owner, and verified. Delivers direct 1-click attendance launch from weekly timetable matrix in `FacultyWeeklyTimetableMatrix.tsx` wired into `FacultyPortalView.tsx`. Ineligible slots disabled with tooltip, active current-day slots prefill timetable slot ID, time bounds, date, and session type into attendance sheet modal. Zero schema mutations, staff row-level ownership enforced, compound uniqueness `@@unique([timetableEntryId, sessionDate])` preserved. Verified by 26/26 tests in `tests/timetable_attendance_bridge.test.ts`. Full closeout: `docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md`.
  - *Test Scope Classification:* The unified 175 passing tests across Workstream 4 are isolated unit, service, fixture, mock-callback, in-memory SQLite, and static AST/algorithmic checks. Replacing live database hash assertions with pre/post-test invariance assertions (`devDbBeforeHash === devDbAfterHash`) was an explicit assertion modification to support legitimate administrative testing without false failures.
- **Stage 4A, 4B, 4C & 4D Implementation Details:**
  - *Stage 4A:* Pure mathematical workload service (`src/lib/services/workloadService.ts`) and secured server actions (`src/lib/actions/workloadActions.ts`) implementing 7 deterministic classification outcomes (CAT-01 through CAT-07), fail-closed HOD departmental tenancy, authoritative completeness tamper-proofing, and division-null invariants. Verified by 50/50 passing tests in `tests/workload_service.test.ts`.
  - *Stage 4B:* Weekly timetable matrix grid (`src/components/modules/attendance/TimetableMatrixGrid.tsx`), view switcher (`TimetableViewToggle.tsx`), administrative workload report presentation (`FacultyWorkloadPanel.tsx`), and layout math engine (`timetableLayout.ts`). Features continuous time positioning, dynamic bounds expansion (08:00–18:00 default), side-by-side overlap resolution, grounded room suggestions (strictly derived from loaded entries, no invented registries), and neutral pending completeness handling. Verified by 59/59 passing tests in `tests/timetable_workspace.test.ts`.
  - *Stage 4C:* Student & Faculty portal viewports. Enhanced `StudentPortalView.tsx` with dedicated `StudentTodayScheduleWidget.tsx` (explicit Asia/Kolkata campus timezone determination, Sunday non-instructional day representation, live midnight day transition, chronological sorting, continuous half-open interval live session status [Upcoming, In Progress, Completed, Scheduled], cancelled slot exclusion, grounded room display) and `FacultyPortalView.tsx` with instructor-specific `FacultyWeeklyTimetableMatrix.tsx` (dual matrix/list view, continuous coordinates, concurrent lab side-by-side overlap distribution, cross-programme teaching commitments display, preserved card-list roll-call action, strict 0-attendance-button boundary in matrix grid).
  - *Stage 4D:* Faculty timetable-to-attendance launch integration. File inventory:
    - *Application Source Changes:* `src/components/modules/portal/FacultyPortalView.tsx`, `src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx`, `src/lib/actions/portalFaculty.ts`.
    - *Existing Documentation Updates:* `CAMPUSOS_PRODUCT_AUDIT.md`, `docs/campusos_real_erp_blueprint_and_roadmap.md`.
    - *Newly Created Files:* `tests/timetable_attendance_bridge.test.ts` (26 tests), `docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md`, `docs/STAGE_4D_PRE_IMPLEMENTATION_REVIEW.md`, `docs/PROJECT_COMMIT_LEDGER.md`.
- **Current Operational Realities vs Historical Statements:**
  1. *Institutional Notices:* Now fully operational and verified in both administrative workspace (`/modules/notices`) and recipient portals (`/portal/student`, `/portal/faculty`), with 5 notice records in `dev.db`.
  2. *Timetable Scheduling & Attendance:* Live timetable slots (USDS301, etc.) and linked finalized attendance sessions exist in `dev.db`, actively created and verified during owner interactive testing. Complete 175-test Workstream 4 suite passes with zero failures.
  3. *Unimplemented Operational Modules:* Examinations, Placements, and Facility booking remain in prototype preview. Hostel, Library, and Transport modules are permanently outside the approved institutional scope of the CampusOS ERP project. Hospitality internship tracking remains a curriculum proposal requiring institutional approval.

---

## 18. Institutional Deletion Request & Principal Approval Workflow (Completed 22 November 2026)

- **Two-Person Administrative Authorization & Governance Hierarchy:**
  - Enforced CampusOS institutional authority hierarchy:
    1. **Level 1 — System Admin (Principal):** Highest authority. Holds sole institutional authority to execute permanent record deletions directly and approve or reject deletion requests submitted by Department Administrators.
    2. **Level 2 — Academic Admin (Head of Department, Khushali Sharma):** Holds unrestricted operational access across all departments, but cannot independently execute permanent record deletions. Can submit deletion requests with mandatory justification reasons. Self-approval is strictly prevented.
- **Database Schema & Data Model:**
  - Added model `InstitutionalDeletionRequest` with lifecycle fields: `id`, `entityType` (`STUDENT`, `STAFF`, `DIVISION`), `targetRecordId`, `targetRecordSummary`, `reason`, `requesterId`, `createdAt`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `reviewerId`, `reviewedAt`, `decisionNote`, `executionSuccess`, `executionOutcome`.
  - Target record ID deliberately maintains an independent identity without cascading foreign-key deletion, ensuring complete request and decision history survives permanent removal of the target record.
  - Reverse relations registered on `UserAccount` (`requestedDeletions`, `reviewedDeletions`).
  - Durable migration created at `prisma/migrations/20261122153000_add_institutional_deletion_requests/migration.sql`.
- **Data Access & Domain Service Architecture:**
  - Implemented `src/lib/dal/deletionRequestRepository.ts`: Typed repository for creating requests, finding pending requests by target, listing with role-based scoping, and persisting decisions.
  - Implemented `src/lib/services/deletionRequestService.ts`:
    - `inspectTargetEntity`: Inspects existence, summary, and statutory retention safeguards (`STUDENT_HAS_HISTORICAL_RECORDS`, `STAFF_HAS_HISTORICAL_RECORDS`, `DIVISION_IN_USE`).
    - `submitRequest`: Enforces `ACADEMIC_ADMIN`/admin check, non-empty reason ($\ge 5$ chars), prevents duplicate pending requests, blocks submission if target has retention dependencies.
    - `listRequests`: Scopes visibility strictly by role—Principal views institution-wide; HOD views only requests they authored.
    - `approveRequest`: Enforces `SYSTEM_ADMIN`, rejects self-approval, revalidates target existence and retention safeguards at execution time, and executes underlying deletion via DAL methods without false reporting.
    - `rejectRequest`: Enforces `SYSTEM_ADMIN`, mandates decision note ($\ge 3$ chars), and records formal rejection preserving the target record.
- **Secure Server Actions Layer (`src/lib/actions/deletionRequests.ts`):**
  - `submitDeletionRequestAction`, `listDeletionRequestsAction`, `approveDeletionRequestAction`, `rejectDeletionRequestAction`, `inspectTargetEntityAction`.
- **User Interface Integration:**
  - `DeletionRequestModal.tsx`: Common institutional modal with target details, live retention check, clear non-immediate deletion notice, and character validation.
  - `DeletionRequestsManagementPanel.tsx`: Full administrative governance panel mounted in `SettingsView.tsx` under the `"DELETION_REQUESTS"` tab.
  - Action triggers: "Request Deletion" button displayed for `ACADEMIC_ADMIN` and "Delete" button for `SYSTEM_ADMIN` in `StudentsView.tsx`, `FacultyView.tsx`, and `AcademicsView.tsx`.
- **Verification Baseline:**
  - Dedicated workflow suite (`scripts/test_deletion_request_workflow.ts`): **24 / 24 assertions passed (100%)**.
  - Global Search security suite (`scripts/test_global_search_security.ts`): **40 / 40 assertions passed (100%, 0 unimplemented)**.
  - Full isolated regression suite (`scripts/run_isolated_regression_suite.mjs all`): **13 / 13 suites passed cleanly (930 total assertions)**.
  - Static typing & linting: `npx tsc --noEmit` (**0 errors**); `npm run lint` (**0 errors**, 53 pre-existing warnings).
  - Database baselines: `prisma/dev.db` operational baseline migrated to **876,544 bytes**, SHA-256 `5ef1cfcf486f20530c3a35158bf347c79a84f167d0cd4ea6b192f84871fd3bbf`; immutable reference backup `prisma/dev.db.pre_notices_migration.bak` (**749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) verified 100% invariant.
  - Runtime defect remediation: Successfully resolved 3 post-implementation issues: (1) deployed `InstitutionalDeletionRequest` migration to operational runtime; (2) corrected student relation query to traverse `enrolments -> programme -> department` rather than invalid direct scalar relations; (3) deployed centralized error sanitization across DAL, services, server actions, and UI components to prevent leaking Prisma/Turbopack internals. Verified live end-to-end with owner browser testing.

---

## 19. Milestone 2B: Academic Calendar Implementation (Completed 23 November 2026)
- **Core Architecture & Scoping:**
  - Institutional model `AcademicEvent` with scope governance: `INSTITUTION_WIDE`, `DEPARTMENT_SCOPED`.
  - Principal administrative creation, modification, and deletion request integration.
  - Dedicated student & faculty recipient portal calendar integration with localized date navigation and category filtering.
- **Verification:** 58/58 passing assertions in `scripts/test_academic_calendar.ts` and 53/53 in `scripts/test_portal_calendar_integration.ts`.

---

## 20. Milestone 2C: Examination Administration, Faculty Assessment Grading, HOD Moderation & Result Compilation Engine (Phases 1, 2, 3 & 4 Completed 24 November 2026)
- **Phase 1: Backend Foundation & Relational Hardening:**
  - Division-level assessment isolation via `AssessmentDivisionSubmission`.
  - Append-only immutable audit trail via `AssessmentDivisionLifecycleAudit` protected by SQLite database-level triggers.
  - Operation-level idempotency via `AssessmentSubmissionIdempotency` caching successful completions.
  - Upfront CAS write serialization and transaction-isolated authoritative cohort verification.
  - Non-destructive HOD moderation preserving original instructor scores and logging `AssessmentRevisionAudit`.
  - Institution-wide HOD authority and Principal-only result publication boundary.
  - Verified: **51 / 51 tests passed** in `scripts/test_milestone_2c_phase1.ts`.
- **Phase 2: Faculty Assessment Grading Interface & Workflow:**
  - Standalone `FacultyGradingWorkspace.tsx` component mounted under "Assessment & Grading" tab in `FacultyPortalView.tsx`.
  - Interactive grading sheet with live score bounds checking ($0 \le \text{mark} \le \text{maxMarks}$).
  - Assessment status taxonomy: `ENTERED`, `ABSENT`, `EXEMPT`, `WITHHELD`, `MEDICAL_LEAVE`.
  - Incomplete submission review modal preventing partial cohort submissions.
  - Lockout on `SUBMITTED` and `APPROVED` batches; reopening alert banner with HOD justification.
  - Verified: **80 / 80 tests passed** in `scripts/test_milestone_2c_phase2.ts`.
- **Phase 3: HOD Assessment Moderation & Division Approval Workspace:**
  - Modernized `ExaminationsView.tsx` into a comprehensive administrative examination workspace with 5 core tabs: Overview & Metrics, Division Submissions, HOD Moderation Workspace, Sessions & Schedules, and Grade Cards & Publication Gate.
  - Institution-wide HOD visibility across all academic programmes and departments.
  - Dense submissions data table with full session, programme, semester, subject, division, and status filtering plus live search.
  - Student-level moderation sheet: authoritative cohort roster comparison of original faculty marks (`marksObtained`, locked) with moderated marks (`moderatedMarks`), net delta calculation, and individual `AssessmentRevisionAudit` inspection drawer.
  - Mandatory justification reason (min 5 characters) for all moderation adjustments and batch reopening.
  - Strict lifecycle transition enforcement: `DRAFT → SUBMITTED → MODERATED → APPROVED`. Batches cannot be approved without completing moderation.
  - Complete batch lifecycle history modal inspecting all `AssessmentDivisionLifecycleAudit` events.
  - Verified: **55 / 55 tests passed** in `scripts/test_milestone_2c_phase3.ts`.
- **Phase 4: Result Calculation & Compilation Engine:**
  - Reusable deterministic calculation engine in `src/lib/services/resultCompilationService.ts` consolidated directly with DAL `ExamRepository.calculateSessionResults`.
  - Strict division approval gating: official compilation blocked (`DIVISION_BATCHES_UNAPPROVED`) unless all contributing division batches have `status === 'APPROVED'`.
  - Pre-flight readiness validator (`validateSessionCompilationReadiness`) discovering missing, draft, submitted, and moderated batches across cohort divisions.
  - Deterministic 10-point CBCS grading ($\ge 80\% \to \text{O (10)}, 70-79.99\% \to \text{A+ (9)}, 60-69.99\% \to \text{A (8)}, 55-59.99\% \to \text{B+ (7)}, 50-54.99\% \to \text{B (6)}, 45-49.99\% \to \text{C (5)}, 40-44.99\% \to \text{D (4)}, < 40\% \to \text{F (0)}$) and zero-safe weighted SGPA arithmetic $\text{SGPA} = \frac{\sum (C_i \cdot \text{GP}_i)}{\sum C_i}$.
  - ATKT classification: 0 fails $\implies \text{PASSED}$, $1 \le \text{fails} \le \text{atktThreshold} \implies \text{ATKT}$, $> \text{atktThreshold} \implies \text{FAILED}$.
  - Absent and withheld handling: `ABSENT` $\implies$ Grade Point 0, Grade `Ab`, counted as failed subject; `WITHHELD` $\implies$ Subject and overall status `WITHHELD`.
  - Non-hardcoded 6 institutional policy configurations with strict validation (`POLICY_UNCONFIGURED` rejection if unconfigured): (1) Separate passing heads, (2) Programme-specific component weights, (3) ATKT threshold, (4) Publication authority role, (5) Cumulative CGPA computation, (6) Strict grace marks mandate (`NONE` default anti-fabrication).
  - Optimistic concurrency control via `calculationVersion` auto-incrementing on recalculation; atomic rollback on any failure.
  - Post-publication amendment auditing via immutable `ExamResultAmendmentAudit`.
  - Student portal confidentiality: student endpoints and gradecards strictly filter by `approvalStatus === 'PUBLISHED'`, keeping drafts, moderation notes, and unpublished summaries confidential.
  - Verified: **84 / 84 tests passed** in `scripts/test_milestone_2c_phase4.ts`.

---

## 19. Milestone 2C Security Closure & Milestone 2D Academic Progression (Completed 24 November 2026)

### 19.1 Milestone 2C Security Provenance Enforcement
- **Elimination of Untrusted Client Policy:** Removed browser-supplied policy authority from official result compilation in `compileSessionResultsAction`.
- **Fail-Closed Governance:** Official result compilation strictly fails closed (`code: "POLICY_UNCONFIGURED"`) until formal statutory ratification by the Academic Council.
- **Provisional Simulation Delineation:** Draft simulation runs (`allowProvisionalUnapproved: true`) are segregated for review only and cannot produce publishable official grade cards.
- **UI Policy State:** `ExaminationsView.tsx` updated to explicitly label compilation policy as `UNRATIFIED PROTOTYPE POLICY TEMPLATE (Academic Council Ratification Pending)`.
- **Database Forensic Reconciliation:** Hash transition (`7a8448...` $\to$ `311109...`) classified as `UNEXPLAINED HISTORICAL FINGERPRINT TRANSITION` with zero row alterations.

### 19.2 Milestone 2D Academic Progression & Semester Lifecycle Engine
- **Dedicated Progression Engine (`src/lib/services/academicProgressionService.ts`):**
  - Deterministic evaluation lifecycle: `ELIGIBLE`, `AWAITING_DECISION`, `AWAITING_POLICY`, `APPROVED`, `COMPLETED`, `DETAINED`, `SPECIALLY_AUTHORIZED`.
  - Clean Pass: Candidate with published `PASSED` exam result evaluated as `ELIGIBLE` for semester advancement.
  - Results Pending: Candidate with unpublished exam evaluated as `AWAITING_DECISION`.
  - Policy Boundary (ATKT): Candidate with backlogs evaluated as `AWAITING_POLICY`. Zero invented ATKT thresholds or passing rules.
  - Disciplinary: Suspended or inactive candidate evaluated as `DETAINED`.
  - Final Semester: Student completing curriculum flagged as Curriculum Complete (Graduation review required).
- **Transactional Advancement (`executeCohortProgression`):**
  - Executes atomically in `prisma.$transaction`.
  - Archives prior active enrolment as `COMPLETED`.
  - Generates new destination enrolment as `ENROLLED`.
  - Historical records strictly preserved: prior enrolments are never overwritten or deleted.
  - Idempotency: Repeated progression executions do not generate duplicate rows.
  - Rejects skipping curriculum semesters (`INVALID_SEMESTER_SEQUENCE`).
  - Rejects destination divisions from mismatched semesters (`DIVISION_SEMESTER_MISMATCH`).
  - Enforces destination division capacity (`DIVISION_CAPACITY_EXCEEDED`).
- **Division Transfer (`transferStudentDivision`):**
  - Permits intra-semester division rebalancing with capacity check.
  - Rejects cross-semester division transfers (`CROSS_SEMESTER_DIVISION_MISMATCH`).
- **Authority Model:**
  - `SYSTEM_ADMIN` (Principal) and `ACADEMIC_ADMIN` (HOD Khushali Sharma) hold institution-wide progression authority across all departments.
  - `FACULTY_MEMBER` and `STUDENT_VIEWER` strictly blocked (`FORBIDDEN`).
- **Student Portal Integration:**
  - Added Academic Progression Standing card and Enrolment Progression Timeline to the Academics tab in `StudentPortalView.tsx`.
- **Verification:**
  - Automated Progression Suite: **79 / 79 tests passed** (`scripts/test_milestone_2d_progression.ts`).
  - Milestone 2C Regression Suite: **84 / 84 tests passed** (`scripts/test_milestone_2c_phase4.ts`).
  - TypeScript: `npx tsc --noEmit` (**0 errors**).
  - ESLint: **0 errors**.
  - Database Invariance: Operational DB `dev.db` (909,312 bytes, SHA-256 `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399`) and backup `dev.db.pre_notices_migration.bak` (749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) strictly invariant.

### 19.3 Milestone 2D Manual Acceptance Findings & Multi-Dimensional Filtering Closure (25 November 2026)
- **Progression Error Classification & User-Facing Guidance:**
  - Resolved root cause of "database conflicts or invalid standing" generic error in `CohortProgressionModal.tsx`:
    - The backend failed closed when a candidate lacked published semester exam results (`RESULTS_PENDING` / `NO_RESULT_RECORD`).
    - The frontend discarded detailed failure objects from `res.data.failedRecords` and rendered a hardcoded fallback string.
  - Enriched `CohortProgressionResult` and `StudentRepository.executeCohortProgression`:
    - Distinct reason codes: `NO_RESULT_RECORD`, `RESULTS_PENDING`, `POLICY_BLOCKED`, `RESULT_WITHHELD`, `ALREADY_ENROLLED`, `STUDENT_STATUS_RESTRICTED`, `DIVISION_CAPACITY_EXCEEDED`.
    - Added student metadata (`fullName`, `rollNumber`, `prn`) and actionable guidance to every failure record.
  - Upgraded `CohortProgressionModal.tsx` UI:
    - Distinguishes complete success, partial progression, and blocked progression (with contextual alert badges, avoiding misleading green checkmarks when 0 students advance).
    - Renders a Progression Review & Restriction Breakdown table showing student details, requirement badge, academic reason, and actionable guidance.
    - Added candidate preview warnings when candidates with pending results or unratified policies are selected.
- **Examinations & Results Multi-Dimensional Filtering:**
  - Enhanced `ExamRepository.getStudentResultSummaries` and `getStudentResultSummariesAction` to support `programmeId` and `subjectId` filtering.
  - Upgraded `ExaminationsView.tsx` under Grade Cards & Publication Gate tab:
    - Added 4 cascading filter controls: Exam Session, Programme/Cohort, Semester, and Course/Subject.
    - Wired reactive `loadStudentSummaries` fetching on any filter change.
    - Implemented clean empty state card when 0 dossiers match active filters.
    - Cascaded Submissions tab semester and subject dropdowns based on selected programme.
- **Automated Verification:**
  - Synthetic Manual Acceptance Suite: **61 / 61 tests passed** (`scripts/test_milestone_2d_manual_findings.ts`).
  - Progression Suite: **79 / 79 tests passed** (`scripts/test_milestone_2d_progression.ts`).
  - Milestone 2C Suite: **84 / 84 tests passed** (`scripts/test_milestone_2c_phase4.ts`).
  - Cumulative Assertions: **224 / 224 automated assertions passed**.
  - TypeScript: `npx tsc --noEmit` (**0 errors**).
  - ESLint: `npm run lint` (**0 errors**).
  - Database Invariance: Operational DB `dev.db` (909,312 bytes, SHA-256 `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399`) and backup `dev.db.pre_notices_migration.bak` (749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) 100% byte-for-byte invariant.

### 19.4 Milestone 2D Formal Closure & Test Isolation Sign-Off (26 November 2026)
- **Fixture Integrity Resolution:** Confirmed `SYN_TEST_DIVISION_FULL` and `SYN_TEST_ALREADY_ENROLLED` advanced legitimately under the selected `Division A` and `SYN-AY26` walkthrough context.
- **Six-Script `finally` Hardening:** Moved synthetic `AcademicYear` `isCurrent: false` resets into genuine outer `.finally()` blocks across `test_milestone_2d_manual_findings.ts`, `test_milestone_2d_progression.ts`, and `test_milestone_2c_phase1..4.ts` (**414 / 414 assertions passed**, exit `0`; controlled failure-path verified).
- **Isolated DB Cleanup:** Cleared `70` historical synthetic `isCurrent: true` flags in `prisma/isolated_test.db` (`104` total `AcademicYear` rows: `1` current [`SYN-AY26-1795583289853`], `103` non-current; `isolated_test.db` SHA-256 `6c812847d5487457346768a3ff305f490e9590639046ea3fa139fb74c3e03b80`, `3,035,136` bytes).
- **Policy Blockers Preserved:** Six Academic Council policy dimensions remain unratified and fail-closed (`POLICY_UNCONFIGURED` / `POLICY_BLOCKED`).

### 19.5 Milestone 2E.1 — Reports Server-Action Authorization Hardening (26 November 2026)
- **Server-Action & DAL Scoping:** Hardened `getAttendanceSummaryReportAction`, `getStudentAttendanceRegisterAction`, and `getExamResultsReportAction` in `src/lib/actions/reports.ts` and `src/lib/dal/reportsRepository.ts` via `sanitizeReportFilters` and `resolveReportAccessScope`.
- **Role Enforcement:**
  - `SYSTEM_ADMIN` & `ACADEMIC_ADMIN`: Institution-wide reporting preserved.
  - `FACULTY_MEMBER`: Strictly scoped to `TeachingAssignment` cohorts/subjects/divisions and `PUBLISHED` exam summaries; unrelated divisions/semesters/students return `FORBIDDEN`.
  - `STUDENT_VIEWER`: Strictly scoped to own `studentId` (including aggregate `attendanceRecords` filtering) and `PUBLISHED` exam results; foreign identifiers or cohorts return `FORBIDDEN`.
- **Verification:** `scripts/test_milestone_2e1_reports_auth.ts` (**29 / 29 assertions passed**, exit code `0`) against `prisma/isolated_test.db`.

### 19.6 Operational Database Fingerprint Reconciliation (26 November 2026)
- **Historical Closeout Baseline (Milestone 2D):** `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399` (`909,312` bytes) — preserved intact in historical reports.
- **Intermediate Observed Fingerprints (26 November 2026):**
  - `46d38c9b50f9dd41f2c54f537730b88caa55eee15429b9d3ef356bcab231f956` (`909,312` bytes; observed after a `Session` record was created at `2026-11-26T05:17:45.160Z`).
  - `3cdc42d11ad6f6620a0894ad41e833a16a4a57e466f4fb703544de50a94626f8` (`909,312` bytes; observed at `2026-11-26T13:55 IST` while `next dev` PID `31688` was active).
- **Latest Read-Only Observed Fingerprint (`2026-11-26T08:35:18.259Z` / `14:05:18 IST`):**
  - `prisma/dev.db`: `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de` (`909,312` bytes). No database restore, seed, or migration was performed; root cause of the `3cdc42d1...` $\to$ `1025e5be...` transition is not inferred without transaction tracing.
- **Immutable Backup (`prisma/dev.db.pre_notices_migration.bak`):** `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (`749,568` bytes — 100% invariant).

### 19.7 Milestone 2E.2 & 2E.3 — Academic Council Policy Registry & Executive Operations Pulse (26 November 2026)
- **Configurable Academic Policy Registry (`prisma/schema.prisma`, `src/lib/dal/policyRepository.ts`, `src/lib/actions/policies.ts`):**
  - Added `AcademicPolicy` (versioned by `[code, version]`, lifecycle states `PROPOSED | PROVISIONAL | APPROVED | REJECTED | SUPERSEDED`, explicit `isPrototype` flag, `academicYearId` & effective-date applicability, structured `configJson`) and `AcademicPolicyAudit` (append-only decision, simulation, and amendment history) pushed to `prisma/isolated_dev.db` and `prisma/isolated_test.db` only.
  - Enforced strict authority separation: Principal (`SYSTEM_ADMIN`) and HOD (`ACADEMIC_ADMIN`) can draft, edit (`PROPOSED`/`PROVISIONAL`), mark `PROVISIONAL`, and simulate against synthetic exam sessions; ONLY `SYSTEM_ADMIN` can ratify (`APPROVED`, `isPrototype: false`, auto-superseding prior active policies in scope), `REJECT`, or `SUPERSEDE`.
  - Wired `calculateSessionResultsAction` and `compileSessionResultsAction` in `src/lib/actions/examinations.ts` to query `PolicyRepository.getActiveOfficialPolicy`, remaining strictly fail-closed (`POLICY_UNCONFIGURED`) unless a formally ratified (`APPROVED`, `isPrototype: false`) policy exists.
- **Academic Council Governance UI & Executive Dashboard (`src/components/modules/settings/AcademicPoliciesPanel.tsx`, `SettingsView.tsx`, `src/app/page.tsx`, `ExecutiveOverview.tsx`):**
  - Added the **Academic Council & Policies** tab in `SettingsView.tsx` (linked from `ExaminationsView.tsx`) with filtering, version creation, draft configuration, simulation workbench, ratification workflow, and audit history.
  - Enriched `ExecutiveOverview.tsx` with live institutional telemetry (Fee Collection Pulse, Examination Pipeline, Principal Governance / Policy Gate, and Daily Operations) while preserving defensive fallback on `dev.db`.
- **Isolated Verification:**
  - `npx tsc --noEmit`: **0 errors**.
  - `scripts/seed_isolated_policies.ts`: Seeded `2` unratified prototype/proposed policies into `prisma/isolated_dev.db`.
  - `scripts/test_milestone_2e2_policy_registry.ts`: **22 / 22 assertions passed** against `prisma/isolated_test.db`, confirming `prisma/dev.db` and backup 100% SHA-256 invariance.

### 19.8 Milestone 2E.4 — Institutional Governance & Academic Council (26 November 2026)
### 19.8 Milestone 2E.4 — Institutional Governance & Academic Council (26 November 2026) — **FORMALLY CLOSED**
- **Governance Schema & Database-Level Immutability (`prisma/schema.prisma`, `scripts/apply_isolated_triggers.mjs`):**
  - Added `GovernanceCouncil` (`isVerifiedCharter = false`, `allowPrincipalRatification = false`, configurable quorum/voting rules), `GovernanceMember`, `GovernanceMeeting`, `GovernanceMeetingAttendance`, `GovernanceAgendaItem`, `GovernanceDecision` (`isLocked = true`), and `GovernanceAuditLog` to `prisma/isolated_dev.db` and `prisma/isolated_test.db`.
  - Enforced SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers on `AcademicPolicyAudit`, `GovernanceAuditLog`, and locked `GovernanceDecision` records (`trig_prevent_update_*`, `trig_prevent_delete_*`).
- **Policy Lifecycle & Council Decision Gate (`src/lib/dal/policyRepository.ts`, `src/lib/dal/governanceRepository.ts`, `src/lib/actions/governance.ts`):**
  - Extended `AcademicPolicy` lifecycle to `DRAFT → SUBMITTED → UNDER_REVIEW → DECISION_RECORDED → APPROVED / REJECTED` (preserving `PROVISIONAL`, `PROPOSED`, `SUPERSEDED`).
  - Official ratification (`APPROVED`, `isPrototype = false`) strictly requires a linked `GovernanceDecision` (`outcome = "APPROVED"`, `resolutionNumber`, `decisionDate`), valid `effectiveFrom`, `SYSTEM_ADMIN` authority, and explicit `ratifyAsOfficial: true`.
  - Fixed `PolicyRepository.getActiveOfficialPolicy` scoping so missing/unmatched `academicYearId` only resolves institution-wide (`academicYearId: null`) policies.
- **Governance Workspace UI (`src/components/modules/settings/AcademicCouncilGovernancePanel.tsx`, `AcademicPoliciesPanel.tsx`, `SettingsView.tsx`):**
  - Added **Council Meetings & Resolutions** tab with Principal Decision Queue / HOD Governance Overview, meeting scheduling, agenda papers linked to policy proposals, attendance/minutes, locked resolution register, charter/member management, and append-only audit trail.
- **Targeted Verification:**
  - `npx tsc --noEmit`: **0 errors**.
  - `scripts/test_milestone_2e4_governance.ts`: **22 / 22 assertions passed** against `prisma/isolated_test.db` (RBAC boundaries, full lifecycle, SQLite trigger immutability, fail-closed compilation, and 100% SHA-256 invariance of `prisma/dev.db` and backup).
- **Targeted Governance Correction Addendum (26 November 2026):**
  - **Unverified Charter Enforcement (`src/lib/dal/governanceRepository.ts`, `src/lib/dal/policyRepository.ts`, `src/components/modules/settings/AcademicCouncilGovernancePanel.tsx`):**
    - `GovernanceRepository.recordDecision` now blocks formal `GovernanceDecision` creation with `CHARTER_UNVERIFIED` when `council.isVerifiedCharter === false` (Principal authority cannot bypass an unverified charter), validates `votingRule !== "UNCONFIGURED"` (`GOVERNANCE_CONFIG_INCOMPLETE`), and enforces `quorumRequired` against `PRESENT` meeting attendance (`QUORUM_NOT_MET`).
    - `PolicyRepository.transitionPolicyStatus` now verifies `decision.council?.isVerifiedCharter === true` when ratifying to `APPROVED`, returning `CHARTER_UNVERIFIED` if the linked decision came from an unverified council.
    - `AcademicCouncilGovernancePanel.tsx` displays an explicit warning and disables formal resolution submission when `isVerifiedCharter === false`, while keeping draft creation, meetings, agenda preparation, and `PROVISIONAL` policy simulations available.
- **Targeted Governance Correction Addendum & Formal Closure (26 November 2026):**
  - **Enforced Governance & Security Invariants (`src/lib/dal/governanceRepository.ts`, `src/lib/dal/policyRepository.ts`, `src/components/modules/settings/AcademicCouncilGovernancePanel.tsx`):**
    - Charter verification is enforced server-side: `GovernanceRepository.recordDecision` blocks formal `GovernanceDecision` creation with `CHARTER_UNVERIFIED` when `council.isVerifiedCharter === false`.
    - Neither `SYSTEM_ADMIN` (Principal) nor `ACADEMIC_ADMIN` (HOD/Council Officer) can bypass an unverified council charter.
    - Formal decisions require configured voting rules (`votingRule !== "UNCONFIGURED"`, else `GOVERNANCE_CONFIG_INCOMPLETE`) and sufficient recorded `PRESENT` attendance (`>= quorumRequired`, else `QUORUM_NOT_MET`).
    - Official policy approval (`APPROVED`) requires a valid linked `GovernanceDecision` (`outcome === "APPROVED"`) and a verified council charter (`decision.council.isVerifiedCharter === true`, else `CHARTER_UNVERIFIED`).
    - `PROVISIONAL` policy simulations remain separate from officially ratified (`APPROVED`, `isPrototype = false`) policies.
    - Official result compilation (`allowProvisionalUnapproved: false`) remains fail-closed (`POLICY_UNCONFIGURED`) when no ratified institutional policy is configured.
    - `AcademicCouncilGovernancePanel.tsx` displays an explicit warning and disables formal resolution submission when `isVerifiedCharter === false`, while keeping draft proposals, meetings, agenda preparation, and provisional simulations available.
  - **Database-Enforced Append-Only Audit & Decision Protection (`scripts/apply_isolated_triggers.mjs`):**
    - Verified repeatable (`CREATE TRIGGER IF NOT EXISTS`) deployment of all 10 SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers across both `prisma/isolated_dev.db` and `prisma/isolated_test.db`, including `trig_prevent_update_locked_governance_decision` (`WHEN OLD.isLocked = 1`) blocking attempts to unlock (`isLocked -> false`) or modify locked decisions, and append-only triggers on `AcademicPolicyAudit` and `GovernanceAuditLog`. This provides database-enforced append-only behaviour within the SQLite database.
  - **Correction Verification (`scripts/test_milestone_2e4_governance_corrections.ts`):**
    - **29 / 29 assertions passed** against `prisma/isolated_test.db` covering all 9 targeted scenarios, 10 triggers verified on both isolated DBs, `npx tsc --noEmit` **0 errors**, and 100% SHA-256 invariance of `prisma/dev.db` and `prisma/dev.db.pre_notices_migration.bak`.
    - Verified repeatable, idempotent (`CREATE TRIGGER IF NOT EXISTS`, exit code `0`) deployment of all **10** SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers across both `prisma/isolated_dev.db` and `prisma/isolated_test.db`, including `trig_prevent_update_locked_governance_decision` and `trig_prevent_delete_locked_governance_decision` (`WHEN OLD.isLocked = 1`) blocking unlocking (`isLocked -> false`), updates, and deletes, plus append-only triggers on `AcademicPolicyAudit` and `GovernanceAuditLog`.
    - Scope note: This provides **database-enforced append-only behaviour within the SQLite database** via SQLite triggers; it is not claimed to be tamper-proof against direct database-file or schema-level access.
  - **Final Closeout Verification Evidence (26 November 2026):**
    - `npx tsx scripts/test_milestone_2e4_governance_corrections.ts`: **29 / 29 assertions passed**, `0` failed (`TEST_EXIT=0`).
    - `npx tsc --noEmit`: **0 errors** (`TSC_EXIT=0`).
    - Trigger inspection: **10 / 10** expected triggers verified in both `prisma/isolated_dev.db` and `prisma/isolated_test.db` (`INSPECT_EXIT=0`).
    - `prisma/dev.db` and `prisma/dev.db.pre_notices_migration.bak` were not modified during closeout (`initialDevHash === finalDevHash`, `initialBakHash === finalBakHash`), and all existing tracked/untracked Git changes were preserved (`git status --short`, `GIT_EXIT=0`).
  - **Preserved Institutional Restrictions:**
    - `GovernanceCouncil.isVerifiedCharter` remains `false` and `allowPrincipalRatification` remains `false` until genuine institutional governing documents are supplied.
    - No council members, appointments, quorum requirements, voting rules, or ratification authority have been invented; draft proposals, meetings, and provisional simulations must not be represented as officially approved institutional decisions; `POLICY_UNCONFIGURED` remains enforced for official examination compilation.
  - **G.18.2-R1 Authorization Regression Closure (27 December 2026):**
    - A fresh disposable synthetic SQLite fixture passed 16/16 focused backend authorization checks. Coverage includes assigned faculty dossier data boundaries, faculty directory enrolment filtering, forged faculty/HOD directory filters, denied cross-role student mutations, a permitted administrator update, and SQLite integrity checks.
    - TypeScript `tsc --noEmit --incremental false` and focused ESLint on the five affected application files passed. These checks do not constitute manual authenticated browser acceptance. Full evidence and limits are recorded in `docs/G18_2_R1_SECURITY_REGRESSION_REPORT.md`.
  - **Operational Database Fingerprint Discrepancy Record:**
    - Latest observed `prisma/dev.db`: `909,312` bytes, SHA-256 `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de`.
    - Historical Section 19.3 snapshot: `909,312` bytes, SHA-256 `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399`.
    - Immutable backup `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (100% invariant).
    - The SHA-256 difference between the current `prisma/dev.db` and the Section 19.3 snapshot is preserved as observed without restoring, reseeding, migrating, or overwriting `prisma/dev.db`, and without attributing the difference to an open development server alone without direct evidence.

  - **G.18.2-R2 HOD dashboard scope and fixture integrity — 27 December 2026:** The dashboard now applies the same server-resolved provisional programme/student scope used by directory access to student, academic, finance, results, attendance, staff, deletion-request and programme-targeted notice queries. Campus-wide governance policy counts remain institution-wide; SYSTEM_ADMIN retains institution-wide data. The synthetic BSCIT student's latest placement and published result now agree. Targeted disposable SQLite checks passed 8/8; final TypeScript and preservation evidence are recorded in `docs/G18_2_R2_HOD_DASHBOARD_SCOPE_AND_FIXTURE_REPORT.md`.
  - **G.19.1 bulk import reliability — 27 December 2026:** The CSV importer now treats student/faculty identity matches as a replay only when all identity keys match one existing record; split-key matches are conflicts. A fresh synthetic SQLite run passed 7/7 targeted checks, including 1k/2.5k/10k direct-action loads and later-chunk rollback/retry. These results do not establish large HTTP uploads, durable import history, resumability or production readiness. See `docs/G19_1_BULK_IMPORT_RELIABILITY_AUDIT.md`.





# Product baseline reset — verification addendum

See [the current baseline](docs/CAMPUSOS_PRODUCT_BASELINE_RESET.md) for the local preview, historical design comparison and scoped rendering changes. A fresh synthetic administrator login and six module navigations completed in the development preview. TypeScript and focused ESLint passed. The measurements do not establish a production latency improvement. G.6.3 scope and G.6.5 workflow acceptance remain incomplete, and G.5.4.3 remains open.

