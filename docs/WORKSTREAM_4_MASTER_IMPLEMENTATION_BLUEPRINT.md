# RPIHM CampusOS — Workstream 4: Master Architecture & Implementation Blueprint
## Institutional Timetable Scheduling & Faculty Workload Engine (Consolidated Version 2.1)

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Accepted Baseline Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Document Version:** 2.1.0 (Consolidated Authoritative Blueprint & Evidence Closeout)  
**Date:** 21 November 2026  
**Author:** Senior ERP Architect & Documentation Engineer  
**Classification:** Authoritative Architecture Proposal — Pending Owner Approval

---

## 1. Executive Summary

This consolidated blueprint establishes the technical architecture, domain rules, evidence ledger, and phased implementation sequence for **Workstream 4: Institutional Timetable Scheduling & Faculty Workload Engine** at R.P. Institute of Hospitality & Management (Vasai).

This document supersedes all previous drafts (including Versions 1.0 and 2.0). It consolidates every topic into a single authoritative treatment, eliminates unverified statutory claims and hard-coded thresholds, accurately reports the current schema's division-level boundaries, specifies a planned non-destructive facility normalizer as a proposed Stage 4A capability, outlines a 10-step HOD import workflow as future architecture, eliminates unverified timing assumptions, and sets strict readiness criteria for Stage 4A review.

### 1.1 Verified Current Architecture Baseline
A rigorous, read-only audit of `G:\rpihm-campusos` confirms that the core timetable software architecture is already implemented and verified in the repository:
1. **Prisma Schema (`prisma/schema.prisma`):**
   - `model TimetableEntry`: Links to `Semester`, `Division` (optional), `Subject`, `TeachingAssignment`, and `AttendanceSession[]`.
   - `model TeachingAssignment`: Links `Staff` to `Subject` and `Division` with contracted contact hours (`weeklyHours Int @default(4)`).
   - `model AttendanceSession`: Foreign key `timetableEntryId String?` with unique index `@@unique([timetableEntryId, sessionDate])`.
2. **Data Access Layer (`src/lib/dal/timetableRepository.ts`):**
   - 424 lines of verified TypeScript logic.
   - `validateAndCheckConflicts()` enforces 7 relational validation checks across full and partial continuous time intervals (`isTimeOverlapping`).
   - `getTimetable()`, `createTimetableEntry()`, `updateTimetableEntry()`, and `cancelTimetableEntry()`.
3. **Server Actions (`src/lib/actions/timetable.ts`):**
   - `getTimetableAction` (guarded by `requireAuth()`).
   - `createTimetableEntryAction`, `updateTimetableEntryAction`, `cancelTimetableEntryAction` (guarded by `requirePermission("MANAGE_ACADEMICS")`).
4. **Portal Integrations:**
   - `src/lib/actions/portalFaculty.ts`: `getFacultyTimetableAction()` and `scheduledTimetableHours` calculation.
   - `src/lib/actions/portalStudent.ts`: `getStudentTimetableAction()` (scoped to enrolled semester and division).
5. **Administrative UI Baseline:**
   - Mounted at `/modules/timetable` via `src/components/modules/attendance/AttendanceView.tsx` (`initialTab="timetable"`).
   - Day-by-day card view, day filter, faculty filter, Add Slot Modal, Edit Slot Modal, and live conflict feedback banners.
6. **Automated Test Baseline:**
   - `scripts/test_timetable_workflow.ts`: **70 / 70 assertions passing (100%)**.

### 1.2 The Operational Reality in `prisma/dev.db`
The operational SQLite database `prisma/dev.db` (33 tables) contains **0 timetable entries** (`TimetableEntry.count = 0`). The institution's 3 departments (`CUL`, `TC`, `ADM`), 7 programmes, 34 semesters, 57 subjects, 20 divisions, and 14 staff members currently operate without an active published schedule.

---

## 2. Multi-Stream Academic Timetable Architecture

