# G.18.2-R2 — HOD Dashboard Scope and Fixture Integrity

**Status: PARTIALLY VERIFIED**  
**Date:** 27 December 2026

## Scope and baseline

This batch investigated the dashboard data flow for `ACADEMIC_ADMIN` (the
existing provisional HOD role) and corrected the synthetic G.18.2 fixture. It
did not change the provisional programme list or assign programmes to
individual HOD accounts.

- Repository: `G:\rpihm-campusos`
- Branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- Before R2: 90 tracked changed paths, 257 untracked files, and 347 status
  entries. Final: 90 tracked changed paths, 260 untracked files, and 350 status
  entries. The three added untracked files are the new scope helper, targeted
  test and R2 report; no prior status entry disappeared.
- Canonical database: `prisma/dev.db`
- SHA-256 before: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`
- SHA-256 after: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`

The test database was freshly generated from the Prisma SQLite datamodel as
SQL, then populated with the existing G.6.3/G.18.2 synthetic fixture and new
scope markers. No database URL for the canonical database was used. The test
verified the resolved file path and `PRAGMA database_list` before assertions.

## HOD dashboard query trace

The root dashboard is a server-rendered route in `src/app/page.tsx`. It reads
the authenticated user, performs Prisma queries on the server, and passes the
results to `ExecutiveOverview`. That component does not issue independent
database/API requests for these dashboard metrics. Before this correction,
the student directory used `getProgrammeScope`, but nearly all dashboard
aggregations queried institution-wide records.

| Dashboard data | Before R2 | R2 server-side scope |
|---|---|---|
| Student, programme, division totals | Institution-wide | Scoped student IDs, programme IDs, and divisions under scoped programmes |
| Enrolment breakdown and integrity diagnostics | Institution-wide | Same provisional programme/student boundary as the directory; semester labels are drawn only from scoped programmes |
| Staff total and department distribution | Institution-wide | Staff with a teaching assignment in the selected year and a division under a scoped programme |
| Invoice demand and pending invoices | Year-filtered only | Student, fee-structure programme, and enrolment must be in scope; selected academic year remains applied |
| Receipt totals, recent receipts, and collection graph | Year-filtered only | Receipt's invoice must satisfy the same student/programme/enrolment scope; selected year remains applied |
| Assessment submissions | Year-filtered only | Component subject's semester programme must be in scope; selected year remains applied |
| Published result total and recent result payload | Year-filtered only; names and PRNs were included | Student must be in the current scoped student set and result semester programme in scope; selected year remains applied |
| Attendance sessions and status breakdown | Year-filtered only | Session semester programme and student must be in scope; selected year remains applied |
| Exam session count | Year-filtered only | Session has an assessment component in a scoped programme or a result for a scoped student/programme |
| Pending student deletion requests | Institution-wide | Student deletion requests whose target is in the scoped student set |
| Published notices and recent notice activity | Institution-wide | Campus-wide, student-wide and faculty-wide notices remain visible; programme/department-targeted notices must match scoped programme departments |
| Policy summary | Institution-wide | Remains a governance-level summary of policy status; it contains policy counts, not student, fee, result or attendance records |
| V1 operational summary | Actor-aware loader | Existing `loadV1OperationalSummaryForActor` is retained |

`getProgrammeScope` remains the source of the existing provisional HOD codes
(`ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`) and currently valid student
placements. No institution-wide visibility was removed from `SYSTEM_ADMIN`.
If the current year or HOD scope cannot be resolved unambiguously, the page
shows a fail-closed scope-unavailable message and does not issue dashboard data
queries.

### Exposure finding

The reported discrepancy was a genuine scope defect. The previous HOD
dashboard exposed institution-wide student/programme/staff counts, finance
aggregates and receipt activity (including names), published result metrics
(including names and PRNs), attendance metrics, exam counts and deletion
request counts. Programme-targeted notices were not distinguished from
institution-wide notices. No client-side unrestricted data fetch caused the
leak; the server supplied unfiltered data as props.

## Fixture inconsistency and correction

`tests/g18_2_r1_fixture.py` added a completed `BSCCS` enrolment for the
synthetic student `stu3`, who is named for BSCIT. `StudentRepository` orders
dossier enrolments by `enrolledAt DESC` and treats the first row as the active
placement. The added row used the database's default enrollment timestamp,
which could tie or sort ahead of the intended BSCIT enrolment. That made a
completed historical row appear as the current placement while the published
result remained attached to BSCIT.

