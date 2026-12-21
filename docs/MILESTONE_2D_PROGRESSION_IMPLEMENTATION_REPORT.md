# CAMPUSOS — MILESTONE 2D IMPLEMENTATION & EVIDENCE REPORT
## Academic Progression & Semester Lifecycle Engine

**Workspace:** `G:\rpihm-campusos`  
**Execution Date:** 24 November 2026  
**Status:** IMPLEMENTED & FORMALLY VERIFIED (79/79 Assertions Passing)  
**Database Target:** `prisma/isolated_test.db` (Operational DB `dev.db` 100% Invariant)

---

## 1. Executive Summary

Milestone 2D introduces a deterministic, secure, and policy-governed **Academic Progression & Semester Lifecycle Engine** for CampusOS. Built on top of the established Student Information System, examination results architecture, division rosters, and RBAC governance, the engine manages student cohort advancements, intra-semester division transfers, and student self-service lifecycle visibility without corrupting historical academic records or inventing unratified institutional regulations.

In parallel, the **Milestone 2C Security Closure** was executed to eliminate untrusted client-supplied policy provenance in official result compilation, ensuring that compilation fails closed (`POLICY_UNCONFIGURED`) pending formal statutory Academic Council ratification.

---

## 2. Milestone 2C Security Provenance Correction

### 2.1 Rejection of Client-Supplied Policy
- **Vulnerability Closed:** Previously, `compileSessionResultsAction` accepted arbitrary `policy` objects sent by the browser. A caller could theoretically craft or modify passing criteria, component weights, ATKT limits, or publication roles on the fly.
- **Server Enforcement:** `compileSessionResultsAction` now strictly rejects caller-supplied policy objects for official result compilation. Because the six core academic policy dimensions (Separate Passing Heads, Assessment Component Weights, ATKT Thresholds, Final Publication Authority, Cumulative CGPA, Grace Marks) remain unratified by the Academic Council, official compilation strictly fails closed:
  ```json
  {
    "success": false,
    "error": "POLICY_UNCONFIGURED: Institutional examination and grading policy has not been ratified by the Academic Council. Arbitrary client-supplied policies cannot authorize official result compilation. Official compilation is blocked pending statutory policy ratification.",
    "code": "POLICY_UNCONFIGURED"
  }
  ```
- **Provisional Simulation Delineation:** Draft simulation runs (`allowProvisionalUnapproved === true`) remain available for faculty and HOD review to inspect provisional CBCS calculations without generating official or publishable grade card dossiers.
- **UI Transparency:** `ExaminationsView.tsx` now explicitly labels the policy drawer as `UNRATIFIED PROTOTYPE POLICY TEMPLATE (Academic Council Ratification Pending)` and disables official compilation while displaying a prominent warning banner.

---

## 3. Database Forensic Reconciliation

