# RPIHM CampusOS — Milestone F.2: Student & Faculty Experience Blueprint

**Date:** 2026-12-20  
**Status:** Blueprint / Implementation Plan (No code or database changes executed)  
**Prerequisite:** Milestone F.1.3 accepted (`docs/MILESTONE_F1_3_ACADEMIC_YEAR_UI_PROPAGATION_REPORT.md`)  
**Branch / HEAD:** `main` @ `a86912c6282979f1c57750b3b085c2b94220ac05`

---

## 1. Objective & Scope Guardrails

Milestone F.2 delivers cohesive, institution-ready **Student** and **Faculty** directory and dossier experiences built on top of the F.1 dual academic-year foundation.

**Explicitly out of scope for F.2:**
- Importing real student or faculty records (blocked until verified institutional source records, consent/data-handling rules, and F.2.0 schema fix are complete).
- Inferring or backfilling `academicYearId` for legacy `NULL` rows.
- Fabricating profile photographs, biographies, designations, qualifications, or institutional policies.
- Changing approved RBAC/deletion boundaries (Principal retains sole record-deletion authority; HOD retains institution-wide view/manage/propose access).

---

## 2. Current Codebase Baseline (Verified)

| Area | Existing Assets | Verified Gap |
| :--- | :--- | :--- |
| **`TeachingAssignment` schema** (`prisma/schema.prisma#L257-L276`) | Nullable `academicYearId`, nullable `divisionId`, `@@unique([staffId, subjectId, divisionId])` | Blocks assigning the same faculty member to the same subject & division across multiple academic years |
| **Student Directory & Dossier** | `src/app/modules/students/[id]/page.tsx`, `StudentsView.tsx`, `StudentDossierView.tsx`, `StudentDocumentsTab.tsx`, `CohortProgressionModal.tsx` | No verified photograph storage/field on `Student`; academic-year history timeline, attendance, exam, and finance tabs need unified polish & full settled browser verification |
| **Faculty Directory & Profile** | `FacultyView.tsx`, `FacultyDetailModal.tsx`, `FacultyFormModal.tsx`, `StaffProvisionModal.tsx`, `DeleteFacultyModal.tsx` | **No dedicated profile route** (`src/app/modules/faculty/[id]/page.tsx` missing); no verified photograph field on `Staff`; no multi-year teaching-assignment or workload history timeline |
| **Remaining F.1.3 browser evidence** | Settled captures exist for historical Dashboard, Faculty Portal, and historical Finance report | Current Dashboard TopBar, Student Portal secondary widgets, and authenticated Attendance report still need settled visual captures |

---

## 3. Milestone Sequence & Deliverables

### F.2.0 — `TeachingAssignment` Multi-Year Uniqueness Correction *(Prerequisite for real multi-year onboarding)*

**Problem:** `@@unique([staffId, subjectId, divisionId])` prevents two rows for the same `(staffId, subjectId, divisionId)` in different academic years (e.g., `2025-26` and `2026-27`).

**Why naive replacement is unsafe:** Both `academicYearId` and `divisionId` are nullable. In standard SQLite and PostgreSQL unique indexes, `NULL != NULL`, so a plain `UNIQUE (staffId, subjectId, divisionId, academicYearId)` allows duplicate rows when either `divisionId` or `academicYearId` is `NULL`.

**Recommended Design (Dual SQLite + PostgreSQL Compatible):**
1. **Preflight read-only inspection** of `TeachingAssignment` across `prisma/isolated_dev.db`, `prisma/isolated_test.db`, and a disposable copy of `prisma/dev.db` to confirm zero existing collisions under the target keys and count legacy `academicYearId IS NULL` rows (leaving them `NULL`).
2. **Prisma schema update:**
   - Replace `@@unique([staffId, subjectId, divisionId])` with `@@unique([staffId, subjectId, divisionId, academicYearId])`.
   - Keep `academicYearId` nullable (do **not** map legacy `NULL` rows).
3. **Database-level partial unique indexes** (in formal migration SQL + documented PostgreSQL equivalent) to close the `NULL != NULL` gap without altering legacy rows:
   - `divisionId IS NULL AND academicYearId IS NOT NULL` → unique on `(staffId, subjectId, academicYearId)`
   - `divisionId IS NOT NULL AND academicYearId IS NULL` → unique on `(staffId, subjectId, divisionId)` *(preserves legacy uniqueness for unmapped rows)*
   - `divisionId IS NULL AND academicYearId IS NULL` → unique on `(staffId, subjectId)` *(preserves legacy cohort-wide uniqueness)*
4. **Repository & action validation:**
   - Update `upsert`/`findUnique` callers referencing `staffId_subjectId_divisionId` to use the new composite key or explicit `findFirst` check with `academicYearId`.
   - Ensure creating a new assignment stamps the official current `academicYearId` via `assertWritableAcademicYear`.
5. **Verification:** Disposable migrated DB + disposable `dev.db` copy testing:
   - Same `(staff, subject, division)` succeeds in `2025-26` and `2026-27`.
   - Duplicate `(staff, subject, division, 2026-27)` is rejected.
   - Duplicate cohort-wide `(staff, subject, NULL, 2026-27)` is rejected.
   - Existing legacy `NULL` `academicYearId` rows remain `NULL` and still cannot be duplicated.
   - All F.1 / F.1.1 / F.1.2 / F.1.3 tests remain green.

