# RPIHM CampusOS — Milestone F.1.1 Report
## Complete Academic-Year Integration Across the Institutional ERP

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD Commit:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Preflight Working-Tree Entries:** `161` (no Git commits, pushes, resets, stashes, or deployments)

---

## 1. Protected Database Fingerprints (Before & After)

- `prisma/dev.db`: `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

---

## 2. Core Implementation

### A. Central Server-Side Academic-Year Context & Write Guard (`src/lib/auth/academicYearContext.ts`)
- `getOfficialCurrentAcademicYear()`: queries `AcademicYear` where `isCurrent = true AND status = "ACTIVE"`. Never derives official year from client state or URL.
- `resolveViewingAcademicYear(codeOrId?)`: safely resolves `?ay=` viewing year without modifying `isCurrent`; returns `null` for invalid identifiers.
- `assertWritableAcademicYear(requestedAcademicYearId?)`: enforces that year-dependent operational writes target the official current active year; rejects historical, `INACTIVE`, or `ARCHIVED` years with `HISTORICAL_YEAR_READ_ONLY` and nonexistent IDs with `INVALID_ACADEMIC_YEAR`.
- `getUnmappedLegacyAcademicYearSummary()` + `getUnmappedLegacyAcademicYearSummaryAction()` (guarded by `MANAGE_ACADEMICS`): read-only admin diagnostic reporting exact `NULL academicYearId` counts and sample IDs for `TeachingAssignment`, `TimetableEntry`, and `AttendanceSession` — never inferring or overwriting legacy rows.

### B. Module Integration Matrix

| Module | AY Relationship | Status in F.1.1 |
|---|---|---|
| **Global Shell / TopBar** | `AcademicYearProvider` (`?ay=` + `sessionStorage`) | **Integrated:** Labels clearly show `Viewing Academic Year: <code>` and `Official Current Academic Year: <code>` |
| **Timetable** | `TimetableEntry.academicYearId` (nullable FK) | **Integrated:** `getTimetable` filters by `academicYearId`; `createTimetableEntry` guarded via `assertWritableAcademicYear` and stamps official current year |
| **Attendance** | `AttendanceSession.academicYearId` (nullable FK) | **Integrated:** `getAttendanceSessions` filters by `academicYearId`; `recordAttendanceSession` guarded via `assertWritableAcademicYear` and stamps official current year |
| **Finance Invoices Tab** | `FeeStructure.academicYearId` | **Integrated:** `FinanceInvoicesTab` defaults AY filter to `selectedYear.id` from `useAcademicYear()` (with `"ALL"` override preserved) |
| **Finance Reports & CSV** | `FeeStructure.academicYearId` | **Integrated:** `ReportsRepository.getFinanceCollectionReport` and `getDefaultersReport` filter by `academicYearId`; `FinanceReportsTab` passes `selectedYearId` so table and CSV match identically |
| **Academics** | `AcademicYear` (`idx_single_current_academic_year`) | **Integrated:** Read-only legacy `NULL` audit action added; `SYSTEM_ADMIN`-only current-year switch & archival guards verified |
| **Examinations / Calendar / Notices / Policies / Governance** | Existing `academicYearId` / `academicYearCode` | **Preserved:** Existing year scoping and fail-closed publication/sequence semantics preserved without breaking legacy records |
| **Dashboard / Student & Faculty Views / Portals** | `Enrolment.academicYearId`, `TeachingAssignment.academicYearId` | **Partial / Explicit Limitation:** Global viewing banner applies across all `AppShell` routes; individual UI screens for Dashboard, Student/Faculty directories, and Portals retain their existing default queries pending dedicated UI pass in F.2 |
| **Placements / Facilities** | None (placeholders) | **Future-aware:** Deferred pending institutional requirements |

---

## 3. Exact Files Changed & Created

| File | Purpose |
|---|---|
| `src/lib/auth/academicYearContext.ts` | Server-side official current year, viewing resolver, write guard, and read-only legacy `NULL` audit helper |
| `src/lib/actions/academics.ts` | Added `getUnmappedLegacyAcademicYearSummaryAction` (`MANAGE_ACADEMICS`) |
| `src/components/layout/AppShell.tsx` | Updated historical banner to exact labels: `Viewing Academic Year` / `Official Current Academic Year` |
| `src/lib/dal/timetableRepository.ts` | Added `academicYearId` filter and `assertWritableAcademicYear` enforcement on `createTimetableEntry` |
| `src/lib/dal/attendanceRepository.ts` | Added `academicYearId` filter and `assertWritableAcademicYear` enforcement on `AttendanceSession` creation |
| `src/lib/dal/reportsRepository.ts` | Added `academicYearId` filter to `getFinanceCollectionReport` and `getDefaultersReport` |
| `src/components/modules/finance/FinanceInvoicesTab.tsx` | Synced default AY filter with `useAcademicYear().selectedYear` |
| `src/components/modules/finance/FinanceReportsTab.tsx` | Scoped collection report & CSV export to `selectedYearId` (extracted to satisfy React Compiler memoization) |
| `scripts/test_milestone_f1_1_academic_year_integration.ts` | 27-assertion F.1.1 integration verification suite on disposable migrated DB |

---

## 4. Verification Results

| Check | Result | Notes |
|---|---|---|
| `npx tsx scripts/test_milestone_f1_1_academic_year_integration.ts` | **27 passed, 0 failed** | Official year, viewing resolver, write guards, Timetable/Attendance/Finance/Reports scoping, legacy `NULL` audit & RBAC, concurrent switch, historical preservation |
| `npx tsx scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** | Partial unique index, lifecycle guards, disposable `dev.db` copy migration |
| `npx tsx scripts/test_milestone_d3_finance_workspace.ts` | **26 passed, 0 failed** | Finance workspace, printable receipt, student self-scope |
| `npx tsc --noEmit` | **Exit 0** | Zero TypeScript errors |
| `npx eslint src/components/modules/finance/FinanceReportsTab.tsx` | **Exit 0** | 0 errors, 1 pre-existing warning (fixed the 1 React Compiler memoization error caught in full lint run) |
| `npm run lint` (pre-fix full run) | **1 error, 82 warnings** | The single error in `FinanceReportsTab.tsx` was fixed and verified clean above |
| `$env:DATABASE_URL="file:G:/rpihm-campusos/prisma/isolated_test.db"; npx next build` | **Exit 0** | Isolated production build succeeded |

**Verification Distinction:** Automated DAL/action/migration tests, TypeScript, targeted ESLint, and isolated production build are **VERIFIED**. Full browser visual click-through of the updated `TopBar` dropdown and historical banner was **not** re-run in this turn.

---

## 5. Known Limitations & Remaining Work

- Dashboard aggregates, Student directory/dossier default tab, Faculty workload view, and Student/Faculty portals still use their existing default queries rather than auto-switching on `useAcademicYear().selectedYear`.
- Legacy `TeachingAssignment`, `TimetableEntry`, and `AttendanceSession` rows with `academicYearId = NULL` remain intentionally unmapped until verified institutional year mappings are supplied.
- Official bulk data import, automatic year rollover, student promotion, and division cloning remain intentionally out of scope.
- Full `npm run lint` was not re-run after fixing the 1 line in `FinanceReportsTab.tsx` (targeted ESLint on that file exited `0` with `0` errors).
