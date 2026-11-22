# RPIHM CampusOS — Workstream 4: Timetable Scheduling & Faculty Workload Engine Readiness Assessment

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Accepted Baseline Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Assessment Date:** 21 November 2026  
**Auditor:** Lead ERP Architect & Academic Systems Specialist  
**Classification:** Pre-Implementation Architectural Blueprint & Readiness Gate

---

## 1. Executive Summary

Following the formal closeout of Workstream 3 (Institutional Notices & Circular Feeds) and the post-migration integrity verification of `prisma/dev.db`, this assessment evaluates repository readiness for:
**Workstream 4 — Real Timetable Scheduling & Faculty Workload Engine**

### Current Operational Reality
- **Timetable Entries in Operational Database (`prisma/dev.db`):** **0 entries**.
- **Underlying Academic Foundation:** Fully populated with 3 departments (`D-CUL`, `D-HOS`, `D-FBS`), 7 academic programmes, 34 semesters, 57 subjects, 20 divisions, 14 faculty members, and 6 existing teaching assignments.
- **Architectural Readiness:** The core data model (`TimetableEntry`), conflict detection logic, and student/faculty portal scoping exist in code and pass **70 / 70 isolated assertions** in `scripts/test_timetable_workflow.ts`.
- **Operational Gap:** There is currently no administrative timetable scheduling UI in the application workspace (`/modules/academics` displays static curriculum cards), no institutional room/facility registry, and no weekly faculty workload calculation engine.

---

## 2. Existing Timetable Architecture

### 2.1 Relational Data Model (`prisma/schema.prisma`)

```prisma
model TimetableEntry {
  id                   String              @id @default(uuid())
  semesterId           String
  semester             Semester            @relation(fields: [semesterId], references: [id], onDelete: Restrict)
  divisionId           String?
  division             Division?           @relation(fields: [divisionId], references: [id], onDelete: SetNull)
  subjectId            String
  subject              Subject             @relation(fields: [subjectId], references: [id], onDelete: Restrict)
  teachingAssignmentId String
  teachingAssignment   TeachingAssignment  @relation(fields: [teachingAssignmentId], references: [id], onDelete: Restrict)
  dayOfWeek            String              // MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY
  startTime            String              // HH:mm format, e.g. "09:00"
  endTime              String              // HH:mm format, e.g. "10:00"
  room                 String?             // e.g. "BTK Kitchen 1", "Room 302"
  sessionType          String              @default("THEORY") // THEORY, PRACTICAL_LAB, TUTORIAL
  status               String              @default("ACTIVE") // ACTIVE, CANCELLED
  attendanceSessions   AttendanceSession[]
  createdAt            DateTime            @default(now())
  updatedAt            DateTime            @updatedAt

  @@index([semesterId])
  @@index([divisionId])
  @@index([subjectId])
  @@index([teachingAssignmentId])
  @@index([dayOfWeek])
}
```

### 2.2 Existing Backend DAL & Conflict Engine (`src/lib/dal/timetableRepository.ts`)

The existing `TimetableRepository.validateAndCheckConflicts()` already enforces 7 relational validation checks:
1. **Time Range Integrity:** `startTime < endTime` in 24-hr `HH:mm` format; valid day of week.
2. **Relational Consistency:** Verifies `semesterId`, `divisionId`, `subjectId`, and `teachingAssignmentId` exist and belong to the same academic hierarchy.
3. **Duplicate Slot Allocation:** Prevents exact duplicate allocations (`DUPLICATE_TIMETABLE_ALLOCATION`).
4. **Faculty Schedule Overlap:** Blocks scheduling a faculty member if they are already teaching another class during that time window (`FACULTY_SCHEDULE_CONFLICT`).
5. **Division Cohort Overlap:** Blocks scheduling a division if they already have another lecture/lab scheduled during that time window (`DIVISION_SCHEDULE_CONFLICT`).
6. **Semester Cohort Overlap:** Blocks cohort-wide clash within the same semester (`COHORT_SCHEDULE_CONFLICT`).
7. **Room Overlap Conflict:** Blocks room double-booking if both entries specify the same location (`ROOM_SCHEDULE_CONFLICT`).

### 2.3 Existing Attendance Bridge & Historical Preservation
- `AttendanceSession` links directly to `TimetableEntry` (`timetableEntryId`).
- `cancelTimetableEntry()` implements soft cancellation: if attendance sessions have already been conducted on a slot, the entry is preserved as `status: "CANCELLED"` to maintain statutory audit trails; if unused, it is cleanly pruned (`status: "DELETED"`).

