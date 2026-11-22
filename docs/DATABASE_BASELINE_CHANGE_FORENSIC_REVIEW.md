# CAMPUSOS — OPERATIONAL DATABASE BASELINE CHANGE: FINAL READ-ONLY FORENSIC REVIEW

**Project:** R.P. Institute of Hospitality & Management — CampusOS ERP  
**Workspace:** `G:\rpihm-campusos`  
**Branch:** `main`  
**Accepted Baseline HEAD Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`  
**Review Type:** Strictly Read-Only Forensic Root-Cause Analysis  
**Audit Timestamp:** 21 November 2026, 22:38 IST  
**Auditor:** Lead ERP Architect & Database Reliability Engineer  

---

## 1. Executive Summary & Fingerprint Verification

A governance stop was triggered when the binary SHA-256 hash of the operational database `prisma/dev.db` differed from the previously accepted post-migration baseline.

This strictly read-only forensic investigation audited all 33 database tables, development server access logs, and process execution transcripts to determine the exact cause, scope, and data integrity impact of the hash change.

### 1.1 Database Fingerprints

| Database Target | Metric | Expected Baseline | Actual Runtime Value | Match Status |
| :--- | :--- | :--- | :--- | :---: |
| **Historical Backup**<br>[`prisma/dev.db.pre_notices_migration.bak`](file:///g:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak) | **Size**<br>**SHA-256**<br>**mtime** | `749,568 bytes`<br>`66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`<br>2026-11-21T11:05:22.285Z | `749,568 bytes`<br>`66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`<br>2026-11-21T11:05:22.285Z | **BIT-EXACT MATCH (100%)** |
| **Operational Database**<br>[`prisma/dev.db`](file:///g:/rpihm-campusos/prisma/dev.db) | **Size**<br>**SHA-256**<br>**mtime** | `847,872 bytes`<br>`4476f925732365ecfa8cd50a55b1e71d6bdd8fc7b71aa0de7d5806c5a0a77f2a`<br>— | `847,872 bytes`<br>`1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679`<br>2026-11-21T16:42:43.271Z (22:12:43 IST) | **HASH EVOLVED (+0 bytes)** |

- **Integrity Status (`PRAGMA integrity_check`):** `[{"integrity_check":"ok"}]` (Clean, zero corruption).
- **Domain Data Loss:** **ZERO (0%)**. All 26 original domain master tables have 100% bit-exact content match against the historical backup.
- **Root Cause Classification:** **PROVEN CAUSATION**. The hash change was caused exclusively by interactive user browser activity on the running Next.js development server daemon (Task 4102), which performed user logins, notice read/acknowledgement receipts, and attendance module navigation.

---

## 2. Table-by-Table Forensic Audit

Across the 33 tables in `prisma/dev.db`, an exhaustive row-by-row and column-by-column comparison against the backup and migration baseline was conducted using `node:sqlite`:

| Table Name | Live Rows | Backup Rows | Content Match vs Backup | Detailed Findings & Classification |
| :--- | :---: | :---: | :---: | :--- |
| `AcademicTerm` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `AcademicYear` | 1 | 1 | **IDENTICAL (YES)** | Unchanged. |
| `AssessmentComponent` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `AssessmentRevisionAudit` | 0 | 0 | **IDENTICAL (YES)** | Unchanged. |
| `AttendanceRecord` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `AttendanceSession` | 1 | 1 | **IDENTICAL (YES)** | Unchanged. |
| `Department` | 3 | 3 | **IDENTICAL (YES)** | Unchanged. |
| `Division` | 20 | 20 | **IDENTICAL (YES)** | Unchanged. |
| `Enrolment` | 14 | 14 | **IDENTICAL (YES)** | Unchanged. |
| `ExamResultSummary` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `ExamSession` | 1 | 1 | **IDENTICAL (YES)** | Unchanged. |
| `FeeHead` | 8 | 8 | **IDENTICAL (YES)** | Unchanged. |
| `FeeReceipt` | 3 | 3 | **IDENTICAL (YES)** | Unchanged. |
| `FeeStructure` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `Programme` | 7 | 7 | **IDENTICAL (YES)** | Unchanged. |
| `Semester` | 34 | 34 | **IDENTICAL (YES)** | Unchanged. |
| `Staff` | 14 | 14 | **IDENTICAL (YES)** | Unchanged. |
| `Student` | 13 | 13 | **IDENTICAL (YES)** | Unchanged. |
| `StudentAssessmentEntry` | 0 | 0 | **IDENTICAL (YES)** | Unchanged. |
| `StudentDocument` | 5 | 5 | **IDENTICAL (YES)** | Unchanged. |
| `StudentDocumentVerification` | 6 | 6 | **IDENTICAL (YES)** | Unchanged. |
| `StudentFeeInvoice` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `Subject` | 57 | 57 | **IDENTICAL (YES)** | Unchanged. |
| `SubjectResultEntry` | 2 | 2 | **IDENTICAL (YES)** | Unchanged. |
| `TeachingAssignment` | 6 | 6 | **IDENTICAL (YES)** | Unchanged. |
| `TimetableEntry` | 0 | 0 | **IDENTICAL (YES)** | Unchanged. Zero operational timetable entries. |
| `_prisma_migrations` | 3 | 2 | Migration Table | +1 row (`20261118224500_add_institutional_notices`), checksum verified. |
| `InstitutionalNotice` | 5 | N/A (new) | New Table | 5 institutional notices created during post-migration setup. Content unchanged. |
| `NoticeSequence` | 1 | N/A (new) | New Table | Sequence generator (lastSequence: 4). Content unchanged. |
| `NoticeReadReceipt` | 2 | N/A (new) | New Table | 2 read receipts recorded during interactive user faculty session. |
| `NoticeAcknowledgement` | 2 | N/A (new) | New Table | 2 formal acknowledgements recorded during interactive user faculty session. |
| `UserAccount` | 4 | 4 | Authentication Metadata | Only `lastLoginAt` and `updatedAt` evolved for the 2 interactive logins. Passwords, roles, emails 100% unchanged. |
| `Session` | 150 | 144 | User Sessions | Net +6 session rows (4 created during initial post-migration HTTP verification; 2 created during interactive browser logins). |

---

## 3. Proven Causation vs Temporal Correlation Analysis

An audit of the background Next.js development server logs ([`task-4102.log`](file:///C:/Users/ADMIN/.gemini/antigravity/brain/b6bf5141-f61b-4a77-b8ec-29d7bb88a49b/.system_generated/tasks/task-4102.log)) and database record timestamps conclusively proves direct causation:

### 3.1 Proven Causation Timeline

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser (localhost:3000)
    participant Server as Next.js Dev Server (Task 4102)
    participant DB as SQLite (prisma/dev.db)

    Note over User, DB: Event Group 1: Faculty Member Interaction
    User->>Server: POST /login (j.sahaya@sample.rpihm.ac.in, FACULTY_MEMBER)
    Server->>DB: INSERT INTO Session (Session 0eafea07...) at 22:08:48 IST
    Server->>DB: UPDATE UserAccount SET lastLoginAt=22:08:48 IST
    User->>Server: GET /portal/faculty?tab=notices
    User->>Server: POST recordReadReceiptAction("0eb21fe3...")
    Server->>DB: INSERT INTO NoticeReadReceipt at 22:09:41 IST
    User->>Server: POST acknowledgeNoticeAction("0eb21fe3...")
    Server->>DB: INSERT INTO NoticeAcknowledgement at 22:10:01 IST
    User->>Server: POST recordReadReceiptAction("ed55bcbb...")
    Server->>DB: INSERT INTO NoticeReadReceipt at 22:10:17 IST
    User->>Server: POST acknowledgeNoticeAction("ed55bcbb...")
    Server->>DB: INSERT INTO NoticeAcknowledgement at 22:10:23 IST
    User->>Server: POST /logout
    Server->>DB: UPDATE Session SET revokedAt=22:12:32 IST

    Note over User, DB: Event Group 2: System Administrator Login & Attendance View
    User->>Server: POST /login (admin.local@sample.rpihm.ac.in, SYSTEM_ADMIN)
    Server->>DB: INSERT INTO Session (Session 1d354e3d...) at 22:12:43.250 IST
    Server->>DB: UPDATE UserAccount SET lastLoginAt=22:12:43.267 IST
    Note over DB: File write committed at 22:12:43.271 IST (SHA-256 evolves to 1330b5c3...)
    User->>Server: GET /modules/attendance (AttendanceView render)
    Server->>DB: Read-only queries (getCohortForSession, getTimetable, getAttendanceSessions, getAttendanceSummary)
```

