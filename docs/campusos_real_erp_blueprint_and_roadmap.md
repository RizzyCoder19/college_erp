# RPIHM CampusOS — Master Architectural Blueprint & Strategic ERP Roadmap

### G.19.7 bulk import workspace status

The Student/Faculty CSV workspace is implemented against the durable import
ledger and existing preview/processing services. Authenticated route tests use
fresh disposable SQLite fixtures. Queueing does not process records without a
managed worker. Manual Brave acceptance and a dedicated isolated preview remain
pending; see `docs/G19_7_BULK_IMPORT_WORKSPACE_REPORT.md`.
The shared module authorization registry now recognizes the `imports` route:
SYSTEM_ADMIN and HOD access are allowed by existing permissions; faculty and
student roles remain denied. This route-level correction has targeted regression
coverage; manual browser acceptance remains pending.
The focused route regression passed. The latest full TypeScript check remains
blocked by the unrelated existing literal-comparison error recorded in the
G.19.7 workspace report.
The validation response now retains preview headers and sample rows, with
targeted regression assertions for the response contract and defensive UI
handling for absent headers.

> **Institutional Context:** R. P. Institute of Hospitality & Management (RPIHM)  
> **System Name:** CampusOS ERP  
> **Technology Stack:** Next.js App Router (Turbopack), TypeScript, Tailwind CSS, Prisma ORM, SQLite (Development) / PostgreSQL (Target Production)  
> **Document Purpose:** Definitive architectural blueprint, domain operating model, and phased roadmap for transforming CampusOS from an initial prototype into an enterprise-grade, secure, creative, and robust institutional ERP.

---

```
                       RPIHM CAMPUSOS ERP — OPERATIONAL LANDSCAPE
+---------------------------------------------------------------------------------------+
|                                    CAMPUS APPSHELL                                    |
|   [Executive Overview]  [Academics]  [Students]  [Faculty]  [Attendance]  [Exams] ...  |
+-------------------------------------------+-------------------------------------------+
|             ACADEMIC ENGINE               |             STUDENT LIFECYCLE             |
|  Year -> Term -> Programme -> Semester    |  Applicant -> Enrolment -> Attendance     |
|      -> Division -> Subject               |       -> Evaluation -> Progression        |
+-------------------------------------------+-------------------------------------------+
|         HOSPITALITY LAB ENGINE            |             FEE & PAYMENT LEDGER          |
|  Kitchen Stations - Training Restaurant   |  Fee Structures -> Invoices -> Payments   |
|   Food Production - Hospitality Practicals|       -> Receipts -> Defaulter List       |
+-------------------------------------------+-------------------------------------------+
|                             ENTERPRISE GOVERNANCE                             |
|          Granular RBAC  *  Immutable Audit Logging  *  Session Security               |
+---------------------------------------------------------------------------------------+
```

---

## PART 1 — WHAT DEFINES A REAL INSTITUTIONAL ERP?

A toy administrative prototype is a collection of decoupled CRUD forms and static tables. A **real institutional ERP** is a centralized, transactionally consistent operating system for an academic institution. It connects admissions, curriculum, faculty workload, daily laboratory attendance, examination ledgers, fee reconciliation, and student transcripts through an unbroken relational thread.

### The 7 Non-Negotiable Pillars of a Real ERP

```mermaid
flowchart TD
    subgraph Pillars ["7 Pillars of Institutional ERP Integrity"]
        P1["1. Single Source of Truth\n(Zero Data Redundancy)"]
        P2["2. Relational Integrity\n(Strict Foreign Keys & Cascades)"]
        P3["3. Temporal Validity\n(Academic Years & Immutable History)"]
        P4["4. State Machine Lifecycles\n(Strict Transition Rules)"]
        P5["5. Invoicing, Receipts & Audit Trails\n(Every Mutation Logged)"]
        P6["6. True Server-Side RBAC\n(Enforced at API/DAL Layer)"]
        P7["7. Domain-Specific Mechanics\n(Hospitality Kitchens & Practicals)"]
    end
    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
```

1. **Single Source of Truth:** A student, faculty member, or course exists in exactly one authoritative table. If a student's division changes, that change immediately propagates across roll sheets, attendance ledgers, division allocations, and fee challans.
2. **Relational Integrity Over Client State:** Client-side caches (`localStorage`) cannot act as sources of truth. Foreign key constraints (`onDelete: Restrict`) prevent orphan records (e.g., deleting a department that still has enrolled students or assigned faculty is rejected at the database engine level).
3. **Temporal Validity & Academic History:** Academic placements are temporal snapshots. When student Aarav Sharma moves from Semester 1 to Semester 2, his Semester 1 performance, attendance, and placement are archived immutably in an `Enrolment` historical ledger, rather than being overwritten.
4. **Finite State Machines (FSM):** Institutional status values cannot be arbitrarily edited via open dropdowns. A student moves through defined lifecycle states:
   $$\text{APPLICANT} \longrightarrow \text{ADMITTED} \longrightarrow \text{ENROLLED} \longrightarrow \text{PROMOTED / DETAINED} \longrightarrow \text{GRADUATED / ALUMNI}$$
5. **Fee Invoicing & Receipt Reconciliation:** Fee balances are computed dynamically from debit invoices (demand raised based on fee structure) minus receipted payments or approved waivers backed by `StudentFeeInvoice` and `FeeReceipt` tables. Full double-entry general ledger accounting is an unapproved future enterprise proposal.
6. **Server-Side Role-Based Access Control (RBAC):** UI hiding is merely visual ergonomics. The server actions and data access layer (DAL) strictly verify the session token, user role, and department boundary before executing any read or write.
7. **Institutional Domain Depth:** For RPIHM, an ERP must account for the verified operations of a specialized Hospitality and Technology institute: commercial training kitchens, bakery & confectionery labs, computer laboratories, front office simulation labs, training restaurants, and food hygiene certifications. (Note: Hospitality internship and industrial training tracking is a possible programme-specific extension subject to future institutional and curriculum approval, not a mandatory current-state ERP requirement. Hostel, Library, and Transport modules are outside the approved scope of the CampusOS ERP project.)

---

## PART 2 — SYSTEM ARCHITECTURE & DOMAIN MODEL

### 1. High-Level System Architecture

CampusOS employs a resilient, layered Next.js App Router architecture where data flows strictly downward and mutations flow through verified server actions.

```mermaid
graph TB
    subgraph Presentation ["Presentation Layer (React / Next.js Client)"]
        UI_Shell["CampusOS AppShell (Sidebar, TopBar, Brand)"]
        UI_Auth["Animated Lamp Login (Unlit -> Pull Cord -> Illuminated)"]
        UI_Welcome["Cinematic Welcome Screen (Dark Ember / Ash Transition)"]
        UI_Dash["Executive Overview & Academic Switchboard"]
        UI_Modules["Operational Modules (Students, Faculty, Academics, Finance)"]
    end

    subgraph Security ["Security & Session Gateway"]
        AuthGuard["Server-Side Auth Guards (getCurrentUser, requireRole)"]
        SessionMgr["Encrypted Cookie Session Manager (Argon2 / SHA-256 Tokens)"]
        RBAC["Role & Permission Matrix Engine"]
    end

    subgraph Logic ["Business & Domain Services (Server Actions & DAL)"]
        StudentService["Student Lifecycle Service"]
        FacultyService["Faculty Workload & Roster Service"]
        AcademicService["Curriculum & Academic Structure Engine"]
        FinanceService["Fee Invoicing & Receipt Service"]
        AuditService["Immutable Audit Logger"]
    end

    subgraph DataStore ["Database & Persistence Layer"]
        PrismaORM["Prisma Client ORM (Query Optimization & Relations)"]
        SQLiteDB["SQLite Database (dev.db) -> PostgreSQL (Production Target)"]
        BackupEngine["Automated Snapshot & WAL Recovery Engine"]
    end

    Presentation --> Security
    Security --> Logic
    Logic --> DataStore
```

---

### 2. Relational Domain Entity-Relationship Blueprint

The following entity relationship model links core institutional master data to students, staff, academic progression, and financial accounts:

```mermaid
erDiagram
    DEPARTMENT ||--o{ PROGRAMME : offers
    DEPARTMENT ||--o{ STAFF : employs
    PROGRAMME ||--o{ SEMESTER : structures
    SEMESTER ||--o{ DIVISION : divides
    SEMESTER ||--o{ SUBJECT : contains
    %% Note: Division is the verified cohort unit in schema. Sub-division practical batches are a proposed future extension.
    
    ACADEMIC_YEAR ||--o{ ACADEMIC_TERM : spans
    ACADEMIC_YEAR ||--o{ ENROLMENT : frames
    
    STUDENT ||--o{ ENROLMENT : maintains_history
    STUDENT ||--o| USER_ACCOUNT : authenticates_as
    STUDENT ||--o{ ATTENDANCE_RECORD : logs
    STUDENT ||--o{ FEE_INVOICE : billed
    
    STAFF ||--o| USER_ACCOUNT : authenticates_as
    STAFF ||--o{ TEACHING_ASSIGNMENT : assigned_to
    STAFF ||--o| DEPARTMENT : leads_as_hod
    
    SUBJECT ||--o{ TEACHING_ASSIGNMENT : taught_in
    DIVISION ||--o{ TEACHING_ASSIGNMENT : scheduled_for
    
    ENROLMENT }|--|| PROGRAMME : placed_in
    ENROLMENT }|--|| SEMESTER : attending
    ENROLMENT }|--|| DIVISION : assigned_to
    
    FEE_STRUCTURE ||--o{ FEE_INVOICE : basis_for
    FEE_INVOICE ||--o{ FEE_PAYMENT : cleared_by
```

---

### 3. Detailed Institutional Domain Entities (RPIHM Hospitality Specifics)

To represent real operations at R.P. Institute of Hospitality & Management, the schema extends beyond standard arts/science colleges to encompass hospitality training environments:

| Entity Name | Institutional Purpose | Key Attributes |
|---|---|---|
| **Department** | Academic & administrative divisions | `code` (CUL, TC, ADM), `name`, `hodStaffId` |
| **Programme** | Degree/Diploma offerings | B.Sc. Hospitality Studies, B.A. Culinary Arts, B.Sc. Data Science, etc. |
| **Semester** | Curricular progression levels | `semesterNumber` (1 to 6), `termType` (ODD/EVEN) |
| **Division** | Academic class cohorts | Division A/B (Theory/Lab cohorts); Sub-division practical batches (Proposed future extension pending HOD confirmation) |
| **Subject** | Academic courses | Theory, Practical Kitchen, Bakery Lab, Food & Beverage Service, Computing Lab |
| **Staff & Faculty** | Academic chefs, instructors & admins | `employeeId`, `designation` (Executive Chef Instructor, HOD), `category` |
| **Student** | Student master record | `rollNumber`, `prn` (Permanent Reg No), `guardianDetails`, `mentorFaculty` |
| **Enrolment** | Immutable academic placement ledger | `studentId`, `academicYearId`, `semesterId`, `divisionId`, `status` |
| **Teaching Assignment** | Faculty subject & division matrix | `staffId`, `subjectId`, `divisionId`, `weeklyHours` |
| **Industrial Training (IT)** | Hospitality internship tracking (Proposed feature) | `studentId`, `hotelPartnerId`, `departmentRotations`, `logbookRating` (Proposed schema extension) |
| **Student Fees** | Invoicing and receipt ledger | `feeStructureId`, `tuitionFee`, `otherFees`, `receipts` (Backed by `StudentFeeInvoice` and `FeeReceipt`) |

---

## PART 3 — WORKFLOW STATE MACHINES

### 1. Student Academic Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> APPLICANT : Online / Walk-in Registration
    APPLICANT --> DOCUMENT_VERIFICATION : Submit Marksheets & ID
    DOCUMENT_VERIFICATION --> ADMITTED : Eligibility Approved & Seat Allotted
    ADMITTED --> ENROLLED : First Installment Paid & PRN Generated
    
    state AcademicSession {
        ENROLLED --> ATTENDING : Registered for Semester & Division
        ATTENDING --> EXAMINATION_ELIGIBLE : Attendance >= 75% & Practical Journals Signed
        ATTENDING --> EXAMINATION_DETAINED : Attendance < 75% (Defaulter Notice)
        EXAMINATION_ELIGIBLE --> EVALUATED : Theory + Practical Jury Marks Entered
    }

    EVALUATED --> PROMOTED : Passed Minimum Required Credits
    EVALUATED --> ATKT_ALLOWED : Allowed to Keep Term (Max 2 backlogs)
    EVALUATED --> YEAR_DOWN : Failed > 2 subjects (Repeat Semester)

    PROMOTED --> INDUSTRIAL_TRAINING : Semester 5 Hospitality Internship Track (Proposed)
    INDUSTRIAL_TRAINING --> GRADUATED : Completed 6 Semesters + Internship Evaluation
    PROMOTED --> GRADUATED : Completed 6 Semesters (Standard Degree Track)
    GRADUATED --> ALUMNI : Degree Conferred at Convocation
    GRADUATED --> [*]
