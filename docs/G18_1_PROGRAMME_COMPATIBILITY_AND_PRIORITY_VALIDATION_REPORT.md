# G.18.1 — Programme compatibility and priority validation

## Outcome

PARTIALLY VERIFIED. Existing programmes remain in place. BSCIT, BSCDS-AI and BSCCS are validation priorities, with no new programme allowlist. Focused synthetic repository tests, TypeScript and focused lint passed. Full authenticated, cross-module acceptance remains outstanding.

## Baseline and protection

Branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`. Initial porcelain inventory contained 89 tracked changes and 242 untracked entries (331 total). Existing changes were preserved. The report and new test add two untracked entries, giving 333 expected entries before any external changes. Git status may group untracked directories unless `--untracked-files=all` is used.

`prisma/dev.db` SHA-256 before and after `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`. Programme inventory used a read-only immutable SQLite connection with `query_only`, after checking for sidecars. No institutional records were copied or modified. The four previously named protected database paths were absent in the repository at final inspection. No PostgreSQL connection, schema, migration, environment or dependency change was made. No commit, push or deployment was performed.

## Programme inventory

Counts below are aggregate observations from the canonical database, not institutional approval. All listed rows have status ACTIVE; this status alone does not establish current institutional authority. Enrolled counts refer to `ENROLLED` rows across years.

| Code | Priority | Enrolments | Enrolled | Semesters | Fee structures | Applications |
|---|---|---:|---:|---:|---:|---:|
| BSCIT | Yes | 2 | 2 | 6 | 0 | 0 |
| BSCDS-AI | Yes | 6 | 5 | 6 | 2 | 0 |
| BSCCS | Yes | 1 | 1 | 6 | 0 | 0 |
| BA-CUL | No | 2 | 2 | 6 | 0 | 0 |
| BSC-HS | No | 2 | 2 | 6 | 0 | 0 |
| DIP-BC | No | 1 | 1 | 2 | 0 | 0 |
| DIP-FP | No | 0 | 0 | 2 | 0 | 0 |

`Programme.code` is a unique string in `prisma/schema.prisma`, not a fixed enum. `ADM` and `TC` remain in the provisional HOD code list but were not present in this database inventory. No records were reclassified. Other code examples in mock data and the curriculum manifest do not establish operational programmes.

## Corrections

- `src/lib/utils/admissionsFunnel.ts` separates strategic priorities from eligibility. `src/lib/dal/admissionsRepository.ts` resolves actual programme IDs, checks scope, and requires an ACTIVE programme for new applications. Existing application history remains available subject to role scope. An out-of-scope client filter cannot replace the HOD predicate.
- `src/lib/auth/programmeScope.ts` now rejects nonexistent programme IDs even for unrestricted roles. The existing provisional HOD list is unchanged.
- `src/lib/dal/leaveRepository.ts` binds self-submission to the linked profile, resolves a unique enrolled student placement for the selected year, rejects mismatched programme IDs and requires verified scope for HOD submission/review. Filters intersect role predicates. Faculty review requires a linked staff identity and teaching relationship. Unscoped faculty leave authority remains unresolved.
- Admissions headings in `StudentsView.tsx` and `AdmissionsFunnelPanel.tsx` no longer imply a three-programme restriction. The form obtains options from the server.

## Module assessment

The following is source inspection unless otherwise indicated. The three priority programmes use the same relational paths. A missing fee structure or application in the aggregate inventory limits real-data acceptance; no synthetic records were inserted into the canonical database.

| Area | Finding and evidence | Remaining verification |
|---|---|---|
| Students and enrolment | `studentRepository.ts`, `actions/students.ts` use placement and scope checks | Transfers, direct actions and all three programmes end-to-end |
| Admissions | `admissionsRepository.ts` resolves programme and destination division/semester; focused synthetic test accepts BSC-HS for admin and denies HOD | Full conversion and all role paths |
| Staff and assignments | `facultyRepository.ts`, `portalFaculty.ts` use staff/teaching links | Cross-department management authority |
| Academic structure | `academicRepository.ts`, `programmeScope.ts` traverse programme, semester and division | Historical and ambiguous placement journeys |
| Timetable and attendance | `timetableRepository.ts`, `attendanceRepository.ts` use academic relationships and scoped reads | Full write and finalisation journeys |
| Examinations | `examRepository.ts`, `assessmentDivisionRepository.ts`, `resultCompilationService.ts` implement lifecycle operations | Programme-specific publication and official policy acceptance |
| Finance | `feeRepository.ts`, `actions/fees.ts` check structure/enrolment and scope | Payment, reconciliation and historical snapshot limitations remain |
| Notices | `noticesService.ts` supports audience targeting | Campus-wide publishing authority needs confirmation |
| Leave | `leaveRepository.ts` now validates identity and programme links; synthetic repository checks passed | Staff leave approval authority and historical unlinked requests |
| Reports and dashboard | `reportsRepository.ts`, `actions/reports.ts` use scoped data paths | Reconcile every metric across programmes and roles |
| Portals and documents | `portalStudent.ts`, `portalFaculty.ts`, student document and photo routes use linked identities or guards | Authenticated direct downloads, indirect access and browser acceptance |

## Authorization and compatibility

`getProgrammeScope` in `src/lib/auth/programmeScope.ts` still obtains HOD scope from the shared provisional list ADM, TC, BSCDS-AI, BSCIT, BSCCS, then derives students from a unique current enrolled placement with consistent semester/division relationships. This is not per-account authority. Other programmes remain supported for unrestricted administration, but HOD access to them is not automatically granted. `roles.ts` defines role permissions and `session.ts` resolves linked student/staff identity. No reliable approved per-account HOD programme mapping was established. Individual scope assignment requires institutional confirmation and an authoritative mapping before broad permissions can be replaced safely.

The priority programme inventory and scoped test cover shared mechanisms, not every role/action combination. In particular, direct authenticated exports, downloads, cross-department mutations and all programme-specific journeys remain NOT TESTED. The previous provisional HOD list is not certified as institutionally approved.

## Test evidence

- Fresh synthetic fixture `C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-885bb52072ba42aa86f2f460192a796a\g63_fixture.db`, generated from offline Prisma schema SQL and `tests/g6_3_fixture.py`. The guarded `scripts/run_g7_disposable_tests.mjs` supplied process-level `APP_ENV=test` and `DATABASE_URL`; the new test checks the actual database path before writing. A temporary Node bootstrap avoided a host `os.userInfo` failure in the test loader. No application runtime was started.
- `tests/g18_1_programme_compatibility.test.ts` passed. It checks admin and HOD programme resolution, non-priority admission, forbidden and missing IDs, no extra applications, linked leave identity, mismatched programme rejection, audit creation and denied unlinked faculty review. These are repository tests, not authenticated browser tests.
- `tests/v1_expansion_domain_lifecycle.test.ts` passed 5/5 internal checks. Its former three-programme exclusion assertion was updated to match the explicitly revised compatibility requirement.
- Node test runner reported 2 test entries passed, 0 failed. `tsc --noEmit --incremental false` passed. Final focused ESLint returned 0 errors and 5 existing warnings in `StudentsView.tsx` (unused variables and effect state updates).
- Final Git inventory contained 89 tracked changes and 244 untracked entries, 333 total. Branch and HEAD were unchanged. The canonical hash above was rechecked after the final tests.

## Remaining decisions and next work

1. Confirm individual HOD programme and department assignments and an authoritative source. Do not infer authority from a designation or grant all priority programmes automatically.
2. Confirm faculty/staff management and leave approval boundaries, including records without a verified staff or programme link.
3. Confirm campus-wide and cross-programme notice publishing authority.
4. Next technical batch should exercise authenticated positive/negative actions, exports, downloads and indirect lookups for each priority programme and representative other programmes using fresh disposable fixtures. Assert rejected mutations leave no writes. Keep missing policy decisions blocked and preserve historical records.
