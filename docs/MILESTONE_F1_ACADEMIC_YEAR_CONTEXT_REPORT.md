# RPIHM CampusOS — Milestone F.1 Report
## Academic-Year Architecture, Context Selection & Controlled Year Management

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD Commit:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Preflight Working-Tree Entries:** `155` (no Git commits, pushes, resets, stashes, or deployments)

---

## 1. Before / After Architecture

| Dimension | Before F.1 | After F.1 |
|---|---|---|
| **TopBar Selector** | Hardcoded `<option value="2026 – 27">` / `2025 – 26` / `2024 – 25` in `TopBar.tsx` | Live DB-driven selector via `AcademicYearProvider` (`getAcademicYearsAction`) labelling `(Current)`, `(Historical)`, `(Archived)`, `(Inactive)` |
| **State Persistence** | Ephemeral `useState("2026 – 27")` in `AppShell.tsx` | Shared `AcademicYearContext` persisted via URL `?ay=<code>` + `sessionStorage` fallback |
| **Current vs Viewing Year** | Conflated single local string | Explicitly separated: `currentYear` (`isCurrent === true` official operational year) vs `selectedYear` (read-only viewing context) |
| **Historical Banner** | None | Clear amber notice in `AppShell` when `isViewingHistorical === true` with one-click return to current year |
| **DB Single-Current Enforcement** | Application code only | SQLite partial unique index `idx_single_current_academic_year` (`WHERE "isCurrent" = 1`) |
| **Current-Year Deactivation/Archival** | Archiving silently cleared `isCurrent = false` | Explicitly blocked with `CANNOT_DEACTIVATE_CURRENT_YEAR` / `CANNOT_ARCHIVE_CURRENT_YEAR` |
| **Current-Year Change RBAC** | `MANAGE_ACADEMICS` (allowed HOD) | Restricted strictly to `SYSTEM_ADMIN` (Principal) (`FORBIDDEN` for HOD/Faculty/Student) |
| **Year FKs on Operational Models** | Missing on `TeachingAssignment`, `TimetableEntry`, `AttendanceSession` | Nullable `academicYearId` FK (`onDelete: Restrict`, indexed) added via formal migration |

---

## 2. Models, Relationships & Formal Migration

- **Formal Migration Created:** `prisma/migrations/20261220000000_add_academic_year_scoping/migration.sql`
  - Added nullable `academicYearId TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE` + index on:
    - `TeachingAssignment`
    - `TimetableEntry`
    - `AttendanceSession`
  - Added partial unique index `idx_single_current_academic_year` on `"AcademicYear" ("isCurrent") WHERE "isCurrent" = 1`.
  - **PostgreSQL Note:** Equivalent index syntax for PostgreSQL is `WHERE "isCurrent" = true` (static note; not executed against live PostgreSQL).
- **Intentionally Retained as String Keys:** `NoticeSequence`, `InstitutionalNotice`, and `FinanceSequence` retain `academicYearCode` as immutable historical sequence/snapshot keys.
- **Existing Data Ambiguity Handling:** Existing `TeachingAssignment`, `TimetableEntry`, and `AttendanceSession` rows were **not** blindly assumed to belong to `2026-27`. Nullable FKs preserve them as `NULL` until verified mapping is supplied (disposable copy of `prisma/dev.db` migrated cleanly with `ta=6` preserved as `NULL`, `tt=2`, `att=3`).
- **Isolated DB Sync:** Pushed to `prisma/isolated_test.db` and `prisma/isolated_dev.db` via `npm run db:push:isolated` + verified `idx_single_current_academic_year` on both. Operational `prisma/dev.db` was **never** modified.

---

## 3. Files Changed & Created