---

### F.2.1 — Verified Profile Photographs & Storage Contract *(No fabricated photos)*

- Add nullable `photoDocumentId` (or `profilePhotoUrl` + `photoVerifiedAt` / `photoVerifiedById`) metadata to `Student` and `Staff`, backed by existing document-storage abstraction (`src/lib/storage/`) and strict MIME/size/path validation.
- Default cleanly to institutional monogram/initials when no verified photograph exists — never use stock or AI-generated portraits for real or demo identities.
- Reuse authorized download route pattern (authenticated session + role/self-scope check; no public unauthenticated URLs for sensitive student portraits).
- Provide Principal/HOD upload/verify workflow and Student self-view (self-upload optional if institutional policy permits).

---

### F.2.2 — Student Directory & 360° Institutional Dossier Upgrade

Enhance the existing [StudentsView.tsx](file:///G:/rpihm-campusos/src/components/modules/students/StudentsView.tsx) and [StudentDossierView.tsx](file:///G:/rpihm-campusos/src/components/modules/students/StudentDossierView.tsx) (do **not** rebuild from scratch):
- **Directory:** Refined search/filter (programme, semester, division, status, enrolment year context), pagination clarity, clean status badges, direct dossier links, and CSV export respecting active filters and role scope.
- **Dossier Identity Header:** Formal institutional layout with verified photograph (or clean monogram fallback), full name, PRN, roll number, programme, current semester/division, status, and mentor faculty (if recorded).
- **Year-Aware Tabs (bound to `AcademicYearContext` where year-dependent):**
  1. **Overview & Identity:** Persistent personal/guardian/contact details (zero invented fields).
  2. **Enrolment & Progression Timeline:** Chronological history across all academic years (clearly distinguishing current vs historical).
  3. **Attendance Summary:** Year-scoped raw counts + session ledger with honest empty state when unrecorded.
  4. **Examination Records:** Year-scoped records (respecting existing publication gate; draft/internal states clearly labelled for Principal/HOD only).
  5. **Fee Ledger & Receipts:** Year-scoped invoices, receipts, and direct links to the accepted D.3.2 A4 printable receipt.
  6. **Compliance Documents:** Existing `StudentDocumentsTab` with verification status and revision history.
- **Audit & Authorization:** Preserve Principal/HOD institution-wide view/manage, Principal-only deletion, and no cross-student access from Student Portal.

---

### F.2.3 — Faculty Directory & Dedicated Profile Dossier (`/modules/faculty/[id]`)

Create the missing dedicated profile page matching the institutional standard of the Student Dossier:
- **New route:** `src/app/modules/faculty/[id]/page.tsx` + `src/components/modules/faculty/FacultyDossierView.tsx`.
- **Directory upgrade** (`FacultyView.tsx`): Direct navigation to `/modules/faculty/[id]`, department/category/status filters, assignment-count summary for the selected academic year, and clean empty/loading states.
- **Profile Identity Header:** Verified photograph (or monogram fallback), full name, employee ID, designation, department, category (`TEACHING` / `TECHNICAL` / `ADMINISTRATIVE`), status, office location, and date of joining (omitting unrecorded fields).
- **Profile Tabs:**
  1. **Overview & Credentials:** Qualification, specialization, employment type, contact info, linked account status.
  2. **Teaching Assignment History:** Multi-year list grouped by academic year (enabled by **F.2.0**), clearly separating legacy `NULL`-year assignments as `"Unmapped Legacy"` rather than guessing a year.
  3. **Workload Timeline:** Year-over-year prescribed vs scheduled timetable hours powered by `WorkloadService.calculateDepartmentWorkload`.
  4. **Timetable & Attendance Sessions:** Weekly schedule and recorded session summary for the selected academic year.
  5. **Governance & Notices** *(Principal/HOD only where authorized)*: Council memberships and authored notices.
- **Authorization:** Principal/HOD institution-wide access; Faculty restricted to self-view in `/portal/faculty`; Students denied (`403`).

---

### F.2.4 — Settled Runtime Verification & F.2 Closeout

- Disposable DB integration test suite for F.2.0–F.2.3 covering multi-year `TeachingAssignment` uniqueness, photo RBAC/validation, dossier DTO scoping, and zero cross-role leakage.
- Close the three remaining F.1.3 browser verification captures alongside F.2 screens using Chrome CDP with explicit settled-state waits:
  1. Current-year Dashboard (`/` with settled TopBar `2026-27 (Current)`)
  2. Student Portal (`/portal/student` with settled timetable + fee ledger widgets)
  3. Authenticated Attendance Report (`/modules/reports` with Principal session)
  4. Upgraded Student Dossier (`/modules/students/[id]`)
  5. New Faculty Dossier (`/modules/faculty/[id]`) with multi-year assignment history
- Full `npx tsc --noEmit`, `npm run lint`, isolated `npx next build`, `npm run db:test-guard`, and protected DB fingerprint checks (`prisma/dev.db` & immutable backup unchanged).

---

## 4. Recommended Next Approval

Approve **F.2.0 (`TeachingAssignment` Multi-Year Uniqueness Correction)** first as a small, isolated, migration-tested schema milestone (isolated DBs + disposable `dev.db` copy only; operational `prisma/dev.db` untouched).
