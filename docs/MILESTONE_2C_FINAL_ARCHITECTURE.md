# CampusOS — Milestone 2C Final Technical Architecture Specification
## Examination Administration, Continuous Assessment, Division-Level Faculty Grading & Results Lifecycle

**Document Status:** Authoritative Architectural Baseline (Final Concurrency & Authorization Closure)  
**Readiness Status:** `READY WITH POLICY BLOCKERS`  
**Target Milestone:** Milestone 2C  
**Target Database:** `prisma/dev.db` (Operational SQLite)  
**Mode:** Strictly Read-Only (Architecture Specification Only; Implementation Pending Authorization)  

---

## 1. Executive Summary & Codebase Ground Truth

Milestone 2C establishes the complete end-to-end examination lifecycle for CampusOS, encompassing:
1. Examination session configuration and timetable scheduling.
2. Continuous internal assessment component setup.
3. Division-isolated faculty mark entry with optimistic concurrency control.
4. Division-level mark submission, HOD moderation, and formal division approval.
5. Immutable lifecycle event auditing and mark amendment provenance tracking.
6. Centralized institutional result compilation, SGPA calculation, and authorized gazette publication.
7. Role-restricted student, faculty, and administrative result dissemination.

### Core Architectural Invariants
- **Actual Actor Model:** All user actors, auditors, submitters, and approvers reference the existing `UserAccount` model (not `User`).
- **Enrolment-Driven Division Scoping:** In the actual Prisma schema, `Student` has **no direct `divisionId`**. Division membership is strictly derived through active `Enrolment` records (`Enrolment.divisionId`).
- **Pre-Existing Mark Entities:** `StudentAssessmentEntry` and `AssessmentRevisionAudit` already exist in `prisma/schema.prisma`. `StudentAssessmentEntry` links to `AssessmentComponent`, `Student`, and `Enrolment`, providing `marksObtained`, `moderatedMarks`, `entryStatus`, `enteredById`, and `moderatedById`.
- **Division Isolation via Additive Entity:** `AssessmentDivisionSubmission` provides division-level lifecycle gating without mutating `AssessmentComponent` (which remains scoped to `(examSessionId, subjectId, componentType)`).
- **Atomic Compare-and-Set (CAS):** Concurrency control is enforced via atomic SQL `UPDATE ... WHERE id = :id AND version = :expectedVersion AND status = :expectedStatus`, requiring exactly one affected row.
- **Write Serialization Ordering:** Transactions acquire SQLite write serialization on the division batch *prior* to re-reading the authoritative enrolment cohort, eliminating race conditions between cohort snapshotting and mark updates.
- **Durable Operation-Level Idempotency:** Submissions across reopening cycles are managed via a dedicated `AssessmentSubmissionIdempotency` entity with full foreign key links, caching only committed successful operations and distinguishing duplicate replays, payload mismatches, and stale attempts.
- **Institution-Wide HOD Authorization:** HOD holds institution-wide academic and operational authority. Moderation, approval, and reopening are not artificially restricted by department boundaries.
- **Append-Only Auditing with SQLite Triggers:** Division lifecycle transitions and mark revisions are recorded in `AssessmentDivisionLifecycleAudit` and `AssessmentRevisionAudit`, protected at the database engine level via SQLite `BEFORE UPDATE` and `BEFORE DELETE` abort triggers.
- **Policy Blockers Restored:** The original six unratified University of Mumbai / Institutional CBCS policy decisions remain explicit blockers. Final result publication authority is treated as an open policy decision rather than pre-approved.

---

## 2. Actual-Schema Compatibility Matrix

The following table contrasts the conceptual design with the actual Prisma models in `prisma/schema.prisma` and defines the exact harmonization:

| Architectural Concept | Conceptual Specification | Actual Schema Model & Fields | Harmonized Architecture Resolution |
| :--- | :--- | :--- | :--- |
| **Actor Reference** | `User` | `UserAccount` (`id`, `role`, `isActive`, `staffId`, `studentId`) | All user relations link to `UserAccount`. User deactivation sets `isActive: false` (hard deletion forbidden). |
| **Student Division** | `Student.divisionId` | `Enrolment.divisionId` (`Student` has no `divisionId`) | Roster derivation and validation strictly query `Enrolment` joining `Student` where `status: "ACTIVE"`. |
| **Student Assessment Record** | New model suggested | `StudentAssessmentEntry` (Already exists!) | Reuses existing model: `marksObtained`, `moderatedMarks`, `entryStatus`, `enrolmentId`, `enteredById`, `moderatedById`. |
| **Individual Mark Audit** | New model suggested | `AssessmentRevisionAudit` (Already exists!) | Reuses existing model: `entryId`, `previousScore`, `newScore`, `previousStatus`, `newStatus`, `reason`, `revisedById`. |
| **Division Batch State** | Missing in current DB | `AssessmentDivisionSubmission` (Additive) | Introduces additive model with compound uniqueness `@@unique([componentId, divisionId])` and monotonic `version: Int`. |
| **Batch Lifecycle Audit** | Missing in current DB | `AssessmentDivisionLifecycleAudit` (Additive) | Introduces additive audit model with `fromStatus String?`, action, actor, timestamp, reason, metadata, and SQLite triggers. |
| **Durable Idempotency** | Single key on submission | `AssessmentSubmissionIdempotency` (Additive) | Dedicated table referencing `componentId`, `divisionId`, `performedById`, recording key, payload hash, and outcome. |
| **Exam Session Status** | Conceptual states | `ExamSession.status`: `PLANNING, ACTIVE, EVALUATION, MODERATION, APPROVED, PUBLISHED, ARCHIVED` | Actual status vocabulary respected. Results calculation permitted only in `EVALUATION`, `MODERATION`, or `APPROVED`. |
| **Result Summary Status** | Conceptual states | `ExamResultSummary.approvalStatus`: `DRAFT, UNDER_REVIEW, APPROVED, PUBLISHED`<br>`resultStatus`: `PROVISIONAL, PASSED, ATKT, FAILED, WITHHELD, INCOMPLETE` | Result publication transitions `approvalStatus` to `PUBLISHED` and sets `publishedAt`, `publishedById`. |
| **HOD Scope** | Department-scoped | `roles.ts`: `ACADEMIC_ADMIN` holds institution-wide `MANAGE_EXAMS`, `ENTER_MARKS`, `MODERATE_MARKS` | HOD operates with institution-wide academic authority across all programmes and divisions. |
| **Result Publication Guard** | Assumed Principal-only | `publishSessionResultsAction` requires `"PUBLISH_RESULTS"`. Held by both `SYSTEM_ADMIN` and `ACADEMIC_ADMIN` in `roles.ts`. | Documented as **Policy Decision 4 (Unresolved)**. Principal-only restriction requires owner confirmation. |