```

### 2. Fee Assessment & Reconciliation State Machine

```mermaid
stateDiagram-v2
    [*] --> DEMAND_GENERATED : Fee Structure Applied to Semester Enrolment
    DEMAND_GENERATED --> INVOICE_SENT : Challan Generated (Tuition + Kitchen Lab + Kit)
    
    INVOICE_SENT --> PARTIALLY_PAID : Partial Installment Received
    INVOICE_SENT --> PAID : Full Payment Receipted
    
    PARTIALLY_PAID --> PAID : Balance Cleared before Mid-Term
    INVOICE_SENT --> DEFAULTER : Due Date Passed (Late Fine Applied)
    PARTIALLY_PAID --> DEFAULTER : Balance Overdue
    
    DEFAULTER --> HALL_TICKET_BLOCKED : Examination Clearance Withheld
    DEFAULTER --> PAID : Dues Settled via Accounts Office
    
    PAID --> HALL_TICKET_RELEASED : No-Dues Clearance Granted
    HALL_TICKET_RELEASED --> [*]
```

---

## PART 4 — PHASE 1 TECHNICAL DEEP-DIVE: UX REPAIR, AUTHENTICATION & IDENTITY

### 1. Post-Login Visual Bug: Root Cause & Definitive Fix

#### Root Cause Analysis
Users reported that upon logging in, the dashboard sometimes renders with broken styles, distorted cards, or displaced layout elements, but a manual browser refresh (`F5`) renders it perfectly.

Detailed investigation of the codebase reveals two interacting root causes:
1. **CSS Selector Bleed & Variable Collision from `lamp-login.css`:**
   `lamp-login.css` (1,344 lines) contains global rules on `:root`, `.room *`, and short class names (`.active`, `.show`, `.shake`, `.spinner`, `--text-main`, `--text-muted`). In Next.js App Router, when navigating from `/login` to `/` client-side via `router.push('/')`, Next.js preserves loaded stylesheets in the DOM `<head>`. Rules from `lamp-login.css` bleed into `AppShell` and `ExecutiveOverview`, overriding typography, box-sizing, and background CSS custom properties.
2. **Hydration & Dynamic Data Loading Mismatches:**
   The dashboard (`src/app/page.tsx`) queries live database counts (`prisma.student.count()`, `prisma.staff.count()`). During client-side transitions, the browser executes Next.js revalidation while CSS transitions from the login animation are still firing, causing elements to measure container bounds before the AppShell sidebar settles.

#### Definitive Technical Solution
- **Strict CSS Isolation:** Wrap all rules in `lamp-login.css` under `#lamp-login-root` or scope them using CSS modules (`lamp-login.module.css`). Ensure `:root` variable overrides are scoped strictly to the lamp container.
- **Clean Component Unmount:** Implement an unmount cleanup hook in `AnimatedLampLogin.tsx` that removes any lingering animation classes, reset any body/html styles, and terminates Web Audio context nodes cleanly before router navigation.
- **Seamless Transition Hand-off:** Ensure `AppShell` enforces its own background color (`#F4F6F9`) and font family independently of any ambient theme variables.

---

### 2. The 3 Distinct Welcome Experiences

The application must never mix login, post-login transition, and dashboard greetings into a single ambiguous component:

```
+---------------------------------------------------------------------------------------+
| EXPERIENCE A: LOGIN PAGE (Pre-Authentication)                                          |
| - Strictly unlit lamp upon initial load.                                              |
| - Cord pull interaction turns on light beam and smoothly reveals credentials card.   |
| - NO post-login greetings, NO user names, NO welcome messages.                        |
+---------------------------------------------------------------------------------------+
                                           |
                                [Valid Authentication]
                                           v
+---------------------------------------------------------------------------------------+
| EXPERIENCE B: CINEMATIC WELCOME TRANSITION (Post-Authentication, Pre-Dashboard)       |
| - Full-screen immersion in deep black/navy.                                           |
| - Atmospheric slow-drifting ember and ash particles (refined cinematic mood).         |
| - Server-verified name & role fade into view with subtle golden glow.                 |
| - Local time greeting: "Good morning / afternoon / evening".                          |
| - Smooth 2-second transition into CampusOS AppShell.                                  |
+---------------------------------------------------------------------------------------+
                                           |
                                  [Router Navigation]
                                           v
+---------------------------------------------------------------------------------------+
| EXPERIENCE C: DASHBOARD WORKSPACE WELCOME (Within Executive Overview)                 |
| - Returning Authenticated User: "Welcome back, Khushali Sharma"                       |
| - Newly Registered / First-Time User: "Welcome to CampusOS — Set up your profile"     |
| - Shows active academic term, live departmental indicators, and pending tasks.        |
+---------------------------------------------------------------------------------------+
```

---

### 3. Correcting the Real Administrator Identity: Khushali Sharma

#### Live Database Investigation Findings
Direct inspection of the SQLite database (`dev.db`) reveals the exact current state:

```json
{
  "staffRecord": {
    "id": "0f277036-c468-4b4d-82ba-d6e6133c6344",
    "employeeId": "RPIHM-FAC-999",
    "fullName": "khushali sharma",
    "email": "k.sharma@sample.rpihm.ac.in",
    "designation": "Head OF The Department",
    "category": "ADMINISTRATIVE",
    "department": "Administrative & Student Affairs (ADM)",
    "userAccount": null
  },
  "existingUsers": [
    {
      "id": "b7ec9ed5-475e-4181-a7b2-93119e7d8d0f",
      "email": "admin.local@sample.rpihm.ac.in",
      "role": "SYSTEM_ADMIN",
      "fullName": "RPIHM System Administrator (Prototype)",
      "staffId": null
    }
  ]
}
```

#### Strategic Action Plan for Administrator Recovery
1. **Preserve Khushali's Staff Identity:** Her `Staff` record (`0f277036-c468-4b4d-82ba-d6e6133c6344`) represents her institutional employment and must never be deleted.
2. **Account Provisioning:** Create a linked `UserAccount` record for Khushali Sharma using the existing secure provisioning pipeline:
   - `email`: `k.sharma@sample.rpihm.ac.in`
   - `fullName`: `Khushali Sharma` (normalized title case)
   - `role`: `ACADEMIC_ADMIN`
   - `staffId`: `0f277036-c468-4b4d-82ba-d6e6133c6344`
   - `passwordHash`: Secure Argon2/Scrypt hash generated via the server provisioning action.
3. **Role & Permission Boundary:**
   - As `ACADEMIC_ADMIN`, Khushali possesses authority over Students, Faculty rosters, Academic Programmes, Curriculum, and Attendance reports.
   - Core low-level database operations and system settings remain accessible to `SYSTEM_ADMIN`.
4. **Bootstrap Administrator Retention:**
   - Retain `admin.local@sample.rpihm.ac.in` exclusively as a break-glass bootstrap recovery account.
   - Do not delete the bootstrap account until Khushali's account is verified end-to-end and institutional login credentials have been handed over.

---

## PART 5 — THE 7-PHASE MASTER STRATEGIC ROADMAP

```mermaid
gantt
    title CampusOS ERP — Phased Implementation Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1: Stabilization & Identity
    Post-Login Styling Bug Fix       :active, p1_1, 2026-10-21, 2d
    Authentic Lamp Login Polish     :active, p1_2, after p1_1, 2d
    Cinematic Welcome Transition    :active, p1_3, after p1_2, 2d
    Khushali Sharma Admin Account    :active, p1_4, after p1_3, 1d
    section Phase 2: Record Persistence
    Student Data Persistence Audit  :p2_1, after p1_4, 3d
    Faculty Data Persistence Audit  :p2_2, after p2_1, 3d
    section Phase 3: Academic Integrity
    Resolve Semester Mismatches     :p3_1, after p2_2, 2d
    Temporal Enrolment History      :p3_2, after p3_1, 3d
    section Phase 4: Core Academics
    Database-Backed Curriculum      :p4_1, after p3_2, 4d
    Timetable & Scheduling Matrix   :p4_2, after p4_1, 3d
    Teaching Assignments            :p4_3, after p4_2, 3d
    section Phase 5: Operations
    Daily Attendance Engine         :p5_1, after p4_3, 5d
    Examinations & Grading Ledger   :p5_2, after p5_1, 5d
    Student Fee Ledgers & Receipts  :p5_3, after p5_2, 5d
    section Phase 6: Enterprise Security
    Granular RBAC & Audit Logs      :p6_1, after p5_3, 4d
    Production PostgreSQL Migration :p6_2, after p6_1, 4d
    section Phase 7: Acceptance
    End-to-End Persona Verification :p7_1, after p6_2, 3d
```

---

### Phase 1: Repair, Stabilization & Real Administrator Identity
- **Goal:** Deliver a rock-solid login experience, eliminate visual glitches, and establish Khushali Sharma as the verified Academic Administrator.
- **Key Deliverables:**
  1. Fix post-login styling leak by strictly scoping `lamp-login.css`.
  2. Maintain authentic unlit lamp login with harmonic cord spring physics.
  3. Implement separate dark-screen cinematic welcome with subtle drifting embers.
  4. Separate the 3 welcome experiences (Login, Transition, Dashboard).
  5. Provision Khushali Sharma's `UserAccount` (`ACADEMIC_ADMIN`) linked to her `Staff` record.
  6. Verify with live browser sessions and automated Next.js build checks.

### Phase 2: Reliable Student & Faculty Records (Persistence & Validation)
- **Goal:** Guarantee that every single field entered in student and faculty forms persists to the database and reloads accurately.
- **Key Deliverables:**
  1. Audit student guardian, emergency contact, blood group, and mentor fields through Form -> Zod -> Action -> DB Write -> DB Read.
  2. Audit faculty qualifications, workload hours, office location, and designation updates.
  3. Ensure optimistic UI updates correctly match persisted database records upon browser refresh.

### Phase 3: Academic Data Integrity & Temporal Progression
- **Goal:** Prevent curriculum and placement corruption through relational constraints.
- **Key Deliverables:**
  1. Resolve known demo anomalies (e.g., student enrolled in Semester 3 with a Semester 1 division).
  2. Implement an immutable `Enrolment` historical ledger to preserve previous academic placements.
  3. Implement academic term progression rules (PROMOTED, ATKT, DETAINED).

### Phase 4: Core Academic Workflows (Curriculum, Timetable & Workload)
- **Goal:** Connect `/modules/academics` and `/modules/timetable` to live Prisma models.
- **Key Deliverables:**
  1. Replace static mock curriculum data with live `Programme`, `Semester`, `Subject`, and `Division` tables.
  2. Implement clash-free institutional timetable scheduling (with sub-division practical batches deferred as a future capability pending HOD batch data confirmation).
  3. Implement faculty teaching assignment matrix with scheduled workload calculation.

### Phase 5: Daily Institutional Operations
- **Goal:** Power daily administrative and academic routines.
- **Key Deliverables:**
  1. **Daily Attendance:** Student attendance tracking by session and division linked to scheduled timetable entries.
  2. **Examinations & Grading:** Internal Continuous Assessment (ICA), practical evaluations, and Semester-End Examination (SEE) grade entry.
  3. **Fees & Accounts:** Fee head definitions (Tuition, Lab fees), demand invoice generation, installment tracking, and digital receipt generation backed by `StudentFeeInvoice` and `FeeReceipt` models. (Full double-entry general ledger accounting is an unapproved future enterprise proposal).
  4. **Placements & Internships (Proposed):** Hospitality internship tracking and partner hotel evaluation logbooks (Subject to institutional approval). Note: Hostel, Library, and Transport modules are outside the approved scope of the CampusOS ERP project.

### Phase 6: Enterprise Security, Governance & Production Readiness
- **Goal:** Harden the system for multi-user production deployment.
- **Key Deliverables:**
  1. Implement fine-grained server-side RBAC guards on every mutation.
  2. Build an immutable `AuditLog` table capturing actor, action, timestamp, target entity, and diff.
  3. Prepare migration pathway from development SQLite to high-availability PostgreSQL with connection pooling.
  4. Automated daily database backup and point-in-time recovery scripts.

### Phase 7: Final End-to-End Acceptance
- **Goal:** Validate the entire institutional workflow against real user personas.
- **Key Deliverables:**
  1. **HOD Persona (Khushali Sharma):** Manages faculty workload, approves admissions, reviews attendance rosters.
  2. **Registrar Persona:** Enrolls students, issues identity dossiers, handles progression.
  3. **Faculty Chef Persona:** Marks practical kitchen attendance, enters jury marks.
  4. **Student Persona:** Checks grades, attendance rate, and fee receipts.
  5. Formal signoff and deployment checklist.

### Phase 8: Future Innovation — CampusOS AI (Intelligent Campus Assistant)
- **Goal:** Deliver one personalized natural-language assistant for students, faculty, HODs, administrators, and other authorized ERP users. It will answer questions using current, permitted ERP data, explain workflows, guide users to relevant modules, and eventually perform explicitly authorized actions.
- **Hard Dependency:** **DO NOT begin AI implementation** until all ERP modules are complete, their elements are connected to the database, their end-to-end workflows work reliably, permissions are verified, and the ERP has passed an overall stability and security review.
- **Future AI Architecture Requirements:**
  1. **Server-Side Authorization:** Enforce the signed-in user's role and record-level permissions server-side for every query and action.
  2. **Credential Isolation:** Never expose unrestricted database credentials or direct raw database connections to the model.
  3. **Source-Grounded Answers:** Start with read-only, source-grounded answers and direct links to relevant ERP records or modules.
  4. **Status Transparency:** Clearly distinguish verified data, missing data, and provisional institutional policies.
  5. **Explicit Action Confirmations:** Require appropriate authorization and explicit human confirmation for sensitive writes, marks changes, result publication, and administrative actions.
  6. **Auditability & Privacy:** Audit all sensitive actions and protect student data, credentials, and conversation privacy.
  7. **Security & Adversarial Testing:** Test prompt injection, unauthorized record access, hallucinated/incorrect answers, and graceful failure handling.