### 2.1 Independent Programme Timetables
RPIHM administers distinct academic streams affiliated with the University of Mumbai:
- **Hospitality & Culinary Arts:** `BSC-HS` (B.Sc. Hospitality Studies), `BA-CUL` (B.A. Culinary Arts), `DIP-FP` (Diploma in Food Production), `DIP-BC` (Diploma in Bakery & Confectionery).
- **Technology & Applied Sciences:** `BSCDS-AI` (B.Sc. Data Science with AI), `BSCIT` (B.Sc. Information Technology), `BSCCS` (B.Sc. Computer Science).

**Architectural Principle: Programme Independence & Timing Separation**
- **Decoupled Schedules:** Each programme, semester, and division maintains its own independent schedule.
- **No Synchronized Bell Presumption:** A common campus operating window does **not** imply common period structures, synchronized bell schedules, or identical daily timings across streams.
- **Illustrative Variations:** As an illustrative prototype example, a culinary diploma programme might operate on continuous practical kitchen blocks, while a degree in Data Science might operate on lecture and laboratory sessions. These are illustrative examples only, not established institutional timetables.
- **University Syllabus vs Campus Timetable:** University of Mumbai syllabus guidelines prescribe total semester contact hours and weekly lecture/practical ratios per course; the daily timetable (bell timings, period lengths, recess, operating hours) is an internal institutional decision. No institutional default timetable has been approved by RPIHM authorities.
- **Configurability:** Programme timing profiles must remain fully configurable per stream and department; the ERP must never hard-code unverified timing structures.

### 2.2 Institution-Wide Faculty Availability & Global Conflict Boundaries
While programme timetables are structurally decoupled, **faculty members are shared institutional resources**:
- Instructors may hold teaching assignments across multiple departments or programmes (e.g., Computing faculty teaching IT fundamentals to Hospitality students, or Food Hygiene specialists teaching across multiple culinary programmes).
- **Global Conflict Enforcement:** Conflict detection operates globally across the entire institution. A faculty member must **never** be scheduled in overlapping time slots, regardless of whether the assignments belong to different departments, programmes, or semesters.
- **Continuous Interval Mathematics:** Overlap detection evaluates:
  $$\text{Overlap}(A, B) \iff \text{start}_A < \text{end}_B \land \text{start}_B < \text{end}_A$$
  Partial overlaps (e.g. 09:30–11:00 clashing with 10:00–12:00) are blocked with identical rigor to exact slot collisions (`FACULTY_SCHEDULE_CONFLICT`).

### 2.3 Practical Batches: Verified State vs Future Architecture