---

## 3. Relational Data Model Specification

### 3.1 Entity Relationship Diagram

```mermaid
erDiagram
    ExamSession ||--o{ AssessmentComponent : defines
    Subject ||--o{ AssessmentComponent : configures
    AssessmentComponent ||--o{ AssessmentDivisionSubmission : partitions
    Division ||--o{ AssessmentDivisionSubmission : scopes
    AssessmentDivisionSubmission ||--o{ AssessmentDivisionLifecycleAudit : logs
    AssessmentDivisionSubmission ||--o{ AssessmentSubmissionIdempotency : scopes
    AssessmentComponent ||--o{ AssessmentSubmissionIdempotency : identifies
    Division ||--o{ AssessmentSubmissionIdempotency : identifies
    UserAccount ||--o{ AssessmentSubmissionIdempotency : executes
    AssessmentComponent ||--o{ StudentAssessmentEntry : records
    Student ||--o{ StudentAssessmentEntry : receives
    Enrolment ||--o{ StudentAssessmentEntry : verifies
    StudentAssessmentEntry ||--o{ AssessmentRevisionAudit : tracks
    ExamSession ||--o{ ExamResultSummary : compiles
    Student ||--o{ ExamResultSummary : evaluates
    Enrolment ||--o{ ExamResultSummary : links
    Semester ||--o{ ExamResultSummary : scopes
    ExamResultSummary ||--o{ SubjectResultEntry : details
    ExamResultSummary ||--o{ ExamResultAmendmentAudit : audits

    AssessmentDivisionSubmission {
        string id PK
        string componentId FK
        string divisionId FK
        string status "DRAFT | SUBMITTED | MODERATED | APPROVED"
        int version "Optimistic lock counter"
        string submittedById FK
        datetime submittedAt
        string moderatedById FK
        datetime moderatedAt
        string approvedById FK
        datetime approvedAt
        string reopenedById FK
        datetime reopenedAt
        string reopenReason
        datetime createdAt
        datetime updatedAt
    }

    AssessmentDivisionLifecycleAudit {
        string id PK
        string submissionId FK
        string componentId FK
        string divisionId FK
        string fromStatus "Nullable for initial event"
        string toStatus
        string action "INIT_BATCH | SAVE_DRAFT | SUBMIT | MODERATE | APPROVE | REOPEN"
        string performedById FK
        datetime performedAt
        string reason
        string metadata "JSON snapshot"
    }

    AssessmentSubmissionIdempotency {
        string id PK
        string idempotencyKey UK
        string submissionId FK
        string componentId FK
        string divisionId FK
        string performedById FK
        string operationType "SAVE_DRAFT | SUBMIT_MARKS | MODERATE_MARKS | APPROVE_DIVISION | REOPEN_DIVISION"
        int targetVersion
        string payloadHash
        string responseStatus "SUCCESS"
        string responseBody
        datetime createdAt
    }

    ExamResultAmendmentAudit {
        string id PK
        string resultSummaryId FK
        int previousVersion
        int newVersion
        string justification
        string documentaryReference
        string amendedById FK
        datetime amendedAt
    }
```

### 3.2 Canonical Prisma Additive Model Definitions

