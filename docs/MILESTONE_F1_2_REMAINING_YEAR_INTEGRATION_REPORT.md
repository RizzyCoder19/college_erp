# RPIHM CampusOS — Milestone F.1.2 Report
## Complete Remaining Academic-Year Read Integration & Final F.1 Closure

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD Commit:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Preflight Working-Tree Entries:** `166` (no Git commits, pushes, resets, stashes, or deployments)

---

## 1. Protected Database Fingerprints (Before & After)

- `prisma/dev.db`: `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

---

## 2. Exact Files Changed & Created

| File | Change |
|---|---|
| `src/app/page.tsx` | Passed `searchParams` Promise into `<Suspense>` (`AuthenticatedDashboard`); resolved viewing year via `resolveViewingAcademicYear(ayParam)`; kept institutional totals (`Student`, `Staff`, `Programme`, `Division`) year-independent while scoping year-dependent aggregates (`studentFeeInvoice`, `feeReceipt`, `pendingInvoicesCount`, `assessmentDivisionSubmission` via `component.examSession.academicYearId`, `examResultSummary`, `attendanceSession`) to `viewingYear.id` |
| `src/lib/dal/reportsRepository.ts` | Added `academicYearId` filtering to `getAttendanceSummaryReport`, `getStudentAttendanceRegister`, and `getExamResultsReport` (matching Finance reports added in F.1.1) |
| `src/lib/services/workloadService.ts` | Added optional `academicYearId?: string \| null` to `WorkloadCalculationOptions` and applied it to `timetableEntry` completeness count |
| `src/lib/actions/portalFaculty.ts` | Added optional `academicYearCode?: string` (resolved via `resolveViewingAcademicYear`) to `getFacultySelfTeachingAssignments`, `getFacultySelfTimetable`, and `getFacultyAttendanceSessions`, keeping `staffId` self-scope locked |
| `src/lib/actions/portalStudent.ts` | Added optional `academicYearCode?: string` (resolved via `resolveViewingAcademicYear`) to `getStudentSelfTimetable`, resolving enrolment strictly within `user.studentId` and requested year |
| `scripts/test_milestone_f1_2_remaining_year_integration.ts` | 19-assertion F.1.2 suite on disposable migrated DB (`prisma/disposable_f1_2_ay.db`) |

---

## 3. Entity Classification & Module Matrix

- **Year-Independent Persistent Identities (Never Hidden by Year Filter):** `Student`, `Staff`, `Department`, `Programme`, `InstitutionalNotice` (uses immutable `academicYearCode` sequence key), `UserAccount`, `InstitutionalDeletionRequest`.
- **Year-Dependent Records (Scoped by `academicYearId`):**
  - `Dashboard` (`src/app/page.tsx`): invoices, receipts, pending invoices, exam submissions, published results, attendance sessions.
  - `Reports` (`reportsRepository.ts`): attendance summary, student attendance register, exam results, finance collection, defaulters.
  - `Student Directory & Dossier`: all persistent `Student` identities remain visible; dossier preserves chronological multi-year `Enrolment` records.
  - `Faculty Directory & Workload`: all persistent `Staff` identities remain visible; `WorkloadService` accepts `academicYearId`; legacy `NULL` assignments are **not** inferred into any selected year.
  - `Student & Faculty Portals`: self-scoped reads accept validated `academicYearCode` and reject invalid codes (`INVALID_ACADEMIC_YEAR`) or missing enrolments (`NO_ACTIVE_ENROLMENT`) honestly.

---

## 4. Verification Results

| Check | Result | Notes |
|---|---|---|
| `npx tsx scripts/test_milestone_f1_2_remaining_year_integration.ts` | **19 passed, 0 failed** | Persistent identities, dossier history, workload, faculty/student portals, reports, legacy `NULL` preservation, historical write block |
| `npx tsx scripts/test_milestone_f1_1_academic_year_integration.ts` | **27 passed, 0 failed** | Server-side AY guard, Timetable/Attendance/Finance/Reports scoping, legacy `NULL` audit |
| `npx tsx scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** | Partial unique index, lifecycle guards, concurrent switching, disposable `dev.db` copy migration |
| `npm run db:test-guard` | **26 passed, 0 failed** | Safety guard policy & spawn interception |
| `npx tsc --noEmit` | **Exit 0** | Zero TypeScript errors |
| `npm run lint` (full run) | **Exit 0** | **0 errors**, 82 warnings |
| `$env:DATABASE_URL="file:G:/rpihm-campusos/prisma/isolated_test.db"; npx next build` | **Exit 0** | Compiled in 15.0s, 15/15 pages generated |

---

## 5. Browser Verification & Environment Finding

- **Stale Prisma Client Caught & Fixed:** Real Chrome CDP inspection caught that the long-running isolated dev server (PID `18692`) held an older in-memory Prisma Client predating F.1's `academicYearId` columns. Stopped PID `18692`, ran `npx prisma generate` cleanly (`Prisma Client v5.22.0`), and restarted a fresh isolated dev server on `http://localhost:3001` (`prisma/isolated_dev.db`).
- **Live Screenshots Captured** (in `C:\Users\ADMIN\.gemini\antigravity\brain\b6bf5141-f61b-4a77-b8ec-29d7bb88a49b\`):
  - `f12_06_faculty_portal.png` (`388,155` bytes) — **Verified live:** displays `ACADEMIC YEAR: 2026-27 (Current)` loaded from DB inside `TopBar`, full faculty workload & teaching assignments (`Prof. Aparna Gokhale`).
  - `f12_05_student_portal.png` (`307,798` bytes) — **Verified:** Student Portal shell rendered for `Advait Joshi` (captured mid-loading on sub-widgets).
  - `f12_04_finance_reports_scoped.png` (`185,139` bytes) & `f12_03_students_directory.png` (`157,264` bytes) — Rendered (note: `f12_01_topbar_dashboard_current.png` was captured while `/` was still resolving Suspense fallback `"Verifying institutional session..."`).
- **Explicit Limitation:** Because initial `next dev` cold-compilation latency slowed `/` inside the scripted CDP window, the historical `?ay=` banner on `/` was **not** screenshot-confirmed after the server restart; it is verified via `AppShell.tsx` and automated tests. Temporary QA sessions created in `prisma/isolated_dev.db` were deleted immediately after testing.
- **No operational database migration, seed, write, Git commit, or deployment occurred.**
