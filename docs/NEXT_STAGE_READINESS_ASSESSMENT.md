# CAMPUSOS — NEXT-STAGE READINESS ASSESSMENT
## ACADEMIC FOUNDATION AUDIT, DEPENDENCY MAPPING & IMPLEMENTATION ROADMAP

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Project Directory:** `G:\rpihm-campusos`  
**Current Milestone:** Milestone 2A.4 Completion $\to$ Stage 4 Planning  
**Date:** 21 November 2026  
**Auditor:** Senior ERP Architect & Security Auditor  

---

## 1. Executive Summary

This readiness assessment establishes the empirical status of the CampusOS academic foundation, audits existing entity relationships in the operational database (`prisma/dev.db`), maps cross-module dependencies, identifies architectural risks, and outlines the recommended next engineering workstream.

**Three-Tier Institutional Scope:**
The institution is modeled as a specialized hospitality and technology institute (RPIHM). In strict adherence to project scope, **Hostel, Library, and Transport modules remain permanently excluded**.

---

## 2. Empirical Audit of Existing Academic Foundation

A read-only inspection of catalog records in `prisma/dev.db` reveals a robust, authentic foundational schema with specific operational gaps:

### 2.1 Institutional Master Data & Hierarchy

| Entity Type | Record Count | Existing Records & Attributes in `dev.db` | Operational Assessment |
| :--- | :---: | :--- | :--- |
| **Departments** | **3** | • `CUL`: Hospitality & Culinary Arts<br>• `TC`: Technology & Computing<br>• `ADM`: Administrative & Student Affairs | **Complete & Verified.** Clean institutional taxonomy; HOD boundaries validated. |
| **Programmes** | **7** | • Hospitality: `BSC-HS` (3-yr), `BA-CUL` (3-yr), `DIP-FP` (1-yr), `DIP-BC` (1-yr)<br>• Technology: `BSCDS-AI` (3-yr), `BSCIT` (3-yr), `BSCCS` (3-yr) | **Complete & Verified.** 100% genuine academic offerings. |
| **Academic Years** | **1** | • `2026-27` (`code = "2026-27"`, `isCurrent = true`) | **Active.** Single academic year configured. |
| **Academic Terms** | **2** | • Odd Term (Sem I, III, V)<br>• Even Term (Sem II, IV, VI) | **Active.** Standard semester cycle. |
| **Semesters** | **34** | Structured semester tracks across all 7 programmes | **Complete.** Mapped to programme duration. |
| **Subjects** | **57** | Core, elective, theory, and practical course offerings | **Complete.** Syllabus and credit mappings exist. |
| **Divisions** | **20** | Cohort divisions (e.g. Div A, Div B) mapped to semesters | **Complete.** Class capacity constraints defined. |

### 2.2 Operational Records & People

| Entity Type | Record Count | Sample Operational State | Gap / Status |
| :--- | :---: | :--- | :--- |
| **Students** | **13** | E.g. Khan Umar (`PRN: 2026DS041`, `Roll: RPIHM-2026DS041`) | Active student profiles verified. |
| **Staff / Faculty** | **14** | E.g. Prof. Jeicy Sahaya (`RPIHM-FAC-075`), Khushali Sharma | Active faculty & admin profiles verified. |
| **Enrolments** | **14** | Links students to Programme, Semester, Division, Academic Year | Enrolment integrity intact. |
| **Teaching Assignments**| **6** | Maps faculty to specific Subject + Division | Active (e.g., Prof. Sahaya on USDS301 Div A). |
| **Timetable Entries** | **0** | **None (`COUNT = 0`)** | **CRITICAL OPERATIONAL GAP.** |
| **Attendance Sessions** | **1** | 1 session, 2 student attendance records | Working for ad-hoc sessions; missing timetable link. |
| **Examinations** | **1** session | 2 assessment components, 2 result summaries | Foundation exists; grade entry incomplete. |
| **Fees & Billing** | **2** structures | 8 fee heads, 2 invoices, 3 receipts | Ledger working for sample cohorts. |
| **Student Documents** | **5** | 6 verification audit records | Document compliance workflow working. |
| **Institutional Notices**| **0** (in `dev.db`) | Schema verified; migration unapplied on `dev.db` | Addressed in Defect Audit report. |

---

## 3. Current-State Findings: What Works vs What Is Missing