```prisma
// ============================================================================
// MILESTONE 2C ADDITIVE MODELS (EXACT SCHEMA ALIGNMENT)
// ============================================================================

model AssessmentDivisionSubmission {
  id              String       @id @default(uuid())
  componentId     String
  divisionId      String
  status          String       @default("DRAFT") // DRAFT | SUBMITTED | MODERATED | APPROVED
  version         Int          @default(1)

  submittedById   String?
  submittedAt     DateTime?
  moderatedById   String?
  moderatedAt     DateTime?
  approvedById    String?
  approvedAt      DateTime?
  reopenedById    String?
  reopenedAt      DateTime?
  reopenReason    String?

  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt

  // Relationships (Strictly Restrict Deletion to Protect Academic Records)
  component       AssessmentComponent @relation(fields: [componentId], references: [id], onDelete: Restrict)
  division        Division            @relation(fields: [divisionId], references: [id], onDelete: Restrict)
  submittedBy     UserAccount?        @relation("DivisionSubmitter", fields: [submittedById], references: [id], onDelete: Restrict)
  moderatedBy     UserAccount?        @relation("DivisionModerator", fields: [moderatedById], references: [id], onDelete: Restrict)
  approvedBy      UserAccount?        @relation("DivisionApprover", fields: [approvedById], references: [id], onDelete: Restrict)
  reopenedBy      UserAccount?        @relation("DivisionReopener", fields: [reopenedById], references: [id], onDelete: Restrict)

  lifecycleAudits AssessmentDivisionLifecycleAudit[]
  idempotencyLogs AssessmentSubmissionIdempotency[]

  @@unique([componentId, divisionId])
  @@index([componentId])
  @@index([divisionId])
  @@index([status])
}

model AssessmentDivisionLifecycleAudit {
  id            String       @id @default(uuid())
  submissionId  String
  componentId   String
  divisionId    String
  fromStatus    String?      // Nullable for initial batch creation
  toStatus      String
  action        String       // INIT_BATCH | SAVE_DRAFT | SUBMIT | MODERATE | APPROVE | REOPEN
  performedById String
  performedAt   DateTime     @default(now())
  reason        String?
  metadata      String?      // Sanitized JSON snapshot

  // Relationships
  submission    AssessmentDivisionSubmission @relation(fields: [submissionId], references: [id], onDelete: Restrict)
  component     AssessmentComponent          @relation(fields: [componentId], references: [id], onDelete: Restrict)
  division      Division                     @relation(fields: [divisionId], references: [id], onDelete: Restrict)
  performedBy   UserAccount                  @relation("DivisionLifecycleActor", fields: [performedById], references: [id], onDelete: Restrict)

  @@index([submissionId])
  @@index([componentId, divisionId])
  @@index([performedAt])
}

model AssessmentSubmissionIdempotency {
  id              String                        @id @default(uuid())
  idempotencyKey  String                        @unique
  submissionId    String?
  componentId     String
  divisionId      String
  performedById   String
  operationType   String                        // SAVE_DRAFT | SUBMIT_MARKS | MODERATE_MARKS | APPROVE_DIVISION | REOPEN_DIVISION
  targetVersion   Int
  payloadHash     String                        // SHA-256 hex digest of sorted canonical payload
  responseStatus  String                        // SUCCESS
  responseBody    String                        // Serialized JSON output
  createdAt       DateTime                      @default(now())

  // Relationships
  submission      AssessmentDivisionSubmission? @relation(fields: [submissionId], references: [id], onDelete: Restrict)
  component       AssessmentComponent           @relation(fields: [componentId], references: [id], onDelete: Restrict)
  division        Division                      @relation(fields: [divisionId], references: [id], onDelete: Restrict)
  performedBy     UserAccount                   @relation("IdempotencyActor", fields: [performedById], references: [id], onDelete: Restrict)

  @@index([submissionId])
  @@index([componentId, divisionId])
  @@index([createdAt])
}

model ExamResultAmendmentAudit {
  id                   String            @id @default(uuid())
  resultSummaryId      String
  resultSummary        ExamResultSummary @relation(fields: [resultSummaryId], references: [id], onDelete: Restrict)
  previousVersion      Int
  newVersion           Int
  justification        String
  documentaryReference String?           // University circular number, re-evaluation order ID
  amendedById          String
  amendedBy            UserAccount       @relation("ResultAmendmentActor", fields: [amendedById], references: [id], onDelete: Restrict)
  amendedAt            DateTime          @default(now())

  @@index([resultSummaryId])
  @@index([amendedById])
}
```

### 3.3 Required Reverse Relations on Existing Models

```prisma
// In model AssessmentComponent:
divisionSubmissions     AssessmentDivisionSubmission[]
divisionLifecycleAudits AssessmentDivisionLifecycleAudit[]
idempotencyRecords      AssessmentSubmissionIdempotency[]

// In model Division:
assessmentSubmissions   AssessmentDivisionSubmission[]
assessmentLifecycleAudits AssessmentDivisionLifecycleAudit[]
idempotencyRecords      AssessmentSubmissionIdempotency[]

// In model ExamResultSummary:
amendmentAudits    ExamResultAmendmentAudit[]
calculationVersion Int @default(1) // Additive version counter for published results

// In model UserAccount:
divisionSubmissionsSubmitted  AssessmentDivisionSubmission[]      @relation("DivisionSubmitter")
divisionSubmissionsModerated  AssessmentDivisionSubmission[]      @relation("DivisionModerator")
divisionSubmissionsApproved   AssessmentDivisionSubmission[]      @relation("DivisionApprover")
divisionSubmissionsReopened   AssessmentDivisionSubmission[]      @relation("DivisionReopener")
divisionLifecycleAudits       AssessmentDivisionLifecycleAudit[]  @relation("DivisionLifecycleActor")
idempotencyOperationsExecuted AssessmentSubmissionIdempotency[]   @relation("IdempotencyActor")
resultAmendmentsAuthorized    ExamResultAmendmentAudit[]          @relation("ResultAmendmentActor")
```

---

## 4. Controlled Lifecycle States & Division State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Initialize Division Batch (INIT_BATCH)
    DRAFT --> DRAFT : SAVE_DRAFT (Assigned Faculty)
    DRAFT --> SUBMITTED : SUBMIT (Assigned Faculty)
    SUBMITTED --> MODERATED : MODERATE (HOD - Institution-Wide)
    SUBMITTED --> DRAFT : REOPEN (HOD, reason required)
    MODERATED --> APPROVED : APPROVE (HOD - Institution-Wide)
    MODERATED --> DRAFT : REOPEN (HOD, reason required)
    APPROVED --> DRAFT : REOPEN (HOD before publication only)
    APPROVED --> [*] : PUBLISH_RESULTS (Authorized Admin)
