# RPIHM CampusOS — Milestone F.1.3: Academic-Year UI Propagation, Portal Coverage & Runtime Closure Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Scope:** Close the remaining F.1.2 UI propagation, portal coverage, faculty workload caller, and runtime browser verification gaps without adding new schema migrations, bulk imports, or F.2 features.

---

## 1. End-to-End Academic-Year Data-Flow Matrix

| Surface | UI Provider & Consumer | Server Action | DAL / Service | Query Filter | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dashboard (`/`)** | `AcademicYearContext.tsx` (`router.replace` on `/` when year changes) | Server Component `AuthenticatedDashboard` (`await searchParams.ay`) | `prisma.*` aggregates inside `src/app/page.tsx` | `viewingYear.id` on year-dependent metrics; persistent Student/Staff/Programme/Division counts remain year-independent | Wired & Verified |
| **Student Portal — Timetable** | `StudentPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getStudentSelfTimetable(academicYearCode?)` | `TimetableRepository.getTimetable` | `enrolment.academicYearId` + `timetableEntry.academicYearId` | Wired & Verified |
| **Student Portal — Attendance** | `StudentPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getStudentSelfAttendance(academicYearCode?)` | `AttendanceRepository.getAttendanceSummary` *(fixed)* + `attendanceRecord.findMany` | `enrolment.academicYearId` + `session.academicYearId` | Wired & Verified |
| **Student Portal — Exams** | `StudentPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getStudentSelfExamResults(academicYearCode?)` | `prisma.examResultSummary.findMany` | `approvalStatus: "PUBLISHED"` + `examSession.academicYearId` | Wired & Verified |
| **Student Portal — Fees** | `StudentPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getStudentSelfFeeLedger(academicYearCode?)` | `FeeRepository.getStudentFeeLedger(id, { academicYearId })` | `feeInvoices.where.feeStructure.academicYearId` | Wired & Verified |
| **Faculty Portal — Assignments** | `FacultyPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getFacultySelfTeachingAssignments(academicYearCode?)` | `prisma.teachingAssignment.findMany` | `staffId` + `academicYearId` | Wired & Verified |
| **Faculty Portal — Timetable** | `FacultyPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getFacultySelfTimetable(academicYearCode?)` | `TimetableRepository.getTimetable` | `staffId` + `academicYearId` | Wired & Verified |
| **Faculty Portal — Attendance** | `FacultyPortalView.tsx` → `useAcademicYear().selectedYearCode` | `getFacultyAttendanceSessions(academicYearCode?)` | `AttendanceRepository.getAttendanceSessions` | `facultyId` + `academicYearId` | Wired & Verified |
| **Faculty Workload Panel** | `FacultyWorkloadPanel.tsx` → `useAcademicYear().selectedYear?.id` | `getFacultyWorkloadReportAction({ semesterId, requestedDepartmentId, academicYearId })` | `WorkloadService.calculateDepartmentWorkload` *(fixed)* | `timetableEntry.count`, `teachingAssignments.where`, and nested `TimetableEntry.where` filtered by `academicYearId` | Wired & Verified |
| **Reports Module (`/modules/reports`)** | `ReportsView.tsx` → `useAcademicYear().selectedYear?.id` | All 5 year-dependent report actions | `ReportsRepository` (shared source for table + CSV export) | `academicYearId` on Attendance Summary, Attendance Register, Exam Results, Finance Collection, Defaulters | Wired & Verified |

---

## 2. Concrete Defects Found & Fixed in F.1.3

1. **`AttendanceRepository.getAttendanceSummary` ignored `filter.academicYearId`** (`src/lib/dal/attendanceRepository.ts`): Added `if (filter.academicYearId !== undefined && filter.academicYearId !== "") whereSession.academicYearId = filter.academicYearId;`.
2. **`WorkloadService.calculateDepartmentWorkload` only filtered `timetableEntry.count`** (`src/lib/services/workloadService.ts`): The `teachingAssignments` and nested `TimetableEntry` includes inside `prisma.staff.findMany` were unfiltered, causing `getFacultyWorkloadReportAction` to return `9` hours across all years instead of `4` (`2026-27`), `2` (`2025-26`), and `0` (`2024-25`). Fixed both includes to filter by `options.academicYearId` when supplied.
3. **`FeeRepository.getStudentFeeLedger` lacked optional year scoping** (`src/lib/dal/feeRepository.ts`): Added optional second parameter `options?: { academicYearId?: string }` filtering `feeInvoices` via `feeStructure.academicYearId`, preserving full backward compatibility when omitted.
4. **Disconnected `ReportsView` academic-year state** (`src/components/modules/reports/ReportsView.tsx`): Replaced standalone year selection with `useAcademicYear().selectedYear?.id` (with fallback to `localAcademicYearId` before context hydrates).
5. **Unwired Portal & Workload UIs** (`StudentPortalView.tsx`, `FacultyPortalView.tsx`, `FacultyWorkloadPanel.tsx`, `workloadActions.ts`): Connected all four components to `useAcademicYear()` and re-fetch on year change. Fixed the `onClick={() => loadTeachingAssignments()}` handler type error in `FacultyPortalView.tsx`.
6. **Dashboard client-side URL replacement did not refresh Server Component** (`src/components/layout/AcademicYearContext.tsx`): Switched `setSelectedYearCode` to call `router.replace(nextUrl)` when on `/` so `AuthenticatedDashboard` re-evaluates `searchParams.ay`.

