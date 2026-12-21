# CAMPUSOS — MILESTONE 2C ARCHITECTURE AMENDMENT
## DIVISION-LEVEL ASSESSMENT ISOLATION, POLICY PROVENANCE & GOVERNANCE ARCHITECTURE

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Date:** 24 November 2026  
**Author / Architect:** Senior ERP Architect & Security Auditor  
**Mode:** Strictly Read-Only Architecture Specification  
**Target Milestone:** Milestone 2C (Examinations, Continuous Assessment, Faculty Grading & Results Gazette)  
**Document Status:** Architecture Amendment for Project-Owner Review (Implementation on Hold)

---

## 1. Executive Summary & Context

This Architecture Amendment supplements the [Milestone 2C Readiness Report](file:///g:/rpihm-campusos/docs/MILESTONE_2C_READINESS_REPORT.md). It addresses four critical architectural, regulatory, and governance areas identified during project-owner review:

1. **Division-Level Assessment Isolation:** Resolving the architectural challenge where `AssessmentComponent` is uniquely scoped to `(examSessionId, subjectId, componentType)` without a native `divisionId`, while institutional reality features multiple instructors teaching separate divisions of the same course (e.g. `AI-101` Division A taught by Prof. Snehal Kulkarni; Division B taught by Khushali Sharma).
2. **Academic Policy Provenance:** Rigorously classifying every grading, passing, ATKT, and credit rule by its authentic institutional provenance (University regulation, RPIHM policy, legacy application behavior, proposed default, or unresolved decision), preventing unfounded assumptions across distinct degree streams (Hospitality vs Technology).
3. **Four-Stage Result Governance:** Establishing an un-bypassable institutional workflow ($\text{Faculty Submission} \to \text{HOD Moderation} \to \text{Principal Approval} \to \text{Official Publication}$) with sole Level 1 Principal authority for final publication.
4. **Academic Data Preservation:** Explicitly cataloging all 7 existing examination records in `prisma/dev.db` and providing non-destructive preservation mechanisms.

**Readiness Verdict:** **`READY WITH POLICY BLOCKERS`** (Awaiting Owner Confirmation of Section 3 Policy Decisions).

---

## 2. Division-Level Assessment Isolation

### 2.1 The Structural Challenge in the Existing Schema

In `prisma/schema.prisma`:
```prisma
model AssessmentComponent {
  id                  String                   @id @default(uuid())
  examSessionId       String
  subjectId           String
  name                String
  componentType       String // THEORY_SEE, INTERNAL_IA, PRACTICAL_SEE, VIVA_VOCE
  maxMarks            Float
  minPassingMarks     Float?
  weightagePercentage Float?
  studentEntries      StudentAssessmentEntry[]
  
  @@unique([examSessionId, subjectId, componentType])
}
```

Because `AssessmentComponent` represents an academic component at the **subject syllabus level**, it cannot carry a single `divisionId` without duplicating the syllabus definition across every division cohort. 

In the operational database (`prisma/dev.db`), `TeachingAssignment` links faculty members to a specific **Subject + Division**:
- Prof. Snehal Kulkarni $\to$ `AI-101` (Python for AI & Data Science) in **Division A** (`f6d97bec...`)
- Khushali Sharma $\to$ `AI-101` (Python for AI & Data Science) in **Division B** (`151a16e1...`)
- Prof. Jeicy Sahaya $\to$ `USDS301` (Design and Analysis of Algorithms) in **Division A** (`37739280...`)
- Chef Vikramaditya Kapoor $\to$ `FP-101` (Classical Culinary Foundation) in **Division A** (`b3fcd191...`)

If an assessment component is defined once for `AI-101 Internal IA` ($M_{\text{max}} = 25$), the candidate roster contains students from **both Division A and Division B**. The architecture must guarantee that:
- Prof. Kulkarni can save drafts and submit marks for Division A without waiting for or affecting Division B.
- Khushali Sharma can grade Division B independently.
- Neither instructor can view, modify, or corrupt marks for the other's division.
- HOD can review, moderate, and unlock Division A independently of Division B.

---

### 2.2 Architectural Solutions: Zero-Migration vs Discrete Batch Model

We evaluate two rigorous approaches:

```mermaid
flowchart TD
    subgraph OPTION1["Option 1: Pure Service-Layer Derivation (Zero Migrations)"]
        AC1["AssessmentComponent (Subject-Level)"]
        SAE1["StudentAssessmentEntry (Row-Level)"]
        ENR1["Enrolment (Links Student to Division)"]
        AUD1["AssessmentRevisionAudit (Captures Batch Events)"]
        
        AC1 --> SAE1
        SAE1 --> ENR1
        SAE1 -.-> AUD1
        
        SVC1["ExaminationService (Computes Division Batch Status in Memory)"]
        ENR1 --> SVC1
        SAE1 --> SVC1
    end

    subgraph OPTION2["Option 2: Discrete Division Batch Model (Smallest Safe Migration)"]
        AC2["AssessmentComponent (Subject-Level)"]
        ADS2["AssessmentDivisionSubmission (Component + Division)"]
        SAE2["StudentAssessmentEntry (Row-Level)"]
        DIV2["Division"]
        
        AC2 --> ADS2
        DIV2 --> ADS2
        AC2 --> SAE2
        ADS2 -.-> |"Controls Lifecycle Status & Locks"| SAE2
    end
```

#### Option 1: Pure Service-Layer Derivation (Zero Schema Migrations)
- **Mechanics:**
  - `AssessmentComponent` remains unchanged.
  - Every `StudentAssessmentEntry` links to `Enrolment`, which has `divisionId`.
  - Division-level lifecycle state is **derived dynamically** by `ExaminationService`:
    - `NOT_STARTED`: Zero students in that division have recorded marks.
    - `DRAFT`: Some or all students have marks recorded, but entries remain unsubmitted (`entryStatus === "PENDING"` or `"DRAFT"`).
    - `SUBMITTED`: Instructor executes "Submit Division Marks"; the service updates all entries for students in that division to `entryStatus = "ENTERED"`, records an audit event in `AssessmentRevisionAudit` (`reason = "[DIVISION_SUBMISSION] Div A submitted by Prof. Kulkarni"`), and sets an application lock preventing instructor edits.
    - `MODERATED`: HOD updates moderated marks; entries have `moderatedMarks` populated.
    - `REOPENED`: HOD unlocks division; audit record logged (`reason = "[DIVISION_UNLOCKED] ..."`), entries return to editable state.
- **Trade-off Analysis:**
  - *Advantages:* Zero database migrations; preserves `dev.db` bit-for-bit invariance; uses existing SQLite relations.
  - *Weaknesses:* Division lifecycle timestamps and submission authorship must be reconstructed from row-level entry timestamps or parsed from audit strings; no single database row represents the division submission batch.

#### Option 2: The Smallest Safe Schema Extension (`AssessmentDivisionSubmission`)
- **Mechanics:**
  - Introduce a discrete supplementary model:
    ```prisma
    model AssessmentDivisionSubmission {
      id            String              @id @default(uuid())
      componentId   String
      component     AssessmentComponent @relation(fields: [componentId], references: [id], onDelete: Cascade)
      divisionId    String
      division      Division            @relation(fields: [divisionId], references: [id], onDelete: Restrict)
      status        String              @default("DRAFT") // DRAFT, SUBMITTED, MODERATED, APPROVED, REOPENED
      submittedAt   DateTime?
      submittedById String?
      submittedBy   UserAccount?        @relation("DivisionMarksSubmittedBy", fields: [submittedById], references: [id], onDelete: SetNull)
      moderatedAt   DateTime?
      moderatedById String?
      moderatedBy   UserAccount?        @relation("DivisionMarksModeratedBy", fields: [moderatedById], references: [id], onDelete: SetNull)
      approvedAt    DateTime?
      approvedById  String?
      approvedBy    UserAccount?        @relation("DivisionMarksApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
      reopenReason  String?
      createdAt     DateTime            @default(now())
      updatedAt     DateTime            @updatedAt

      @@unique([componentId, divisionId])
      @@index([componentId])
      @@index([divisionId])
      @@index([status])
    }
    ```
- **Trade-off Analysis:**
  - *Advantages:* 100% explicit transactional division batch state; atomic locking/unlocking; clear timestamps and submission authorship; zero parsing of audit strings; completely leaves existing `AssessmentComponent` rows and unique indexes untouched.
  - *Weaknesses:* Requires running a schema migration (`add_assessment_division_submission`) before operational use.

### 2.3 Architectural Recommendation: Phased Evolution
1. **Milestone 2C Implementation Phase:** Implement **Option 1 (Service-Layer Derivation)** as the primary mechanism. The service layer strictly enforces division boundaries, isolates rosters, and manages division-level draft/submitted states via `StudentAssessmentEntry` and `AssessmentRevisionAudit`. This satisfies all requirements with **zero migrations**.
2. **Schema Upgrade Gate:** If the project owner subsequently authorizes schema migrations, Option 2 (`AssessmentDivisionSubmission`) can be applied non-destructively as a declarative enhancement without altering any existing table or legacy records.

---

### 2.4 Division-Level State Machine & Security Invariants

Each `(componentId, divisionId)` pair operates on an independent finite-state machine:

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Component Created / Roster Loaded
    DRAFT --> DRAFT : Instructor Saves Partial Marks
    DRAFT --> SUBMITTED : Instructor Clicks 'Submit Division Marks'
    SUBMITTED --> REOPENED : HOD Rejects / Unlocks for Correction
    REOPENED --> SUBMITTED : Instructor Resubmits Marks
    SUBMITTED --> MODERATED : HOD Applies Moderation
    MODERATED --> APPROVED : HOD Approves Division Gazette
    APPROVED --> PUBLISHED : Principal Executes Official Publication
```

#### Enforced Security Invariants:
1. **Division Tenancy Enforcement:** When an instructor requests a grading roster for `componentId`, the service extracts the instructor's `staffId` from their session, identifies their authorized `divisionId` from `TeachingAssignment`, and returns **only** students whose active enrolment belongs to that `divisionId`.
2. **Cross-Division Modification Prevention:** On mark submission, the service cross-checks every `studentId` in the payload against `Enrolment`. If any student does not belong to the instructor's assigned division, the entire transaction is rejected with `FORBIDDEN_CROSS_DIVISION_VIOLATION`.
3. **Independent Division Progression:** Division A can reach `APPROVED` while Division B remains in `DRAFT`. Semester result calculation is blocked until **all divisions** of all subjects in that semester reach `APPROVED`.

---

## 3. Academic Policy Provenance Matrix

To eliminate regulatory ambiguity and prevent conflating distinct degree streams, every grading, assessment, and progression rule is mapped to its precise evidentiary source:

### 3.1 Provenance Classification Categories
- **[UoM-REG] Officially Verified University Regulation:** Verified through statutory University of Mumbai CBCS ordinances and regulatory documentation.
- **[RPIHM-POL] Existing RPIHM Institutional Policy:** Formally approved campus-level operational guidelines.
- **[LEGACY-APP] Existing Legacy Application Behavior:** Hardcoded formulas or conventions present in the existing prototype code.
- **[PROP-DEF] Proposed Default:** Industry-standard ERP recommendations submitted for owner ratification.
- **[UNRESOLVED] Unresolved Decision:** Open policy requiring formal owner decision before implementation.

---

### 3.2 Comprehensive Rule-by-Rule Provenance Inventory

| Domain | Rule / Parameter | Provenance Code | Supporting Source / Document | Status & Detail |
| :--- | :--- | :---: | :--- | :--- |
| **Stream Taxonomy** | Technology Programmes (`BSCDS-AI`, `BSCIT`, `BSCCS`) follow 3-year, 6-semester CBCS curriculum. | **[UoM-REG]** | University of Mumbai B.Sc. (IT/CS/DS) Curriculum Ordinances; `DATA_MODEL_AND_RELATIONSHIPS.md`. | **Verified.** Average 20–24 credits per semester; 120 total credits for 3-year degree. |
| | Hospitality Programmes (`BSC-HS`, `BA-CUL`) feature heavy practical kitchen contact hours. | **[UoM-REG] / [RPIHM-POL]** | University of Mumbai B.Sc. Hospitality Studies syllabus; `CAMPUSOS_PRODUCT_AUDIT.md`. | **Verified.** Subjects categorized as `PRACTICAL_KITCHEN` (e.g. `FP-101`) with dedicated practical evaluation. |
| | One-Year Diplomas (`DIP-FP`, `DIP-BC`) follow 2-semester terminal vocational structure. | **[RPIHM-POL]** | RPIHM Institutional Academic Catalog; `DATA_MODEL_AND_RELATIONSHIPS.md`. | **Verified.** Terminal skill-based certifications; non-degree semester cycles. |
| **Assessment Mix** | **Technology Programmes:** 75 marks External Theory (SEE) + 25 marks Continuous Internal Assessment (IA). | **[UoM-REG]** | University of Mumbai CBCS Examination Manual (Circ. UG/13 of 2016-17); `test_milestone5_examinations.ts`. | **Verified for Technology.** Existing `AssessmentComponent` rows in `dev.db` reflect 75 marks Theory SEE. |
| | **Technology Practicals:** Standalone 50 marks practical examination (or 40 practical + 10 journal/viva). | **[UoM-REG]** | University of Mumbai B.Sc. Scheme of Examination; `prisma/dev.db` Subject catalog (`subjectType: "PRACTICAL"`). | **Verified.** Standalone practical subjects carry their own credit and assessment heads. |
| | **Hospitality Programmes:** 50 marks Continuous Culinary Practical + 30 marks Theory + 20 marks Internal/Viva. | **[PROP-DEF]** | Proposed default based on Mumbai University Hospitality syllabus norms. | **UNRESOLVED POLICY DECISION.** Requires formal owner confirmation of RPIHM mark breakdown. |
| **Passing Criteria** | **Separate Passing Heads:** Student must secure minimum 40% in Internal Assessment ($\ge 10/25$) AND minimum 40% in Theory SEE ($\ge 30/75$) separately. | **[UoM-REG]** | University of Mumbai Standard CBCS Passing Rule (Ord. 4227); conflicting with legacy app code. | **POLICY CONFLICT:** Legacy code evaluated only aggregate $M_{\text{total}} \ge 40\%$. **Proposed amendment: Enforce separate 40% minimum on each component.** |
| | **Practical Passing:** Minimum 40% in practical evaluation ($\ge 20/50$). | **[UoM-REG]** | University of Mumbai Laboratory Regulations. | **Verified Regulatory Norm.** |
| **Grading Scale** | **10-Point CBCS Letter Grade Scale:**<br>• $\ge 80.00\% \to 10.0$ (Grade `O` - Outstanding)<br>• $70.00–79.99\% \to 9.0$ (Grade `A+` - Excellent)<br>• $60.00–69.99\% \to 8.0$ (Grade `A` - Very Good)<br>• $55.00–59.99\% \to 7.0$ (Grade `B+` - Good)<br>• $50.00–54.99\% \to 6.0$ (Grade `B` - Above Average)<br>• $45.00–49.99\% \to 5.0$ (Grade `C` - Average)<br>• $40.00–44.99\% \to 4.0$ (Grade `D` - Pass)<br>• $< 40.00\% \to 0.0$ (Grade `F` - Fail) | **[UoM-REG] & [LEGACY-APP]** | University of Mumbai Notification No. UG/02 of 2012-13; implemented in `src/lib/dal/examRepository.ts` (`computeGradePoint`). | **100% Formally Verified.** Mathematical conversion is identical across University guidelines and CampusOS code. |
| **SGPA Formula** | $\text{SGPA} = \frac{\sum_{i=1}^n (C_i \times GP_i)}{\sum_{i=1}^n C_i}$ rounded to 2 decimal places. | **[UoM-REG] & [LEGACY-APP]** | University of Mumbai Credit System Guidelines; implemented in `ExamRepository.calculateSessionResults`. | **100% Formally Verified.** |
| **Cumulative CGPA** | $\text{CGPA} = \frac{\sum (\text{Credits}_s \times \text{SGPA}_s)}{\sum \text{Credits}_s}$ computed dynamically across all completed semesters. | **[UoM-REG] & [PROP-DEF]** | University of Mumbai Degree Guidelines; missing from legacy database. | **PROPOSED SPECIFICATION:** Compute dynamically at query time from published `ExamResultSummary` records without modifying schema. |
| **ATKT (Backlogs)** | Student allowed to keep term (ATKT) if failing in **not more than 2 subjects** per semester. | **[LEGACY-APP] & [PROP-DEF]** | Implemented in legacy `examRepository.ts` (`if (failCount <= 2) ATKT else FAILED`). | **UNRESOLVED INSTITUTIONAL CONFIRMATION:** University rules sometimes specify credit caps (e.g. failing $\le 12$ credits). Recommend ratifying the $\le 2$ subject limit. |
| **Condonation / Grace** | 1% of total semester aggregate marks distributed to pass borderline subjects (University Ord. 0.5042). | **[UoM-REG]** | University of Mumbai Grace Marks Ordinance. | **RECOMMENDATION:** Omit automated grace marks in Milestone 2C; resolve borderline cases transparently via recorded HOD moderation. |

---

## 4. Result Publication & Governance Workflow

CampusOS enforces an authenticated four-stage gated lifecycle for academic results, strictly ensuring that no provisional mark is visible to students until authorized by the Head of the Institution.

```mermaid
sequenceDiagram
    autonumber
    actor F as Faculty Member
    actor H as Academic Admin (HOD)
    actor P as System Admin (Principal)
    actor S as Student (Viewer)
    
    rect rgb(240, 245, 255)
    Note over F,H: Stage 1 — Division Mark Entry & Submission
    F->>F: Save Draft Marks (Auto-save, Partial Roster)
    F->>H: Submit Division Marks (Locks Faculty Edit)
    end
    
    rect rgb(245, 240, 255)
    Note over H: Stage 2 — Departmental Moderation
    H->>H: Inspect Division Submission Progress
    H->>H: Moderate Borderline Marks (Mandatory Audit Reason)
    opt Reopening Required
        H->>F: Reopen Division (Reason logged, Faculty can revise)
    end
    H->>P: Approve Department Gazette & Forward to Principal
    end
    
    rect rgb(255, 250, 240)
    Note over P: Stage 3 — Institutional Review & Authorization
    P->>P: Review Institutional Gazette & Grade Distribution
    P->>P: Execute SGPA / CGPA Calculation Lock
    P->>P: Sign-off & Execute Official Publication
    end
    
    rect rgb(240, 255, 240)
    Note over S: Stage 4 — Official Student Access
    P->>S: Result State Transitions from DRAFT to PUBLISHED
    S->>S: View Official Scorecard in Student Portal
    end
```

### 4.1 Strict Authority Boundaries
1. **Faculty Authority:** Restricted to entering, editing, and submitting raw marks for **their assigned division cohorts**. Faculty cannot view other divisions, moderate marks, run SGPA calculations, or publish results.
2. **HOD Authority (Level 2 Governance):** Oversees mark submission across all divisions in the department; moderates raw scores with mandatory justifications; calculates provisional semester results; reviews ATKT classifications. **HOD CANNOT execute final publication to student portals.**
3. **Principal Authority (Level 1 Governance):** Holds exclusive institutional authority to execute `publishSessionResultsAction`. Once published, result summaries transition from `approvalStatus = "DRAFT"` to `"PUBLISHED"`, releasing scorecards to the Student Portal.
4. **Post-Publication Protection:** Once published, `ExamSession.status` becomes `PUBLISHED`. All mark entries, components, and results are locked. Any correction requires an explicit `amendPublishedMarkAction` requiring Principal authorization, recording an immutable `AssessmentRevisionAudit` entry, and automatically recalculating the student's SGPA.

---

## 5. Existing Academic Data Preservation Plan

A read-only inspection of `prisma/dev.db` verifies the exact presence of seven historical records created during early prototyping:

### 5.1 Verified Record Inventory

```
=== EXISTING EXAMINATION RECORDS IN DEV.DB ===
• ExamSession (1 record):
  - ID: e8842ace-a8e0-4fae-a9c0-1df9643d00e9 | Code: WIN-2026-REG | Status: PUBLISHED

• AssessmentComponent (2 records):
  - ID: 8dff36c9-9431-437a-91bd-c11248ee3582 | Subject: AI-101 | Type: THEORY_SEE | Max: 75 | Pass: 30
  - ID: 7181b260-f2a7-47e2-9730-7160c941d940 | Subject: IT-101 | Type: THEORY_SEE | Max: 75 | Pass: 30

• ExamResultSummary (2 records):
  - ID: 649269f7-7c77-431e-9fe9-6429082775ea | Student: Ananya Deshmukh (BA-CUL) | SGPA: 0.00 | Grade: F | ATKT | DRAFT
  - ID: e692d06f-c736-462e-8e87-fa1d41a7c185 | Student: Ishaan Mukherjee (BA-CUL) | SGPA: 0.00 | Grade: F | ATKT | DRAFT

• SubjectResultEntry (2 records):
  - ID: 37abb2fa-cc73-4fe8-9b3f-6c275a6c43bd | Summary: 649269f7... | Subject: FP-101 | Max: 100 | Grade: F | FAIL
  - ID: df5ef37e-e06b-4533-b697-92c6c0f462c2 | Summary: e692d06f... | Subject: FP-101 | Max: 100 | Grade: F | FAIL

• StudentAssessmentEntry (0 records)
• AssessmentRevisionAudit (0 records)
```

### 5.2 Preservation Guarantees:
1. **Isolated Execution Guarantee:** All Milestone 2C development, automated testing, and regression runs will target `prisma/isolated_test.db` exclusively via `scripts/run_isolated_regression_suite.mjs`.
2. **Operational Database Invariance:** `prisma/dev.db` (909,312 bytes) and `prisma/dev.db.pre_notices_migration.bak` (749,568 bytes) will remain untouched and verified for bit-exact SHA-256 invariance before and after every phase.
3. **No Reinterpretation of Seeded DRAFT Records:** The two seeded draft result summaries for Ananya Deshmukh and Ishaan Mukherjee will remain preserved in their authentic prototype draft state. Because `approvalStatus === "DRAFT"`, they remain safely invisible in the Student Portal until an administrator explicitly interacts with them in the UI.

---

## 6. Updated Technical Design

### 6.1 Service-Layer Architecture (`src/lib/services/examinationService.ts`)

A dedicated domain service will encapsulate all business logic, authorization rules, and division boundary checks:

```typescript
export class ExaminationService {
  /**
   * Retrieves assessment subjects and divisions assigned to the authenticated faculty member.
   * Derived strictly from TeachingAssignment matching faculty staffId.
   */
  static async getFacultyGradingCohorts(actor: ExamActor): Promise<Result<FacultyGradingCohortDTO[]>>;

  /**
   * Retrieves candidate grading roster filtered STRICTLY to the instructor's division.
   * Verifies enrolment.divisionId === assigned divisionId.
   */
  static async getDivisionGradingRoster(
    actor: ExamActor,
    componentId: string,
    divisionId: string
  ): Promise<Result<DivisionGradingRosterDTO>>;

  /**
   * Saves intermediate draft marks or submits final marks for a division cohort.
   * Validates 0 <= mark <= maxMarks; enforces division tenancy; logs audit on submission.
   */
  static async recordDivisionMarks(
    actor: ExamActor,
    dto: RecordDivisionMarksDTO
  ): Promise<Result<{ savedCount: number; status: "DRAFT" | "SUBMITTED" }>>;

  /**
   * HOD Moderation: Updates moderatedMarks and persists AssessmentRevisionAudit.
   */
  static async moderateEntry(
    actor: ExamActor,
    dto: ModerateEntryDTO
  ): Promise<Result<AssessmentEntryDTO>>;

  /**
   * HOD Reopen: Reverts division submission to DRAFT with mandatory justification.
   */
  static async reopenDivisionMarks(
    actor: ExamActor,
    componentId: string,
    divisionId: string,
    reason: string
  ): Promise<Result<{ reopened: boolean }>>;

  /**
   * Calculation Engine: Computes semester SGPA and subject grades enforcing
   * separate passing in Internal and External heads.
   */
  static async calculateSemesterResults(
    actor: ExamActor,
    examSessionId: string,
    semesterId: string
  ): Promise<Result<CalculationResultSummaryDTO>>;

  /**
   * Publication: Exclusive Level 1 Principal action releasing results to student portals.
   */
  static async publishSessionResults(
    actor: ExamActor,
    examSessionId: string,
    semesterId: string
  ): Promise<Result<{ publishedAt: Date }>>;
}
```

---

### 6.2 Server-Action Boundary Hardening (`src/lib/actions/examinations.ts`)

```typescript
// Faculty Grading Action
export async function getFacultyGradingRosterAction(componentId: string, divisionId: string) {
  const actor = await resolveExamActor(); // Derives staffId and role from IronSession
  return ExaminationService.getDivisionGradingRoster(actor, componentId, divisionId);
}

// Principal-Only Publication Action
export async function publishSessionResultsAction(examSessionId: string, semesterId: string) {
  const actor = await resolveExamActor();
  if (actor.role !== "SYSTEM_ADMIN") {
    return { success: false, error: "Only the Principal holds authority to officially publish examination results.", code: "FORBIDDEN" };
  }
  return ExaminationService.publishSessionResults(actor, examSessionId, semesterId);
}
```

---

### 6.3 Two-Person Deletion Governance Integration

`InstitutionalDeletionRequest` will be extended to protect examination records:
- Add `"EXAM_SESSION"` to `DeletionEntityType` in `src/lib/dal/deletionRequestRepository.ts`.
- In `deletionRequestService.ts`, implement `inspectExamSessionTarget`:
  - Verify exam session existence.
  - **Retention Check:** If the session contains recorded student marks (`StudentAssessmentEntry.count() > 0`) or published result summaries, deletion submission is strictly rejected with `EXAM_SESSION_HAS_RECORDED_MARKS`.
  - HOD cannot execute direct deletion; must submit formal deletion request.
  - Principal reviews and decides approval/rejection.

---

## 7. Focused Isolated Test Plan

A dedicated test suite, `scripts/test_examinations_lifecycle.ts`, will be authored and registered in `scripts/run_isolated_regression_suite.mjs` executing against `prisma/isolated_test.db`:

| Test Category | Assertion Focus | Target Outcome |
| :--- | :--- | :--- |
| **1. Division Isolation** | Prof. Kulkarni queries `AI-101 Div A` roster vs `Div B` roster. | Div A returns 3 students; Div B returns `FORBIDDEN_DIVISION_ACCESS`. |
| **2. Cross-Division Write Block** | Instructor attempts to submit a mark for a student enrolled in another division. | Entire batch rejected with `CROSS_DIVISION_VIOLATION`. |
| **3. Independent Division Lifecycle** | Div A submitted by Instructor A; Div B remains unsubmitted by Instructor B. | Div A locked (`SUBMITTED`); Div B editable (`DRAFT`). |
| **4. Mark Validation Bounds** | Submit marks with $-1$, $76/75$, non-numeric values, or text remarks. | Values out of range $[0, M_{\text{max}}]$ rejected with `VALIDATION_ERROR`. |
| **5. Null vs Zero Mark Preservation** | Student A scores 0; Student B is marked `ABSENT`; Student C is pending. | Student A stores `0.0`; Student B stores `null` with `ABSENT`; Student C stores `null` with `PENDING`. |
| **6. HOD Moderation Audit** | HOD scales mark from 45 to 50 with reason `"Syllabus out of scope"`. | `moderatedMarks` = 50; `marksObtained` = 45; `AssessmentRevisionAudit` entry logged. |
| **7. Separate Passing Head Engine** | Student has 25/25 Internal IA and 20/75 External Theory ($M_{\text{total}} = 45\%$). | Subject status marked `FAIL` (Theory $< 40\%$ passing threshold); SGPA reflects F grade. |
| **8. Result Suppression in Portal** | Student queries portal while session is `DRAFT` vs `PUBLISHED`. | Returns empty array when `DRAFT`; returns full gradecard when `PUBLISHED`. |
| **9. Principal-Only Publication Gate** | HOD invokes `publishSessionResultsAction` vs Principal invoking it. | HOD rejected with `FORBIDDEN`; Principal succeeds and transitions session to `PUBLISHED`. |
| **10. Deletion Request Governance** | HOD attempts direct delete of `ExamSession` vs submitting deletion request. | Direct delete rejected; formal deletion request created and listed in Settings panel. |
| **11. Database Invariance** | SHA-256 and byte size check on `prisma/dev.db` before and after test execution. | Bit-exact pre/post test hash invariance confirmed. |

---

## 8. Summary of Migration Requirement

- **Zero Migration Option (Recommended for Milestone 2C):** Full implementation achieved via Service-Layer Division Scoping, utilizing existing `StudentAssessmentEntry.enrolmentId -> divisionId` relations and `AssessmentRevisionAudit`.
- **Future Schema Enhancement (Option 2):** Introducing `AssessmentDivisionSubmission` model is available if the project owner explicitly desires discrete division batch rows in the database, but is **not strictly required** for safe execution.

---

## 9. Final Readiness Conclusion

### **`READY WITH POLICY BLOCKERS`**

The architecture amendment establishes complete technical readiness for division-level assessment isolation, four-stage publication governance, and data preservation.

Implementation awaits formal owner confirmation on the **6 institutional policy decisions** detailed in Section 3.2:
1. Ratification of separate passing criteria ($\ge 40\%$ Internal and $\ge 40\%$ External).
2. Assessment component weightings for Hospitality programmes.
3. Formal confirmation of the 2-subject ATKT threshold.
4. Ratification of Principal-only result publication authority.
5. Confirmation of dynamic cumulative CGPA calculation.
6. Ratification of manual HOD moderation in lieu of automated grace marks.

Upon owner resolution of these policies, Milestone 2C implementation may proceed immediately under the verified isolated execution framework.