| File | Purpose |
|---|---|
| `prisma/schema.prisma` | Added nullable `academicYearId` FK + index on `TeachingAssignment`, `TimetableEntry`, `AttendanceSession` and reverse relations on `AcademicYear` |
| `prisma/migrations/20261220000000_add_academic_year_scoping/migration.sql` | Formal SQLite migration + partial unique index `idx_single_current_academic_year` |
| `src/lib/dal/academicLifecycleRepository.ts` | Blocked direct deactivation (`CANNOT_DEACTIVATE_CURRENT_YEAR`) and archival (`CANNOT_ARCHIVE_CURRENT_YEAR`) of current year |
| `src/lib/actions/academics.ts` | Restricted `setAcademicYearCurrentAction` strictly to `SYSTEM_ADMIN` (`FORBIDDEN` for HOD/Faculty/Student) |
| `src/components/layout/AcademicYearContext.tsx` | Shared dual-concept `AcademicYearProvider` and `useAcademicYear()` hook |
| `src/components/layout/AppShell.tsx` | Wrapped shell in `AcademicYearProvider`, added historical viewing-year banner, updated footer to distinguish viewing vs active year |
| `src/components/layout/TopBar.tsx` | Replaced hardcoded `2026 – 27` dropdown with live DB-driven selector with loading/empty/error states |
| `scripts/test_milestone_f1_academic_year.ts` | 20-assertion F.1 suite on disposable fresh & `dev.db`-copy DBs |
| `scripts/test_milestone_c_lifecycle_audit_migration.ts` | Updated Milestone C to verify F.1's `CANNOT_ARCHIVE_CURRENT_YEAR` safeguard before archiving a non-current year |

---

## 4. Cross-Module Integration Status

- **Integrated with `AcademicYearProvider` / TopBar / Footer:** Global `AppShell`, `TopBar`, and all authenticated pages sharing `AppShell`.
- **Already Year-Scoped in Schema:** `Enrolment`, `ExamSession`, `FeeStructure`, `AcademicEvent`, `AcademicPolicy`, `GovernanceMeeting`, `AcademicTerm`.
- **Now Schema-Ready (`academicYearId` FK added, nullable for legacy rows):** `TeachingAssignment`, `TimetableEntry`, `AttendanceSession`.
- **Not Yet Auto-Filtered by Global Viewing Year (Explicit Limitation):** Individual module views (`Students`, `Faculty`, `Attendance`, `Timetable`, `Examinations`, `Finance`, `Reports`, `Calendar`, `Notices`, portals) retain their existing queries and per-module filters until each module adopts `useAcademicYear()` in subsequent milestones (no forced empty states introduced).
- **Deferred (Out of Scope for F.1):** Automatic bulk rollover, student promotion, division cloning, assignment copying, and invoice regeneration.

---

## 5. Verification Results

| Check | Result | Notes |
|---|---|---|
| `npx tsx scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** | Partial unique index, RBAC (read all roles, write `SYSTEM_ADMIN`-only), deactivation/archival guards, atomic switch + audit, concurrency, disposable `dev.db` copy migration |
| `npx tsx scripts/test_milestone_c_lifecycle_audit_migration.ts` | **32 passed, 0 failed** | Includes new F.1 `CANNOT_ARCHIVE_CURRENT_YEAR` assertion |
| `npx tsx scripts/test_milestone_b_academics.ts` | **35 passed, 0 failed** | Academics CRUD & RBAC intact |
| `npx tsc --noEmit` | **Exit 0** | Zero TypeScript errors |
| `npm run lint` | **Exit 0** | 0 errors, 81 warnings (pre-existing/non-blocking) |
| `$env:DATABASE_URL="file:G:/rpihm-campusos/prisma/isolated_test.db"; npx next build` | **Exit 0** | Isolated production build succeeded |

**Verification Distinction:** Automated test, migration, typecheck, lint, and production build checks are **VERIFIED**. Live browser visual check of the updated `TopBar` dropdown and historical banner was **not** re-run in this turn after the final edit.

---

## 6. Protected Database Fingerprints (Before & After)

- `prisma/dev.db`: `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

Confirmed: **No operational database migration, seed, write, Git commit, or deployment occurred.**  
**Recommended Next Milestone:** **F.2 — Student & Faculty Experience Redesign** (professional profiles, dossiers, verified photographs, and activity timelines).