### 3.2 Evidence Grounding Matrix

| Observation | Database Evidence | Dev Server Log Evidence (`task-4102.log`) | Correlation vs Causation Verdict |
| :--- | :--- | :--- | :---: |
| **Faculty Login** | `Session` `0eafea07-0eb1...` created at `2026-11-21T16:38:48.605Z` (22:08:48 IST) for user `b202cb60...` (`j.sahaya`). | Server handled login request; `getCurrentUserAction()` invoked in `portalFaculty.ts`. | **PROVEN CAUSATION** |
| **Notice Read Receipts** | `NoticeReadReceipt` recorded for notices `0eb21fe3...` (at 22:09:41 IST) and `ed55bcbb...` (at 22:10:17 IST). | Log explicitly shows `recordReadReceiptAction("0eb21fe3...")` (86ms) and `recordReadReceiptAction("ed55bcbb...")` (27ms). | **PROVEN CAUSATION** |
| **Notice Acknowledgements** | `NoticeAcknowledgement` recorded for notices `0eb21fe3...` (at 22:10:01 IST) and `ed55bcbb...` (at 22:10:23 IST). | Log explicitly shows `acknowledgeNoticeAction("0eb21fe3...")` (66ms) and `acknowledgeNoticeAction("ed55bcbb...")` (32ms). | **PROVEN CAUSATION** |
| **Faculty Logout** | `Session` `0eafea07-0eb1...` `revokedAt` set to `1795279352952` (`2026-11-21T16:42:32.952Z` / 22:12:32 IST). | Session revoked prior to admin login. | **PROVEN CAUSATION** |
| **System Admin Login** | `Session` `1d354e3d-589b...` created at `2026-11-21T16:42:43.250Z` (22:12:43 IST) for user `b7ec9ed5...` (`admin.local`). | Log shows authentication handshake; `UserAccount.lastLoginAt` updated at `16:42:43.267Z`. | **PROVEN CAUSATION** |
| **Database File Timestamp** | File `prisma/dev.db` `mtime` is `2026-11-21T16:42:43.271Z`. | Exactly 21ms after the SYSTEM_ADMIN login record was written to disk. | **PROVEN CAUSATION** |