---

## 3. Critical Missing Components & Architectural Gaps

While backend validation is robust, the following components are currently missing:

1. **Administrative Scheduling Workspace (UI Void):**
   - No interactive weekly grid scheduler exists in `/modules/academics` or `/modules/timetable`. Administrators cannot visually construct or edit weekly schedules.
2. **Room / Facility Entity (Text Modeling Gap):**
   - The `room` field is currently an unconstrained text string (`room: String?`). There is no relational `Facility` / `Room` model tracking location, room type (Culinary Kitchen, Computer Lab, Lecture Hall), seating capacity, or building wing.
3. **Faculty Workload Calculation Engine (Workload Cap Void):**
   - `TeachingAssignment` defines `weeklyHours: Int @default(4)`. However, there is no aggregated weekly workload calculator warning administrators when a faculty member's total scheduled hours exceed institutional/UGC norms (e.g. 16–20 hours/week).
4. **Elective & Lab Batch Splitting:**
   - Hospitality and Tech programmes split divisions into practical kitchen batches (e.g., Batch A in Basic Training Kitchen, Batch B in Bakery). The current model associates one entry to an optional division, but lacks explicit sub-batch modeling.

---

## 4. Phased Implementation Roadmap for Workstream 4

```mermaid
flowchart LR
    A["Stage 4A: Workload Engine & Facility Registry"] --> B["Stage 4B: Administrative Grid Scheduler UI"]
    B --> C["Stage 4C: Portal Integration & Live Daily Viewports"]
    C --> D["Stage 4D: Automated Attendance Bridging"]
```

### Stage 4A: Workload Engine & Academic Allocation Prerequisites
- **Scope:**
  - Build `FacultyWorkloadService` to aggregate scheduled hours per faculty member across divisions.
  - Implement institutional workload caps (Assistant Professor, Associate Professor, HOD).
  - Normalize room/facility references with room type validation (e.g. Commercial Kitchen vs Theory Classroom).
- **Acceptance Criteria:**
  - Accurate calculation of total scheduled hours vs assigned hours.
  - Conflict warning triggered when scheduling exceeds faculty weekly threshold.

### Stage 4B: Interactive Administrative Weekly Grid Scheduler UI
- **Scope:**
  - Create interactive visual weekly timetable matrix (Monday through Saturday, 08:00 to 18:00).
  - Division and Semester selector filters.
  - Slot creator modal with live conflict detection alerts (faculty busy, room occupied, cohort clashing).
  - Color-coded session types (Theory: Blue, Practical/Lab: Amber, Tutorial: Green).
- **Acceptance Criteria:**
  - Zero unhandled exceptions on slot drag/drop or creation.
  - Real-time conflict feedback before database write.

### Stage 4C: Student & Faculty Portal Viewports
- **Scope:**
  - Integrate live weekly and daily timetable viewports into `/portal/student` and `/portal/faculty`.
  - Highlight "Today's Schedule" with current/upcoming class indicator.
  - Direct deep-links to room locations and syllabus topics.
- **Acceptance Criteria:**
  - Students only see their enrolled division/semester timetable.
  - Faculty members see their assigned teaching schedule with room numbers.

### Stage 4D: Automated Attendance Bridging
- **Scope:**
  - Pre-populate daily attendance sheets in `/modules/attendance` from active timetable entries.
  - Enable "1-click Take Attendance" directly from the faculty portal dashboard.
- **Acceptance Criteria:**
  - Attendance session strictly binds to valid `timetableEntryId`.
  - Cancelled slots cannot initiate attendance.

---

## 5. Decisions Requiring Institutional Confirmation Before Implementation

Before proceeding to coding Workstream 4, the project owner should confirm the following institutional parameters:

1. **Standard Slot Duration & Period Intervals:**
   - Are periods standard 60-minute blocks (e.g. 09:00–10:00) or 50-minute blocks with 10-minute passing periods?
   - How are practical kitchen labs scheduled (typically 3–4 consecutive hours, e.g. 09:00–13:00)?
2. **Weekly Faculty Workload Caps:**
   - What are the maximum weekly teaching hours for full-time faculty, visiting lecturers, and HODs?
3. **Working Days & Operating Hours:**
   - Does RPIHM operate on a 5-day (Mon–Fri) or 6-day (Mon–Sat) academic schedule?
   - What is the default college timing window (e.g., 08:30 AM to 04:30 PM)?
4. **Room Registry Normalization:**
   - Should rooms remain lightweight strings or be promoted to a formal relational `Room` / `Facility` table?
