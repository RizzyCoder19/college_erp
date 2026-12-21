# CAMPUSOS — MILESTONE 2C READINESS REPORT
## EXAMINATION ADMINISTRATION, FACULTY ASSESSMENT GRADING & ACADEMIC RESULTS LIFECYCLE

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Date:** 24 November 2026  
**Auditor / Architect:** Senior ERP Architect & Security Auditor  
**Mode:** Strictly Read-Only Preparation Audit  
**Target Milestone:** Milestone 2C (Examinations, Continuous Assessment, Faculty Grading & Results Gazette)  
**Database Protection Status:** `prisma/dev.db` (909,312 bytes; current runtime SHA-256 `7a8448d2cc996e63846b7fd39db9253140fcdff5ef6ba3370ac36cd9708e5ccd`, post-calendar baseline `ec020b1821f40db8845bf6312fcd0f2fa6eb16e1a0f72ccdda73e38d8f1fde73`) and immutable historical backup `prisma/dev.db.pre_notices_migration.bak` (749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) verified. Strictly zero test or migration writes applied.

---

## 1. Executive Summary

Milestone 2C addresses the examination, continuous assessment, instructor grading, and academic results lifecycle of CampusOS. Following the successful completion of the Academic Calendar (Milestone 2B) and Timetable & Attendance Launch (Workstream 4 Stage 4D), Assessment & Grading represents the core academic bridge connecting teaching execution to student progression and graduation.

This audit establishes:
1. **Schema Readiness:** The existing 6 relational examination models in `prisma/schema.prisma` (`ExamSession`, `AssessmentComponent`, `StudentAssessmentEntry`, `ExamResultSummary`, `SubjectResultEntry`, `AssessmentRevisionAudit`) are structurally capable of supporting Milestone 2C without requiring database migrations.
2. **Critical Architectural Void in Faculty Portal:** The current system provides administrative marks entry in `/modules/examinations`, but **provides zero marks entry or assessment workflow in `/portal/faculty`**. Teachers have no interface to submit continuous assessment or practical scores for their assigned cohorts.
3. **Division Scoping Vulnerability:** `AssessmentComponent` is associated with `subjectId` rather than `divisionId`. In courses where multiple faculty teach different divisions of the same subject (e.g. `AI-101` where Prof. Snehal Kulkarni teaches Div A and Khushali Sharma teaches Div B), authorization must be strictly enforced at the application/service layer to prevent cross-division mark corruption.
4. **Institutional Policy Blockers:** Key University of Mumbai Choice-Based Credit System (CBCS) calculation rules (separate passing heads for internal vs external, condonation/grace marks, cumulative CGPA weighting, and ATKT credit limits) are unratified in institutional governance and require formal owner confirmation before locking calculation logic into code.

**Overall Readiness Status:** **`READY WITH DOCUMENTED POLICY BLOCKERS`**

---

## 2. Existing Schema & Code Inventory

### 2.1 Database Models (`prisma/schema.prisma`)

The database schema already defines six relational models supporting the examination subsystem (originally introduced in Milestone 5):

