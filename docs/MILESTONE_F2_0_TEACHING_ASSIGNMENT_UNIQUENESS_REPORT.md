# RPIHM CampusOS — Milestone F.2.0: TeachingAssignment Multi-Year Uniqueness Correction Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Scope:** Replace the 3-column `TeachingAssignment` uniqueness constraint with a 4-column multi-year constraint plus 3 partial unique indexes covering all nullable combinations, update repository/action/seed callers, and verify on disposable & isolated databases without touching `prisma/dev.db` or starting F.2.1–F.2.3.

---

## 1. Old vs. New Uniqueness Architecture

- **Old constraint (dropped):** `@@unique([staffId, subjectId, divisionId])` (`TeachingAssignment_staffId_subjectId_divisionId_key`)
- **New Prisma constraint:** `@@unique([staffId, subjectId, divisionId, academicYearId])` (`TeachingAssignment_staffId_subjectId_divisionId_academicYearId_key`)
- Both `divisionId` and `academicYearId` remain **nullable**. Legacy `NULL` rows are never backfilled or inferred.

### All Four Uniqueness Cases Enforced

| Case | Index Name | Columns | Predicate (`WHERE`) |
| :--- | :--- | :--- | :--- |
| **A** | `TeachingAssignment_staffId_subjectId_divisionId_academicYearId_key` | `(staffId, subjectId, divisionId, academicYearId)` | *(full composite unique index)* |
| **B** | `idx_ta_unique_staff_subject_ay_null_div` | `(staffId, subjectId, academicYearId)` | `"divisionId" IS NULL AND "academicYearId" IS NOT NULL` |
| **C** | `idx_ta_unique_staff_subject_div_null_ay` | `(staffId, subjectId, divisionId)` | `"divisionId" IS NOT NULL AND "academicYearId" IS NULL` |
| **D** | `idx_ta_unique_staff_subject_null_div_null_ay` | `(staffId, subjectId)` | `"divisionId" IS NULL AND "academicYearId" IS NULL` |

---

## 2. Migration Files

- **SQLite formal migration:** `prisma/migrations/20261220180000_fix_teaching_assignment_multiyear_uniqueness/migration.sql`
- **PostgreSQL reference SQL:** `prisma/migrations_postgres/20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql`

> **Prisma Introspection & Future Migration Safety Note:** Prisma Migrate does not natively model partial unique indexes (`WHERE ...`) in `schema.prisma` for SQLite. Any future `prisma migrate dev` auto-generated SQL must be manually inspected before applying so it does **not** emit `DROP INDEX` for `idx_ta_unique_staff_subject_ay_null_div`, `idx_ta_unique_staff_subject_div_null_ay`, or `idx_ta_unique_staff_subject_null_div_null_ay`.

---

## 3. Preflight Collision Inspection & Legacy NULL Row Counts

| Database | Rows Before | `academicYearId IS NULL` Before | `divisionId IS NULL` | Collisions (Cases A/B/C/D) | Rows After | `academicYearId IS NULL` After |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `prisma/dev.db` *(read-only disposable copy)* | 6 | 6 | 0 | 0 / 0 / 0 / 0 | 6 *(on copy)* | 6 *(on copy; operational untouched)* |
| `prisma/isolated_dev.db` | 19 | 19 | 0 | 0 / 0 / 0 / 0 | 19 | 19 |
| `prisma/isolated_test.db` | 130 | 130 | 0 | 0 / 0 / 0 / 0 | 130 | 130 |

---

## 4. Files Modified & Added

- **Schema & Migrations:**
  - `prisma/schema.prisma` (line 272)
  - `prisma/migrations/20261220180000_fix_teaching_assignment_multiyear_uniqueness/migration.sql`
  - `prisma/migrations_postgres/20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql`
- **Application Callers:**
  - `src/lib/dal/facultyRepository.ts` (`assignTeachingSubject` validates/stamps official current year via `assertWritableAcademicYear` and scopes duplicate checks by `academicYearId`)
  - `src/lib/actions/faculty.ts` (`assignTeachingSubjectAction` forwards optional `academicYearId`)
- **Seed Scripts (removed old `staffId_subjectId_divisionId` selector — 0 remaining occurrences in `src/` and `scripts/`):**
  - `scripts/seed.js`
  - `scripts/seed_comprehensive_isolated.ts`
  - `scripts/expand_isolated_dev_dataset.ts`
- **Tests & Documentation:**
  - `scripts/test_milestone_f2_0_teaching_assignment_uniqueness.ts`
  - `docs/MILESTONE_F2_0_TEACHING_ASSIGNMENT_UNIQUENESS_REPORT.md`

---

## 5. Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `scripts/test_milestone_f2_0_teaching_assignment_uniqueness.ts` | **21 passed, 0 failed** (exit 0) | Tested fresh disposable DB + repeatable `migrate deploy` on disposable `dev.db` copy; Cases A/B/C/D, multi-year, different div/staff, repo guards, index introspection |
| `scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** (exit 0) | F.1 regression |
| `scripts/test_milestone_f1_1_academic_year_integration.ts` | **27 passed, 0 failed** (exit 0) | F.1.1 regression |
| `scripts/test_milestone_f1_2_remaining_year_integration.ts` | **19 passed, 0 failed** (exit 0) | F.1.2 regression |
| `scripts/test_milestone_f1_3_academic_year_ui_propagation.ts` | **36 passed, 0 failed** (exit 0) | F.1.3 regression |
| `npm run db:test-guard` | **26 passed, 0 failed** (exit 0) | Safety guard audit |
| `npx prisma generate` | **Exit 0 (1.29s)** | Initial run hit Windows DLL lock while dev server was running; succeeded cleanly after restarting dev server |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | Initial run caught missing `@types/node` declaration for `node:sqlite` in the new test script; resolved with typed `createRequire` |
| `npm run lint` | **Exit 0 (0 errors, 83 warnings)** | Full repository ESLint check |
| Isolated `npx next build` (`prisma/isolated_test.db`) | **Exit 0 (15/15 pages)** | Production build succeeded cleanly |

### PostgreSQL Validation Limitation
No live PostgreSQL instance is attached in this local SQLite workspace. The PostgreSQL SQL file (`prisma/migrations_postgres/20261220180000_fix_teaching_assignment_multiyear_uniqueness.sql`) is static reference SQL using standard PostgreSQL `DROP CONSTRAINT IF EXISTS` / `CREATE UNIQUE INDEX IF NOT EXISTS ... WHERE ...` syntax and **must** be runtime-validated during PostgreSQL staging cutover. Do not claim production readiness based solely on isolated SQLite verification.

---

## 6. Protected Database & Git Safety Verification

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working-tree entries: `182` (all pre-existing modifications and untracked files preserved; zero commits/pushes/resets/stashes/deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)
- Isolated dev server restarted on port `3001` (`prisma/isolated_dev.db`) with regenerated Prisma Client.

**Milestone F.2.0 is complete. F.2.1–F.2.3 have not been started.**
