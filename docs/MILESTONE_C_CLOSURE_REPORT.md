# RPIHM CampusOS — Milestone C Closure Report
## Governance Regression Repair, Database Readiness & Operational Safety

**Date:** 18 December 2026  
**Workspace:** `G:\rpihm-campusos` (Upgrade worktree `G:\rpihm-campusos-upgrade-worktree` untouched)  
**Branch & HEAD:** `main` @ `a86912c6282979f1c57750b3b085c2b94220ac05`

---

## 1. Starting Repository & Database Fingerprints

- **Working Tree:** `130` modified/untracked entries preserved at closure start.
- **Operational Database (`prisma/dev.db`):** `909,312` bytes, SHA-256 `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de`
- **Immutable Backup (`prisma/dev.db.pre_notices_migration.bak`):** `749,568` bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26`
- **Isolated Dev DB (`prisma/isolated_dev.db`):** `1,306,624` bytes, SHA-256 `fe4bbf2aa1a3547aed176bcff26bdafa04c739b887ec89826cf070957475b5a0`
- **Isolated Test DB (`prisma/isolated_test.db`):** `3,448,832` bytes, SHA-256 `c6779ff15a307bccbe710efab019c67ad4296b2edc76f57aaf3ff8291d7149c0`
- **Formal Migrations (`prisma/migrations/`):** 8 migration directories (`20261031000000_init` through `20261218010000_add_academic_lifecycle_and_master_audit`).

---

## 2. Exact Files Changed in Closure

- `scripts/test_milestone_2e4_governance_corrections.ts` — Repaired Scenario 8e to assert exact trigger identities and target tables across all 12 expected triggers plus legitimate `INSERT` verification.
- `scripts/test_milestone_c_migration_validation.ts` (New) — Disposable-copy validation for Scenarios A (fresh DB), B (copy of `prisma/dev.db`), and C (repeatability/`migrate status`).
- `docs/MILESTONE_C_CLOSURE_REPORT.md` (New) — This closure report.

---

## 3. Governance Regression Root Cause & Repair

- **Root Cause:** Scenario 8e in `scripts/test_milestone_2e4_governance_corrections.ts` asserted `rows.length === 10` on `sqlite_master WHERE type = 'trigger'`. Milestone C legitimately added two append-only triggers for `AcademicMasterAudit` (`trig_prevent_update_academic_master_audit`, `trig_prevent_delete_academic_master_audit`), bringing the total to `12`.
- **Repair:** Replaced the brittle total-count check with explicit verification of:
  1. All **10** original governance/policy/assessment triggers and their exact target tables (`AssessmentDivisionLifecycleAudit`, `AssessmentRevisionAudit`, `AcademicPolicyAudit`, `GovernanceAuditLog`, `GovernanceDecision`).
  2. Both new `AcademicMasterAudit` triggers and their target table (`AcademicMasterAudit`).
  3. Legitimate `INSERT` operations on `AcademicPolicyAudit` and `GovernanceAuditLog` succeeding without trigger interference.
- **Outcome:** Re-running `scripts/test_milestone_2e4_governance_corrections.ts` passed **30 / 30 assertions** (`GOV_EXIT=0`).

---

## 4. Final Test Results

| Suite / Check | Command | Exit Code | Result |
|---|---|---|---|
| Governance Corrections | `npx tsx scripts/test_milestone_2e4_governance_corrections.ts` | `0` | **30 / 30 PASSED** |
| Disposable Migration Validation | `npx tsx scripts/test_milestone_c_migration_validation.ts` | `0` | **9 / 9 PASSED** |
| Milestone C Lifecycle & Audit | `npx tsx scripts/test_milestone_c_lifecycle_audit_migration.ts` | `0` | **31 / 31 PASSED** |
| Milestone B Academics CRUD | `npx tsx scripts/test_milestone_b_academics.ts` | `0` | **35 / 35 PASSED** |
| Milestone A Security Suite | `npx tsx scripts/test_milestone_a_security.ts` | `0` | **15 / 15 PASSED** |
| Database Safety Guard | `npm run db:test-guard` | `0` | **26 / 26 PASSED** |
| TypeScript | `npx tsc --noEmit` | `0` | **0 errors** |
| ESLint & Isolated Build | `npm run lint` & `npx next build` (`DATABASE_URL=prisma/isolated_test.db`) | See response | Verified in closure run (`task-15817`) |

---

## 5. Academic Lifecycle & Persistent Audit Verification

Verified across all six entities (`AcademicYear`, `Department`, `Programme`, `Semester`, `Subject`, `Division`) in `scripts/test_milestone_c_lifecycle_audit_migration.ts`:
- `ACTIVE` -> `INACTIVE` -> `ACTIVE`, `ACTIVE`/`INACTIVE` -> `ARCHIVED`, `ARCHIVED` -> `ACTIVE` reactivation.
- Invalid transitions (`ARCHIVED -> INACTIVE`, no-op transitions) rejected with `INVALID_TRANSITION`.
- `AcademicYear` archiving clears `isCurrent = false`; `INACTIVE`/`ARCHIVED` years cannot be set as `isCurrent`.
- Archiving a parent never cascades to children; creating children under `INACTIVE`/`ARCHIVED` parents is rejected (`PARENT_NOT_ACTIVE`); reactivating a child under an `ARCHIVED` parent is rejected (`PARENT_ARCHIVED`).
- `AcademicMasterAudit` records are created atomically inside `prisma.$transaction`, capture `actorId`, `actorRole`, `action`, `entityType`, `entityId`, `entityLabel`, `beforeJson`, `afterJson`, roll back on failed mutations, reject `UPDATE`/`DELETE` via SQLite triggers, and deny `FACULTY_MEMBER` / `STUDENT_VIEWER` with `FORBIDDEN`.

---

## 6. Migration Validation Results (Disposable Copies Only)

Executed in `scripts/test_milestone_c_migration_validation.ts` (`9 / 9 PASSED`):
- **Scenario A (Fresh Disposable DB):** `npx prisma migrate deploy` created all **48** model tables, `AcademicYear.status`/`archivedAt`, and `AcademicMasterAudit`.
- **Scenario B (Disposable Copy of `prisma/dev.db`):** `npx prisma migrate deploy` reconciled cleanly to **48** tables; pre- and post-migration `Student`, `Staff`, and `AcademicYear` counts matched identically with all existing `AcademicYear` rows defaulted to `ACTIVE`, and `AcademicMasterAudit` writes succeeded.
- **Scenario C (Repeatability):** `npx prisma migrate status` on the migrated disposable copy reported `"Database schema is up to date"`.
- Both disposable files in `storage/` were deleted after verification.

---

## 7. Operational Database Compatibility Findings (Read-Only)

- **Incompatible Until Migrated:** Because `prisma/schema.prisma` (and the generated Prisma Client) now includes `status` and `archivedAt` on `AcademicYear`, `Department`, `Programme`, `Semester`, `Subject`, and `Division`, plus `AcademicPolicy` and `AcademicMasterAudit`, running the current application against the un-migrated `prisma/dev.db` will **fail** on any route or server action that queries those models:
  - **Will Fail on `dev.db`:** Dashboard (`src/app/page.tsx` calls `StudentRepository.diagnoseEnrolmentIntegrity()` and `prisma.academicPolicy.count()`), `/modules/academics`, `/modules/students`, `/modules/faculty`, `/modules/attendance`, `/modules/timetable`, `/modules/examinations`, `/modules/reports`, `/modules/settings`, `/portal/student`, and `/portal/faculty`.
  - **Remains Usable on `dev.db`:** `/login` (`loginAction` queries `UserAccount` and `Staff` only) and `Session` verification (`verifySessionToken` queries `Session`, `UserAccount`, `Staff`, `Department` — note `Department` is only included if `staff` is present, which will select `Department.status` and **fail** for staff logins!).
- **Conclusion:** Local testing of the current codebase **must** target `prisma/isolated_dev.db` / `prisma/isolated_test.db` until the user explicitly approves migrating `prisma/dev.db`.

---

## 8. Operational Migration-Readiness Plan (Requires Separate Approval)

1. **Current `prisma/dev.db` Fingerprint:** `909,312` bytes, SHA-256 `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de`.
2. **Backup Procedure:** Stop any local dev server holding `prisma/dev.db`, then copy `prisma/dev.db` to a timestamped backup file (e.g. `prisma/dev.db.pre_milestone_c.bak`) without overwriting `dev.db.pre_notices_migration.bak`.
3. **Backup Verification:** Compute SHA-256 and byte size of both `prisma/dev.db` and the new backup and confirm an exact byte-for-byte match before running any migration.
4. **Proposed Migration Commands (On Approved Execution Only):**
   - `npx prisma migrate status` (confirm pending migrations are strictly `20261125000000` / `20261218000000` / `20261218010000` as applicable)
   - `npx prisma migrate deploy`
5. **Pre-Migration Checks:** Confirm zero active Next.js/Node locks on `prisma/dev.db`; record pre-migration row counts for `Student`, `Staff`, `AcademicYear`, `Department`, `Programme`, `Semester`, `Subject`, `Division`, `Enrolment`.
6. **Post-Migration Checks:** Run `npx prisma migrate status` (`up to date`), verify 48 tables exist, verify all pre-migration row counts match, and verify `AcademicYear.status = 'ACTIVE'`.
7. **Rollback Considerations:** If any check fails, stop the server, restore the verified timestamped backup over `prisma/dev.db`, and verify its SHA-256 matches the pre-migration fingerprint.
8. **Expected Schema Changes:** Tables from `20261125000000_add_assessment_division_submissions` (if not yet in `_prisma_migrations`), the 9 governance/policy tables (`20261218000000`), `status`/`archivedAt` columns on the 6 academic models, and `AcademicMasterAudit` (`20261218010000`).
9. **Explicit Stop Conditions:** Abort immediately if backup SHA-256 mismatches, if `prisma migrate deploy` reports a failed/dirty migration, or if post-migration row counts differ.

> **Authorization Notice:** Execution of this plan against `prisma/dev.db` is **NOT** authorized in Milestone C and requires explicit user approval.

---

## 9. PostgreSQL Readiness Assessment

- **Static SQL Review (`prisma/postgres/triggers.sql`):**
  - All **12** `BEFORE UPDATE` and `BEFORE DELETE` triggers are present with unique names matching the SQLite trigger set (`AssessmentDivisionLifecycleAudit`, `AssessmentRevisionAudit`, `AcademicPolicyAudit`, `GovernanceAuditLog`, `GovernanceDecision`, `AcademicMasterAudit`).
  - PL/pgSQL functions `campusos_prevent_immutable_audit_mutation()` and `campusos_prevent_locked_decision_mutation()` use valid `RAISE EXCEPTION` and properly quoted `OLD."isLocked" = TRUE` syntax; no SQLite-specific `RAISE(ABORT, ...)` syntax is present.
- **Verification Boundary:**
  - **SQLite Runtime Verification:** Verified (`12 / 12` triggers enforced).
  - **PostgreSQL Runtime Verification:** **Not verified** (PostgreSQL is not installed or configured locally, and `datasource db` remains `sqlite`).

---

## 10. Remaining Risks & Blockers

1. Operational `prisma/dev.db` requires an approved `prisma migrate deploy` before running the updated app against it.
2. PostgreSQL migrations and `prisma/postgres/triggers.sql` require runtime verification against a live isolated PostgreSQL instance.
3. Distributed login rate limiting (Redis/Upstash) remains pending for multi-instance Vercel deployments.
4. Institutional Academic Council charter, exam regulations, and retention periods remain unratified prototypes.

---

## 11–12. Preservation & Git Confirmations

- **`prisma/dev.db`:** `909,312` bytes, SHA-256 `1025e5be5875c28ff4d61938c8118e136af7c6e5209148f283ddbf2ad690b7de` (**100% untouched**).
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes, SHA-256 `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` (**100% untouched**).
- **Git & Deployment:** All existing working-tree changes preserved; zero commits, pushes, resets, or deployments performed; `G:\rpihm-campusos-upgrade-worktree` untouched.