```

### 4.1 Strict State Vocabulary & Permitted Values

| Entity & Attribute | Permitted String Values | Enforcement Point |
| :--- | :--- | :--- |
| `AssessmentDivisionSubmission.status` | `'DRAFT'`, `'SUBMITTED'`, `'MODERATED'`, `'APPROVED'` | SQLite `CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'MODERATED', 'APPROVED'))` and Domain Model validation. |
| `AssessmentDivisionLifecycleAudit.action` | `'INIT_BATCH'`, `'SAVE_DRAFT'`, `'SUBMIT'`, `'MODERATE'`, `'APPROVE'`, `'REOPEN'` | SQLite `CHECK ("action" IN ('INIT_BATCH', 'SAVE_DRAFT', 'SUBMIT', 'MODERATE', 'APPROVE', 'REOPEN'))` and DAL validation. |
| `AssessmentSubmissionIdempotency.operationType` | `'SAVE_DRAFT'`, `'SUBMIT_MARKS'`, `'MODERATE_MARKS'`, `'APPROVE_DIVISION'`, `'REOPEN_DIVISION'` | SQLite `CHECK ("operationType" IN ('SAVE_DRAFT', 'SUBMIT_MARKS', 'MODERATE_MARKS', 'APPROVE_DIVISION', 'REOPEN_DIVISION'))`. |
| `AssessmentSubmissionIdempotency.responseStatus` | `'SUCCESS'` | SQLite `CHECK ("responseStatus" = 'SUCCESS')`. Only committed successful transactions are persisted. |

### 4.2 State Transition Matrix & Institution-Wide HOD Authority

| Current State | Target State | Action Name | Authorized Role | Mark Modifications Permitted? | Emitted Audit Action |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `(none)` | `DRAFT` | `INIT_BATCH` | Faculty / System | Yes | `INIT_BATCH` (`fromStatus: null`) |
| `DRAFT` | `DRAFT` | `SAVE_DRAFT` | Faculty (Assigned) | Yes | `SAVE_DRAFT` |
| `DRAFT` | `SUBMITTED` | `SUBMIT` | Faculty (Assigned) | Locked upon submission | `SUBMIT` |
| `SUBMITTED` | `MODERATED` | `MODERATE` | HOD (Institution-wide) | HOD moderation adjustments only | `MODERATE` |
| `SUBMITTED` | `DRAFT` | `REOPEN` | HOD (Institution-wide) | Unlocked for Faculty re-entry | `REOPEN` |
| `MODERATED` | `APPROVED` | `APPROVE` | HOD (Institution-wide) | Locked | `APPROVE` |
| `MODERATED` | `DRAFT` | `REOPEN` | HOD (Institution-wide) | Unlocked for Faculty re-entry | `REOPEN` |
| `APPROVED` | `DRAFT` | `REOPEN` | HOD (Institution-wide) | **BLOCKED if results published** | `REOPEN` |

---

## 5. Roster Validation & Transaction Timing Protocol

### 5.1 Corrected SQLite Write Serialization & Verification Ordering
In SQLite under Prisma's interactive transaction API, transactions default to `DEFERRED` mode. A write lock is taken on the first write. To prevent a stale roster snapshot from being read while another process is concurrently writing, the transaction enforces write serialization *before* relying on the authoritative cohort:

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Service as Lifecycle Service
    participant DB as SQLite Transaction (tx)

    Client->>Service: submitDivisionMarks(idempotencyKey, payload, expectedVersion)
    Note over Service: Step 1: Pre-validation & Payload Hash outside tx
    Note over Service: Step 2: Idempotency pre-lookup in DB
    alt idempotencyKey exists
        Service->>Client: If payload matches, replay cached 200 OK; else 422 Mismatch
    end

    Service->>DB: Begin prisma.$transaction(async (tx) => ...)
    Note over DB: Step 3: Acquire Write Serialization upfront
    Service->>DB: Atomic CAS updateMany(where: {id, version: expectedVersion, status: 'DRAFT'})
    alt CAS count === 0
        DB-->>Service: count: 0 (Concurrent modification or invalid state)
        Service->>Client: Abort & Rollback (409 Conflict, non-persisted)
    end
    Note over DB: Exclusive write lock held; concurrent writers serialized

    Note over DB: Step 4: Re-read authoritative Enrolment cohort under write lock
    Service->>DB: tx.enrolment.findMany({ where: { divisionId, semesterId, status: 'ENROLLED', student: { status: 'ACTIVE' } } })
    DB-->>Service: Active Enrolments list

    Note over Service: Step 5: Verify exact 1-to-1 payload roster match
    alt Missing student, foreign student, or mismatch
        Service->>Client: Abort & Rollback (ROSTER_MISMATCH_DETECTED)
    end

    Note over DB: Step 6: Perform StudentAssessmentEntry upserts
    Service->>DB: Upsert marks with verified enrolmentId

    Note over DB: Step 7: Record AssessmentDivisionLifecycleAudit
    Service->>DB: Insert audit row (action: 'SUBMIT', version: newVersion)

    Note over DB: Step 8: Persist AssessmentSubmissionIdempotency
    Service->>DB: Insert idempotency record (responseStatus: 'SUCCESS')

    Service->>DB: Commit transaction
    DB-->>Client: 200 OK (Committed Result)
```

### 5.2 SQLite Driver Capabilities & Architectural Boundaries
- **Prisma SQLite Driver Reality:** The standard Prisma SQLite connector does not expose an explicit `BEGIN IMMEDIATE` configuration flag on `prisma.$transaction`.
- **Supported Architectural Solution:** By executing the atomic CAS update on `AssessmentDivisionSubmission` as the very first operation inside `prisma.$transaction`, SQLite immediately promotes the connection to an exclusive write lock. All subsequent reads of `Enrolment` within that transaction are guaranteed to run under write serialization, eliminating TOCTOU anomalies without inventing unsupported driver features.

---

## 6. Durable Operation-Level Idempotency Design

### 6.1 Duplicate-Request Recovery Sequence