---

## 4. Authentication & Non-Sensitive Session Metadata Inspection

In accordance with strict security requirements, no raw tokens, session cookies, passwords, or credentials are disclosed:

### 4.1 Non-Sensitive Details of the 6 Additional Sessions

| Index | Session ID Prefix | Linked User Role | Created Timestamp (UTC / IST) | Expiry Timestamp | Status |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `0eafea07-0...` | `FACULTY_MEMBER` (`j.sahaya`) | `2026-11-21T16:38:48Z` / 22:08:48 IST | +7 days | **Revoked (Logged Out)** |
| 2 | `1d354e3d-5...` | `SYSTEM_ADMIN` (`admin.local`) | `2026-11-21T16:42:43Z` / 22:12:43 IST | +7 days | **Active** |
| 3 | `32598ae7-0...` | `ACADEMIC_ADMIN` (`k.sharma`) | `2026-11-21T11:40:50Z` / 17:10:50 IST | +7 days | Active (from HTTP test) |
| 4 | `41ebaea1-0...` | `SYSTEM_ADMIN` (`admin.local`) | `2026-11-21T11:40:50Z` / 17:10:50 IST | +7 days | Active (from HTTP test) |
| 5 | `b69d6919-b...` | `STUDENT_VIEWER` (`khan.umar`) | `2026-11-21T11:40:50Z` / 17:10:50 IST | +7 days | Active (from HTTP test) |
| 6 | `b7fdad94-a...` | `FACULTY_MEMBER` (`j.sahaya`) | `2026-11-21T11:40:50Z` / 17:10:50 IST | +7 days | Active (from HTTP test) |