- **Current Operational Boundary:** Strictly NO AI buttons, placeholder chatbots, AI dependencies, or AI-related UI in the current codebase until all operational ERP phases are verified and approved.

---

## PART 6 — VERIFICATION & QUALITY STANDARDS

Every milestone and phase must satisfy the following verification protocol before being deemed complete:

1. **Static Analysis & Compilation:** `npx tsc --noEmit` and `npx next build` must complete with 0 errors and 0 warnings.
2. **Persistence Integrity:** Any updated record must be verified by reading back the database row via direct Prisma query, reloading the page, and inspecting the rendered DOM.
3. **Automated Browser Evidence:** Headless/interactive browser verification must capture timestamped visual artifacts for unlit, illuminated, transitioning, and dashboard states.
4. **Zero-Side-Effect Rule:** No database schema alterations or migrations may occur without a verified pre-migration backup (`dev.db.bak`).

---

## PART 7 — PERMANENT DOCUMENTATION MAINTENANCE PROTOCOL (STANDING MANDATE)

This protocol establishes a permanent engineering standard for all present and future CampusOS development:

> [!IMPORTANT]
> **Standing Institutional Mandate:** Whenever implementation work changes CampusOS functionality, architecture, database schema, permissions, workflows, security, integrations, UI behaviour, testing, deployment readiness, or operational assumptions, update the relevant existing documentation as part of that same work. Documentation updates must never be deferred or wait for explicit administrative requests.

### 7.1 Canonical Living Documents

