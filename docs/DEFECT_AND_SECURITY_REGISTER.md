# RPIHM CampusOS — Defect & Security Register

**Maintained As:** Authoritative security & functional defect register.  
**Last Updated:** 2026-12-26 (G.7.3)

---

## Security Findings (Claude Independent Audit + Local Verification)

| ID | Severity | Area / Files | Issue | Current Status | Fix / Verification |
| --- | --- | --- | --- | --- | --- |
| **SEC-01** *(Finding 1)* | **CRITICAL** | `src/lib/actions/examinations.ts` | `getExamRosterForComponentAction`, `getExamSessionsAction`, `getExamSessionByIdAction`, `getComponentsForSessionAction`, `validateSessionCompilationReadinessAction`, `getDivisionRosterAction`, `getDivisionSubmissionsForSessionAction` used `requireAuth()` only — `STUDENT_VIEWER` could read class rosters, PRNs, marks, and drafts. | **TESTED** *(Batch 2: 12/12 PASS)* | Verified positive & negative across anon, `STUDENT_VIEWER` (own results allowed), `FACULTY_MEMBER` (assigned year allowed, historical year denied), and `SYSTEM_ADMIN`. |
| **SEC-02** *(Finding 2)* | Low | `src/lib/actions/reports.ts` | Reports authorization for `STUDENT_VIEWER` / `FACULTY_MEMBER` / `ACADEMIC_ADMIN`. | **IMPLEMENTED** *(fixed locally prior to G.7)* | `resolveReportAccessScope()` restricts students to `STUDENT_SELF`, faculty to assigned divisions, HOD to `programmeScope`, and finance/enrolment reports to `MANAGE_FEES` / `MANAGE_ACADEMICS`. |
| **SEC-03** *(Finding 3)* | **HIGH** | `src/lib/actions/attendance.ts` | `getCohortForSessionAction` used `requireAuth()` only; `getSessionDetailsAction` allowed `STUDENT_VIEWER` (who holds `VIEW_ATTENDANCE`) to read full-class records & staff emails; `getAttendanceSessionsAction` fell through unfiltered if `STUDENT_VIEWER` lacked `studentId`. | **TESTED** *(Batch 2: 5/5 PASS)* | Verified `STUDENT_VIEWER` denied on cohort & session details; unlinked fails closed (`UNLINKED_STUDENT`); linked retains own summary. |
| **SEC-04** *(Finding 4)* | Low–Med | `src/lib/actions/search.ts` | Student search isolation & staff directory visibility. | **TESTED** *(peer search blocked; `employeeId` policy open)* | Batch 2 verified `STUDENT_VIEWER` cannot enumerate peer PRNs. Owner to confirm whether `employeeId` should be hidden from students. |
| **SEC-05** *(Finding 5)* | **HIGH** | `src/lib/actions/attendance.ts` | Critical `if (!assignment && dto.facultyId !== user.staffId)` bypass allowed any faculty member to record attendance for unassigned classes by passing own `staffId`. Missing `academicYearId` & `semesterId` validation. | **TESTED** *(Batch 2: 4/4 PASS, 0 DB writes on denied)* | Spoofed `facultyId` cross-year, unassigned division, and subject/semester mismatch all denied with **0 DB writes**; assigned active-year write succeeded. |
| **SEC-06** *(Finding 6)* | Med–High | `src/lib/dal/examRepository.ts` | `recordStudentMarks` checked faculty `staffId` against `subject.teachingAssignments` without matching `academicYearId` or student's enrolled `divisionId`. | **TESTED** *(Batch 2: 4/4 PASS, 0 DB writes on denied)* | Cross-year, cross-division, and student mark writes denied with **0 DB writes**; assigned `divA` active-year write succeeded. |
| **SEC-07** *(Finding 7)* | **HIGH** | `scripts/provision_targeted_accounts.ts` | Hardcoded plaintext passwords and emails committed in `e1d41af` (present on `origin/main`). | **PARTIALLY VERIFIED** *(sanitized ≠ rotated)* | Working tree replaced all 4 literals with fail-closed `process.env` lookups. **Rotation required:** treat old credentials from `e1d41af` as compromised and rotate wherever reused. Git history intentionally **not** rewritten. |
| **SEC-08** *(G62-01)* | **HIGH** | `src/lib/actions/profilePhotos.ts` + `programmeScope.ts` | All 3 student photo actions lacked `requireScopedStudent` for `ACADEMIC_ADMIN`. | **TESTED** *(Batch 2: 6/6 PASS)* | Verified HOD allowed in-scope `BSCIT`, denied out-of-scope `BSC-HS` (state & verify — status unchanged); student self-only; unlinked fails closed; admin allowed. |