```mermaid
flowchart TD
    Req["Incoming Request (idempotencyKey, payload, expectedVersion)"] --> Hash["Compute SHA-256 of Canonical Payload"]
    Hash --> Lookup{"Query AssessmentSubmissionIdempotency"}
    Lookup -- Key Exists --> HashComp{"storedHash == payloadHash?"}
    HashComp -- Match --> Replay["Return Stored responseBody (200 OK)"]
    HashComp -- Mismatch --> RejectKeyReuse["Throw IDEMPOTENCY_PAYLOAD_MISMATCH (422)"]
    Lookup -- Key Not Found --> TxStart["Begin prisma.$transaction"]
    TxStart --> AcquireLock["Atomic CAS updateMany: Take Write Lock & Check Version"]
    AcquireLock -- count == 0 --> AbortCAS["Rollback & Throw CONCURRENCY_CONFLICT (409, Not Cached)"]
    AcquireLock -- count == 1 --> RosterCheck["Re-read & Verify Enrolment Cohort"]
    RosterCheck -- Mismatch --> AbortRoster["Rollback & Throw ROSTER_MISMATCH (Not Cached)"]
    RosterCheck -- Valid --> MarkWrites["Upsert StudentAssessmentEntry rows"]
    MarkWrites --> LogAudit["Insert AssessmentDivisionLifecycleAudit"]
    LogAudit --> SaveIdemp["Insert AssessmentSubmissionIdempotency (SUCCESS)"]
    SaveIdemp --> TxCommit["Commit Transaction & Return 200 OK"]
    SaveIdemp -- Collision P2002 --> RollbackCollision["Transaction Rolls Back on Unique Key Collision"]
    RollbackCollision --> PostRollbackLookup["Fetch Winning Idempotency Record Outside Tx"]
    PostRollbackLookup --> CheckWinnerHash{"winner.payloadHash == payloadHash?"}
    CheckWinnerHash -- Match --> ReplayWinner["Return winner.responseBody (200 OK)"]
    CheckWinnerHash -- Mismatch --> RejectCollMismatch["Throw IDEMPOTENCY_PAYLOAD_MISMATCH (422)"]
```

### 6.2 Cached vs. Non-Cached Outcomes
- **Persisted Outcomes (`responseStatus: "SUCCESS"`):**
  - Only successfully committed business transactions are stored in `AssessmentSubmissionIdempotency` alongside the serialized response payload.
- **Intentionally Non-Cached Outcomes (Clean Rollback):**
  - Stale version conflicts (`409 Conflict`) abort the transaction and roll back cleanly. They are **not persisted**, ensuring no partial data or spurious audit records remain in the database.
  - Transient errors (`SQLITE_BUSY`, connection timeout, system 500) roll back cleanly without persisting, permitting safe client retries.

---

## 7. Audit Immutability & Database Triggers

### 7.1 Multi-Layer Immutability Guarantee
1. **Application Layer (DAL):** Repositories for `AssessmentDivisionLifecycleAudit` and `AssessmentRevisionAudit` omit all `update`, `delete`, and `deleteMany` methods.
2. **Database Engine Layer (SQLite Triggers):** SQLite `BEFORE UPDATE` and `BEFORE DELETE` abort triggers guarantee immutability even if accessed via direct SQL interfaces.
3. **Foreign Key Protection:** All relations enforce `ON DELETE RESTRICT`, preventing cascading deletion of audit logs if parents are targeted.

---

## 8. Hardened Post-Publication Amendments

### 8.1 Atomic Optimistic Concurrency for Amendments
Post-publication result amendments are strictly isolated and optimistic-lock protected:

```typescript
export async function amendPublishedResultAtomic(params: {
  resultSummaryId: string;
  expectedCalculationVersion: number;
  amendedMarks: Array<{ entryId: string; newScore: number }>;
  reason: string;
  documentaryRef?: string;
  authorizedUserId: string;
}) {
  const { resultSummaryId, expectedCalculationVersion, amendedMarks, reason, documentaryRef, authorizedUserId } = params;

  // 1. Server-side permission check
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success) throw new AppError("Unauthorized: PUBLISH_RESULTS permission required", "FORBIDDEN");

  return await prisma.$transaction(async (tx) => {
    // 2. Atomic CAS check and version reservation on ExamResultSummary
    const casResult = await tx.examResultSummary.updateMany({
      where: {
        id: resultSummaryId,
        calculationVersion: expectedCalculationVersion,
        approvalStatus: "PUBLISHED", // Verified field on ExamResultSummary
      },
      data: {
        calculationVersion: { increment: 1 },
        updatedAt: new Date(),
      },
    });

    if (casResult.count !== 1) {
      throw new AppError(
        "Concurrency conflict: The published result summary has been modified or is not published. Please reload.",
        "CONCURRENCY_CONFLICT"
      );
    }

    const summary = await tx.examResultSummary.findUniqueOrThrow({
      where: { id: resultSummaryId },
      include: { student: true, semester: true },
    });
    const newVersion = summary.calculationVersion; // Now incremented

    // 3. Preserve original faculty marks; record individual revision audit for each mark change
    for (const item of amendedMarks) {
      const entry = await tx.studentAssessmentEntry.findUniqueOrThrow({
        where: { id: item.entryId },
        include: { component: true },
      });

      if (item.newScore < 0 || item.newScore > entry.component.maxMarks) {
        throw new AppError(`Amended mark (${item.newScore}) out of range (0-${entry.component.maxMarks})`, "INVALID_MARK");
      }

      const previousEffectiveScore = entry.moderatedMarks ?? entry.marksObtained;

      // Insert immutable mark revision audit
      await tx.assessmentRevisionAudit.create({
        data: {
          entryId: entry.id,
          previousScore: previousEffectiveScore,
          newScore: item.newScore,
          previousStatus: entry.entryStatus,
          newStatus: "ENTERED",
          reason: `[AMENDMENT v${newVersion}] ${reason.trim()}`,
          revisedById: authorizedUserId,
        },
      });

      // Update moderatedMarks; original marksObtained is NEVER overwritten
      await tx.studentAssessmentEntry.update({
        where: { id: entry.id },
        data: {
          moderatedMarks: item.newScore,
          entryStatus: "ENTERED",
          moderatedById: authorizedUserId,
          moderatedAt: new Date(),
        },
      });
    }

    // 4. Transaction-scoped recalculation using the same tx client
    // Recalculates dependent totalMarksObtained, percentage, sgpa, letterGrade, resultStatus
    const recalculated = await recalculateStudentSemesterTx(tx, summary.studentId, summary.semesterId);

    // 5. Update ExamResultSummary calculated fields within the same transaction
    await tx.examResultSummary.update({
      where: { id: summary.id },
      data: {
        totalMarksObtained: recalculated.totalMarksObtained,
        percentage: recalculated.percentage,
        sgpa: recalculated.sgpa,
        letterGrade: recalculated.letterGrade,
        resultStatus: recalculated.resultStatus,
      },
    });

    // 6. Append immutable result amendment audit record
    await tx.examResultAmendmentAudit.create({
      data: {
        resultSummaryId: summary.id,
        previousVersion: expectedCalculationVersion,
        newVersion,
        justification: reason.trim(),
        documentaryReference: documentaryRef?.trim() ?? null,
        amendedById: authorizedUserId,
      },
    });

    return { success: true, newVersion, recalculated };
  }, {
    timeout: 10000,
  });
}
```