| Model Name | Table Name | Key Fields & Attributes | Relations | Status in `dev.db` |
| :--- | :--- | :--- | :--- | :--- |
| **`ExamSession`** | `ExamSession` | `id`, `name`, `sessionCode` (unique), `sessionType` (`REGULAR`, `ATKT_SUPPLEMENTARY`, `REVALUATION`), `startDate`, `endDate`, `status` (`PLANNING`, `ACTIVE`, `EVALUATION`, `MODERATION`, `APPROVED`, `PUBLISHED`, `ARCHIVED`), `publishedAt`, `publishedById` | Belongs to `AcademicYear`, `publishedBy` (`UserAccount`). Has many `AssessmentComponent`, `ExamResultSummary`. | **1 record** (`WIN-2026-REG`, status: `PUBLISHED`). |
| **`AssessmentComponent`** | `AssessmentComponent` | `id`, `name`, `componentType` (`THEORY_SEE`, `INTERNAL_IA`, `PRACTICAL_SEE`, `VIVA_VOCE`), `maxMarks` (Float), `minPassingMarks` (Float, optional), `weightagePercentage` (Float, optional). Unique constraint: `@@unique([examSessionId, subjectId, componentType])`. | Belongs to `ExamSession`, `Subject`. Has many `StudentAssessmentEntry`. | **2 records** (Theory SEE for `AI-101` and `IT-101`, maxMarks: 75, pass: 30). |
| **`StudentAssessmentEntry`** | `StudentAssessmentEntry` | `id`, `marksObtained` (Float, nullable), `entryStatus` (`PENDING`, `ENTERED`, `ABSENT`, `EXEMPT`, `WITHHELD`, `MEDICAL_LEAVE`), `isPassed` (Boolean, optional), `remarks` (String, optional), `enteredById`, `enteredAt`, `moderatedMarks` (Float, optional), `moderatedById`, `moderatedAt`. Unique constraint: `@@unique([componentId, studentId])`. | Belongs to `AssessmentComponent`, `Student`, `Enrolment`, `enteredBy` (`UserAccount`), `moderatedBy` (`UserAccount`). Has many `AssessmentRevisionAudit`. | **0 records** (Empirical starting point). |
| **`ExamResultSummary`** | `ExamResultSummary` | `id`, `totalMaxMarks` (Float), `totalMarksObtained` (Float, optional), `percentage` (Float, optional), `sgpa` (Float, optional), `letterGrade` (String, optional), `resultStatus` (`PROVISIONAL`, `PASSED`, `ATKT`, `FAILED`, `WITHHELD`, `INCOMPLETE`), `approvalStatus` (`DRAFT`, `UNDER_REVIEW`, `APPROVED`, `PUBLISHED`), `publishedAt`, `publishedById`. Unique: `@@unique([examSessionId, studentId, semesterId])`. | Belongs to `ExamSession`, `Student`, `Enrolment`, `Semester`, `publishedBy` (`UserAccount`). Has many `SubjectResultEntry`. | **2 records** (Ananya Deshmukh & Ishaan Mukherjee, both `ATKT / DRAFT`). |
| **`SubjectResultEntry`** | `SubjectResultEntry` | `id`, `totalMaxMarks` (Float), `totalMarksObtained` (Float, optional), `credits` (Float), `gradePoint` (Float, optional), `letterGrade` (String, optional), `status` (`PENDING`, `PASS`, `FAIL`, `ABSENT`, `WITHHELD`). Unique: `@@unique([resultSummaryId, subjectId])`. | Belongs to `ExamResultSummary`, `Subject`. | **2 records** (for `FP-101`, status: `FAIL`, 0 marks). |
| **`AssessmentRevisionAudit`** | `AssessmentRevisionAudit` | `id`, `previousScore` (Float, optional), `newScore` (Float, optional), `previousStatus` (String), `newStatus` (String), `reason` (String), `revisedById`, `revisedAt`. | Belongs to `StudentAssessmentEntry`, `revisedBy` (`UserAccount`). | **0 records**. |

### 2.2 Codebase Inventory

1. **Data Access Layer (`src/lib/dal/examRepository.ts`)**:
   - 919 lines of typed repository methods.
   - Core functions: `getExamSessions`, `getExamSessionById`, `createExamSession`, `updateExamSessionStatus`, `createAssessmentComponent`, `getComponentsForSession`, `getExamRosterForComponent`, `recordStudentMarks`, `moderateStudentMarks`, `calculateSessionResults`, `publishSessionResults`, `getStudentResultSummaries`, `amendPublishedMark`.
   - Includes Mumbai University 10-point grade conversion helper: `computeGradePoint(percentage)`.
2. **Server Actions (`src/lib/actions/examinations.ts`)**:
   - 184 lines of authenticated server action wrappers with permission guards (`MANAGE_EXAMS`, `ENTER_MARKS`, `MODERATE_MARKS`, `PUBLISH_RESULTS`).
3. **Administrative UI (`src/components/modules/examinations/ExaminationsView.tsx`)**:
   - 1,653 lines of client UI across 4 tabs:
     - `sessions`: Session creation, date selection, component definition.
     - `marks`: Tabular student roster with interactive mark entry, absent flagging, and saving.
     - `moderation`: Moderation score adjustment with mandatory rationale prompt and audit history viewer.
     - `gradecards`: Result calculation trigger, gazette preview, and result publication button.
4. **Student Portal Feed (`src/components/modules/portal/StudentPortalView.tsx`)**:
   - Lines 1412–1550: Dedicated `activeTab === "examinations"` view powered by `getStudentSelfExamResults`.
   - Displays published scorecards, session code, semester, credit tally, SGPA, letter grade, and subject-wise score table.
   - Correctly suppresses unpublished/draft results at the query layer (`approvalStatus === "PUBLISHED"`).