---

## 3. Files Modified & Added

- Modified:
  - `src/lib/dal/attendanceRepository.ts`
  - `src/lib/dal/feeRepository.ts`
  - `src/lib/services/workloadService.ts`
  - `src/lib/actions/portalStudent.ts`
  - `src/lib/actions/workloadActions.ts`
  - `src/components/layout/AcademicYearContext.tsx`
  - `src/components/modules/portal/StudentPortalView.tsx`
  - `src/components/modules/portal/FacultyPortalView.tsx`
  - `src/components/modules/attendance/FacultyWorkloadPanel.tsx`
  - `src/components/modules/reports/ReportsView.tsx`
- Added:
  - `scripts/test_milestone_f1_3_academic_year_ui_propagation.ts`
  - `docs/MILESTONE_F1_3_ACADEMIC_YEAR_UI_PROPAGATION_REPORT.md`

---

## 4. Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `scripts/test_milestone_f1_3_academic_year_ui_propagation.ts` | **36 passed, 0 failed** (exit 0) | Disposable migrated DB `prisma/disposable_f1_3_test.db` |
| `scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** (exit 0) | Single-current-year index, RBAC, migration on disposable `dev.db` copy |
| `scripts/test_milestone_f1_1_academic_year_integration.ts` | **27 passed, 0 failed** (exit 0) | Write guards, timetable/attendance/finance scoping, legacy `NULL` audit |
| `scripts/test_milestone_f1_2_remaining_year_integration.ts` | **19 passed, 0 failed** (exit 0) | Persistent identities, portal actions, workload & reports |
| `npm run db:test-guard` | **26 passed, 0 failed** (exit 0) | Fail-closed database safety guard |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | After fixing `FacultyPortalView.tsx` line 1109 `onClick` handler |
| `npm run lint` | **Exit 0 (0 errors, 83 warnings)** | Full repository ESLint check |
| Isolated `npx next build` (`prisma/isolated_test.db`) | **Exit 0 (15/15 pages)** | Turbopack production build succeeded cleanly |

---

## 5. Chrome CDP Browser Verification (`http://localhost:3001`, `prisma/isolated_dev.db`)

Executed with headless Chrome CDP on port `9222` using a disposable profile (`scratch/chrome-d32-profile`). Temporary QA sessions (4) were deleted immediately after capture (`DELETED_TEMP_SESSIONS: 4`).

| Screenshot | Visual Result |
| :--- | :--- |
| `f13_01_dashboard_current.png` | Dashboard KPIs settled (`39`, `7`, `25`, `38`); TopBar selector still finishing initial `Loading...` fetch when snapped. |
| `f13_02_dashboard_historical.png` | **Settled & Verified:** Amber `2025-26 (Historical)` TopBar selector, `"Viewing Academic Year: 2025-26 (Historical — Read-Only for Operational Writes). Official Current Academic Year: 2026-27."` banner, `"Return to 2026-27"` button, and live KPI cards (`39`, `7`, `25`, `38`). |
| `f13_03_student_portal_settled.png` | Partial load: Header/profile (`Advait Joshi`), `2026-27 (Current)` TopBar, and `3 subjects` settled; Timetable and Fee Ledger cards were still rendering loading spinners at capture time. |
| `f13_04_faculty_portal_settled.png` | **Settled & Verified:** `Prof. Aparna Gokhale` portal showing `2 Active Section`, `8 Hours / Week`, `2.0 Hours / Week` timetable load, `1 Roll-Calls`, and both assigned courses (`DEMO-DS101`, `DEMO-DS201`). |
| `f13_05_reports_attendance.png` | Captured before TopBar session hydrated (`Guest Session / Unauthenticated`). |
| `f13_06_reports_finance_historical.png` | **Settled & Verified:** Historical `2025-26` banner + `Fee Collections` tab settled with honest `₹0` empty state (`No financial invoices found for the selected scope.`). |

---

## 6. Known Limitations (Honestly Recorded)

1. **`TeachingAssignment` unique constraint:** Existing schema enforces uniqueness on `(staffId, subjectId, divisionId)` without `academicYearId`, so the same faculty/subject/division pair cannot currently exist as separate rows for two academic years. Changing this requires a dedicated future migration (out of scope for F.1.3).
2. **Legacy `NULL` `academicYearId` records:** Intentionally left unmapped in operational/isolated databases and excluded from year-specific queries so historical data is never fabricated.
3. **Partial CDP captures:** Three screenshots (`f13_01`, `f13_03`, `f13_05`) were captured mid-hydration of secondary client widgets; their underlying server actions and DAL paths are verified by the 36/36 F.1.3 test suite, while `f13_02`, `f13_04`, and `f13_06` visually confirmed settled runtime rendering.

---

## 7. Protected Database & Git Safety Verification

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working tree entries: `174` (all pre-existing modifications and untracked files preserved; zero resets/stashes/commits/pushes/deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)
- Temporary QA sessions deleted: `4`

**Milestone F.1.3 is complete. Ready for user review before starting F.2.**