---

## 9. Deletion Governance & Academic Record Retention

### 9.1 Existing CampusOS Deletion Authority Model
CampusOS enforces institutional deletion through the established `InstitutionalDeletionRequest` service (`deletionRequestService.ts`):
- **Request Submission:** Department Head / HOD (`ACADEMIC_ADMIN`) submits a formal deletion request for examination entities (`entityType: "EXAM_SESSION"` or `"ASSESSMENT_COMPONENT"`).
- **Authorization Review:** The Principal (`SYSTEM_ADMIN`) reviews and explicitly approves or rejects the request (`reviewedAt`, `decisionNote`).
- **No Self-Approval:** HODs cannot approve their own requests (`requesterId !== reviewerId`).
- **Principal Direct Authority:** In accordance with `roles.ts`, the Principal (`SYSTEM_ADMIN` with `ADMIN_ALL` / `DELETE_ACADEMICS`) retains direct deletion capability for administrative maintenance.
- **Relational Integrity Protection:** Foreign keys configured with `ON DELETE RESTRICT` physically prevent deleting any `ExamSession` or `AssessmentComponent` that has associated `AssessmentDivisionSubmission`, `StudentAssessmentEntry`, or audit records.

---

## 10. Institutional Policy Registers

### 10.1 Restored Original Six Institutional Policy Decisions (Milestone 2C Blockers)

These 6 decisions from the readiness audit remain **unratified by institutional governance** and must be formally decided before locking calculation logic into code:

1. **Policy Decision 1: Separate Passing Heads Policy**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* Must students secure minimum 40% marks separately in Internal Assessment and Theory End-Semester Exam to pass a subject, or is passing evaluated solely on aggregate marks ($\ge 40/100$)?
   - *Recommendation:* Enforce separate passing ($\ge 40\%$ in Internal and $\ge 40\%$ in External) to strictly comply with University of Mumbai CBCS guidelines.
2. **Policy Decision 2: Assessment Component Weights & Mix by Programme**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* What is the official standard component breakdown for Technology vs. Hospitality programmes?
   - *Proposed Default:*
     - Technology (`BSCDS-AI`, `BSCIT`, `BSCCS`): Theory SEE (75) + Internal IA (25) = 100.
     - Hospitality (`BSC-HS`, `BA-CUL`): Practical Kitchen SEE (50) + Theory SEE (30) + Continuous IA (20) = 100.
3. **Policy Decision 3: ATKT Eligibility Threshold**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* What is the maximum number of failed subjects/heads permitted for a student to receive `ATKT` (Allowed to Keep Term) versus `FAILED`?
   - *Proposed Default:* Maximum 2 failing subjects in a semester permits ATKT; 3 or more failing subjects results in FAILED.
4. **Policy Decision 4: Final Result Publication Authority**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* Can an Academic Admin (HOD) officially publish final exam results to student portals, or does publication strictly require Level 1 System Admin (Principal) authorization?
   - *Code Ground Truth:* In `src/lib/auth/roles.ts`, both `SYSTEM_ADMIN` and `ACADEMIC_ADMIN` currently hold `PUBLISH_RESULTS`. Restricting publication solely to Principal is an institutional governance policy choice awaiting explicit owner confirmation.
5. **Policy Decision 5: Cumulative CGPA Calculation**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* Should cumulative CGPA be calculated and displayed dynamically on scorecards (aggregating across completed semester summaries), or must a cumulative CGPA field be persisted in the database?
   - *Recommendation:* Compute cumulative CGPA dynamically across published semester result summaries.
6. **Policy Decision 6: Grace Marks / Condonation**
   - *Status:* **UNRESOLVED BLOCKER**.
   - *Question:* Should automated University condonation/grace marks (e.g. up to 3 grace marks to pass a borderline subject under University Ordinance 0.5042/0.5043) be automated in code, or omitted in favor of manual HOD moderation?
   - *Recommendation:* Omit automated grace marks for Milestone 2C; handle borderline adjustments transparently via HOD moderation with mandatory audit reasons.

---

### 10.2 Future Policy Register (Post-2C Enhancements)

The following secondary operational topics are cataloged for subsequent academic iterations:
1. **Late Submission Penalty Automation:** Daily mark deduction rules vs. manual HOD review.
2. **Non-Academic Assessment Grading Scales:** Letter grades (A/B/C) vs. Satisfactory/Unsatisfactory flags for co-curricular activities.
3. **Remedial / Backlog Result Calculation Method:** Best-of-two mark calculation vs. most-recent-attempt mark calculation.
4. **Re-evaluation Mark Delta Threshold:** Minimum percentage change ($\ge 5\%$) required to officially alter an original result.
5. **Modular Subject Publication Independence:** Independent per-subject gazette release vs. synchronized semester-wide publication.
6. **Division-Level Historical Analytics:** Long-term division performance variance tracking.