5. **Faculty Portal (`src/components/modules/portal/FacultyPortalView.tsx`)**:
   - Lines 31–40: `TabType` currently includes `"overview" | "classes" | "timetable" | "roster" | "attendance" | "curriculum" | "notices" | "calendar"`.
   - **Zero grading or mark entry interface currently exists for faculty.**
6. **Existing Test Scripts**:
   - `scripts/test_milestone5_examinations.ts`: Legacy test script from 29 October 2026 verifying basic DAL queries; not integrated into modern isolated regression runner.
   - `scripts/run_isolated_regression_suite.mjs`: Currently runs 15 suites (930+ assertions); does not yet include an isolated examination lifecycle suite.
7. **Deletion Request Infrastructure**:
   - `src/lib/dal/deletionRequestRepository.ts` & `src/lib/services/deletionRequestService.ts`: Protects `STUDENT`, `STAFF`, `DIVISION`, and `ACADEMIC_EVENT`. Does not yet register `EXAM_SESSION`.

---

## 3. Reusable vs Missing Functionality

```mermaid
flowchart TD
    subgraph REUSABLE["Reusable Without Schema Modification"]
        R1["6 Prisma Database Models"]
        R2["Basic Upsert & Roster DAL"]
        R3["Student Portal Published Feed"]
        R4["Administrative Workspace UI (Refactor needed)"]
        R5["Revision Audit Log Model"]
    end
    
    subgraph MISSING["Missing Components to be Implemented"]
        M1["Faculty Portal Grading Tab & Sheet"]
        M2["Row-Level Division Scoping Service"]
        M3["Deterministic Separate Passing Engine (Internal + External)"]
        M4["Two-Person Exam Session Deletion Integration"]
        M5["Isolated Regression Test Suite in Harness"]
        M6["HOD vs Principal Authorization Hardening"]
    end
    
    REUSABLE --> SYSTEM["Milestone 2C Integrated System"]
    MISSING --> SYSTEM
```

| Subsystem Component | Reusable As-Is | Requires Refactoring / Modernization | Completely Missing (Must Be Built) |
| :--- | :---: | :---: | :---: |
| **Database Schema** | **100% Reusable** (All 6 tables active in `dev.db`) | None | None (Zero migrations required) |
| **Data Access Layer (`ExamRepository`)** | Basic queries & upserts | Refactor calculation engine to enforce separate passing heads and fail-closed error handling | Division-scoped roster queries for faculty |
| **Business Service Layer** | None | None | **Must be built:** `src/lib/services/examinationService.ts` to enforce business rules, division boundaries, and uninvented actor snapshots |
| **Server Actions (`examinations.ts`)** | Basic signatures | Error sanitization (hide Turbopack/Prisma stack traces); enforce two-person authority | Faculty-specific grading server actions (`getFacultyGradingRosterAction`, `submitFacultyMarksAction`) |
| **Faculty Portal UI** | None | None | **Must be built:** `FacultyGradingTab.tsx` and `FacultyAssessmentEntrySheet.tsx` wired into `/portal/faculty?tab=grading` |
| **Administrative UI (`ExaminationsView`)** | Component layouts & tabs | Update to consume centralized sanitized service actions | Two-person deletion request button for HOD |
| **Student Portal UI** | **100% Reusable** | None | None (Feed is fully functional) |
| **Governance / Deletion Protection** | Deletion framework | Extend `DeletionEntityType` to include `"EXAM_SESSION"` | Retention checks preventing deletion of sessions with recorded marks |
| **Test Harness** | Runner framework | None | Dedicated isolated suite `scripts/test_examinations_lifecycle.ts` (targeting `isolated_test.db` only) |

---

## 4. Academic Policy Requirements & Institutional Matrix

Based on canonical documentation (`docs/campusos_real_erp_blueprint_and_roadmap.md`, `CAMPUSOS_PRODUCT_AUDIT.md`, `MODULE_COVERAGE_MATRIX.md`, `INSTITUTIONAL_EVIDENCE_REGISTER.md`) and University of Mumbai Choice-Based Credit System (CBCS) norms, the following policy matrix establishes verified rules versus unconfirmed policies:

| Policy Area | Canonical Status | Current Implementation Rule in Code | Verified Regulatory Policy or Institutional Blocker |
| :--- | :--- | :--- | :--- |
| **Programme Scope** | **Verified** | 7 active programmes across 2 departments (`CUL`, `TC`): `BSC-HS`, `BA-CUL`, `DIP-FP`, `DIP-BC`, `BSCDS-AI`, `BSCIT`, `BSCCS`. | Aligned with RPIHM university affiliation. |
| **Academic Year & Terms** | **Verified** | Academic Year `2026-27` (`code = "2026-27"`); Terms: Odd (Sem I, III, V), Even (Sem II, IV, VI). | Single active academic cycle. |
| **Assessment Components** | **Partially Verified** | 4 standard types in schema: `THEORY_SEE`, `INTERNAL_IA`, `PRACTICAL_SEE`, `VIVA_VOCE`. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** Which programmes mandate which component combinations? (e.g. B.Sc. IT = Theory SEE + Internal IA + Practical; Culinary = Practical SEE + Internal IA + Viva). |
| **Maximum Marks** | **Partially Verified** | Variable per component (`maxMarks: Float`), typically 75/25 for theory courses or 50/50 for practicals; subject aggregate defaults to 100. | Standard CBCS norm; component maximums must sum to total course marks. |
| **Minimum Passing Threshold** | **UNVERIFIED IN CODE** | Legacy code checks only overall subject percentage: `if (subjectPercentage < 40) FAIL`. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** University of Mumbai mandates separate passing in internal ($\ge 40\%$) and external/theory ($\ge 40\%$) assessments. In current code, 25/25 internal + 15/75 external = 40/100 (Passes), which violates standard University rules requiring $\ge 30/75$ in external. |
| **Assessment Weightage** | **Unverified** | Optional field in schema (`weightagePercentage`); currently unused in legacy calculation engine. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** Is raw mark summation used ($M_{\text{total}} = M_{\text{theory}} + M_{\text{internal}}$), or percentage weightage scaling ($M_{\text{total}} = W_{\text{th}} M_{\text{th}} + W_{\text{ia}} M_{\text{ia}}$)? Raw marks are recommended for audit clarity. |
| **Grading Scale (10-Point)** | **Verified Regulatory Norm** | Hardcoded in `computeGradePoint`: $\ge 80\% \to 10$ (O), $70-79.9\% \to 9$ (A+), $60-69.9\% \to 8$ (A), $55-59.9\% \to 7$ (B+), $50-54.9\% \to 6$ (B), $45-49.9\% \to 5$ (C), $40-44.9\% \to 4$ (D), $<40\% \to 0$ (F). | Verified Mumbai University CBCS scale (`INSTITUTIONAL_EVIDENCE_REGISTER.md` item 6). |
| **SGPA Formula** | **Verified Regulatory Norm** | $\text{SGPA} = \frac{\sum (C_i \times GP_i)}{\sum C_i}$ rounded to 2 decimal places. | Standard mathematical credit weighting. |
| **CGPA Calculation** | **UNVERIFIED / ABSENT** | Zero CGPA logic currently exists in code or database schema (`ExamResultSummary` has no `cgpa` column). | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** Should CGPA be dynamically aggregated across all completed semesters in the portal, or must a cumulative field be persisted? |
| **ATKT / Backlog Rule** | **Unverified Policy** | Legacy code hardcodes: `if (failCount <= 2) ATKT; else FAILED;`. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** University of Mumbai ATKT rules typically allow ATKT if student fails in not more than 2 theory and 2 practical heads, or a total credit threshold. Hardcoded $\le 2$ rule requires formal institutional ratification. |
| **Grace Marks / Condonation** | **Unverified / Absent** | Zero grace mark or condonation logic in codebase. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** Does RPIHM implement University Ordinance 0.5042 / 0.5043 (1% grace marks for passing subject/grade)? Must be confirmed or explicitly omitted for Phase 1. |
| **Result Publication Authority** | **POLICY MISMATCH** | Currently `ACADEMIC_ADMIN` and `SYSTEM_ADMIN` both hold `PUBLISH_RESULTS`. | **BLOCKED FOR OWNER/INSTITUTIONAL CONFIRMATION:** Should HOD have authority to publish official final results to student portals independently, or does final publication strictly require Level 1 Principal approval? (Principal-only approval is recommended to match Milestone 2A.4 Stage 5 governance). |

---

## 5. Role and Authorization Matrix