```
┌─────────────────────────────────┬────────────────────────────────────────────────────────────────────────┐
│ Dimension                       │ Ground-Truth Architectural State                                       │
├─────────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
│ A. Existing Verified Capability │ Division-level scheduling (`divisionId: String?`).                     │
│                                 │ Setting `divisionId = null` denotes a cohort-wide lecture.             │
│ B. Existing Schema Limitation   │ `TimetableEntry` has NO `batch` column.                                │
│                                 │ Line 243 of `timetableRepository.ts` triggers                          │
│                                 │ `DIVISION_SCHEDULE_CONFLICT` whenever `dto.divisionId === existing...` │
│                                 │ for overlapping times. Concurrent practical batches for the SAME       │
│                                 │ division are currently REJECTED as clashes by the repository.          │
│ C. Required Future Capability   │ Support sub-division practical batches (e.g. Batch A1 in Kitchen Lab, │
│                                 │ Batch A2 in Bakery Lab) without false cohort collisions.               │
│ D. Institutional Data Dependency│ Requires HOD confirmation of batch numbering, batch capacities, and    │
│                                 │ student batch placement before schema design.                          │
│ E. Schema / Migration Decision  │ DEFERRED. No schema changes in Stage 4A. A future migration adding     │
│                                 │ `batch: String?` or sub-division records requires explicit approval.   │
└─────────────────────────────────┴────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Policy & Regulatory Evidence Ledger

All scheduling rules and constraints are classified into 6 verified evidentiary tiers:

```
┌──────┬─────────────────────────────────────────────────┬───────────────────────────────────────────────────────────────────┐
│ Tier │ Category                                        │ Description & Governance Authority                                │
├──────┼─────────────────────────────────────────────────┼───────────────────────────────────────────────────────────────────┤
│ 1    │ University of Mumbai Source-Backed Requirements │ Formal syllabus schemes, credit contact hours, and academic terms │
│ 2    │ Regulatory Directives (UGC / AICTE / State)     │ Apex statutory standards (where verified and applicable)          │
│ 3    │ RPIHM-Confirmed Institutional Policy            │ Internal management guidelines formally ratified by leadership    │
│ 4    │ HOD-Confirmed Operational Timetable Data        │ Departmental teaching rosters, batch splits, and slot allocations │
│ 5    │ Provisional Engineering Defaults                │ Working defaults used for prototype display (clearly labelled)    │
│ 6    │ Unresolved Questions Requiring Confirmation     │ Explicit open decisions blocking production configuration         │
└──────┴─────────────────────────────────────────────────┴───────────────────────────────────────────────────────────────────┘
```

### 3.1 Itemized Evidence Ledger

| Item Description | Tier | Issuing Authority & Reference | Section / Citation | Status & Applicability Caveat |
| :--- | :---: | :--- | :--- | :--- |
| **B.Sc. Data Science Syllabus Contact Hours** | **Tier 1** | University of Mumbai, Board of Studies in Computer Science | Sem III / Course USDS301 | **Verified:** Prescribes 45 lectures of 50m (or credit equiv) per semester. Prescribes contact hours, *not daily timetable bell timings*. |
| **B.Sc. Hospitality Studies Contact Hours** | **Tier 1** | University of Mumbai, Ad-hoc Board of Studies in Hospitality | Scheme of Teaching & Examination | **Verified:** Prescribes weekly lecture and practical contact hours per subject. Daily scheduling is an institutional prerogative. |
| **University Academic Calendar Term Dates** | **Tier 1** | University of Mumbai, Academic Authorities Unit | Annual Term Circular for Affiliated Colleges | **Verified:** Mandates term commencement, end dates, and examination periods. Does not prescribe daily teaching timetables. |
| **General UGC Workload Framework** | **Tier 2** | University Grants Commission (UGC) | Regulations 2018, Section 15.1 | **Caveat:** Specifies 40h total commitment with 16h teaching for Assistant Professors. *Applicability to specialized private hospitality colleges is unconfirmed by RPIHM; treated as UNVERIFIED for automated blocking.* |
| **6-Day Academic Week** | **Tier 3** | RPIHM Operational Audit (Reported Baseline) | Operational Practice Review | **Provisional:** Monday–Saturday operations reported; unratified by formal written resolution. |
| **HOD Teaching Allocations** | **Tier 4** | `TeachingAssignment` table in `prisma/dev.db` | 6 established operational records | **Verified in DB:** Chef Kapoor (6h), Prof. Pillai (4h), Prof. Kulkarni (4h), Chef Deschanel (6h), Khushali Sharma (4h), Prof. Sahaya (4h). |
| **Display Matrix Window (08:00–18:00)** | **Tier 5** | Engineering Prototype Default | UI Matrix Specification | **Provisional Default:** UI display grid bounds only; does not represent mandatory instructional hours. |
| **Lecture Duration (50m vs 60m)** | **Tier 6** | Unknown / Unconfirmed | N/A | **Unresolved:** Requires explicit confirmation from Academic Council. |
| **Common Lunch Break Window** | **Tier 6** | Unknown / Unconfirmed | N/A | **Unresolved:** Common vs staggered lunch intervals must be confirmed by HODs. |
| **Culinary Practical Block Length** | **Tier 6** | Unknown / Unconfirmed | N/A | **Unresolved:** Requires chef instructor confirmation (3h vs 4h). |

---

## 4. Un-Opinionated Faculty Workload Engine Design

### 4.1 Elimination of Hardcoded Workload Caps
All universal 18-hour/week caps and arbitrary designation tiers (Senior Chef, Assistant Professor, HOD caps) are **permanently removed**. The workload engine operates as a mathematical aggregator evaluated against **configurable institutional policies**, not hard-coded assumptions.

### 4.2 Staff Classification & Teaching Eligibility
In `prisma/dev.db`, 14 staff records exist. These must **not** be universally treated as teaching faculty:
- **Teaching Faculty / Chef Instructors:** E.g., Executive Chef Vikramaditya Kapoor, Prof. Snehal Kulkarni, Chef Laurent Deschanel, Prof. Jeicy Sahaya. (Eligible for teaching assignments).
- **Administrative & Governance Staff:** E.g., Registrar Meenakshi Iyer, Receptionist Ankita. (Non-teaching roles; excluded from timetable teaching calculations).
- **Academic Leadership:** E.g., Dean Khan Umar, HOD Khushali Sharma. (May hold hybrid teaching and administrative allocations).

### 4.3 Workload Mathematical Model
1. **Contracted Assignment Hours ($W_{\text{assigned}}$):**
   - Derived directly from `TeachingAssignment.weeklyHours` for active assignments.
   - *Semantics:* In `prisma/schema.prisma`, `weeklyHours` represents the weekly contact hours allocated for a specific subject and division pairing.
2. **Actual Scheduled Timetable Hours ($W_{\text{scheduled}}$):**
   - Computed sum of all active, non-cancelled timetable slots assigned to the instructor across all programmes and divisions:
     $$W_{\text{scheduled}} = \sum_{s \in \text{Slots}_{\text{active}}(\text{staffId})} \frac{\text{duration\_minutes}(s)}{60}$$
3. **Institutional Policy Threshold ($W_{\text{policy}}$):**
   - A configurable limit defined per staff designation.
   - **Crucial Rule:** If no institutional policy has been configured for a staff category, the engine **must not** substitute an artificial number. It outputs calculated hours with:
     ```typescript
     policyThreshold: null
     status: "NOT_CONFIGURED"
     ```
4. **Administrative / Non-Teaching Allocation ($W_{\text{admin}}$):**
   - Additional hours allocated for administrative governance or lab maintenance (if supplied).
5. **Workload Variance ($\Delta W$):**
   $$\Delta W = W_{\text{scheduled}} - W_{\text{assigned}}$$

---

## 5. Facility & Room Registry Design (Zero-Migration Normalization)

### 5.1 Reclassification of Room Codes as Illustrative
Proposed room codes such as `BTK-01`, `ATK-01`, and `CR-101` are **illustrative examples**, not an authoritative RPIHM facility registry. The official physical facility registry remains an institutional data dependency awaiting administrative confirmation.

### 5.2 Facility Normalizer Status: Proposed Future Capability
- **Current Repository State (Verified):** No facility normalizer service exists in the repository (`src/lib/services/facilityNormalizer.ts` does NOT exist; only `noticesService.ts` exists in `src/lib/services`). The current operational database and data access layer (`timetableRepository.ts`) store and query `room` as a plain optional string (`String?`).
- **Proposed Future Capability (Stage 4A Scope):** A non-destructive runtime string normalizer is planned for Stage 4A to standardize casing and spacing without database schema migrations.
- **Alias Governance & Collision Safety:**
  - Generic aliases (such as `"kitchen"`, `"lab"`, or `"classroom"`) must **never** automatically resolve to a specific physical room or facility unless explicitly mapped and confirmed by institutional administration.
  - Automatic fuzzy aliasing of generic terms would create false room collisions, corrupt scheduling boundaries, and block legitimate concurrent sessions across different physical kitchens or labs.
  - Normalization in Stage 4A is strictly limited to non-destructive whitespace and case trimming (`room.trim().toUpperCase().replace(/\s+/g, ' ')`), leaving raw physical room identification to explicit administrative input.
- **Prisma Schema Invariance:** `TimetableEntry.room` remains `String?` in SQLite with zero schema migrations.

---

## 6. Configurable Scheduling Timing Parameters (Illustrative Prototype Options Only)

All operational scheduling timing parameters (operating window, weekly cycle, period lengths, practical durations, and break intervals) are **illustrative prototype options only**. **No institutional default has been approved** by RPIHM authorities.

### 6.1 Status of Operational Timing Parameters
- **07:30–18:30 Operating Window:** An illustrative prototype display boundary for UI matrix rendering; not an approved campus policy.
- **Monday–Saturday Schedule:** Reported operational practice, but unratified by formal institutional resolution.
- **50-minute vs 60-minute Periods:** Unapproved. University of Mumbai syllabi specify semester lecture hours/credits, not daily period length.
- **180-minute vs 240-minute Practicals:** Unapproved. Culinary half-day blocks require formal faculty/HOD confirmation.
- **12:00–14:00 Lunch Interval:** Unapproved. Lunch windows may be staggered or programme-specific to accommodate lab utilization.

```
┌─────────────────────────────────┬───────────────────────────────┬────────────────────────────────────────────────────────┐
│ Timing Parameter                │ Illustrative Prototype Option │ Institutional Policy Status                            │
├─────────────────────────────────┼───────────────────────────────┼────────────────────────────────────────────────────────┤
│ Standard Theory Period          │ 50 or 60 minutes              │ Unconfirmed; no institutional default approved         │
│ Morning Recess / Break          │ 15 minutes                    │ Unconfirmed; department-dependent                     │
│ Institutional Lunch Break       │ 30 to 45 minutes              │ Unconfirmed; common vs staggered unapproved            │
│ Culinary Practical Block        │ 180 to 240 minutes            │ Unconfirmed; requires HOD/chef confirmation            │
│ Computing / Data Science Lab    │ 100 to 120 minutes            │ Unconfirmed; programme-dependent                       │
│ Weekly Operating Days           │ Monday to Saturday            │ Reported baseline practice; unratified                 │
│ Daily Display Window            │ 08:00 to 18:00                │ Illustrative UI display bounds only                    │
└─────────────────────────────────┴───────────────────────────────┴────────────────────────────────────────────────────────┘
```

### 6.2 Architectural Requirement: Universal Configurability
- The ERP engine must **never** hardcode any of these timing values into schema constraints, repository validation, or business rules.
- The timetable repository (`timetableRepository.ts`) operates on continuous time intervals in 24-hour `HH:mm` format, accepting any valid interval (`startTime < endTime`) without period duration restrictions.
- Programme-specific timing profiles must remain configurable by Academic Administrators.

---

## 7. Future HOD Timetable Import & Reconciliation Architecture

When official teaching schedules approved by Department Heads are provided (in CSV, Excel, or structured JSON), CampusOS will ingest and reconcile them without manual re-entry or destructive overwrites.

### 7.1 The 10-Step Controlled Ingestion Workflow
1. **Import Staging:** File parsed into an isolated in-memory review staging area.
2. **Metadata Identification:** Extracts target academic year (`2026-27`), term (`ODD` or `EVEN`), department, and effective date.
3. **Entity Identifier Mapping:** Maps external programme codes, semester numbers, division names, subject codes, and faculty names to CampusOS database UUIDs.
4. **Pre-Commit Conflict Validation:** Evaluates every proposed slot through `TimetableRepository.validateAndCheckConflicts()`.
5. **Discrepancy Reporting:** Itemizes hard clashes, unmapped entities, missing rooms, and workload threshold warnings.
6. **Visual Preview & Reconciliation Diff:** Color-coded side-by-side diff:
   - Green: New slots to add.
   - Amber: Modified slots.
   - Red: Existing slots proposed for cancellation.
7. **Administrative Approval:** Requires explicit review and cryptographic authorization by a user possessing `MANAGE_ACADEMICS`.
8. **Atomic Application:** Applied in a single `prisma.$transaction`. If any hard conflict occurs, the entire transaction rolls back fail-closed.
9. **Provenance & Audit History:** Logs import batch metadata (importer user ID, file name, timestamp, and row count).
10. **Non-Destructive Reconciliation:** Never modifies or overwrites unrelated programmes or departments; slots with conducted attendance sessions are soft-cancelled (`status: "CANCELLED"`) rather than deleted.

### 7.2 Open Implementation Questions
- Storage of import batches: Whether import history requires a dedicated `TimetableImportBatch` audit table in a future migration or can be logged via system audit logs.

---

## 8. Staged Implementation Roadmap

```mermaid
flowchart TD
    S4A["Stage 4A: Safe Foundations, Workload Service & Facility Normalization"] --> S4B["Stage 4B: Administrative Matrix Grid & Workload UI"]
    S4B --> S4C["Stage 4C: Student & Faculty Portal Viewports"]
    S4C --> S4D["Stage 4D: 1-Click Attendance Bridging & Regression Hardening"]
    S4D -.-> M5["Future Integration Milestone: HOD Timetable Import & Reconciliation"]