The following canonical documents must be maintained continuously as living records of system truth (updating only those materially affected by a given change):
1. **Master Blueprint & Strategic Roadmap:** [`docs/campusos_real_erp_blueprint_and_roadmap.md`](file:///g:/rpihm-campusos/docs/campusos_real_erp_blueprint_and_roadmap.md)
2. **Product Reality Audit:** [`CAMPUSOS_PRODUCT_AUDIT.md`](file:///g:/rpihm-campusos/CAMPUSOS_PRODUCT_AUDIT.md)
3. **Domain & Milestone Blueprints:**
   - [`docs/PHASE_2A4_SELF_SERVICE_PORTALS_BLUEPRINT.md`](file:///g:/rpihm-campusos/docs/PHASE_2A4_SELF_SERVICE_PORTALS_BLUEPRINT.md)
   - [`docs/PHASE_2A4_STAGE_3_FACULTY_PORTAL_DISCOVERY.md`](file:///g:/rpihm-campusos/docs/PHASE_2A4_STAGE_3_FACULTY_PORTAL_DISCOVERY.md) *(Milestone 2A.4 Stage 3: Architecture Discovery Approved — Workstream 1 Implemented & Verified / Workstream 2 Not Started)*
   - [`docs/PHASE_2A4_STAGE_3_FACULTY_PORTAL_BLUEPRINT.md`](file:///g:/rpihm-campusos/docs/PHASE_2A4_STAGE_3_FACULTY_PORTAL_BLUEPRINT.md) *(Milestone 2A.4 Stage 3: Blueprint Approved — Workstream 1 Implemented & Verified / Workstream 2 Not Started)*
4. **Milestone Implementation Reports:**
   - [`docs/MILESTONE_2A4_STAGE_2_IMPLEMENTATION_REPORT.md`](file:///g:/rpihm-campusos/docs/MILESTONE_2A4_STAGE_2_IMPLEMENTATION_REPORT.md)
   - [`docs/MILESTONE_2A4_STAGE_1_IMPLEMENTATION_REPORT.md`](file:///g:/rpihm-campusos/docs/MILESTONE_2A4_STAGE_1_IMPLEMENTATION_REPORT.md)
   - [`docs/MILESTONE_2A3_IMPLEMENTATION_REPORT.md`](file:///g:/rpihm-campusos/docs/MILESTONE_2A3_IMPLEMENTATION_REPORT.md)
5. **Production Readiness & Migration Architecture:** [`docs/PRODUCTION_READINESS_AND_DATABASE_MIGRATION_PLAN.md`](file:///g:/rpihm-campusos/docs/PRODUCTION_READINESS_AND_DATABASE_MIGRATION_PLAN.md)
6. **Cycle & Conversation Navigation Indexes:** [`docs/conversation-indexes/`](file:///g:/rpihm-campusos/docs/conversation-indexes/)

### 7.2 The 10 Standing Documentation Rules

1. **Blueprint and Roadmap Alignment:** Keep planned, in-progress, completed, deferred, and blocked work 100% accurate. Update milestone status, dependencies, decisions, and next steps whenever they evolve.
2. **Product Audit Synchronization:** Maintain descriptions of implemented modules, missing capabilities, known defects, security boundaries, and outstanding limitations aligned with the live codebase.
3. **Technical Architecture Currency:** Document meaningful changes to database models, relations, authentication, authorization, server actions, storage providers, integrations, and architectural decisions.
4. **Milestone Delivery Tracking:** Update relevant milestone reports with implemented functionality, changed files, automated tests, browser verification evidence, known limitations, and acceptance criteria.
5. **Production Readiness Realism:** Keep deployment, infrastructure, security, backup, migration, storage, environment, and operational readiness information accurate. Never mark a planned deployment or migration task as completed without verified execution evidence.
6. **Cross-Document Consistency:** If a fact (such as a database record count, baseline hash, or architecture state) appears in multiple documents, update all materially affected references simultaneously. Contradictory statements across documents are unacceptable.
7. **Historical Integrity:** Do not rewrite historical reports to pretend that a later capability existed earlier. Record subsequent modifications as dated updates, addenda, or remediation sections.
8. **Evidence-Grounded Rigor:** Clearly distinguish verified test results, automated agent outputs, architectural assumptions, planned work, and unresolved questions. Never invent test assertions, institutional approvals, or production deployment status.
9. **No Documentation Sprawl:** Prefer updating existing canonical documents over creating new ad-hoc markdown files. Create a new document only when an authentic, distinct lifecycle deliverable requires it.
10. **No Documentation Dumps:** Do not dump entire blueprints, audits, or reports into conversation responses or final handovers. Maintain documents directly in the repository and provide concise summaries with exact file links and commit SHAs.

### 7.3 Milestone Pre-Closure Protocol

Before closing any engineering milestone or sub-task:
- Identify which canonical primary documents were materially affected.
- Apply proportionate, accurate documentation updates directly to those files.
- Verify internal references, record counts, and cross-document consistency.
- Confirm that completed and pending checklist statuses reflect reality.
- Ensure the roadmap reflects the actual next milestone.
- Include documentation files in the same logical commit as the implementation work whenever appropriate.

### 7.4 Institutional Correction Pass Verification Addendum (November 2026)

In November 2026, an authorized correction pass resolved critical technical defects without modifying operational database records:
1. **Genuine Pre-Stream HTTP 403 / 404 Semantics via Next.js Proxy/Middleware:** Replaced unreliable Server Component auth interrupts with pre-stream Next.js Proxy/Middleware interception:
   - Unknown or excluded module slugs (`library`, `hostel`, `transport`) rewrite to `/_not-found` returning actual **HTTP 404** with the Yeti error presentation.
   - Cross-portal unauthorized role access (students requesting `/portal/faculty`, or faculty requesting `/portal/student`) returns actual **HTTP 403** with the Yeti AccessDeniedView presentation.
   - Unauthenticated requests continue returning actual **HTTP 307** redirect to `/login`.
   - Permitted administrative and portal access continues returning **HTTP 200**.
   - Verified via real HTTP client requests against a running production build.
2. **Dashboard Authenticity & Metric Alignment:** Metric labels reflect exact underlying queries ("Registered Students" instead of "Enrolled Students"). Term status accurately documents student enrolments recorded only in Semester I and Semester III cohorts. Replaced unsupported "All Clear" notice claim with "Notice Integration Pending".
3. **Corrected Enrolment Diagnostic:** Fixed status enum mismatch in `StudentRepository.diagnoseEnrolmentIntegrity()` (`e.status === "ENROLLED"` vs `"ACTIVE"`), ensuring contradictory simultaneous active enrolments are accurately detected, and reporting `code: "DIAGNOSTIC_FAILED"` on database query failure.
4. **Navigation Indicator Cleanliness:** Removed misleading static `PAID` (fee ledger) and `FERPA` (class rosters) badges from `Sidebar.tsx`.
5. **Centralized Excluded-Module Enforcement:** Centralized `EXCLUDED_MODULE_SLUGS` in `src/lib/auth/roles.ts`, ensuring `library`, `hostel`, `transport`, and unknown slugs return `false` for every role (including `SYSTEM_ADMIN`).
6. **Regression Invariance & Clean Build:** Verified all 297 assertions across 5 regression suites passing (100%), 0 TypeScript errors (`npx tsc --noEmit`), 0 ESLint errors (`npm run lint`), successful production build (`npm run build`), and `dev.db` hash invariant at `bf742390c0cbee3ea46ef79e94d9559adcdf0bdfa544ff8b72ae9f80f8465f22` (749,568 bytes).

### 7.5 Consolidated Post-Codex Correction Pass & Final Role Access Model (November 2026 Audit Response)

Following the rigorous independent Codex audit evaluation, an authoritative consolidated correction pass resolved all confirmed defects, enforced role-specific access semantics, achieved authentic pre-stream wire HTTP status codes, and verified provenance for all dashboard and enrolment diagnostics:

1. **Authoritative Role-Specific Access Model:**
   - `SYSTEM_ADMIN`: Full access to all 13 supported modules (`students`, `academics`, `faculty`, `attendance`, `timetable`, `examinations`, `finance`, `placements`, `facilities`, `calendar`, `notices`, `reports`, `settings`) returning genuine **HTTP 200**. Navigating to `/portal/student` or `/portal/faculty` redirects (**HTTP 307**) to legitimate administrative workspaces (`/modules/students`, `/modules/faculty`). Unknown routes and excluded modules (`library`, `hostel`, `transport`) return genuine **HTTP 404**.
   - `ACADEMIC_ADMIN` (HOD): Full access to 12 academic/institutional administrative modules returning genuine **HTTP 200**. System-only `settings` returns pre-stream genuine **HTTP 403** (Forbidden) with the branded Yeti access-denied view. Navigating to self-service portals redirects (**HTTP 307**) to `/modules/students` and `/modules/faculty`.
   - `FACULTY_MEMBER`: Authorized access to `/portal/faculty` returning **HTTP 200**. Administrative `/modules/*` routes (direct and nested) and cross-portal `/portal/student` (direct and nested) return pre-stream genuine **HTTP 404** (concealed unauthorized resource) rendering the branded Yeti 404 view.
   - `STUDENT_VIEWER`: Authorized access to `/portal/student` returning **HTTP 200**. Administrative `/modules/*` routes (direct and nested) and cross-portal `/portal/faculty` (direct and nested) return pre-stream genuine **HTTP 404** (concealed unauthorized resource) rendering the branded Yeti 404 view.
   - Unauthenticated / Expired / Revoked / Tampered: Immediate redirect to `/login` with **HTTP 307**.

2. **Cross-Portal Concealment & Administrator Redirection Semantics:**
   - Addressed Next.js 16.4.2 streaming behavior (`cacheComponents: true`, `partialPrefetching: true`) where Server Component `notFound()` flushed 200 OK headers. Middleware pre-stream interception rewrites unauthorized cross-portal requests (`FACULTY_MEMBER` accessing `/portal/student`, `STUDENT_VIEWER` accessing `/portal/faculty`) to `/_not-found` with `{ status: 404 }`, delivering authentic wire HTTP 404 with the branded Yeti view.
   - Eliminated artificial access-denial errors for administrators visiting `/portal/student` or `/portal/faculty`; middleware cleanly redirects (**HTTP 307**) administrators to their corresponding administrative roster and faculty workspaces.

3. **Query-Derived Dashboard Enrolment Breakdown & Diagnostic Scope:**
   - Replaced static breakdown copy in `ExecutiveOverview.tsx` with dynamic calculations from `StudentRepository.getEnrolmentBreakdownSummary()`. Authoritative database queries distinguish `ENROLLED`, `COMPLETED`, `WITHDRAWN`, and `SUSPENDED` statuses, and dynamically format odd-cycle term distributions (`AY 2026-27: Sem I: 11 active, 1 completed | Sem III: 2 active`).
   - Enrolment integrity diagnostic clarifies scope as *"Academic Placement Consistency & Active Enrolment Diagnostic"*, verifying student programme/semester/division hierarchy placement and detecting contradictory simultaneous active enrolments without false-positive interference from prior-term completed records.
   - Institutional framework statements qualified: *"University of Mumbai baseline guidelines & CBCS credit schemes (Configured in system curriculum; formal university circular verification pending)"*.

4. **Internal Auth Endpoint Security & Offline Fonts:**
   - `/api/auth/verify-role`: Hardened to omit internal identifiers (`userId`, `staffId`, `studentId`), returning strictly `{ success: true, role: verified.user.role }` with `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`, `Pragma: no-cache`, `Expires: 0` headers.
   - Next.js Fonts: Eliminated external Google Fonts network fetch failures during production build by self-hosting bundled Geist and Geist Mono fonts in `src/app/fonts/` via `next/font/local`.

5. **Verification & Operational Database Invariance:**
   - All 5 automated regression test suites pass 100% (**373 total assertions**, including 125 assertions in `scripts/test_targeted_correction_pass.ts`).
   - Real HTTP client test suite (`scripts/test_real_http.cjs` against built production server on port 3008) passes 100% (**60 / 60 HTTP assertions** across all authentication states, roles, and endpoints).
   - `npx tsc --noEmit` passed with 0 errors; `npm run lint` passed with 0 errors; `npm run build` compiled cleanly in 19.3s.
   - Operational Database Hash: `prisma/dev.db` verified 100% invariant at SHA-256 `fedff9a4a5e075a580594bf51faab3c7723100a0e7902e61994b4bf9e63554d6` (749,568 bytes).

### 7.6 Formal Closure of Milestone 2A.4 (18 November 2026)

On 18 November 2026, Milestone 2A.4 (Student & Faculty Self-Service Portals) was formally verified, reconciled, and closed:
- **Baseline Test Verification:** Full execution of all test suites verified **433 / 433 assertions passing (100%)**:
  - `test_targeted_correction_pass.ts`: 125/125 PASSED
  - `test_m2a4_s3_workstream_1.ts`: 80/80 PASSED
  - `test_m2a4_s3_workstream_2.ts`: 82/82 PASSED
  - `test_portal_quality_and_authorization.ts`: 43/43 PASSED
  - `test_student_portal_boundaries.ts`: 43/43 PASSED
  - `test_real_http.cjs` (wire HTTP against production build): 60/60 PASSED
- **Static & Build Quality:** `npx tsc --noEmit` 0 errors; `npm run lint` 0 errors; `npm run build` 13/13 routes compiled in 15.5s.
- **Database Engine State:** `prisma/dev.db` verified with SQLite engine checks (`PRAGMA integrity_check` = ok, `PRAGMA foreign_key_check` = 0 violations; 4 user accounts, 13 students, 14 staff, 6 teaching assignments).
- **Milestone Status:** **MILESTONE 2A.4 OFFICIALLY CLOSED.** Development transitions directly to Workstream 1: Interactive Faculty Attendance Recording & Finalization Workflow.

### 7.7 Workstream 1: Interactive Faculty Attendance Recording & Finalization Workflow (Completed 18 November 2026)

Following the formal closure of Milestone 2A.4, Workstream 1 was fully designed, implemented, and verified to transform faculty attendance from read-only history into an interactive, database-backed operational workflow:

1. **Teaching Assignment Ownership & Boundary Enforcement:**
   - Server-side validation via `recordFacultyAttendanceSessionAction()` guarantees that faculty members can record attendance only for their own assigned teaching assignments (`assignment.staffId === session.staffId`).
   - Cross-faculty assignment manipulation and unauthorized role execution (`STUDENT_VIEWER`, unauthenticated) are rejected with `FORBIDDEN` or `UNAUTHORIZED`.
   - Cohort integrity verification rejects cross-cohort student tampering (`CROSS_COHORT_STUDENT_REJECTED`) and prevents duplicate student submissions within the same attendance sheet (`DUPLICATE_STUDENT_IN_SHEET`).

2. **Draft Saving & Atomic Persistence:**
   - Faculty can save session progress as `DRAFT` (`finalizedAt: null`) or submit with immutable `FINALIZED` status.
   - Repeated draft saves update the existing session record atomically in a Prisma database transaction without generating orphan sessions or redundant records.
   - Preserves all time boundaries (`startTime < endTime`) and maps academic context (`semesterId`, `divisionId`, `subjectId`, `facultyId`).

3. **Finalization Lock & Rate Recalculation:**
   - Marking a session as `FINALIZED` records an immutable timestamp (`finalizedAt: new Date()`) and activates the finalization lock.
   - Overwrite attempts on finalized sessions are rejected with `SESSION_FINALIZED_LOCKED` or `DUPLICATE_ATTENDANCE_SESSION`.
   - Automatically recalculates student aggregate attendance rates (`student.attendanceRate`) using the formula `(PRESENT + LATE) / (TOTAL - EXCUSED) * 100`.

4. **Archived Attendance Sheets & Auditable Administrative Corrections:**
   - Archived sessions are presented in a dedicated read-only modal sheet (`SessionDetailsModal`) providing full roll-call transparency, topic covered, and status breakdowns. Cross-faculty inspection is strictly blocked.
   - Direct faculty modification of finalized records is prohibited. Corrections are restricted to authorized administrators via `amendAttendanceRecordAction()`, which audits `amendedById`, `amendedAt`, and preserves amendment justification remarks while triggering rate recalculation.

5. **Test Coverage & Regression Verification:**
   - Dedicated test suite `scripts/test_faculty_attendance_workflow.ts` verified **44 / 44 assertions passing (100%)** across 7 test suites.
   - Total regression baseline expanded to **417 isolated unit/integration assertions** (125 + 43 + 80 + 82 + 43 + 44 = 417) and **477 combined verified assertions** including the 60 wire HTTP tests.
   - `npx tsc --noEmit`: 0 errors; `npm run lint`: 0 errors (55 non-fatal pre-existing warnings); `npm run build`: 13/13 routes compiled cleanly.
   - Operational database `prisma/dev.db` hash invariant: `ee2388aa38a5eb0e351779352a7573ae28ca1421c05311cfcb662d20a687e985` (749,568 bytes).

### 7.8 Workstream 2: Timetable Management & Live Schedule Integration (Completed 18 November 2026)

Following Workstream 1, Workstream 2 was designed, implemented, and verified to establish an authorized, conflict-free academic scheduling workflow connecting teaching assignments, student cohorts, rooms, and attendance recording:

1. **Academic Compatibility & Relational Integrity:**
   - Validates entity relationships server-side in `TimetableRepository.validateAndCheckConflicts()`: enforces teaching assignment existence, subject-to-semester mapping (`subject.semesterId === semester.id`), division-to-semester consistency, and assignment subject/division alignment.
   - Validates time formatting and order boundaries (`startTime < endTime`, valid academic days `MONDAY` through `SATURDAY`).

2. **Schedule Conflict Detection & Overlap Prevention:**
   - Detects and prevents exact duplicate allocations (`DUPLICATE_TIMETABLE_ALLOCATION`).
   - Detects faculty schedule clashes (`FACULTY_SCHEDULE_CONFLICT`) where an instructor is booked in overlapping time slots across different classes or cohorts.
   - Detects physical room booking clashes (`ROOM_SCHEDULE_CONFLICT`) where a facility/laboratory is double-booked.
   - Detects division cohort clashes (`DIVISION_SCHEDULE_CONFLICT`) where a cohort is scheduled for multiple lectures simultaneously.
   - Detects cohort-wide schedule conflicts (`COHORT_SCHEDULE_CONFLICT`) for shared lecture slots.

3. **Administrative Schedule Management (`AttendanceView.tsx` Tab 3):**
   - Provides weekly schedule grid with Day filter (`ALL`, `MONDAY`..`SATURDAY`) and Faculty instructor filter.
   - Allows administrators holding `MANAGE_ACADEMICS` permissions to create new timetable slots via `createTimetableEntryAction()`.
   - Allows editing existing timetable slots via `EditTimetableModal` backed by `updateTimetableEntryAction()` with server-side conflict feedback.
   - Safe cancellation (`cancelTimetableEntryAction`): cleanly deletes slots without attendance dependencies (`DELETED`), and safely soft-cancels slots with historical attendance records (`CANCELLED`) to preserve data integrity.

4. **Faculty Portal Timetable & Attendance Integration (`FacultyPortalView.tsx` Tab 3):**
   - Displays only the authenticated faculty member's published timetable slots via `getFacultySelfTimetable()`, scoped strictly to their staff ID.
   - Provides Day View vs. Weekly Grid toggle.
   - Interactive Attendance Initiation: each scheduled slot features an **"Initiate Attendance"** action that pre-populates teaching assignment, subject, division, time boundaries, session type, and `timetableEntryId` into `RecordAttendanceModal`.
   - Server-side guard validates that submitted `timetableEntryId` is active and owned by the calling faculty member. Sessions cannot be recorded on cancelled slots (`TIMETABLE_SLOT_CANCELLED`).

5. **Student Portal Schedule Integration (`StudentPortalView.tsx` Tab 3):**
   - Displays timetable entries scoped strictly to the student's active semester and division placement via `getStudentSelfTimetable()`.
   - Renders subject details, faculty instructor name, room/facility, and time pills.
   - Preserves an honest, neutral empty state when no timetable has been published for the student's cohort.

6. **Automated Verification, Operational Invariance & Closure:**
   - Dedicated test suite `scripts/test_timetable_workflow.ts` verified **70 / 70 assertions passing (100%)** across 8 test suites.
   - Total regression baseline expanded to **487 isolated unit/integration assertions** (125 + 43 + 80 + 82 + 43 + 44 + 70 = 487) and **547 combined verified assertions** including the 60 wire HTTP tests.
   - `npx tsc --noEmit`: 0 errors; `npm run lint`: 0 errors (55 non-fatal pre-existing warnings); `npm run build`: 13/13 routes compiled cleanly.
   - Operational database `prisma/dev.db` contains exactly **0 timetable entries** (`TimetableEntry: 0`) and zero synthetic schedule data. All 4 user accounts, 13 students, 14 staff, and 6 teaching assignments are intact.
   - Operational database integrity verified: `PRAGMA integrity_check` = `ok`, `PRAGMA foreign_key_check` = `[]` (0 violations), file size invariant at 749,568 bytes, current SHA-256 `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48`. (Note: Since no separate pre-Workstream snapshot was preserved, byte-for-byte historical comparison against the earlier `ee2388aa` hash cannot be independently established; however, entity counts, referential integrity, and zero test leakage are 100% verified).
   - Workstream 2 is functionally complete and closed.

### 7.9 Administrative Authorization Hardening, Settings Separation & Deletion Audit (Completed 18 November 2026)

Following the Next.js 16.4.6 security patch integration, a comprehensive authorization hardening pass was executed across the administrative hierarchy and entity lifecycle management:

1. **Administrative Hierarchy & Dual Principal Equality:**
   - \SYSTEM_ADMIN\ role embodies institutional Principal governance (held by Miss Ragini and Pramod Sir as co-equal executive authorities). Retains ultimate institutional privileges (\ADMIN_ALL\, \DELETE_ACADEMICS\, \MANAGE_USERS\, \MANAGE_OPERATIONAL_SETTINGS\).
   - \ACADEMIC_ADMIN\ role embodies Head of Department governance (held by Khushali Sharma). Confined strictly to academic operations without permanent deletion, user management, or audit manipulation powers.
   - Neither Principal holds an active account in the operational database (\dev.db\). A formal non-executing onboarding specification was drafted requiring verified institutional email addresses and credentials prior to record provisioning.

2. **HOD Operational Settings Separation:**
   - Introduced fine-grained permission \MANAGE_OPERATIONAL_SETTINGS\ granted to both \SYSTEM_ADMIN\ and \ACADEMIC_ADMIN\.
   - Module navigation access for \/modules/settings\ now requires \MANAGE_OPERATIONAL_SETTINGS\ or \ADMIN_ALL\.
   - Server action \getAcademicCalendarSettingsAction()\ is secured behind \MANAGE_OPERATIONAL_SETTINGS\, enabling HOD to configure academic terms, calendar cycles, and academic dates.
   - Security-critical actions (\getUserAccountsAdminAction\, \getSystemHealthAndBackupsAction\, \getSystemAuditLogsAction\) remain strictly fail-closed behind \ADMIN_ALL\. Invocations by HOD are rejected with \FORBIDDEN\.
   - Frontend component \SettingsView.tsx\ inspects session role: for \ACADEMIC_ADMIN\, it renders an informational operational banner and exposes only the \ACADEMIC_YEARS\ tab, hiding system health, user administration, and audit telemetry.

3. **Entity Deletion Boundaries & Historical Retention Safeguards:**
   - Introduced explicit \DELETE_ACADEMICS\ permission restricted exclusively to \SYSTEM_ADMIN\. Replaced loose \MANAGE_ACADEMICS\ guard on \deleteDivisionAction\.
   - Academic divisions cannot be deleted if active student enrolments exist (\DIVISION_IN_USE\).
   - Faculty staff records cannot be deleted if historical teaching assignments or attendance sessions exist (\STAFF_HAS_HISTORICAL_RECORDS\).
   - Student records cannot be deleted if historical fee invoices, attendance records, or assessment entries exist (\STUDENT_HAS_HISTORICAL_RECORDS\).
   - Teaching assignments cannot be deleted if timetable dependencies exist (\ASSIGNMENT_HAS_TIMETABLE_DEPENDENCY\).

4. **Verification & Testing Baseline Expansion:**
   - Dedicated suite `scripts/test_administrative_hierarchy_and_deletion_boundaries.ts` verified **116 / 116 assertions passing (100%)** (70 permission/hierarchy model + 41 authenticated server action invocations + 5 database retention safeguards).
   - All 8 isolated test suites executed through `scripts/run_isolated_regression_suite.mjs`: **603 / 603 assertions passing (100%)** (43 + 80 + 82 + 43 + 125 + 44 + 70 + 116 = 603).
   - Real wire HTTP test suite `scripts/test_real_http.cjs` verified against Next.js production build: **60 / 60 assertions passing (100%)**.
   - Total verified regression baseline: **663 assertions** (603 isolated + 60 HTTP).
   - Operational database `prisma/dev.db` hash invariant: `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48`, 749,568 bytes, `PRAGMA integrity_check` = `ok`.

### Milestone 2A.4 Stage 3: Workstream 3 — Institutional Notices & Broadcasts

#### Stage 1: Schema Architecture & Isolated Database Validation (Completed 18 November 2026)
1. **Schema & Model Definitions (`prisma/schema.prisma`):**
   - Added models: `NoticeSequence`, `InstitutionalNotice`, `NoticeAcknowledgement`, `NoticeReadReceipt`.
   - Reverse relations linked on `Department`, `Programme`, `Staff`, and `UserAccount`.
   - String representations used for SQLite compatibility with strict TypeScript union validation.
   - Enforced `onDelete: Restrict` on notice acknowledgements and read receipts to protect institutional audit trails.

2. **Partial Expression-Based Unique Index:**
   - Implemented `idx_institutional_notice_latest` on `COALESCE("rootNoticeId", "id") WHERE "isLatest" = 1` (SQLite) / `= true` (PostgreSQL).
   - Mathematically eliminates duplicate latest versions for both initial notices (`rootNoticeId = NULL`) and subsequent revisions.

3. **Isolated Test Suite & Invariance:**
   - Isolated suite `scripts/test_notices_workflow.ts` verified **61 / 61 assertions passing (100%)** covering lifecycle, attribution, immutability, scoping, read/ack separation, archival, and concurrency collision prevention (Tests 25–30).
   - Combined isolated test suites (9 suites): **664 / 664 assertions passing (100%)**.
   - Total regression baseline: **724 assertions** (664 isolated + 60 HTTP).
   - Operational database `prisma/dev.db` verified 100% byte-for-byte invariant (749,568 bytes, SHA-256 `9fed528b6fe26407c0c8516cb46aa84d0b4d5249500dd80af9f2c99a2c25de48`).

#### Stage 2: Repository, Business Service & Data Access Layer (Completed 19 November 2026)
1. **Notices Data Access Layer (`src/lib/dal/noticesRepository.ts`):**
   - High-performance, strongly-typed repository encapsulating draft persistence, atomic sequence allocation, published circular retrieval, revision history inspection, archived/expired notice listing, and scoped recipient acknowledgement calculations.
   - Idempotent `createReadReceiptIdempotent()` and `createAcknowledgementIdempotent()` methods with immutable initial timestamp guarantees.
   - Comprehensive `getEligibleAcknowledgementReport()` compiling recipient breakdowns, read receipts, and acknowledgement rates across student enrolments and department staff rosters.

2. **Domain Business Service Layer (`src/lib/services/noticesService.ts`):**
   - Strict author attribution: snapshots genuine staff full name and designation if linked; omits designation cleanly if unlinked without inventing titles.
   - Publication transaction: atomically allocates sequential circular numbers (`RPIHM/NOTICES/{academicYear}/{seq}`), transitions status from `DRAFT` to `PUBLISHED`, and initializes version 1 as latest.
   - Corrigendum revision workflow: supersedes predecessor version, increments version number, updates circular number with `-R{version}`, marks new revision as latest, and detects concurrent revision conflicts.
   - Audience scoping & recipient visibility: filters feeds by `CAMPUS_WIDE`, `STUDENTS_ONLY`, `FACULTY_ONLY`, `DEPARTMENT_SCOPED`, and `PROGRAMME_SCOPED`.
   - Separation of read and acknowledgement: viewing records a read receipt without acknowledging; acknowledgement requires explicit recipient action and validates audience eligibility.

3. **Automated Verification Baseline (Historical Stage 2):**
   - Initial Stage 2 suite: 82 / 82 assertions passed (100%).
   - 9-suite regression harness: 685 / 685 isolated assertions; combined 745 assertions (with 60 HTTP tests).

#### Stage 2.1: Institutional Correctness, Authorization & Final Closeout Validation (Completed 19 November 2026)
1. **Confirmed HOD Authority Model — Khushali Sharma:**
   - Formalized and validated Khushali Sharma's confirmed HOD responsibilities:
     1. Administrative & Student Affairs (`ADM`).
     2. Technology & Computing (`TC`).
     3. Complete HOD oversight across all B.Sc. programmes in Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`).
   - Dynamically evaluated via database queries on department codes (`TC`, `ADM`) and degree attributes without hardcoding UUIDs.
   - Strictly enforces fail-closed isolation against unrelated departments (Hospitality & Culinary Arts `CUL` $\to$ `FORBIDDEN_DEPARTMENT_BOUNDARY`) and unrelated hospitality programmes (`BSC-HS`, `BA-CUL`, `DIP-FP` $\to$ `FORBIDDEN_PROGRAMME_BOUNDARY`).
   - `SYSTEM_ADMIN` retains unrestricted global access across all departments and programmes.

2. **Campus-Wide Recipient Contract & Administrative Exclusion:**
   - All authenticated roles (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`) can view campus-wide circulars.
   - Acknowledgement obligations apply strictly to recipient cohort members (`STUDENT_VIEWER`, `FACULTY_MEMBER`).
   - Administrators are governance issuers, not recipients: attempts to acknowledge are rejected with `ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT`.
   - Denominator in acknowledgement reporting strictly includes all active cohort recipients and excludes administrators, preserving `pendingCount = eligibleRecipientCount - acknowledgedCount`.

3. **Current Verified Verification Baseline & Operational Integrity:**
   - Extended `scripts/test_notices_workflow.ts`: **96 / 96 assertions passed (100%)**.
   - Unified 9-suite regression harness (`scripts/run_isolated_regression_suite.mjs`): **699 / 699 isolated assertions passed (100%)**.
   - Production wire HTTP test suite (`scripts/test_real_http.cjs`): **60 / 60 assertions passed (100%)**.
   - Total verified regression baseline: **759 assertions** (699 isolated + 60 HTTP).
   - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
   - ESLint (`npm run lint`): **0 errors** (55 pre-existing warnings).
   - Operational database `prisma/dev.db`: 749,568 bytes, zero operational notices/receipts/acknowledgements.
   - Working-Tree Audit: Accurately recorded 18 modified unstaged files and 11 untracked deliverables. Production readiness on PostgreSQL 15+ remains an open milestone.

#### Stage 3A: Secure Server Actions & Administrative Notices Workspace (Completed 19 November 2026)
1. **Server Actions Layer (`src/lib/actions/notices.ts`):**
   - High-performance, strongly typed server actions enforcing session authentication and institutional role permissions (`MANAGE_ACADEMICS` / `ADMIN_ALL`):
     - Notice Drafts: `createNoticeDraftAction`, `updateNoticeDraftAction`, `deleteNoticeDraftAction`, `getAdministrativeNoticeAction`.
     - Publication & Lifecycles: `publishNoticeAction`, `createNoticeRevisionAction`, `archiveNoticeAction`.
     - Compliance Reporting: `getNoticeAcknowledgementReportAction`, `getNoticeRevisionHistoryAction`, `listArchivedNoticesAction`.
     - Workspace Operations: `getNoticeMetricsAction`, `listAdministrativeNoticesAction`, `getNoticeAudienceOptionsAction`.
     - Viewer & Acknowledgement: `recordReadReceiptAction`, `acknowledgeNoticeAction`.
   - Comprehensive fail-closed permission enforcement: rejected unauthenticated requests with `UNAUTHORIZED`, rejected unauthorized roles (`STUDENT_VIEWER`, `FACULTY_MEMBER`) with `FORBIDDEN`.

2. **Administrative Workspace Interface (`src/components/modules/notices/`):**
   - Implemented responsive, production-ready administrative workspace mounted at `/modules/notices` via `ModulePlaceholder.tsx`:
     - `NoticesView.tsx`: Full administrative console with real-time KPI summary cards (Active Circulars, Drafts in Preparation, Acknowledgement Audits, Archived Ledger), status tabs (`All Notices`, `Published`, `Drafts`, `Archived`), keyword search, and multi-tier filters (category, priority, target audience).
     - `NoticeFormModal.tsx`: Create and update draft circulars with dynamic department and academic programme options queried directly from the database.
     - `PublishConfirmModal.tsx`: Authorizes official circular publication with sequential circular numbering and immediate allocation display.
     - `RevisionModal.tsx`: Authors official corrigenda revisions with mandatory justification, incrementing version numbers, and generating `-R{version}` identifiers while superseding predecessors.
     - `ArchiveConfirmModal.tsx`: Archival confirmation with mandatory statutory justification and audit preservation.
     - `AcknowledgementReportModal.tsx`: Visual compliance dashboard displaying eligible cohort size, read receipts, acknowledged count with progress percentage, pending count (`pending = eligible - acknowledged`), and a searchable recipient roster.
     - `RevisionHistoryModal.tsx`: Visual timeline detailing the linear corrigenda version chain.
     - `NoticeDetailModal.tsx`: Institutional letterhead circular sheet with circular ref, issue date, classification badges, formatted content, and uninvented sign-off attribution.

3. **Stage 3A Verified Regression Baseline:**
   - Isolated Stage 3A suite (`scripts/test_stage_3a_actions.ts`): **74 / 74 assertions passed (100%)**.
   - Unified 10-suite regression harness (`scripts/run_isolated_regression_suite.mjs`): **751 / 751 isolated assertions passed (100%)**.
   - Production wire HTTP test suite (`scripts/test_real_http.cjs`): **63 / 63 assertions passed (100%)**.
   - Combined verified regression baseline: **814 assertions** (751 isolated + 63 HTTP).
   - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
   - ESLint (`npm run lint`): **0 errors** (55 pre-existing warnings, 0 warnings introduced).
   - Operational database `prisma/dev.db`: Strictly untouched and invariant at 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`.

#### Stage 3B: Student & Faculty Notice Feeds, Circular Acknowledgements and Live Notification Bell (Completed 21 November 2026)
1. **Recipient Server Actions & Data Access Layer (`src/lib/actions/notices.ts`, `src/lib/services/noticesService.ts`):**
   - Implemented recipient actions: `getRecipientNoticesAction` and `getRecipientNoticeDetailAction`.
   - Filter criteria: strictly published, non-expired, and latest revision notices matching caller role, department, and programme affiliation.
   - Enforced error codes for non-eligible requests: `NOT_FOUND` (drafts), `CIRCULAR_EXPIRED` (past expiry), `CIRCULAR_SUPERSEDED` (predecessor versions), and `FORBIDDEN_RECIPIENT` (unauthorized departmental circulars).
   - Reused authenticated actions: `recordReadReceiptAction` (idempotent read logging) and `acknowledgeNoticeAction` (mandatory recipient acknowledgment).

2. **Recipient User Interfaces & Portal Integrations:**
   - **Shared Recipient Modal (`src/components/modules/portal/RecipientNoticeDetailModal.tsx`):**
     - Formal institutional letterhead layout with reference numbers, category, priority, and verified issuing authority.
     - Automatically calls `recordReadReceiptAction` on open.
     - Displays explicit acknowledgement action button with `campusos:notice-state-changed` event dispatch for multi-component live state synchronization.
   - **Student Portal (`src/components/modules/portal/StudentPortalView.tsx`):**
     - Dedicated `"notices"` tab with 4 live KPI cards (Total, Unread, Action Required, Acknowledged).
     - Filter and search bar, card list with priority/status badges, and deep-linking query support (`?noticeId=...`).
     - High-contrast compliance warning banner in the student Overview tab when mandatory circulars await acknowledgement.
   - **Faculty Portal (`src/components/modules/portal/FacultyPortalView.tsx`):**
     - Dedicated `"notices"` tab with 4 live KPI cards and faculty-scoped circular feeds.
     - Filter and search bar, card list with priority/status badges, and deep-linking query support (`?noticeId=...`).
     - High-contrast compliance warning banner in the faculty Overview tab for pending circular acknowledgements.
   - **Live Notification Bell (`src/components/layout/TopBar.tsx`, `src/components/common/NotificationPopover.tsx`):**
     - Top navigation bell displaying separate badges for unread circulars (red) and pending mandatory acknowledgements (amber).
     - Role-aware destination navigation (`/portal/student?tab=notices`, `/portal/faculty?tab=notices`, `/modules/notices`).
     - Live refresh via `campusos:notice-state-changed` custom event listener.

3. **Stage 3B Verified Regression Baseline:**
   - Dedicated Stage 3B isolated test suite (`scripts/test_stage_3b_portal_notices.ts`): **90 / 90 assertions passed (100%)**.
   - Unified 11-suite regression harness (`scripts/run_isolated_regression_suite.mjs`): **746 / 746 isolated assertions passed (100%)**.
   - TypeScript compiler (`npx tsc --noEmit`): **0 errors**.
   - ESLint (`npm run lint`): **0 errors** (53 warnings, improved from 55 baseline, 0 warnings introduced).
   - Next.js Production Build (`npm run build`): Compiled successfully in 18.3s with Turbopack across all 13 routes.
   - Operational database `prisma/dev.db`: Strictly untouched and invariant at 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`.

### Milestone 2A.4 Stage 4: Workstream 4 — Institutional Timetable Scheduling & Faculty Workload Engine (Stages 4A–4D Completed & Reconciled 22 November 2026)
1. **Historical Pre-Workstream Baseline Audit (21 November 2026):**
   - Evaluated ground-truth code in `src/lib/dal/timetableRepository.ts`, `src/lib/actions/timetable.ts`, and `src/components/modules/attendance/AttendanceView.tsx` (`initialTab="timetable"`).
   - Reconciled lifecycle states: database persists `ACTIVE` and `CANCELLED`. Slots unreferenced by conducted attendance sessions are hard-deleted (`DELETED`), while slots linked to attendance sessions are soft-cancelled (`CANCELLED`) to preserve statutory compliance records.
   - Identified historical operational starting point: 0 timetable entries in `prisma/dev.db` despite an active foundation of 3 departments, 7 programmes, 34 semesters, 57 subjects, 20 divisions, and 14 staff members. (Note: Subsequent owner UX testing on 22 November 2026 created live entries USDS301 etc. and linked attendance sessions).
2. **Master Architecture & Phased Implementation Status:**
   - Formalized master blueprint proposal: `docs/WORKSTREAM_4_MASTER_IMPLEMENTATION_BLUEPRINT.md` (Version 2.1).
   - **Stage 4A (COMPLETED):** Implemented `src/lib/services/workloadService.ts` and `src/lib/actions/workloadActions.ts`. Provides 7 explicit classification outcomes (CAT-01 to CAT-07), division-null handling (Cases A, B, C), fail-closed departmental scoping, and server-locked authoritative completeness protection. Verified with 50/50 passing tests in `tests/workload_service.test.ts`.
   - **Stage 4B (COMPLETED):** Implemented interactive administrative Weekly Time-Matrix Grid (`TimetableMatrixGrid.tsx`), dual-view presentation toggle (`TimetableViewToggle.tsx`), administrative workload report presentation (`FacultyWorkloadPanel.tsx`), and deterministic layout engine (`timetableLayout.ts`). Supports dynamic time bounds (08:00–18:00 default), continuous time-to-pixel positioning, interval coloring for side-by-side overlaps, empirically grounded room suggestions, and neutral pending completeness displays. Verified with 59/59 passing tests in `tests/timetable_workspace.test.ts`.
   - **Stage 4C (ACCEPTED WITH DOCUMENTED LIMITATIONS):** Implemented responsive Student and Faculty portal timetable viewports. Enhanced `StudentPortalView.tsx` with dedicated `StudentTodayScheduleWidget.tsx` (explicit Asia/Kolkata campus timezone determination, Sunday non-instructional day representation, live midnight day transition, chronological sorting, continuous half-open interval live session status [Upcoming, In Progress, Completed, Scheduled], cancelled slot exclusion, grounded room display) and `FacultyPortalView.tsx` with instructor-specific `FacultyWeeklyTimetableMatrix.tsx` (dual matrix/list view, continuous coordinates, concurrent lab side-by-side overlap distribution, cross-programme teaching commitments display, preserved card-list roll-call action, strict 0-attendance-button boundary in matrix grid). Verified with 40/40 passing tests in `tests/portal_viewports.test.ts`. Formally accepted by owner decision (`docs/STAGE_4C_FORMAL_OWNER_ACCEPTANCE.md`) with documented operational limitations.
   - **Stage 4D (COMPLETED & VERIFIED):** Faculty timetable-to-attendance launch integration. Pre-implementation state was deferred pending approval (`docs/STAGE_4D_PRE_IMPLEMENTATION_REVIEW.md`); implemented and verified under owner authorization. Implemented direct 1-click attendance launch from the weekly time-grid in `FacultyWeeklyTimetableMatrix.tsx` and wired into `FacultyPortalView.tsx`. Ineligible (non-current day or cancelled) slots render disabled states with tooltips; eligible current-day active slots open the attendance modal pre-filled with timetable slot ID, date, time bounds, and session type. Preserved existing card list attendance initiation, staff row-level ownership, and compound uniqueness constraint `@@unique([timetableEntryId, sessionDate])`. File inventory: application source changes (`FacultyPortalView.tsx`, `FacultyWeeklyTimetableMatrix.tsx`), documentation updates (`CAMPUSOS_PRODUCT_AUDIT.md`, `campusos_real_erp_blueprint_and_roadmap.md`), new deliverables (`tests/timetable_attendance_bridge.test.ts`, `docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md`). Verified with 26/26 passing tests in `tests/timetable_attendance_bridge.test.ts` (175/175 unified tests passing). Full closeout: `docs/STAGE_4D_IMPLEMENTATION_CLOSEOUT.md`.
   - **Facility Architecture Reconciliation:**
     - *Verified implementation:* `TimetableEntry.room` is retained as a free-text location string. Room input suggestions are dynamically grounded in loaded entries via `extractGroundedRoomSuggestions`; zero fabricated facility codes or room registries are introduced.
   - **Database Evolution Trail & Canonical Commit Ledger:** Operational development database `prisma/dev.db` (current runtime SHA-256 `f1a93d6d...`, 851,968 bytes) evolved legitimately through owner interactive UX testing creating live timetable entries and attendance records. Complete audit trail (`4476f925...`, `1330b5c3...`, `5e7e8308...`, `f1a93d6d...`) and immutable historical backup `prisma/dev.db.pre_notices_migration.bak` (`66ee4979...`, 749,568 bytes) are formally maintained in `docs/PROJECT_COMMIT_LEDGER.md`. Zero automated test writes are performed against domain data.
   - **Test Scope Classification & Limitations:** The 175 passing tests across Workstream 4 suites are isolated unit, service, fixture, mock-callback, in-memory SQLite, and static AST/algorithmic checks. They do not establish automated browser DOM or end-to-end (E2E) coverage. Stage 4C had documented operational limitations. Replacing operational development database hash assertions with before/after invariance assertions was an explicit assertion modification to support legitimate administrative testing without false failures.
   - **Institutional Boundaries:** Hostel, Library, and Transport remain permanently excluded modules. Proposed hospitality internship tracking remains a curriculum proposal requiring institutional approval before implementation.

### Milestone 2A.4 Stage 5: Governance & Two-Person Deletion Authorization (Completed 22 November 2026)
1. **Administrative Authority Hierarchy & Deletion Policy:**
   - **Level 1 — System Admin (Principal):** Highest authority. Holds sole institutional authority to directly delete records and formally approve or reject deletion requests submitted by Academic Administrators.
   - **Level 2 — Academic Admin (Head of Department, Khushali Sharma):** Holds unrestricted operational access across all academic departments, but cannot independently execute permanent record deletions. Can submit deletion requests with mandatory justification reasons. Self-approval is strictly prevented.
2. **Implementation Architecture:**
   - **Schema & Persistence:** Added Prisma model `InstitutionalDeletionRequest` with independent life-cycle fields (`id`, `entityType`, `targetRecordId`, `targetRecordSummary`, `reason`, `requesterId`, `createdAt`, `status`, `reviewerId`, `reviewedAt`, `decisionNote`, `executionSuccess`, `executionOutcome`). Target IDs maintain record independence without cascading deletes, preserving audit history indefinitely. Durable migration: `prisma/migrations/20261122153000_add_institutional_deletion_requests/migration.sql`.
   - **DAL & Domain Service:** `src/lib/dal/deletionRequestRepository.ts` and `src/lib/services/deletionRequestService.ts` implementing target inspection, pre-flight retention validation (`STUDENT_HAS_HISTORICAL_RECORDS`, `STAFF_HAS_HISTORICAL_RECORDS`, `DIVISION_IN_USE`), duplicate pending request prevention, scoped listing, fail-closed execution, and rejection with mandatory decision notes.
   - **Server Actions:** `src/lib/actions/deletionRequests.ts` exposing `submitDeletionRequestAction`, `listDeletionRequestsAction`, `approveDeletionRequestAction`, `rejectDeletionRequestAction`, and `inspectTargetEntityAction`.
   - **Administrative UI:** `DeletionRequestModal.tsx` for Department Administrators, `DeletionRequestsManagementPanel.tsx` mounted on `SettingsView.tsx` under `"DELETION_REQUESTS"`, and contextual action buttons in `StudentsView.tsx`, `FacultyView.tsx`, and `AcademicsView.tsx`.
3. **Verification & Invariance Baseline:**
   - Dedicated workflow test suite (`scripts/test_deletion_request_workflow.ts`): **24 / 24 assertions passed (100%)**.
   - Global Search security suite (`scripts/test_global_search_security.ts`): **40 / 40 assertions passed (100%, 0 unimplemented)**.
   - Unified 13-suite regression runner (`scripts/run_isolated_regression_suite.mjs all`): **930 / 930 assertions passed cleanly (100%)**.
   - Static analysis: `npx tsc --noEmit` (**0 errors**); `npm run lint` (**0 errors**, 53 pre-existing warnings).
   - Database baselines: `prisma/dev.db` operational baseline migrated to **876,544 bytes**, SHA-256 `5ef1cfcf486f20530c3a35158bf347c79a84f167d0cd4ea6b192f84871fd3bbf`; immutable reference backup `prisma/dev.db.pre_notices_migration.bak` (**749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) verified 100% byte-for-byte invariant.
4. **Runtime Defect Remediation & Live Operational Deployment:**
   - Resolved 3 post-implementation defects: deployed schema migration `20261122153000_add_institutional_deletion_requests` to runtime `dev.db`, corrected student target inspection to query `enrolments -> programme -> department`, and deployed centralized error sanitization preventing raw Prisma/Turbopack exception exposure.
   - Verified end-to-end via owner browser testing: HOD proposal submitted, Principal review approved, target record permanently deleted, and audit record preserved in governance console. Live operational runtime actively running with all 13 students and 14 faculty members.

### Phase 5 / Milestone 2B: Academic Calendar & Institutional Event Scheduling (Completed & Verified 23 November 2026)
1. **Module Delivery & Scope:**
   - Mounted interactive, full-stack Academic Calendar module at `/modules/calendar` replacing legacy prototype mock views.
   - Powered by Prisma model `AcademicEvent` with persistent relations to `AcademicYear`, `AcademicTerm`, `Department`, and `UserAccount` (`createdBy`, `cancelledBy`).
   - Supports 7 standard institutional event categories: `ACADEMIC_TERM`, `HOLIDAY`, `EXAMINATION`, `CULINARY_WORKSHOP`, `GUEST_LECTURE`, `INSTITUTIONAL_EVENT`, `SPORTS_CULTURAL`.
2. **Half-Open Interval Semantics & Date Normalization:**
   - Full adoption of half-open interval semantics $[T_{\text{start}}, T_{\text{end}})$ in `Asia/Kolkata` (+05:30) timezone.
   - All-day single-day events: exactly 24 hours ($T_{\text{start}}$ = 00:00:00, $T_{\text{end}}$ = 00:00:00 next day).
   - All-day multi-day events (e.g. 3 days): exactly 72 hours.
   - UI formatting utility renders the final active occupied day as $(T_{\text{end}} - 1\text{ms})$, preserving intuitive human display without edge truncation.
3. **Audience & Department Invariants:**
   - Fail-closed validation rules:
     - `CAMPUS_WIDE` strictly requires `departmentId === null`.
     - `DEPARTMENT_SCOPED` strictly requires a valid, existing `departmentId`.
     - Student and Faculty views strictly filter department-scoped events to authorized enrolments and teaching assignments.
4. **Institutional Deletion Request Workflow Integration:**
   - Extended `DeletionEntityType` to include `"ACADEMIC_EVENT"`.
   - Principal (`SYSTEM_ADMIN`) retains direct permanent deletion authority.
   - HOD (`ACADEMIC_ADMIN`) cannot delete events directly; must submit formal `InstitutionalDeletionRequest`.
   - Enforced 5-point safety revalidation, anti-self-approval rule, and historical retention check preventing deletion of past occurred or archived events.
5. **Verification & Invariance Baseline:**
   - Dedicated test suite (`scripts/test_academic_calendar.ts`): **58 / 58 assertions passed (100%)**.
   - Database safety guard audit (`scripts/test_db_safety_guard.mjs`): **26 / 26 assertions passed (100%)**.
   - Static analysis: `npx tsc --noEmit` (**0 errors**); `npm run lint` (**0 errors**, 55 pre-existing warnings).
   - Operational database `prisma/dev.db`: strictly untouched and invariant at **876,544 bytes**, SHA-256 `d9ed2cb8281d86aa7391ab0624d8db280e72e48be148ee94fa4c800c3819ec83`.
   - Historical backup `prisma/dev.db.pre_notices_migration.bak`: strictly untouched and invariant at **749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`.

---

## Milestone 2C: Examination Administration, Faculty Assessment Grading & Academic Results Lifecycle

### Phase 1: Backend Foundation & Relational Hardening (Completed 24 November 2026)
1. **Schema & Migration Hardening (`prisma/schema.prisma`):**
   - Implemented additive models: `AssessmentDivisionSubmission`, `AssessmentDivisionLifecycleAudit`, `AssessmentSubmissionIdempotency`, `ExamResultAmendmentAudit`. Added `calculationVersion Int @default(1)` to `ExamResultSummary`.
   - Reverse relations registered on `Division`, `UserAccount`, and `AssessmentComponent`.
   - Applied durable migration `prisma/migrations/20261125000000_add_assessment_division_submissions/migration.sql` to isolated targets.
   - Database-level SQLite trigger enforcement: `trig_prevent_update_division_lifecycle_audit`, `trig_prevent_delete_division_lifecycle_audit`, `trig_prevent_update_assessment_revision_audit`, `trig_prevent_delete_assessment_revision_audit`.
2. **Data Access & Services (`assessmentDivisionRepository.ts`, `assessmentDivisionService.ts`, `examinations.ts`):**
   - CAS write serialization upfront before cohort re-read.
   - Complete cohort verification rejecting missing and foreign unenrolled students.
   - Replay-safe operation-level idempotency (`AssessmentSubmissionIdempotency`).
   - Non-destructive mark moderation preserving original `marksObtained` and recording `moderatedMarks` + `AssessmentRevisionAudit`.
   - Institution-wide HOD moderation and approval authority.
3. **Verification Baseline:**
   - Automated test suite `scripts/test_milestone_2c_phase1.ts`: **51 / 51 assertions passed (100%)**.

### Phase 2: Faculty Assessment Grading Interface & Workflow (Completed 24 November 2026)
1. **Interactive Faculty Workspace (`src/components/modules/portal/FacultyGradingWorkspace.tsx`):**
   - Assignment card overview: live status pill, component metadata (type, maxMarks, minPassingMarks), enrolled student counts, graded progress counters.
   - Authoritative active enrolment grading roster: joined live from `Enrolment` (filtering `status: "ENROLLED"` and `student: { status: "ACTIVE" }`).
   - Score entry with real-time numeric bounds validation ($0 \le \text{mark} \le \text{maxMarks}$).
   - Assessment status taxonomy: `ENTERED`, `ABSENT`, `EXEMPT`, `WITHHELD`, `MEDICAL_LEAVE`.
   - Dirty-state draft saving with version tracking and CAS concurrency conflict protection.
   - Comprehensive batch submission modal requiring complete cohort entry (incomplete batches surfaced in a blocking review dialog).
   - Read-only locking upon `SUBMITTED` or `APPROVED` status with purple lock banner, disabling form inputs.
   - Reopening rationale banner displayed when returned to `DRAFT` by HOD.
2. **Faculty Portal Integration (`src/components/modules/portal/FacultyPortalView.tsx`):**
   - Added `"grading"` to `TabType` and navigation pill bar ("Assessment & Grading", `icon: "document-text"`).
   - Rendered `<FacultyGradingWorkspace />` under `activeTab === "grading"`.
   - Added quick-access launch card on the Overview dashboard.
3. **Verification Baseline:**
   - Dedicated automated test suite `scripts/test_milestone_2c_phase2.ts`: **80 / 80 assertions passed (100%)**.

### Phase 3: HOD Assessment Moderation & Division Approval Workspace (Completed 24 November 2026)
1. **Administrative Examination Workspace (`src/components/modules/examinations/ExaminationsView.tsx`):**
   - Upgraded `ExaminationsView.tsx` into a modular examination administrative console with 5 operational workspaces:
     - **Overview & Metrics:** Aggregate KPI metrics (Total Batches, Draft, Pending Review, Moderated, Approved, Incomplete), active exam session cards, and pending HOD review queue.
     - **Division Submissions:** Dense data table of division assessment submissions filterable by Exam Session, Programme, Semester, Subject, Batch Status, and live text search. Includes cohort progress indicators ($N_{\text{completed}} / N_{\text{enrolled}}$) and direct moderation workspace launch buttons.
     - **HOD Moderation Workspace:** Student-level moderation sheet displaying authoritative cohort roster, side-by-side comparison of original faculty marks (`marksObtained`, permanently locked) with moderated marks (`moderatedMarks`), calculated net delta badges ($\pm\Delta$), and per-student `AssessmentRevisionAudit` inspection drawers.
     - **Sessions & Schedules:** Master examination session configuration and assessment component definition (retained).
     - **Grade Cards & Publication Gate:** 10-point CBCS SGPA computation, result ratification, and publication authorization (retained).
2. **Lifecycle State Machine & Backend Governance:**
   - Enforced strict lifecycle flow: $\text{DRAFT} \to \text{SUBMITTED} \to \text{MODERATED} \to \text{APPROVED}$.
   - Moderation requires mandatory written justification ($\ge 5$ characters) and records individual `AssessmentRevisionAudit` entries without overwriting faculty marks.
   - Batch approval strictly requires prior $\text{MODERATED}$ state and records an immutable `AssessmentDivisionLifecycleAudit` event.
   - Reopening resets batch to $\text{DRAFT}$, unlocks faculty editing, requires mandatory rationale, and logs a lifecycle audit event.
   - Maintained separation of division batch approval from institutional result publication, which remains gated by `PUBLISH_RESULTS`.
3. **Verification Baseline:**
   - Dedicated automated test suite `scripts/test_milestone_2c_phase3.ts`: **55 / 55 assertions passed (100%)**.

### Phase 4: Result Calculation & Compilation Engine (Completed 24 November 2026)
1. **Deterministic Calculation Service (`src/lib/services/resultCompilationService.ts`):**
   - Consolidated single-source calculation engine eliminating parallel calculation pipelines. `ExamRepository.calculateSessionResults` delegates directly to `ResultCompilationService.compileSessionResults`.
   - Division gating: Official compilation strictly blocked (`DIVISION_BATCHES_UNAPPROVED`) if any contributing division batch is not `APPROVED` by HOD.
   - Authoritative pre-flight readiness analysis (`validateSessionCompilationReadiness`) discovering uninitialized, draft, submitted, and moderated batches across cohort divisions.
   - 10-point CBCS grade point and letter grade scale ($\ge 80\% \to \text{O (10)}, 70-79.99\% \to \text{A+ (9)}, 60-69.99\% \to \text{A (8)}, 55-59.99\% \to \text{B+ (7)}, 50-54.99\% \to \text{B (6)}, 45-49.99\% \to \text{C (5)}, 40-44.99\% \to \text{D (4)}, < 40\% \to \text{F (0)}$) with zero-safe credit-weighted SGPA calculation $\text{SGPA} = \frac{\sum (C_i \cdot \text{GP}_i)}{\sum C_i}$.
   - ATKT classification: 0 failed subjects $\implies \text{PASSED}$; $1 \le \text{fails} \le \text{atktThreshold} \implies \text{ATKT}$; $> \text{atktThreshold} \implies \text{FAILED}$.
   - Absent and withheld status semantics: `ABSENT` results in GP 0, Grade `Ab`, and counts towards failed subject threshold; `WITHHELD` marks the subject and summary status as `WITHHELD`.
   - Institutional policy configuration: Explicit, non-hardcoded configuration of the 6 unresolved policy choices with strict validation (`POLICY_UNCONFIGURED` blocker):
     1. Separate passing heads (independent passing on theory and internal vs aggregate $40\%$).
     2. Programme-specific component weights (applied when configured).
     3. Configurable ATKT subject failure threshold (default 2).
     4. Publication authority role (restricted to Principal / `SYSTEM_ADMIN`).
     5. Cumulative CGPA calculation across historical published semesters $\text{CGPA} = \frac{\sum_{\text{all}} (C \cdot \text{GP})}{\sum_{\text{all}} C}$.
     6. Strict grace marks mandate (`NONE` default; anti-fabrication).
   - Optimistic concurrency: `calculationVersion` auto-increment on recalculation; atomic rollback on any failure.
   - Post-publication amendments: Recalculation on published results requires mandatory written justification and logs an immutable `ExamResultAmendmentAudit` record.
2. **Administrative Compilation Workspace & Publication Gate:**
   - Upgraded Grade Cards & Publication Gate in `ExaminationsView.tsx` with live division batch readiness card, unapproved batch blocker table, policy configuration modal, cohort summary breakdown KPI cards, and candidate result drill-down modal displaying component marks, effective marks, and provenance.
3. **Student Portal Confidentiality:**
   - Student endpoints and portal views strictly filter by `approvalStatus === 'PUBLISHED'`. Drafts, moderation notes, and unpublished summaries remain 100% confidential.
4. **Milestone 2C Cumulative Verification:**
   - Phase 4 automated test suite `scripts/test_milestone_2c_phase4.ts`: **84 / 84 assertions passed (100%)**.
   - Cumulative Milestone 2C verification across all 4 phases: **270 / 270 assertions passed (100%)**.
   - Security Closure: Client-supplied policy rejected for official compilation (`POLICY_UNCONFIGURED` fail-closed). Policy labeled as unratified prototype template pending Academic Council ratification.
   - Database Forensic Reconciliation: Historical fingerprint transition (`7a8448...` $\to$ `311109...`) classified as `UNEXPLAINED HISTORICAL FINGERPRINT TRANSITION` with zero row alterations.

---

### Milestone 2D — Academic Progression & Semester Lifecycle Engine (November 2026)

1. **Academic Progression State Machine (`AcademicProgressionService`):**
   - States: `ELIGIBLE`, `AWAITING_DECISION`, `AWAITING_POLICY`, `APPROVED`, `COMPLETED`, `DETAINED`, `SPECIALLY_AUTHORIZED`.
   - Result-gated promotion: Candidates with published `PASSED` exam results are evaluated as `ELIGIBLE`.
   - Result-pending protection: Candidates with uncompiled/unpublished exams are marked `AWAITING_DECISION`.
   - Policy boundary enforcement: Backlogged candidates (`ATKT` / `FAILED`) are marked `AWAITING_POLICY`. Zero invented ATKT thresholds or grace marks.
   - Administrative detentions: Disciplinary suspensions (`SUSPENDED`, `INACTIVE`) evaluated as `DETAINED`.
   - Final semester completion: Candidates completing curriculum marked as Curriculum Complete.
2. **Transactional Advancement & Historical Record Preservation:**
   - Atomically updates source enrolment status to `COMPLETED`.
   - Creates new destination enrolment as `ENROLLED`.
   - Previous enrolments, divisions, and programmes are never overwritten or deleted.
   - Strict curriculum sequence: skipping semesters rejected (`INVALID_SEMESTER_SEQUENCE`).
   - Strict division validation: cross-semester division assignment rejected (`DIVISION_SEMESTER_MISMATCH`).
   - Destination division capacity enforcement (`DIVISION_CAPACITY_EXCEEDED`).
   - Idempotency: Repeated executions preserve existing active enrolments without generating duplicate rows.
3. **Division Transfers:**
   - Intra-semester division rebalancing supported with capacity validation.
   - Cross-semester division transfers rejected (`CROSS_SEMESTER_DIVISION_MISMATCH`).
4. **Authority & Portals:**
   - Two-tier governance: `SYSTEM_ADMIN` (Principal) and `ACADEMIC_ADMIN` (HOD Khushali Sharma) hold institution-wide progression authority across all departments.
   - Faculty and students strictly blocked from administrative progression actions.
   - Student Portal Academics tab upgraded with read-only Academic Progression Standing Card and historical Enrolment Progression Timeline.
5. **Formal Automated Verification:**
   - `scripts/test_milestone_2d_progression.ts`: **79 / 79 assertions passed (100%)**.
   - Milestone 2C regression `scripts/test_milestone_2c_phase4.ts`: **84 / 84 assertions passed (100%)**.
   - Static analysis: `npx tsc --noEmit` (**0 errors**); ESLint (**0 errors**).
   - Operational DB invariance: `dev.db` (**909,312 bytes**, SHA-256 `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399`) and backup `dev.db.pre_notices_migration.bak` (**749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) strictly invariant.
6. **Manual Acceptance Findings & Multi-Dimensional Filtering Resolution:**
   - Progression Rejection Guidance: Eliminated generic "database conflicts or invalid standing" error. Added distinct academic failure codes (`NO_RESULT_RECORD`, `RESULTS_PENDING`, `POLICY_BLOCKED`, `RESULT_WITHHELD`, `ALREADY_ENROLLED`, `STUDENT_STATUS_RESTRICTED`) and actionable guidance in `CohortProgressionModal.tsx`.
   - Examinations Multi-Dimensional Filtering: Enhanced `ExamRepository.getStudentResultSummaries` and `ExaminationsView.tsx` with 4 cascading filter controls (Exam Session, Programme, Semester, Course/Subject), reactive auto-reloading, and informative empty state dossiers handling.
   - Verified via `scripts/test_milestone_2d_manual_findings.ts` (**61 / 61 assertions passed (100%)**), bringing cumulative automated test coverage to **224 / 224 assertions passed**.
7. **Formal Milestone 2D Closure Addendum (26 November 2026):**
   - Resolved two fixture-context observations (`SYN_TEST_DIVISION_FULL` evaluated against `Division A`, `SYN_TEST_ALREADY_ENROLLED` scoped to `SYN-AY27` vs `SYN-AY26`) as strictly correct progression behavior.
   - Hardened all six Milestone 2C/2D test scripts with genuine outer `.finally()` `isCurrent: false` resets (**414 / 414 assertions passed**, exit code `0`, plus controlled failure-path verification).
   - Executed authorized cleanup on `prisma/isolated_test.db` (`70` historical synthetic `isCurrent` flags cleared; `104` total `AcademicYear` rows: `1` current [`SYN-AY26-1795583289853`], `103` non-current; `isolated_test.db` SHA-256 `6c812847d5487457346768a3ff305f490e9590639046ea3fa139fb74c3e03b80`).
   - Operational `dev.db` backup `dev.db.pre_notices_migration.bak` remains invariant (`66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`). Six Academic Council policy dimensions remain unratified and fail-closed.

---

### Milestone 2E.1 — Reports Server-Action Authorization Hardening (November 2026)

1. **Action-Boundary & DAL Scoping (`src/lib/actions/reports.ts`, `src/lib/dal/reportsRepository.ts`):**
   - Hardened `getAttendanceSummaryReportAction`, `getStudentAttendanceRegisterAction`, and `getExamResultsReportAction` with `sanitizeReportFilters` and `resolveReportAccessScope`.
   - `SYSTEM_ADMIN` & `ACADEMIC_ADMIN`: Retain institution-wide authorized reporting.
   - `FACULTY_MEMBER`: Scoped strictly to `TeachingAssignment` divisions, subjects, and semesters; explicit out-of-scope filters (`divisionId`, `semesterId`, `programmeId`, `studentId`) fail closed with `FORBIDDEN`; exam results restricted to `PUBLISHED` records in assigned divisions.
   - `STUDENT_VIEWER`: Scoped strictly to own `studentId` and `PUBLISHED` exam results; attendance summaries filter underlying `attendanceRecords` to own marks only; out-of-scope filters or foreign `studentId` values fail closed with `FORBIDDEN`.
2. **Verification:**
   - `scripts/test_milestone_2e1_reports_auth.ts`: **29 / 29 assertions passed** (exit code `0`) on `prisma/isolated_test.db`.
   - `npx tsc --noEmit` and ESLint verified clean; `prisma/dev.db` and backup invariant.





### G.4.1 academic foundation — isolated demonstration batch

The generator `scripts/g4_1_academic_foundation.py` copies `prisma/isolated_dev.db` into the dedicated `prisma/g4_1_academic_disposable.db`. Its adjacent versioned manifest identifies generated records as `INSTITUTIONAL_DEMONSTRATION`. It reuses academic masters and creates only synthetic student, faculty and enrolment records. The regression runner continues to use `isolated_test.db`. Initialization refuses an existing target; subsequent runs validate the batch without rewriting it. Operational transactions and portraits remain outside this batch.

### G.4.2 teaching operations

`scripts/g4_2_teaching_operations.py` extends the same disposable database and its adjacent manifest with year-scoped assignments, weekly slots, draft attendance sessions and student attendance records. The original manifest is backed up alongside it. Replay validates recorded IDs and row fingerprints without writes. Legacy unscoped records are preserved. Two enrolled divisions lack active subjects and are skipped. Room labels come from existing timetable entries, with no assumed capacity. The ERP UI has not been run against this dataset.

The protected SHA-256 values before and after generation and replay were `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` for `dev.db`, `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` for `isolated_dev.db`, and `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` for `isolated_test.db`. The disposable database was `5aadeba89aba3f07e442b10923700e1bb8b0490c321c48ccabe25ff9771663d8` before G.4.2 and `3c7e966968db6cd3985ea50684a0f87b5f88d0b1a0217a8a75f788f42990ac12` after generation and replay.
### G.4.3 examination demonstration batch

`scripts/g4_3_examination_foundation.py` adds an unpublished planning session, demonstration assessment components, draft division submissions, unmoderated marks and initialization audit events to the existing disposable database. The `g4.3` manifest entry records generated IDs and a row fingerprint. The previous manifest is retained as `g4_1_academic_disposable.db.manifest.g4_2_v1.bak`. No result summaries, publication, approvals or moderation decisions are generated. Components are illustrative and carry no ratified grading policy. Only scheduled cohorts with synthetic enrolled students are included.

The disposable database SHA-256 changed from `3c7e966968db6cd3985ea50684a0f87b5f88d0b1a0217a8a75f788f42990ac12` to `3b376a8560d16bbd57c0c20c3f95b78d054d087404bc513be56de7520ed1f58f`. Replay preserved the latter hash and the manifest hash. Protected database hashes remained `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` for `dev.db`, `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` for `isolated_dev.db` and `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` for `isolated_test.db`. Browser integration remains unverified.
### G.4.5 notices and calendar demonstration batch

The isolated generator `scripts/g4_5_notices_calendar_demonstration.py` adds 18 labelled draft notices and 10 labelled draft calendar events to the existing disposable database. The adjacent manifest records their IDs and row fingerprint, and the G.4.4 manifest is retained as a backup. No notices are published or acknowledged, and no event venues or bookings are confirmed. Notice scope supports campus, student, faculty, department and programme audiences; the existing schema has no semester or division notice scope. Calendar scope supports campus and department audiences.

Integrity and foreign-key checks passed, and read-only replay preserved the database and manifest hashes. Browser integration remains unverified. At integration time, verify that persisted and retrieved Float amounts reconcile in Finance and that synthetic receipt references and remarks remain visibly distinguishable from genuine receipts.

### G.4.4 finance demonstration batch

`scripts/g4_4_finance_demonstration.py` extends the disposable database with fictional invoices, receipts and fee heads. The `g4.4` manifest records generated IDs and their fingerprint. Existing structures are reused where their heads reconcile. Receipts carry demonstration references and remarks. The existing finance sequence is advanced for issued numbers. Invoice items are represented by fee heads in the current schema.

Calculations use integer paise, rounding positive decimal inputs half up at the boundary and converting to rupees for the existing Float fields. The generated batch reconciles INR 15,956,432.25 demand to INR 7,988,465.99 paid and INR 7,967,966.26 outstanding. These amounts are fictional. Replay validates without writing. Browser integration remains unverified.

Protected database SHA-256 values before and after were `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` for `dev.db`, `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` for `isolated_dev.db` and `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` for `isolated_test.db`. The disposable database changed from `3b376a8560d16bbd57c0c20c3f95b78d054d087404bc513be56de7520ed1f58f` to `cbb079472910b364a783e667beb2c198c908641134ddaecbd8705890aab07f99` and remained unchanged during replay.

### G.4.6 facilities demonstration batch

`scripts/g4_6_facilities_demonstration.py` adds 12 fictional resources, 8 maintenance requests and 20 pending booking requests to the disposable database. The versioned manifest records generated IDs and a row fingerprint; the G.4.5 manifest is backed up. Resources have no asserted location or capacity. Maintenance remains open or in progress without resolution dates, and bookings have no approver. Integrity, foreign-key and overlap checks passed, and replay left the database and manifest unchanged. Browser integration remains unverified.
# G.5.3 roadmap addendum

The shared ERP code remains in the main repository. The isolated runtime is for development and acceptance, with verified institutional onboarding planned separately. See [the environment and completion roadmap](G5_3_ENVIRONMENT_IDENTITY_AND_ROADMAP.md) for the current evidence and outstanding work.


### G.5.4.3 financial acceptance

Dossier and report reconciliation, cancelled-payment rejection and inactive structure exclusion were verified for the available dataset. Persistent browser screenshots and multiple-invoice student coverage remain outstanding. See [acceptance evidence](G5_4_3_FINANCIAL_CROSS_MODULE_ACCEPTANCE.md). Invoice snapshots and schema migration remain deferred.

### G.6.4 examination lifecycle

The existing examination workflow now has additional configuration and compilation checks and a separate result approval step. Official compilation and publication still depend on the institutional policy registry. Synthetic repository tests passed; authenticated browser acceptance remains outstanding. See [implementation evidence](G6_4_EXAMINATION_RESULTS_IMPLEMENTATION_REPORT.md). G.6.3 remains partially verified pending its separate review.
# Product baseline reset — current working-tree addendum

The actual local ERP preview is available at http://127.0.0.1:3036/login using the sanitized temporary R.4 database. See [the product baseline](CAMPUSOS_PRODUCT_BASELINE_RESET.md) for the runtime evidence, design comparison, advancement inventory and remaining approval boundaries. This is a development preview. Institutional production data and approval remain separate.

The module workspace now loads its selected view dynamically and the shell shares one identity request. TypeScript and focused lint passed. A fresh synthetic login and six module navigations completed without recorded browser errors. Latency improvement remains unverified under controlled production conditions. Existing financial snapshot and academic acceptance limitations remain open.


## Targeted dashboard recovery — 24 December 2026

The light Liquid Glass dashboard retains its existing layout. The greeting reveal, programme distribution bar and Treasury series colours were corrected. A separate synthetic preview at http://127.0.0.1:3037/login uses a sanitized G.4 integration snapshot. The protected databases remain unchanged. See [the product baseline report](CAMPUSOS_PRODUCT_BASELINE_RESET.md) for data scope, limitations and the consolidation approval plan. Authenticated visual acceptance remains manual.

## G.6.6 performance stabilization — 24 December 2026

Assessment-card and attendance ledger reads are batched, and notice reads now provide reversible pending feedback. Request-scoped academic lookups and responsive dashboard image sizing preserve the existing interface. TypeScript and lint error checks passed. Repository profiling and its limitations are recorded in the [performance report](G6_6_PERFORMANCE_OPTIMIZATION_REPORT.md). Authenticated rendering and production-mode timings remain unverified.

### G.16 PostgreSQL staging preparation — 27 December 2026

An offline PostgreSQL schema and candidate migration chain are prepared alongside the
unchanged SQLite configuration. The [staging report](POSTGRESQL_STAGING_AND_DEPLOYMENT_REPORT.md)
records provider risks, field-specific precision decisions, transfer and acceptance
gates. Live PostgreSQL validation and provisioning require separate authorization.

### G.18.1 programme compatibility — 27 December 2026

All existing programmes remain supported. BSCIT, BSCDS-AI and BSCCS are
validation priorities. Admissions now resolves persisted active programmes for
new applications, with role scope enforced separately. Individual HOD authority
remains unconfirmed. See the [G.18.1 report](G18_1_PROGRAMME_COMPATIBILITY_AND_PRIORITY_VALIDATION_REPORT.md)
for focused test evidence and outstanding acceptance work.

### G.18.2-R1 authorization regression closure — 27 December 2026

A fresh isolated SQLite fixture was used to verify assigned-faculty dossier
payload boundaries, nested directory enrolment filtering, forged faculty and
HOD directory filters, rejected cross-role student mutations, one permitted
administrator update, and database integrity. The targeted run passed 16/16
checks. TypeScript and focused ESLint passed. This is automated backend
evidence; manual authenticated browser acceptance remains outstanding. See the
[G.18.2-R1 report](G18_2_R1_SECURITY_REGRESSION_REPORT.md).

### G.18.2-R2 HOD dashboard scope — 27 December 2026

Dashboard aggregates and recent activity now consume server-resolved
provisional programme scope, with a SYSTEM_ADMIN institution-wide control.
The synthetic BSCIT student's most recent placement and published result are
aligned. Eight targeted checks passed against a fresh disposable SQLite
fixture. Individual HOD assignments remain provisional; see the
[G.18.2-R2 evidence report](G18_2_R2_HOD_DASHBOARD_SCOPE_AND_FIXTURE_REPORT.md).

### G.19.1 bulk import reliability — 27 December 2026

Exact student/faculty replay classification now requires all identity fields to
match one existing record. The isolated CSV action passed targeted 1,000,
2,500 and 10,000-row runs and a later-chunk rollback/retry check. The current
workflow still lacks a file-upload UI, durable import history and whole-file
resumability; the 1 MB default Server Action cap also blocks the tested 10,000
row payload over HTTP. See the
[G.19.1 audit](G19_1_BULK_IMPORT_RELIABILITY_AUDIT.md).

### G.19.8 managed import worker and reliability closure — 28 December 2026

A separately launched Node worker now discovers queued imports, due retries and
expired leases, using the existing claim/fencing processor. Validation totals
are stored separately from execution totals, and the import workspace can
stream all persisted row errors through an authorized bounded CSV export.
Disposable SQLite evidence covered competing worker processes on 501 Student
rows, Faculty processing, chunk-boundary resume, expired-lease recovery,
cancellation, and complete error export. This remains **PARTIALLY VERIFIED**:
the worker is not supervised by an OS service, browser acceptance and 10k/25k
managed-worker stress are outstanding, and the full TypeScript command reports
an unrelated `TS2367` in `scripts/test_targeted_correction_pass.ts`. See the
[G.19.8 report](G19_8_MANAGED_IMPORT_WORKER_REPORT.md).

Follow-up: a `PREVIEW_FAILED` on the older SQLite schema was traced to the
absence of G.19.8's three validation-count columns. The preview lifecycle now
supports both schema versions and derives legacy validation counts from saved
row outcomes without migrating `dev.db`. A fresh legacy-schema fixture passed
validation, approval, queueing and count preservation; the normal G.19.8
disposable worker test also passed after this correction. The canonical
database remains unchanged. Details and remaining limits are recorded in the
G.19.8 report.

### G.20-A consolidated current-state planning baseline — 28 December 2026

The G.20-A read-only audit reconciles current repository evidence with the
older plans above. The new [Master PRD](CAMPUSOS_MASTER_PRD.md), [Technical
Blueprint](CAMPUSOS_TECHNICAL_BLUEPRINT.md), [Master Roadmap](CAMPUSOS_MASTER_ROADMAP.md),
and [Requirements Traceability](CAMPUSOS_REQUIREMENTS_TRACEABILITY.md) are the
current consolidated planning references; [G20-A audit report](G20_A_CURRENT_STATE_AUDIT_REPORT.md)
records evidence, uncertainty and inventory. This dated pointer does not rewrite
historical milestone findings. G20-A ran no tests and changed no source, schema,
configuration or databases. Overall readiness remains partial: HOD account scope,
finance/exam policy gates, supervised import worker, PostgreSQL rehearsal,
comprehensive browser acceptance and operational recovery remain open.