```mermaid
flowchart TD
    subgraph ROLES["CampusOS Institutional Hierarchy"]
        P["Level 1: SYSTEM_ADMIN (Principal)"]
        H["Level 2: ACADEMIC_ADMIN (HOD)"]
        F["Level 3: FACULTY_MEMBER (Instructors)"]
        S["Level 4: STUDENT_VIEWER (Students)"]
    end
    
    P --> |"Schedule Sessions, Final Publish, Direct Delete, Amend"| EXAM_ADMIN["Administrative Exam Engine"]
    H --> |"Create Components, Review Drafts, Moderate Marks, Request Deletion"| EXAM_ADMIN
    F --> |"Enter & Submit Raw Marks ONLY for Assigned Subject+Division"| FAC_GRADING["Faculty Grading Sheet"]
    S --> |"Strict Read-Only Self-Service (PUBLISHED Results Only)"| STU_FEED["Student Gradecard Feed"]
```

### Detailed Permission Matrix

| Operation / Endpoint | `SYSTEM_ADMIN` (Principal) | `ACADEMIC_ADMIN` (HOD) | `FACULTY_MEMBER` (Instructor) | `STUDENT_VIEWER` (Student) | Enforcement Mechanism |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Create / Configure Exam Session** | **Allowed** | **Allowed** | Denied (Yeti 404) | Denied (Yeti 404) | Server Action (`requirePermission("MANAGE_EXAMS")`) |
| **Define Assessment Components** | **Allowed** | **Allowed** | Denied | Denied | Server Action (`requirePermission("MANAGE_EXAMS")`) |
| **View Candidate Roster for Grading** | **Allowed** (All) | **Allowed** (All) | **Scoped** (Only assigned Subject + Division) | Denied | Service layer checks `TeachingAssignment` (`staffId`, `subjectId`, `divisionId`) |
| **Enter / Save Draft Raw Marks** | **Allowed** (Audit logged) | **Allowed** (Audit logged) | **Scoped** (Only assigned Subject + Division) | Denied | Enforces $0 \le \text{marks} \le \text{maxMarks}$; verifies student division enrollment |
| **Submit Marks to Department** | **Allowed** | **Allowed** | **Scoped** (Transitions entry status to `ENTERED`) | Denied | Locks instructor editing; marks ready for HOD moderation |
| **Moderate Marks (Scale / Adjust)** | **Allowed** | **Allowed** | Denied | Denied | Server Action (`requirePermission("MODERATE_MARKS")`); mandatory justification; logs `AssessmentRevisionAudit` |
| **Calculate Semester SGPA Results** | **Allowed** | **Allowed** | Denied | Denied | Server Action (`requirePermission("MANAGE_EXAMS")`); generates provisional result summaries |
| **Officially Publish Results** | **Allowed** (Sole Authority) | **Restricted / Blocked** (Pending Owner Policy) | Denied | Denied | Server Action (`requirePermission("PUBLISH_RESULTS")`); locks session; notifies student portals |
| **Post-Publication Mark Amendment** | **Allowed** | Denied | Denied | Denied | Server Action (`requirePermission("PUBLISH_RESULTS")`); mandatory audit note; recalculates student SGPA |
| **View Published Gradecards** | **Allowed** | **Allowed** | **Allowed** | **Scoped** (Only self-identity, strictly `PUBLISHED`) | `getStudentSelfExamResults`: SQL filters `approvalStatus === "PUBLISHED"` and session student ID |
| **Delete Exam Session / Component** | **Allowed** (Direct) | **Denied** (Must submit Deletion Request) | Denied | Denied | Two-person governance integration in `deletionRequestService.ts` |

---

## 6. Identified Security & Data-Integrity Risks

1. **Cross-Division Mark Overwrite Risk (Critical):**
   - *Vulnerability:* In `schema.prisma`, `AssessmentComponent` has `@@unique([examSessionId, subjectId, componentType])`. It does not reference `divisionId`.
   - *Risk:* In subjects shared across divisions with different instructors (e.g. `AI-101` where Prof. Snehal Kulkarni teaches Div A and Khushali Sharma teaches Div B), checking only `teachingAssignment.some(ta => ta.subjectId === component.subjectId)` allows Instructor A to submit or overwrite marks for Instructor B's students.
   - *Mitigation:* The new `examinationService.ts` must query the faculty member's active `TeachingAssignment` to retrieve their specific `divisionId`. It must then filter candidate rosters and validate incoming mark batches so that every student's `enrolment.divisionId` matches the instructor's assigned division.