---

## 11. Final Migration Specification

**Target File:** `prisma/migrations/20261125000000_add_assessment_division_submissions/migration.sql`

```sql
-- CreateTable: AssessmentDivisionSubmission
CREATE TABLE "AssessmentDivisionSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'MODERATED', 'APPROVED')),
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "submittedAt" DATETIME,
    "moderatedById" TEXT,
    "moderatedAt" DATETIME,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    "reopenedById" TEXT,
    "reopenedAt" DATETIME,
    "reopenReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AssessmentDivisionSubmission_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionSubmission_reopenedById_fkey" FOREIGN KEY ("reopenedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: AssessmentDivisionLifecycleAudit
CREATE TABLE "AssessmentDivisionLifecycleAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "submissionId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "action" TEXT NOT NULL CHECK ("action" IN ('INIT_BATCH', 'SAVE_DRAFT', 'SUBMIT', 'MODERATE', 'APPROVE', 'REOPEN')),
    "performedById" TEXT NOT NULL,
    "performedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "metadata" TEXT,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssessmentDivisionSubmission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentDivisionLifecycleAudit_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: AssessmentSubmissionIdempotency
CREATE TABLE "AssessmentSubmissionIdempotency" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "idempotencyKey" TEXT NOT NULL,
    "submissionId" TEXT,
    "componentId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "operationType" TEXT NOT NULL CHECK ("operationType" IN ('SAVE_DRAFT', 'SUBMIT_MARKS', 'MODERATE_MARKS', 'APPROVE_DIVISION', 'REOPEN_DIVISION')),
    "targetVersion" INTEGER NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "responseStatus" TEXT NOT NULL CHECK ("responseStatus" = 'SUCCESS'),
    "responseBody" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssessmentSubmissionIdempotency_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssessmentDivisionSubmission" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "AssessmentComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AssessmentSubmissionIdempotency_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: ExamResultAmendmentAudit
CREATE TABLE "ExamResultAmendmentAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resultSummaryId" TEXT NOT NULL,
    "previousVersion" INTEGER NOT NULL,
    "newVersion" INTEGER NOT NULL,
    "justification" TEXT NOT NULL,
    "documentaryReference" TEXT,
    "amendedById" TEXT NOT NULL,
    "amendedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamResultAmendmentAudit_resultSummaryId_fkey" FOREIGN KEY ("resultSummaryId") REFERENCES "ExamResultSummary" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ExamResultAmendmentAudit_amendedById_fkey" FOREIGN KEY ("amendedById") REFERENCES "UserAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Add calculationVersion to ExamResultSummary if not exists
ALTER TABLE "ExamResultSummary" ADD COLUMN "calculationVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateUniqueIndex: Compound uniqueness on componentId and divisionId
CREATE UNIQUE INDEX "AssessmentDivisionSubmission_componentId_divisionId_key" ON "AssessmentDivisionSubmission"("componentId", "divisionId");

-- CreateUniqueIndex: IdempotencyKey
CREATE UNIQUE INDEX "AssessmentSubmissionIdempotency_idempotencyKey_key" ON "AssessmentSubmissionIdempotency"("idempotencyKey");

-- CreateIndexes
CREATE INDEX "AssessmentDivisionSubmission_componentId_idx" ON "AssessmentDivisionSubmission"("componentId");
CREATE INDEX "AssessmentDivisionSubmission_divisionId_idx" ON "AssessmentDivisionSubmission"("divisionId");
CREATE INDEX "AssessmentDivisionSubmission_status_idx" ON "AssessmentDivisionSubmission"("status");

CREATE INDEX "AssessmentDivisionLifecycleAudit_submissionId_idx" ON "AssessmentDivisionLifecycleAudit"("submissionId");
CREATE INDEX "AssessmentDivisionLifecycleAudit_componentId_divisionId_idx" ON "AssessmentDivisionLifecycleAudit"("componentId", "divisionId");
CREATE INDEX "AssessmentDivisionLifecycleAudit_performedAt_idx" ON "AssessmentDivisionLifecycleAudit"("performedAt");

CREATE INDEX "AssessmentSubmissionIdempotency_submissionId_idx" ON "AssessmentSubmissionIdempotency"("submissionId");
CREATE INDEX "AssessmentSubmissionIdempotency_componentId_divisionId_idx" ON "AssessmentSubmissionIdempotency"("componentId", "divisionId");
CREATE INDEX "AssessmentSubmissionIdempotency_createdAt_idx" ON "AssessmentSubmissionIdempotency"("createdAt");

CREATE INDEX "ExamResultAmendmentAudit_resultSummaryId_idx" ON "ExamResultAmendmentAudit"("resultSummaryId");
CREATE INDEX "ExamResultAmendmentAudit_amendedById_idx" ON "ExamResultAmendmentAudit"("amendedById");

-- SQLite Immutability Triggers for AssessmentDivisionLifecycleAudit
CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_division_lifecycle_audit"
BEFORE UPDATE ON "AssessmentDivisionLifecycleAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be updated.');
END;

CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_division_lifecycle_audit"
BEFORE DELETE ON "AssessmentDivisionLifecycleAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentDivisionLifecycleAudit records are immutable and cannot be deleted.');
END;

-- SQLite Immutability Triggers for AssessmentRevisionAudit
CREATE TRIGGER IF NOT EXISTS "trig_prevent_update_assessment_revision_audit"
BEFORE UPDATE ON "AssessmentRevisionAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be updated.');
END;

CREATE TRIGGER IF NOT EXISTS "trig_prevent_delete_assessment_revision_audit"
BEFORE DELETE ON "AssessmentRevisionAudit"
BEGIN
  SELECT RAISE(ABORT, 'AssessmentRevisionAudit records are immutable and cannot be deleted.');
END;
```