### 3.1 Fully Functional & Verified
1. **Self-Service Portals:** Student Portal (`/portal/student`) and Faculty Portal (`/portal/faculty`) with authenticated role isolation, document verification, fee ledgers, workload inspection, and attendance recording.
2. **Institutional Notices System (Workstream 3):** Full lifecycle (Draft, Publish, Corrigendum Revisions, Archival, Read Receipts, Mandatory Acknowledgements, Live TopBar Bell) fully verified in code, UI, and isolated database.
3. **Security & Access Control Matrix:** Institutional role boundaries (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`) with Yeti 404 pre-stream concealment.
4. **Attendance Recording & Finalization (Workstream 1):** Verified attendance recording, lock status, and revision audit.

### 3.2 Gaps & Disconnected Capabilities
1. **Zero Timetable Records in Production:**
   - Both the Student Portal and Faculty Portal feature dedicated Timetable tabs with neutral empty-state UI ("No timetable entries scheduled").
   - Because `TimetableEntry` has 0 rows in `dev.db`, no student or faculty member can view a scheduled weekly class routine.
2. **Classroom & Facility Allocation Absence:**
   - There is currently no master data or assignment mechanism for physical rooms/laboratories (e.g., "Computer Lab 2", "Culinary Kitchen 1", "Lecture Hall 101").
3. **Attendance Disconnection from Weekly Schedule:**
   - Attendance sessions currently rely on manual subject/division selection rather than auto-populating from the day's timetable schedule.

---

## 4. Cross-Module Dependency Map

```mermaid
flowchart TD
    AY["Academic Year (2026-27)"] --> PROG["Programmes (7)"]
    PROG --> SEM["Semesters (34)"]
    SEM --> SUB["Subjects (57)"]
    SEM --> DIV["Divisions (20)"]
    DIV --> ENR["Student Enrolments (14)"]
    
    STAFF["Staff Members (14)"] --> TA["Teaching Assignments (6)"]
    SUB --> TA
    DIV --> TA
    
    subgraph MISSING_LINK["Operational Bridge: Timetable Scheduling"]
        TA --> TT["Timetable Entries (0)"]
        ROOMS["Physical Classrooms/Labs"] --> TT
        TIMESLOT["Period Time Slots"] --> TT
    end
    
    TT --> ATT["Scheduled Attendance Sessions"]
    TT --> STU_TT["Student Weekly Schedule UI"]
    TT --> FAC_TT["Faculty Weekly Workload UI"]
```

---

## 5. Critical Architectural Risks

1. **Instructor Double-Booking Collision Risk:**
   Without strict database-level unique constraints or transactional conflict detection, an instructor could be assigned to teach two different divisions during the same time slot.
2. **Room / Facility Clash Risk:**
   If room allocation is introduced without temporal unique constraints, two divisions could be scheduled into the same laboratory or lecture hall simultaneously.
3. **Cohort Schedule Conflict Risk:**
   A division could accidentally have two overlapping lectures scheduled on the same day/time.
4. **Foreign Key Integrity with Attendance:**
   `AttendanceSession.timetableEntryId` has `onDelete: SetNull`. If a timetable entry is canceled or rescheduled, historical attendance audit trails must remain protected without cascade deletion.

---

## 6. Recommended Next Workstream

### **Milestone 2A.4 · Workstream 4: Academic Timetable Scheduling, Classroom Management & Collision-Proof Allocation**

#### Why this is the correct next priority:
1. **Directly addresses the largest operational void:** Resolves the 0-record empty state currently visible to all students and faculty in their portals.
2. **Connects existing completed layers:** Bridges Teaching Assignments (Workstream 1) to Attendance Recording and Portal views.
3. **Low risk, high institutional value:** Reuses existing verified `Subject`, `Division`, `Staff`, and `TeachingAssignment` entities without altering legacy business models.

---

## 7. Smallest Safe Implementation Sequence (Workstream 4)

| Stage | Name | Key Deliverables | Safety & Boundary Controls |
| :--- | :--- | :--- | :--- |
| **Stage 4.1** | **Classroom Catalog & Conflict Engine** | • Define classroom/lab master types.<br>• Implement room & slot collision detection algorithms.<br>• Isolated database validation. | Zero writes to `dev.db`. All tests against `isolated_test.db`. |
| **Stage 4.2** | **Timetable Data Access Layer & Services** | • Typed `TimetableRepository`.<br>• Scheduling business service enforcing 3-way conflict checks (Instructor, Room, Division). | Enforces fail-closed validation and immutable historical attendance links. |
| **Stage 4.3** | **Administrative Scheduling Workspace** | • Mount at `/modules/timetable`.<br>• Weekly visual grid (Monday–Saturday).<br>• Slot assignment modal with conflict warnings. | Role-guarded (`MANAGE_ACADEMICS` / `ADMIN_ALL`); Yeti 404 for students/faculty. |
| **Stage 4.4** | **Student & Faculty Portal Feed Activation** | • Replace empty states in `/portal/student?tab=timetable` and `/portal/faculty?tab=timetable` with live weekly schedules. | Strictly read-only for students; role-scoped for faculty. |

---

## 8. Explicit Decisions Requiring Project-Owner Approval

Before proceeding to implementation, the project owner must review and authorize:

1. **Operational Database Migration Deployment:**
   - Explicit approval to run `npx prisma migrate deploy` on `prisma/dev.db` to create the institutional notices tables (resolving the defect identified in Part 3).
2. **Classroom & Facility Master Roster:**
   - Confirmation of institutional room inventory (e.g., Hospitality Training Kitchens, Computer Labs, Theory Classrooms).
3. **Weekly Academic Routine Structure:**
   - Working days configuration (5-day vs 6-day week: Mon–Fri vs Mon–Sat).
   - Standard period duration and bell timings (e.g., 50-minute vs 60-minute slots, recess/lunch intervals).