2. **Cascade Deletion of Academic History Risk (High):**
   - *Vulnerability:* `ExamSession` has `onDelete: Cascade` to `AssessmentComponent` and `ExamResultSummary`. `StudentAssessmentEntry` has `onDelete: Cascade` to `AssessmentRevisionAudit`.
   - *Risk:* Accidental deletion of an `ExamSession` permanently purges all student assessment scores, moderation logs, revision histories, and published semester gradecards.
   - *Mitigation:* Integrate `EXAM_SESSION` into `InstitutionalDeletionRequest`. Prevent HODs from executing direct deletions. Enforce a statutory retention check: if an exam session contains recorded marks or calculated summaries, deletion is strictly blocked unless explicitly authorized and purged via governance procedures.
3. **Premature / Draft Scorecard Exposure Risk (High):**
   - *Vulnerability:* If an API endpoint returns result summaries without checking `approvalStatus === "PUBLISHED"`, students could view provisional, unmoderated, or failing scores before official release.
   - *Mitigation:* Enforce strict server-side suppression. `portalStudent.ts` already enforces `approvalStatus: "PUBLISHED"`. All other student-facing endpoints must return `NOT_FOUND` if queried for draft or under-review records.
4. **Floating-Point Mark Precision Drift (Medium):**
   - *Vulnerability:* Marks and SGPA are modeled as SQLite `Float` / JavaScript `number`.
   - *Risk:* Binary floating-point representation can introduce precision errors (e.g. `7.9999999999` instead of `8.00`).
   - *Mitigation:* Use deterministic rounding to exactly 2 decimal places (`Number((val).toFixed(2))`) in the calculation engine for marks, percentages, and SGPA.
5. **Zero-Mark vs Absent Conflation Risk (Medium):**
   - *Vulnerability:* A student scoring 0 out of 75 is academically distinct from a student who was `ABSENT` or `WITHHELD`.
   - *Mitigation:* Preserve nullable `marksObtained: Float?` where `null` represents unentered/absent, and `0.0` represents a genuine evaluated zero score. Enforce explicit `entryStatus` (`ABSENT`, `ENTERED`, `EXEMPT`).

---

## 7. Required Implementation Changes

To implement Milestone 2C safely without altering the database schema:

### Layer 1: Domain Service Architecture
- Create `src/lib/services/examinationService.ts`:
  - `getFacultyAssessmentAssignments(staffId)`: Returns subjects and divisions the faculty member is authorized to grade.
  - `getFacultyGradingRoster(staffId, componentId, divisionId)`: Returns enrolled students belonging strictly to the instructor's division with existing draft marks.
  - `recordFacultyMarks(staffId, componentId, divisionId, entries)`: Validates marks ($0 \le M \le M_{\text{max}}$), validates student division membership, and persists draft/entered scores.
  - `submitFacultyMarks(staffId, componentId, divisionId)`: Formally locks instructor entry and flags cohort for departmental review.
  - `moderateMarks(reviewerId, entryId, moderatedMarks, reason)`: HOD moderation with mandatory audit logging.
  - `calculateSemesterResults(sessionYearId, semesterId)`: Deterministic CBCS calculation engine enforcing passing rules and credit weighting.
  - `publishResults(publisherId, sessionId, semesterId)`: Restricts publication to Principal or authorized policy.
  - `inspectExamSessionForDeletion(sessionId)`: Pre-flight retention audit for governance.

### Layer 2: Server Actions Layer (`src/lib/actions/examinations.ts`)
- Add faculty grading actions with session derivation:
  - `getFacultyGradingContextAction()`
  - `getFacultyGradingRosterAction(componentId, divisionId)`
  - `saveFacultyDraftMarksAction(dto)`
  - `submitFacultyMarksAction(dto)`
- Apply centralized error sanitization across all actions, ensuring internal Prisma/Turbopack error stacks are never leaked to client components.
- Enforce Level 1 (Principal) authority on `publishSessionResultsAction`.

### Layer 3: Faculty Portal Workspace
- Modify `src/components/modules/portal/FacultyPortalView.tsx`:
  - Expand `TabType` to include `"grading"`.
  - Add "Assessment & Grading" tab navigation pill.
  - Add an Overview preview card summarizing active grading deadlines and assigned cohorts.