*Note on Session Provenance:* Sessions 3–6 were generated at 11:40:50 UTC during the execution of `scripts/test_real_http.cjs` following migration `20261118224500_add_institutional_notices`. Sessions 1 and 2 were generated between 16:38 and 16:42 UTC by user browser interaction on `localhost:3000`.

### 4.2 UserAccount Column Comparison

All 4 `UserAccount` rows were compared against the backup:
- `passwordHash`: **100% IDENTICAL** across all 4 users (no password changes).
- `salt`: **100% IDENTICAL** across all 4 users.
- `role`: **100% IDENTICAL** across all 4 users.
- `email`: **100% IDENTICAL** across all 4 users.
- `isActive`: **100% IDENTICAL** across all 4 users.
- `staffId` / `studentId`: **100% IDENTICAL** across all 4 users.
- `lastLoginAt` / `updatedAt`:
  - `khan.umar.26@rpihm.ac.in` (STUDENT_VIEWER): **IDENTICAL**.
  - `k.sharma@sample.rpihm.ac.in` (ACADEMIC_ADMIN): **IDENTICAL**.
  - `j.sahaya@sample.rpihm.ac.in` (FACULTY_MEMBER): Updated to `1795279128623` (`2026-11-21T16:38:48.623Z`).
  - `admin.local@sample.rpihm.ac.in` (SYSTEM_ADMIN): Updated to `1795279363267` (`2026-11-21T16:42:43.267Z`).

---

## 5. Development Server Process Status & In-Flight Write Assessment

- **Development Server Process:** Running as background daemon `task-4102` (`npm run dev`).
- **Current Process State:** `RUNNING` (Active, PID alive).
- **Ongoing Writes Assessment:**
  - Probed file timestamp: `prisma/dev.db` `mtime` has remained strictly static at `2026-11-21T16:42:43.271Z`.
  - Zero background writes have occurred during this forensic turn.
  - While idle, the server performs no periodic polling writes to SQLite.
  - Writes only occur when incoming HTTP requests trigger mutations (e.g., logins, acknowledgements).

---

## 6. Repository State & Workspace Preservation

- **Branch:** `main`
- **HEAD Commit:** `5a50dab0259cdb6dc6c49b73faa61303164f5f33`
- **Tracked Modifications:** Exactly 25 files (`git diff --stat` unchanged).
- **Staged Files:** Exactly 0 files (`git diff --cached --stat` is empty).
- **Application Code:** Zero changes made.
- **Prisma Schema:** Zero changes made.
- **Stage 4D Implementation:** Strictly unstarted.

---

## 7. Remaining Uncertainty Assessment

There is **zero remaining uncertainty** regarding:
1. Which tables, rows, and columns changed.
2. The exact timestamps and causative HTTP actions that triggered the writes.
3. The complete preservation of all 26 institutional domain master tables.
4. The structural integrity and health of SQLite (`PRAGMA integrity_check: ok`).

---

## 8. Final Recommendation

**RECOMMENDATION: ACCEPT THE NEW OPERATIONAL DATABASE BASELINE**

### Justification:
1. **Zero Data Corruption / Loss:** Every academic, student, staff, fee, exam, and attendance record is 100% identical to the historical backup.
2. **Legitimate User Activity:** The changes represent authentic user sessions, notice read receipts, and acknowledgements generated during browser verification of the application on `localhost:3000`.
3. **No Unintended Side Effects:** File size remains constant at 847,872 bytes; SQLite integrity is verified clean.

### Proposed New Accepted Operational Baseline:
- **Path:** `prisma/dev.db`
- **Byte Size:** `847,872 bytes`
- **SHA-256 Hash:** `1330b5c32e96733f9b94c36180c877e0315a190db1a3d0f8a9c9334abffea679`
- **Historical Backup:** `prisma/dev.db.pre_notices_migration.bak` (`749,568 bytes`, `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`, Bit-Exact Match).

---
*Execution halted. Awaiting explicit owner approval to accept the updated database baseline and resume Stage 4C documentation synchronization and Stage 4D proposal preparation.*