The fixture now creates an earlier synthetic academic year, explicitly dates
the BSCIT enrolment as latest and the completed BSCCS history as earlier, and
asserts SQLite integrity and current-placement/result programme agreement.
The historical record is retained as a cross-division boundary marker; no
canonical or institutional record was touched.

## Targeted verification

Fresh disposable database:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-a73691795c0b4a2c93c47500b711446d\g63_fixture.db`

Evidence JSON:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-a73691795c0b4a2c93c47500b711446d\g18-2-r2-results.json`

| Test | Result |
|---|---|
| `hod-core-counts-and-current-enrolments-scoped` | PASS |
| `hod-finance-aggregates-and-recent-receipts-scoped` | PASS |
| `hod-examination-metrics-and-recent-results-scoped` | PASS |
| `hod-attendance-and-staff-aggregates-scoped` | PASS |
| `hod-notices-and-deletion-requests-have-explicit-scope` | PASS |
| `system-admin-retains-institution-wide-dashboard-data` | PASS |
| `fixture-current-placement-and-published-result-agree` | PASS |
| `disposable-sqlite-integrity` | PASS |

**Result: 8/8 passed, 0 failed.** HOD fixture checks confirmed five scoped
students, five scoped programmes, ten divisions, and no outside-programme
receipt, published result, or finalized attendance record. Administrator
control checks confirmed institution-wide counts and access to the outside
fixture markers. SQLite `integrity_check` returned `ok`; `foreign_key_check`
returned no rows.

The synthetic HOD fixture covered `ADM`, `TC`, `BSCDS-AI`, `BSCIT` and `BSCCS`;
`BSC-HS` supplied the excluded student and finance/result/attendance markers.
The targeted command ran against the disposable path above with
`APP_ENV=test`, `G182_TEST_DATABASE_PATH` and a matching process-level
`DATABASE_URL`. The test checked `PRAGMA database_list` before queries.

The initial TSX launch failed before test execution with Node 24
`uv_os_get_passwd returned ENOMEM`. The runner was then launched with a
temporary preload that supplies a fallback only for TSX's username lookup.
The successful test run still verified the disposable database path and
Prisma `database_list`; no application or database settings were changed.

Static validation:

- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` — **PASS**, exit 0.
- Focused ESLint on the four changed TypeScript files: **PASS**, exit 0.
- ESLint reported one ignored-file warning only when the Python fixture was
  included in the TypeScript-focused command; Python is not configured as an
  ESLint input.

An initial TypeScript run found a result-union narrowing error and an optional
error-message type in the scope helper. Both were corrected; the final full
TypeScript run passed with exit 0.

## Files touched by G.18.2-R2

- `src/app/page.tsx` — use server-derived scope filters for dashboard queries;
  preserve administrator-wide queries and show a fail-closed message if HOD
  scope resolution fails.
- `src/lib/dashboard/dashboardScope.ts` — new query-filter builder based on
  the existing programme scope.
- `src/lib/dal/studentRepository.ts` — allow dashboard diagnostic and
  enrolment-breakdown methods to accept server-supplied scope filters.
- `tests/g18_2_r1_fixture.py` — correct current/history ordering and add
  outside-scope financial, result and attendance markers.
- `tests/g18_2_r2_dashboard_scope.test.ts` — new eight-case integration test.
- `CAMPUSOS_PRODUCT_AUDIT.md` and
  `docs/campusos_real_erp_blueprint_and_roadmap.md` — dated addenda recording
  the dashboard scope correction and evidence boundary.
- `docs/G18_2_R2_HOD_DASHBOARD_SCOPE_AND_FIXTURE_REPORT.md` — this report.

No schema, migration, environment, PostgreSQL, dependency, authentication
assignment, or canonical database change was made. The existing preview
process PID 5644 and the application on `127.0.0.1:3000` were not intentionally
used or altered. No browser automation was performed.

## Remaining limitations

- The HOD programme list remains a provisional code-based development scope;
  individual HOD-to-programme/department assignments still lack institutional
  confirmation.
- `SYSTEM_ADMIN` and HOD behavior was tested through the scope/query contract
  against a synthetic database, not through another authenticated browser
  walkthrough.
- Faculty and student dashboard redirects were not retested in this batch.
- Policy counts intentionally remain institution-wide governance aggregates;
  their role visibility has not been separately policy-approved here.
- This targeted test does not prove every dashboard/browser state or every
  module's authorization behavior.

## Final preservation inventory

Branch and HEAD remained `main` and
`52719a471e58fb7945824fbb3d9688e2d727708d`. Canonical `prisma/dev.db` SHA-256
remained equal to the recorded baseline above. PID 5644 was still present in
the final read-only process check; no preview or main application process was
stopped.