- Author `src/components/modules/portal/FacultyGradingView.tsx`:
  - Subject & Division selector based on active `TeachingAssignment` records.
  - Tabular grading grid: PRN, Roll Number, Student Name, Division, Component Max Marks, Raw Marks Input, Absent / Medical toggle, Status badge.
  - Quick actions: "Save Draft" (intermediate save) and "Submit to Department" (locks entries and forwards to HOD).

### Layer 4: Administrative Workspace Refinement (`ExaminationsView.tsx`)
- Refactor `ExaminationsView.tsx` to display real-time division submission progress (e.g. "Div A: Submitted by Prof. Kulkarni; Div B: Draft in Progress").
- Add HOD "Request Deletion" button integrated with `DeletionRequestModal.tsx`.

### Layer 5: Two-Person Governance Integration
- Update `src/lib/dal/deletionRequestRepository.ts`:
  - Add `"EXAM_SESSION"` to `DeletionEntityType`.
- Update `src/lib/services/deletionRequestService.ts`:
  - Add inspection and retention check: block deletion if `assessmentComponents` or `examResultSummaries` exist with non-zero marks.

---

## 8. Proposed Phased Implementation Plan

```mermaid
flowchart TD
    PHASE1["Phase 1: Domain Service & Division Scoping Engine"] --> PHASE2["Phase 2: Faculty Portal Grading Workspace"]
    PHASE2 --> PHASE3["Phase 3: Administrative Workspace & Calculation Engine"]
    PHASE3 --> PHASE4["Phase 4: Two-Person Governance & Deletion Protection"]
    PHASE4 --> PHASE5["Phase 5: Isolated Regression Suite & Evidence Closeout"]
```

| Phase | Focus Area | Key Deliverables | Safety & Verification Gate |
| :--- | :--- | :--- | :--- |
| **Phase 1** | **Domain Service & Division Scoping** | • Author `examinationService.ts`.<br>• Implement row-level division scoping.<br>• Implement separate passing heads validator.<br>• Error sanitization wrapper. | Unit-tested in isolated memory. Zero writes to `dev.db`. |
| **Phase 2** | **Faculty Portal Grading Workspace** | • Add `"grading"` tab to `FacultyPortalView.tsx`.<br>• Build `FacultyGradingView.tsx` and entry sheet.<br>• Draft save and submission lifecycle.<br>• Overview tab grading widget. | Verified with faculty sessions (`j.sahaya@sample.rpihm.ac.in`, `s.kulkarni@sample.rpihm.ac.in`). |
| **Phase 3** | **Administrative Workspace & Calculation** | • Refactor `ExaminationsView.tsx`.<br>• Submission progress matrix by division.<br>• Moderation panel with audit trail.<br>• 10-point CBCS calculation engine.<br>• Principal publication lock. | Verified calculation determinism against sample rosters. |
| **Phase 4** | **Two-Person Governance Integration** | • Register `EXAM_SESSION` in `deletionRequestRepository.ts`.<br>• Pre-flight retention audit.<br>• HOD deletion request button in UI.<br>• Principal review panel in Settings. | Verified with HOD request $\to$ Principal review flow. |
| **Phase 5** | **Isolated Regression Harness & Closeout** | • Author `scripts/test_examinations_lifecycle.ts`.<br>• Register in `run_isolated_regression_suite.mjs`.<br>• Full regression run across all 16 suites.<br>• Forensic database hash invariance verification. | 100% test pass; `dev.db` hash invariant. |

---

## 9. Focused Isolated Test Plan

The new test suite (`scripts/test_examinations_lifecycle.ts`) will execute strictly against `prisma/isolated_test.db` and verify:

1. **Teaching Assignment & Division Scoping (Security Boundary):**
   - Faculty member assigned to `USDS301 Div A` can retrieve roster for Div A.
   - Faculty member CANNOT retrieve roster or enter marks for `Div B`.
   - Faculty member unassigned to course receives `FORBIDDEN_UNASSIGNED_FACULTY`.
2. **Mark Validation & Entry Limits:**
   - Marks $< 0$ rejected with `VALIDATION_ERROR`.
   - Marks $> \text{maxMarks}$ rejected with `VALIDATION_ERROR`.
   - Null marks correctly preserved as `PENDING`.
   - `ABSENT` flag sets marks to null and status to `ABSENT`.
3. **Faculty Submission & Entry Locking:**
   - Submitted marks transition to `ENTERED`.
   - Once submitted, instructor cannot modify scores without HOD un-locking.