```

### Stage 4A: Safe Foundations, Workload Service & Facility Normalization
- **Prerequisites Confirmed:** 70/70 passing timetable tests, migrated 33-table database, verified `TimetableRepository`.
- **Scope (Implementation Phase — Currently Paused at Governance Gate):**
  - Create `src/lib/constants/facilities.ts` (Illustrative facility registry metadata and planned non-destructive string normalizer specification; runtime implementation deferred to Stage 4A implementation phase).
  - Create `src/lib/services/facultyWorkloadService.ts` (Mathematical workload aggregator and variance calculator with `NOT_CONFIGURED` fallback).
  - Modify `src/lib/actions/timetable.ts` (Export `getFacultyWorkloadReportAction`).
  - Create `scripts/test_faculty_workload.ts` (Isolated workload tests).
- **Database Migrations:** **NONE**.
- **Database Safety:** `prisma/dev.db` is strictly read-only.
- **Explicit Out-of-Scope:** UI redesign, batch import, practical batch schema changes, creating operational timetable records.

### Stage 4B: Administrative Matrix Grid & Workload Presentation
- **Prerequisites Confirmed:** Stage 4A workload service.
- **Scope:**
  - Implement time-block matrix grid with configurable day ranges and operating hours (illustrative viewport bounds, pending institutional policy confirmation) alongside existing card list view in `/modules/timetable`.
  - Connect facility dropdown and real-time conflict alert banners.
  - Add workload indicator widget showing instructor scheduled vs assigned hours.
- **Database Migrations:** **NONE**.

### Stage 4C: Student & Faculty Portal Viewports
- **Prerequisites Confirmed:** Working backend retrieval in `portalStudent.ts` and `portalFaculty.ts`.
- **Scope:**
  - Enhance `StudentPortalView.tsx` with dedicated "Today's Schedule" widget.
  - Enhance `FacultyPortalView.tsx` with instructor weekly schedule matrix.
- **Database Migrations:** **NONE**.

### Stage 4D: Attendance Workflow Integration & Regression Hardening
- **Prerequisites Confirmed:** Attendance sessions model with `timetableEntryId`.
- **Scope:**
  - Connect 1-click "Take Attendance" action on faculty timetable cards.
  - Unified regression run across all 11 suites.
- **Database Migrations:** **NONE**.

### Future Integration Milestone: HOD Timetable Ingestion
- Dependent on receipt of official HOD-approved timetable documents from the institution.

---

## 9. Required Acceptance Test Scenarios

The existing 70/70 timetable repository assertions in `scripts/test_timetable_workflow.ts` represent a separate, reported test baseline (100% passing). The scenarios detailed below are planned implementation targets for future Workstream 4 delivery, not claims of existing runtime capability. Neither the faculty workload service nor the facility normalizer currently exists in the repository. Furthermore, HOD timetable import and reconciliation is a future integration milestone outside the current Workstream 4 acceptance gate.

### 9.1 Planned Workstream 4 Acceptance Targets — Current Schema
*Note: The following 13 scenarios are planned implementation targets using the current schema, distinguishing existing repository behaviors from capabilities requiring implementation:*

1. **Independent Programme Timetables:** Ensure schedules for `BSC-HS` and `BSCDS-AI` operate independently without sharing division cohorts.
2. **Cross-Programme Faculty Assignment:** A single faculty member (e.g., Khushali Sharma) assigned to courses across multiple departments.
3. **Cross-Programme Faculty Clash Blocking:** Attempting to schedule the same faculty member in `BSC-HS` and `BSCDS-AI` during overlapping hours is strictly rejected with `FACULTY_SCHEDULE_CONFLICT` (verified current repository behavior).
4. **Partial-Overlap Clash Detection:** Booking 09:00–10:30 when 10:00–11:00 is already occupied is blocked (verified current repository behavior).
5. **Division-Level Cohort Conflict:** Attempting to schedule two overlapping classes for the same division is rejected with `DIVISION_SCHEDULE_CONFLICT` (verified current repository behavior).
6. **Shared Facility Collision:** Booking the same room/kitchen for two different subjects at the same time is rejected with `ROOM_SCHEDULE_CONFLICT` (verified current repository behavior on raw room string).
7. **Department-Specific Timing Profiles:** Successfully scheduling varying session durations across programmes.
8. **Configurable Period Intervals:** Successfully creating arbitrary, configurable session durations (tested illustratively with varying lecture and practical intervals) without hardcoded duration constraints.
9. **Faculty Workload Mathematics:** Correct mathematical aggregation of assigned vs scheduled hours across multiple division assignments once the planned Stage 4A workload service is implemented. (Planned target; workload service does not yet exist).
10. **Unconfigured Policy Handling:** Workload service displays calculated hours with `policyThreshold: null` and status `NOT_CONFIGURED` without assuming 18 hours. (Planned target; workload service does not yet exist).
11. **Cancelled-Slot Attendance Protection:** Attempting to record attendance on a cancelled timetable slot is rejected with `TIMETABLE_SLOT_CANCELLED`.
12. **Student Timetable Data Scoping:** Student portal query returns only slots matching the student's enrolled programme, semester, and division.
13. **Faculty Cross-Programme Timetable Scoping:** Faculty portal query returns all active teaching commitments across all departments.

### 9.2 Deferred Practical Batch Scenarios — Future Schema Migration
14. **Concurrent Sub-Division Practical Batches:** Scheduling Batch A1 in Basic Training Kitchen and Batch A2 in Bakery Confectionery Lab during identical hours without false `DIVISION_SCHEDULE_CONFLICT`. The current schema has no `batch` column, and `timetableRepository.ts` line 243 currently rejects overlapping same-division entries as clashes; practical batch support is deferred pending HOD batch data confirmation and formal schema approval.

### 9.3 Future Integration Acceptance Scenarios — HOD Timetable Import & Reconciliation
*Note: The following three scenarios are future integration targets outside the current Workstream 4 acceptance gate, dependent on receipt of official HOD-approved timetable data and future administrative approval:*

15. **External File Parsing into Isolated Staging:** External timetable file (CSV/JSON/XLSX) parsed into isolated memory staging with entity UUID resolution.
16. **Non-Destructive Conflict Reporting & Reconciliation Preview:** Ingestion validation detects conflicts against current timetable entries and renders a visual diff preview without modifying pre-existing records.
17. **Import Provenance Logging:** Full transactional commit logging importer identity, file metadata, and row count to audit history.

---

## 10. Institutional Questions Requiring Confirmation

The following open questions are formally documented for institutional resolution:

### Tier A: Decisions Required Before Scheduling Policy Finalization
1. **Standard Theory Period Duration:** Does RPIHM operate on 60-minute or 50-minute instructional periods?
2. **Culinary Practical Lab Length:** Should kitchen and bakery practicals default to 3 hours (180 min) or 4 hours (240 min)?
3. **Institutional Lunch Window:** Is there a fixed common lunch break across departments, or do streams stagger their breaks?

### Tier B: Decisions Required Before Workload Overload Alerts
4. **Faculty Workload Norms:** What are RPIHM's official weekly teaching limits for full-time faculty, chef instructors, and visiting faculty?
5. **Practical Supervision Weighting:** Are practical kitchen hours counted 1:1 against teaching workload, or weighted differently?

### Tier C: Decisions Required Before Practical Batch Scheduling
6. **Division Lab Batch Splitting:** What are the standard batch identifiers (e.g., Batch 1 / Batch 2 or Batch A / Batch B), and are students assigned to batches permanently per semester?

### Tier D: Decisions Required Before Physical Facility Normalization
7. **Official Physical Facility Inventory:** What is RPIHM's definitive list of physical lecture halls, computer labs, and training kitchens?
8. **Laboratory & Kitchen Capacities:** What are the verified student workstation capacities for each training kitchen, bakery lab, and computing center?
9. **Administrative Room Mapping Confirmation:** Which physical room names correspond to historical or informal abbreviations, ensuring generic terms (e.g., "kitchen") are not ambiguously mapped?