### 3.1 Historical Fingerprint Timeline
| Timestamp / State | Main SQLite File SHA-256 | Length (Bytes) | Operational Context |
|---|---|---|---|
| Historical Baseline | `7a8448d2cc996e63846b7fd39db9253140fcdff5ef6ba3370ac36cd9708e5ccd` | 909,312 | Recorded prior to background execution |
| Intermediate State | `e5f4233e2d7f4fa2d9e3d5a77610e097cbdc9ed09e28cc750000b58a4f1164bd` | 909,312 | Observed while dev server background task was active |
| Stabilized Baseline | `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399` | 909,312 | Stabilized after background process shutdown |
| Current Post-Test Verification | `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399` | 909,312 | Byte-for-byte invariant across Milestone 2D execution |
| Immutable Backup (`dev.db.pre_notices_migration.bak`) | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` | 749,568 | Invariant across all operations |

### 3.2 Forensic Finding
- **Confirmed Evidence:** While a `publishSessionResultsAction` attempt appeared in dev server logs during background execution, SQLite WAL journal recovery without active transaction trace cannot definitively pinpoint whether a WAL checkpoint, database change-counter header increment, or connection close triggered the transition from `7a8448...` to `311109...`.
- **Row Count Invariance:** Inspection confirmed zero row count alterations in core operational tables (Users: 4, Students: 13, Enrolments: 14, Assessment Components: 3, Entries: 0, Sessions: 2).
- **Formal Classification:** In strict adherence to forensic integrity, the transition is recorded as an **UNEXPLAINED HISTORICAL FINGERPRINT TRANSITION**. Neither database was restored, modified, or overwritten.

---

## 4. Milestone 2D Codebase Discovery

| Domain Capability | Existing Codebase Implementation | Missing Functionality Identified | Reuse Strategy |
|---|---|---|---|
| **Academic Years** | `prisma.academicYear` (`isCurrent`, `startDate`, `endDate`) | Automated year transition heuristics | Reused model; added parity logic for even-to-odd term year advancing |
| **Programmes & Semesters** | `prisma.programme`, `prisma.semester` (`semesterNumber`, `termType`) | Curriculum sequence enforcement | Reused models; added strict sequence validator (`destSem === sourceSem + 1`) |
| **Student Records** | `prisma.student` (`currentSemester`, `status`) | Lifecycle status sync on cohort promotion | Reused model; atomically update `currentSemester` upon promotion |
| **Enrolments & History** | `prisma.enrolment` (`status: "ENROLLED" \| "COMPLETED"`, unique constraint on `[studentId, academicYearId, semesterId]`) | Historical preservation upon progression | Archive old enrolment as `COMPLETED`; create new `ENROLLED` row. Never overwrite historical records |
| **Divisions & Capacity** | `prisma.division` (`maxCapacity`, `semesterId`) | Destination capacity checking; intra-semester transfer | Added division capacity validation and `transferStudentDivision` service |
| **Exam Result Summaries** | `prisma.examResultSummary` (`resultStatus`, `approvalStatus`) | Integration into student progression eligibility | Query published summaries; gate promotion by `approvalStatus === "PUBLISHED"` |
| **ATKT & Backlogs** | `resultStatus: "ATKT"` | Handling backlogs under unratified policy | Strict governance: mark candidate as `AWAITING_POLICY`. Zero invented thresholds |
| **Progression UI** | `CohortProgressionModal.tsx`, `StudentsView.tsx` | Status tags (`AWAITING_POLICY`, `AWAITING_DECISION`), detailed failure cues | Enriched modal UI with status badges and policy warning banners |
| **Student Portal** | `StudentPortalView.tsx`, `portalStudent.ts` | Self-service lifecycle standing & progression card | Added Academic Progression Standing card and Enrolment Timeline in Academics tab |

---

## 5. Architectural Implementation

### 5.1 Service Layer (`src/lib/services/academicProgressionService.ts`)
- **Deterministic State Machine:**
  - `ELIGIBLE`: Student passed all subjects in published semester exam results with active institutional standing.
  - `AWAITING_DECISION`: Examination results for the source semester are pending publication by the Examination Committee.
  - `AWAITING_POLICY`: Student has course backlogs (`ATKT` / `FAILED`). Because Policy Dimension 3 (ATKT limit) is unratified by Academic Council, automated progression is halted (`POLICY_UNCONFIGURED`).
  - `DETAINED`: Student record is `SUSPENDED`, `INACTIVE`, `DROPPED`, or examination results are `WITHHELD`.
  - `COMPLETED`: Student is already actively enrolled in destination semester.
  - `SPECIALLY_AUTHORIZED`: Formal administrative override with documented justification.
- **Transactional Advancement (`executeCohortProgression`):**
  - Executes inside `prisma.$transaction`.
  - Re-evaluates eligibility at transaction time to prevent stale client requests.
  - Verifies destination division capacity: `currentEnrolments + candidates <= maxCapacity`.
  - Validates semester sequence: skips (e.g. Sem 1 -> Sem 3) strictly rejected (`INVALID_SEMESTER_SEQUENCE`).
  - Idempotency: Re-running progression preserves existing active enrolments without duplicating records.
  - Atomically sets source enrolment to `COMPLETED`, creates new destination enrolment as `ENROLLED`, and updates `student.currentSemester`.
- **Intra-Semester Division Transfer (`transferStudentDivision`):**
  - Validates that source and target divisions belong to the exact same semester (`CROSS_SEMESTER_DIVISION_MISMATCH` protection).
  - Enforces target division capacity.
  - Updates `enrolment.divisionId`.
- **Student Self-Service Dossier (`getStudentSelfProgression`):**
  - Session-derived student identity.
  - Returns current standing, latest published exam standing, and full historical enrolment timeline.

### 5.2 Server Actions (`src/lib/actions/students.ts`, `portalStudent.ts`, `examinations.ts`)
- Guarded with `requirePermission("WRITE_STUDENTS")` and two-tier role checks:
  - `SYSTEM_ADMIN` (Principal): Full institution-wide administrative progression authority.
  - `ACADEMIC_ADMIN` (HOD Khushali Sharma): Full institution-wide operational progression authority across all departments.
  - `FACULTY_MEMBER`: Blocked with `FORBIDDEN`.
  - `STUDENT_VIEWER`: Blocked from administration; authorized to query own self-service progression record only.

---

## 6. Verification & Automated Test Results

### 6.1 Test Suites Executed
1. **Milestone 2D Automated Progression Suite (`scripts/test_milestone_2d_progression.ts`):**
   - **Total Assertions:** 79
   - **Passed:** 79
   - **Failed:** 0
   - **Key Assertions Verified:**
     - Suite 1: Cohort preview & eligibility evaluation (Clean Pass -> ELIGIBLE, Backlogs -> AWAITING_POLICY, Unpublished -> AWAITING_DECISION, Suspended -> DETAINED).
     - Suite 2: Two-tier authority (Principal & HOD authorized across departments; Faculty & Student blocked).
     - Suite 3: Historical record preservation (Prior enrolment updated to COMPLETED; new enrolment created as ENROLLED; currentSemester synced).
     - Suite 4: Idempotency & duplicate prevention (No duplicate enrolments on repeat execution).
     - Suite 5: Policy boundary enforcement (Zero invented ATKT thresholds; backlog promotion halted with POLICY_BLOCKED).
     - Suite 6: Invalid transitions (Semester skipping rejected; mismatched division rejected; division capacity enforced).
     - Suite 7: Division transfers (Intra-semester succeeds; cross-semester rejected).
     - Suite 8: Student portal self-service view (Reflects correct semester, division, timeline, and policy notes).
     - Suite 9: Repository adapter parity.
     - Suite 10: Milestone 2C security provenance verification.
     - Suite 11: Database hash invariance check.
2. **Milestone 2C Phase 4 Regression Suite (`scripts/test_milestone_2c_phase4.ts`):**
   - **Total Assertions:** 84
   - **Passed:** 84
   - **Failed:** 0
3. **TypeScript Compilation:**
   - Command: `npx tsc --noEmit`
   - Result: **0 errors** (Clean exit code 0).
4. **ESLint Static Analysis:**
   - Command: `npx eslint src/lib/services/academicProgressionService.ts ...`
   - Result: **0 errors, 0 warnings** on core service.
5. **Database Invariance:**
   - Operational DB (`prisma/dev.db`): Size 909,312 bytes, SHA-256 `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399` (Invariant).
   - Immutable Backup: Size 749,568 bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (Invariant).

---

## 7. Remaining Institutional Decisions (Academic Council Blocker List)

The following six statutory dimensions remain unratified by the Academic Council and must not be resolved via engineering assumptions:
1. **Separate Passing Heads:** Whether minimum 40% marks must be achieved independently on Theory SEE vs. Internal IA.
2. **Component Weightage Mix:** Uniform raw mark summation vs. programme-specific percentage weighting.
3. **ATKT Progression Threshold:** Maximum allowable backlog subjects permitted for promotion (e.g., <= 2 vs <= 3) before student is detained.
4. **Final Result Publication Authority:** Whether publication requires Principal exclusive authorization or permits HOD publication.
5. **Cumulative CGPA Scope:** SGPA only vs. historical cumulative weighted CGPA.
6. **Grace Marks & Condonation:** Ordinance 5042 / institutional condonation rules (Grace marks strictly remain `NONE`).

---

## 8. Formal Milestone 2D Closure & Post-Walkthrough Reconciliation (26 November 2026)

### 8.1 Resolved Progression Fixture Integrity Findings
During manual browser acceptance on `prisma/isolated_test.db`, two synthetic fixtures advanced from Semester 1 to Semester 2 (`Division A`) alongside `SYN_MANUAL_ROLL_PASS`:
- **`SYN_TEST_ROLL_6_1795583289853` (`SYN_TEST_DIVISION_FULL`):** Correctly eligible because the manual walkthrough targeted `Division A` (`maxCapacity: 60`), not the saturated `Division Full` (`maxCapacity: 1`).
- **`SYN_TEST_ROLL_7_1795583289853` (`SYN_TEST_ALREADY_ENROLLED`):** Correctly eligible because its pre-existing `WITHDRAWN` destination enrolment was scoped to `SYN-AY27`, whereas the manual walkthrough progressed within `SYN-AY26`. Composite-key uniqueness `(studentId, academicYearId, semesterId)` operated strictly as designed.

### 8.2 Six-Script Test Fixture Lifecycle Hardening
All six Milestone 2C/2D test suites were hardened so that synthetic `AcademicYear` `isCurrent: false` resets execute inside genuine outer `.finally()` blocks with `process.exitCode = 1` (never premature `process.exit(1)`), guaranteeing cleanup even on mid-test assertion failures while preserving `prisma.$disconnect()`:
- `scripts/test_milestone_2d_manual_findings.ts` (65/65 passed, exit 0)
- `scripts/test_milestone_2d_progression.ts` (79/79 passed, exit 0)
- `scripts/test_milestone_2c_phase1.ts` (51/51 passed, exit 0)
- `scripts/test_milestone_2c_phase2.ts` (80/80 passed, exit 0)
- `scripts/test_milestone_2c_phase3.ts` (55/55 passed, exit 0)
- `scripts/test_milestone_2c_phase4.ts` (84/84 passed, exit 0)
- **Combined Verified Assertions:** **414 / 414 passed**, plus controlled failure-path verification via `scripts/test_controlled_failure_lifecycle.ts`.

### 8.3 Authorized Isolated Test Database Cleanup
Executed against `prisma/isolated_test.db` via `scripts/execute_authorized_ay_cleanup.ts`:
- **Total `AcademicYear` records retained:** `104` (0 deleted)
- **Historical synthetic `isCurrent = true` flags cleared:** `70`
- **Final `isCurrent = true` count:** `1` (`SYN-AY26-1795583289853`, ID `031782c1-a5c8-46a1-8c19-83797c67cefa`)
- **Final `isCurrent = false` count:** `103`
- **Runtime UI Verification:** Confirmed `CohortProgressionModal` multiple-current-year warning (`hasMultipleCurrentAys`) is cleared (`false`).

### 8.4 Final Closure Fingerprints
- **`prisma/isolated_test.db`:** `6c812847d5487457346768a3ff305f490e9590639046ea3fa139fb74c3e03b80` (`3,035,136` bytes)
- **`prisma/dev.db` (Pre-Cross-Verification Baseline):** `31110949a42b23a0010fe0d60b3a4886ca597bcc2228ff629b0de5d59fa14399` (`909,312` bytes)
- **`prisma/dev.db` (Post-User Cross-Verification Login):** `46d38c9b50f9dd41f2c54f537730b88caa55eee15429b9d3ef356bcab231f956` (`909,312` bytes; `Session` row created at `2026-11-26T05:17:45.160Z` during interactive port 3002 verification; 0 student/staff/enrolment/academic changes)
- **`prisma/dev.db.pre_notices_migration.bak`:** `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (`749,568` bytes, invariant)

**Formal Closure Status:** **CLOSED & ACCEPTED** (Academic Council policy blockers remain unratified and fail-closed).