4. **HOD Moderation & Audit Trail:**
   - HOD moderates mark from 45 to 48 with reason `"Re-evaluation of Q3"`.
   - Moderated marks stored in `moderatedMarks`; raw mark `marksObtained` preserved.
   - `AssessmentRevisionAudit` record created with previous score, new score, and author ID.
5. **CBCS Result Calculation Determinism:**
   - Formula calculates SGPA matching $\frac{\sum (C_i \times GP_i)}{\sum C_i}$ exactly.
   - Separate passing in Internal ($\ge 40\%$) and External ($\ge 40\%$) correctly marks Fail if either is below threshold.
   - ATKT correctly flagged if failures $\le$ policy threshold.
6. **Student Portal Draft Suppression (Security Boundary):**
   - While `approvalStatus === "DRAFT"`, student portal returns zero scorecards.
   - Once `approvalStatus === "PUBLISHED"`, student portal retrieves scorecard.
   - Student A cannot view Student B's scorecard (zero IDOR).
7. **Two-Person Governance & Deletion Protection:**
   - HOD cannot delete an `ExamSession` directly; must submit `InstitutionalDeletionRequest`.
   - Deletion request blocked if exam session has recorded marks.
   - Principal can approve/reject request.
8. **Operational Database Invariance:**
   - Pre-test and post-test binary SHA-256 and byte size of `prisma/dev.db` and historical backups remain 100% invariant.

---

## 10. Explicit Owner Decisions Required Before Implementation

Before implementation begins, the project owner must review and confirm the following 6 institutional decisions:

1. **Separate Passing Heads Policy:**
   - *Question:* Must students secure minimum 40% marks separately in Internal Assessment and Theory End-Semester Exam to pass a subject, or is passing evaluated solely on aggregate marks ($\ge 40/100$)?
   - *Recommendation:* Enforce separate passing ($\ge 40\%$ in Internal and $\ge 40\%$ in External) to strictly comply with University of Mumbai CBCS guidelines.
2. **Assessment Component Weights & Mix by Programme:**
   - *Question:* What is the official standard component breakdown for Technology vs Hospitality programmes?
   - *Proposed Default:*
     - Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`): Theory SEE (75 marks) + Internal IA (25 marks) = 100 marks; or Theory (60) + Internal (20) + Practical (20).
     - Hospitality (`BSC-HS`, `BA-CUL`): Practical Kitchen SEE (50 marks) + Theory SEE (30 marks) + Continuous IA (20 marks) = 100 marks.
3. **ATKT Eligibility Threshold:**
   - *Question:* What is the maximum number of failed subjects/heads permitted for a student to receive `ATKT` (Allowed to Keep Term) versus `FAILED`?
   - *Proposed Default:* Maximum 2 failing subjects in a semester permits ATKT; 3 or more failing subjects results in FAILED.
4. **Final Result Publication Authority:**
   - *Question:* Can an Academic Admin (HOD) officially publish final exam results to student portals, or does publication strictly require Level 1 System Admin (Principal) authorization?
   - *Recommendation:* Restrict official publication strictly to Level 1 Principal to preserve two-person governance.
5. **Cumulative CGPA Display:**
   - *Question:* Should cumulative CGPA be calculated and displayed on student scorecards (aggregating across completed semesters), or should scorecards only display semester SGPA for Milestone 2C?
   - *Recommendation:* Compute and display cumulative CGPA dynamically across published semester result summaries.
6. **Grace Marks / Condonation:**
   - *Question:* Should automated University condonation/grace marks (e.g. up to 3 grace marks to pass a borderline subject) be included in Milestone 2C, or omitted in favor of manual HOD moderation?
   - *Recommendation:* Omit automated grace marks for Milestone 2C; handle borderline adjustments transparently via HOD moderation with mandatory audit reasons.

---

## 11. Final Readiness Conclusion

### **READY WITH DOCUMENTED POLICY BLOCKERS**

The technical foundation for Milestone 2C is exceptionally solid:
- Relational schema already migrated in `prisma/dev.db` (zero schema mutations required).
- Tested DAL patterns exist in `ExamRepository`.
- Student portal scorecard UI is already implemented and securely suppresses unpublished drafts.
- Role infrastructure and two-person governance are ready for extension.

However, implementation **must not proceed** until the owner provides formal confirmation on the **6 institutional decisions in Section 10**, particularly the separate passing criteria and result publication authority. Once these policies are confirmed, Milestone 2C can be implemented with complete architectural confidence.