---

## Data Integrity & Functional Defects

| ID | Severity | Area | Issue | Status |
| --- | --- | --- | --- | --- |
| **DEF-01** *(G62-02)* | High | `src/lib/dal/feeRepository.ts` | Invoice issuance allowed structure year != enrolment year. | **TESTED** *(Batch 2: rejected with 0 DB writes)* |
| **DEF-02** *(G62-03)* | High | `src/lib/dal/studentRepository.ts` | Single-student progression bypassed cohort/result gates. | **IMPLEMENTED** (fixed G.6.3; E2E pending) |
| **DEF-03** *(G62-04)* | Med | `src/app/page.tsx` + `policySummary.ts` + `ExecutiveOverview.tsx` | Policy query failure silently reported as `{ 0, 0, 0 }`. | **TESTED** *(G.7.1: `4/4` unit tests; G.7.2: `PARTIAL`/`UNAVAILABLE` banner wired into `ExecutiveOverview.tsx`, hidden when `OK`)* |
| **DEF-04** *(G.5.4.3)* | High | `src/lib/dal/feeRepository.ts` | Historical invoice descriptions derive from live `FeeHead`; amounts stored as `Float`/JS `Number`; no immutable snapshot or reversal workflow. | **BLOCKED** (awaiting `D01–D10` approval) |
| **DEF-05** | Med | `package.json` + `scripts/run_safe_package_test.mjs` | All 7 `npm run test:*` scripts previously invoked legacy runner hard-coding protected `prisma/isolated_test.db`. | **TESTED** *(Batch 3: repointed to safe wrapper; fails closed with `exit 2` when `CAMPUSOS_DISPOSABLE_DB` missing)* |
| **DEF-06** | Med | `src/components/modules/timetable/TimetableView.tsx` | Previous `slotChoices`/`IdentityPhoto`/`formatMinutesToTime` drop fixed in G.6.10 (`tsc`/`eslint` exit `0`). | **PARTIALLY VERIFIED** (needs Brave click-through) |
| **DEF-07** | Low–Med | `src/components/modules/help/` | Help & Support is static UI only (no ticket persistence). | **OPEN** (v1 scope decision) |
| **DEF-08** | Low | `src/lib/actions/facilities.ts`, `reports.ts`, `ReportsView.tsx`, `FacilitiesView.tsx` | Missing booking cancellation action/UI; missing Faculty/Workload & Placement reports/UI; duplicate action name. | **TESTED / DEFERRED** *(Batch 3 + G.7.2: action renamed to `getFacultyAssignmentWorkloadReportAction`, both report tabs + formula-safe CSV exports wired in `ReportsView`. Per **G.7.3**, Resource Booking UI including the Cancel modal was removed from `FacilitiesView.tsx` and marked **DEFERRED**; backend cancellation guard & schema remain preserved.)* |
| **DEF-09** | Low | `public/images/campus-illuminated-sign.png` | Low native resolution (`810×594` px). | **OPEN** (awaiting `>= 1600px` asset from owner) |
| **DEF-10** | Low | Repo hygiene | `216` uncommitted entries, `80+` untracked milestone docs, 2 reference ZIPs & `"ui ux reference` folder in root. | **OPEN** (clean up before any GitHub push) |