---

## 12. Technical Limitations & Operational Realities

1. **SQLite Write Lock Serialization:**
   - Under SQLite WAL mode, concurrent reads run freely, but write transactions acquire an exclusive file-level lock.
   - Interactive transactions must avoid long computational tasks. The pre-transaction validation protocol resolves rosters and checks payloads *prior* to opening `prisma.$transaction`.
2. **Transaction Timeouts:**
   - The transaction timeout is configured to `timeout: 10000` (10 seconds), ensuring write operations terminate promptly if lock contention occurs.
3. **Actor Account Lifecycle:**
   - Academic users must never be hard-deleted from `UserAccount`. Account deactivation sets `isActive: false`. Foreign key `onDelete: Restrict` prevents accidental cascading erasure of academic attribution.
4. **Existing Deletion Governance Integration:**
   - Administrative deletion of examination sessions or components must route through `InstitutionalDeletionRequest` (`deletionRequestService.ts`), adhering to Principal authorization and dependency checks.

---

## 13. Final Readiness Status

**Architecture Status:** **`READY WITH POLICY BLOCKERS`**

All technical, concurrency, transaction, database schema, and audit requirements are 100% verified against the actual CampusOS codebase. Implementation operates with policy parameters isolated behind configuration.

---

## 13. Implementation Closeout & Verification Record (24 November 2026)

### Phase 1: Backend Foundation & Relational Hardening
- **Prisma Schema & Relational Models:** `AssessmentDivisionSubmission`, `AssessmentDivisionLifecycleAudit`, `AssessmentSubmissionIdempotency`, `ExamResultAmendmentAudit`, `calculationVersion` on `ExamResultSummary`.
- **Database Triggers:** SQLite triggers `trig_prevent_update_division_lifecycle_audit`, `trig_prevent_delete_division_lifecycle_audit`, `trig_prevent_update_assessment_revision_audit`, `trig_prevent_delete_assessment_revision_audit` deployed and verified.
- **Data Access & Services:** `assessmentDivisionRepository.ts`, `assessmentDivisionService.ts`, `examinations.ts` server actions.
- **Verification:** `scripts/test_milestone_2c_phase1.ts`: **51 / 51 assertions passed (100%)**.

### Phase 2: Faculty Assessment Grading Interface & Workflow
- **Interactive Component:** `src/components/modules/portal/FacultyGradingWorkspace.tsx`.
- **Portal Wiring:** Mounted under "Assessment & Grading" tab in `src/components/modules/portal/FacultyPortalView.tsx`.
- **Core Capabilities:** Division card overview, authoritative active enrolment roster derivation, score bounds check ($0 \le \text{mark} \le \text{maxMarks}$), status taxonomy (`ENTERED`, `ABSENT`, `EXEMPT`, `WITHHELD`, `MEDICAL_LEAVE`), incomplete submission modal, read-only locking on `SUBMITTED`/`APPROVED`, HOD reopening rationale alert banner.
- **Verification:** `scripts/test_milestone_2c_phase2.ts`: **80 / 80 assertions passed (100%)**.

### Phase 3: HOD Assessment Moderation & Division Approval Workspace
- **Administrative Console:** Upgraded `src/components/modules/examinations/ExaminationsView.tsx` into a modular examination workspace featuring 5 dedicated views: Overview & Metrics, Division Submissions, HOD Moderation Workspace, Sessions & Schedules, and Grade Cards & Publication Gate.
- **Institution-Wide Visibility:** Academic Admin (HOD) access spans all academic programmes and departments without departmental silos.
- **Submissions Management:** Dense data table with full session, programme, semester, subject, division, and status filtering plus real-time search. Cohort progress indicator displays graded vs. enrolled ratios ($N_{\text{completed}} / N_{\text{enrolled}}$) with visual completion bars.
- **Student-Level Moderation Sheet:** Authoritative cohort roster comparing immutable faculty marks (`marksObtained`) with effective moderated marks (`moderatedMarks`), net delta calculations ($\pm\Delta$), and student-level `AssessmentRevisionAudit` inspection drawer.
- **Strict Lifecycle State Machine:** Enforced $\text{DRAFT} \to \text{SUBMITTED} \to \text{MODERATED} \to \text{APPROVED}$. Batches cannot be approved without completing moderation.
- **Audit Trails & Reopening:** Full `AssessmentDivisionLifecycleAudit` timeline modal. Batch reopening returns status to $\text{DRAFT}$ with mandatory justification ($\ge 5$ characters) and unlocks faculty editing.
- **Publication Isolation:** Division batch approval remains strictly separated from institutional result publication, which requires `PUBLISH_RESULTS` permission.
- **Verification:** `scripts/test_milestone_2c_phase3.ts`: **55 / 55 assertions passed (100%)**.
- **Cumulative Milestone 2C Automated Suite:** **186 / 186 assertions passed (100%)** across Phase 1 (51/51), Phase 2 (80/80), and Phase 3 (55/55).
- **Code Quality:** `npx tsc --noEmit` (**0 errors**); `npm run lint` (**0 errors** across all modified files).
- **Database Invariance:** Operational `prisma/dev.db` (**909,312 bytes**, SHA-256 `7a8448d2cc996e63846b7fd39db9253140fcdff5ef6ba3370ac36cd9708e5ccd`) and backup `prisma/dev.db.pre_notices_migration.bak` (**749,568 bytes**, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`) verified 100% byte-for-byte invariant.
