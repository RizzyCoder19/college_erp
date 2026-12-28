# G.18.2-R1 — Targeted Security Regression Report

**Status: PARTIALLY VERIFIED**

This report records focused backend checks for the authorization gaps carried
forward from G.18.2. It does not establish manual browser acceptance.

## Scope and preservation

- Repository branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- Working-tree inventory before R1: 90 tracked changes and 254 untracked files
  (344 entries total). Current inventory after the R1 test and report additions:
  90 tracked changes and 257 untracked files (347 entries total).
- Canonical database: `prisma/dev.db`
- SHA-256 before: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`
- SHA-256 after: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`

The targeted test verified its resolved database path, process-level
`DATABASE_URL`, `APP_ENV=test`, and Prisma `PRAGMA database_list` before
calling actions. The database was newly created under the operating-system
temporary directory. The test did not use the canonical database.

Existing repository changes were preserved. No Git history operation, commit,
push, deployment, schema change, migration, or environment-file change was
performed. The pre-existing 90 tracked modifications remain present. The
independently modified count does not identify ownership of every pre-existing
working-tree change.

## Confirmed gaps and corrections

### Faculty dossier payload

A synthetic student assigned to the test faculty member had a permitted current
enrolment and intentionally populated restricted data: a fee invoice, receipt
with transaction reference, verified identity document, and completed
historical enrolment in another division. The administrator control received
these fixture records. The faculty dossier returned the assigned current
enrolment while returning no finance invoices, receipts, attendance records,
assessment entries, or document summary. The test also searched the serialized
faculty response for every sensitive marker and found none.

The faculty direct student-record action likewise returned only the assigned
enrolment and no fee invoices. Separate direct document and fee-ledger actions
were denied. These results verify the tested payload boundary. They do not
cover every document download route, photograph route, or faculty dataset.

### Forged directory scope filters

Faculty supplied another faculty member's division, student IDs, and
programme-related scope fields. The action returned only the synthetic student
in the caller's assigned division. Its nested enrolment payload contained only
the assigned division, omitting a deliberately seeded historical enrolment
from another division. A mismatched programme/division filter returned no
students.

HOD supplied excluded-programme and excluded-student scope fields. The action
returned only students in its existing provisional code scope, and included
enrolments were checked against that scope. A filter explicitly requesting the
excluded BSC-HS fixture returned an empty list.

These tests establish behavior for the `getStudentsAction` path and the named
fields. They do not prove that every action or repository function in the ERP
rejects every possible client-supplied scope property.

### Mutation boundary

Denied faculty updates, student peer updates, HOD updates to an excluded
programme, and HOD/student deletion requests were checked against before-and-
after snapshots of students, enrolments, invoices, receipts, and documents.
No persisted state changed. An authorized administrator update of a synthetic
student succeeded and its new value was read back from SQLite.

No broader role policy was introduced. The existing provisional HOD scope
remains provisional.

## Exact targeted test results

Database: `C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-eee7c11262d64a45a4a2616da88e2efc\g63_fixture.db`

Evidence JSON: `C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-eee7c11262d64a45a4a2616da88e2efc\r1-results.json`

The run executed **16 checks, 16 passed, 0 failed**:

| Test | Result |
|---|---|
| `admin-populated-control` | PASS |
| `faculty-assigned-dossier-payload` | PASS |
| `faculty-direct-record-payload` | PASS |
| `faculty-private-document-denied` | PASS |
| `faculty-private-ledger-denied` | PASS |
| `faculty-forged-directory-scope` | PASS |
| `faculty-forged-programme-filter` | PASS |
| `hod-forged-directory-scope` | PASS |
| `hod-excluded-programme-filter` | PASS |
| `faculty-update-denied` | PASS |
| `student-peer-update-denied` | PASS |
| `hod-excluded-update-denied` | PASS |
| `hod-delete-denied` | PASS |
| `student-delete-denied` | PASS |
| `admin-update-persists` | PASS |
| `sqlite-integrity` | PASS |

Persisted sessions were created through the application session code for
`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, and `STUDENT_VIEWER`.
The 16 checks used all four roles. Every denied mutation compared the stated
before-and-after table snapshots.

The earlier G.18.2 evidence file records 60/60 checks. That earlier run was not
repeated as part of R1. R1's test suite is the 16 checks listed above.

## Static validation

- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` — **PASS**, exit 0.
- Focused ESLint: `node node_modules/eslint/bin/eslint.js src/lib/actions/students.ts src/lib/actions/faculty.ts src/lib/actions/attendance.ts src/lib/actions/timetable.ts src/lib/dal/studentRepository.ts` — **PASS**, exit 0.
- Targeted test: `node node_modules/tsx/dist/cli.mjs tests/g18_2_r1_security.test.ts` with verified process environment and disposable DB — **PASS**, 16/16.

The first TypeScript run found a faculty return-type mismatch and missing
success-data narrowing in the existing G.18.2 test. The faculty action's
failure return was made explicit, and assertions were narrowed. The final
TypeScript run passed. An initial R1 test launch also failed because the
PowerShell-formatted preload path lost its separators. A fresh isolated run
with a normalized preload path passed; no test assertion was weakened.

## Files changed in R1

Application:

- `src/lib/actions/faculty.ts` — made the faculty missing-profile error return
  conform to the action's union shape, fixing the TypeScript error without
  changing access policy.
- `src/lib/dal/studentRepository.ts` — filtered directory enrolments by
  server-derived allowed division IDs as well as HOD programme scope.

Tests:

- `tests/g18_2_authenticated_acceptance.ts` — added explicit success-data
  narrowing to four existing assertions so the repository TypeScript check can
  validate the test harness.
- `tests/g18_2_r1_fixture.py` — creates a fresh synthetic fixture with a
  second faculty assignment, an out-of-scope historical enrolment, and marked
  synthetic private fee/document data.
- `tests/g18_2_r1_security.test.ts` — exercises the payload, nested enrolment,
  forged-filter, mutation, administrator-control, and SQLite integrity checks.

Living documentation:

- `docs/campusos_real_erp_blueprint_and_roadmap.md` — dated R1 result addendum.
- `CAMPUSOS_PRODUCT_AUDIT.md` — dated R1 result addendum.
- `docs/G18_2_R1_SECURITY_REGRESSION_REPORT.md` — this evidence report.

The G.18.2 application changes in `students.ts`, `attendance.ts`,
`timetable.ts`, `faculty.ts`, and `studentRepository.ts` were already
working-tree changes before R1. R1 made the described TypeScript correction
in `faculty.ts` and the nested-directory relation filter in
`studentRepository.ts`; the earlier changes remain uncommitted and were not
replaced.

## Remaining gaps

- No browser, Chrome, Playwright, screenshot, or manual acceptance was
  performed in R1.
- No live HTTP test exercised the server-action transport, direct API routes,
  document download, or photo access.
- Faculty dossier assertions cover the populated synthetic records and fields
  in this fixture, not every possible sensitive relation or historical record.
- Forged-filter checks cover student-directory action parameters, not all
  client-controlled filters across every module.
- Role and permission policy still requiring institutional confirmation,
  including individual HOD-to-programme authority, remains unresolved.
- No claim is made that the full G.18.2 matrix is closed.

## Verdict

**G.18.2-R1: VERIFIED for the 16 named automated backend checks and listed
static validation. Overall G.18.2 remains PARTIALLY VERIFIED** because browser
acceptance and broader route coverage remain untested.

## Browser acceptance addendum — 2026-12-27

This addendum records a manual authenticated walkthrough after the original R1
run. It does not change the historical statement above that browser acceptance
was not performed during the original R1 test run.

### Isolation and identities

- Preview URL: `http://127.0.0.2:3000` (isolated preview process PID 5644).
- The main ERP remains separately bound at `127.0.0.1:3000` (PID 19324).
- The preview uses a disposable synthetic SQLite fixture under
  `C:\Users\ADMIN\AppData\Local\Temp\campusos-g63-449d92db24e54c3b935898c385006532\g63_fixture.db`.
- Four authenticated roles were observed: `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`,
  `FACULTY_MEMBER`, and `STUDENT_VIEWER`. Test accounts and data were
  synthetic. Passwords are intentionally omitted.
- The canonical database SHA-256, read through a read-only shared file handle
  after the walkthrough, is
  `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`, equal
  to the recorded baseline. The preview was bound to the separate temp
  database; no browser test was directed at `prisma/dev.db`.

### Observed browser results

| Role | Pages / actions observed | Result and limitation |
|---|---|---|
| `SYSTEM_ADMIN` | Existing authenticated session; dashboard, Students directory, cleared directory filters, synthetic student dossier | Dashboard and dossier rendered. Clearing filters showed 10 synthetic students. The initial BSCIT filter showed 0 of 10. The synthetic student named “Synthetic Student BSCIT” is placed in BSCCS, so this fixture is not internally coherent for programme/result reconciliation. |
| `ACADEMIC_ADMIN` | Fresh login; dashboard; Students directory; in-scope `stu3` dossier; excluded BSC-HS `stu5` direct dossier URL | Login and pages rendered. Directory displayed five records matching the preview’s provisional HOD code scope (ADM, TC, BSCDS-AI, BSCIT, BSCCS); the excluded BSC-HS direct request rendered “Institutional Access Restricted.” The in-scope dossier displayed fee, document, and examination summaries. The HOD dashboard nevertheless displayed institution-wide totals of 10 students across 10 programmes. This is inconsistent with the directory scope and is a confirmed scope-review finding; it was not changed here. Individual HOD assignments remain provisional. |
| `FACULTY_MEMBER` | Fresh login; faculty portal; assigned class overview and roster; direct `/modules/students/stu3` request | Portal rendered one BSCIT assignment and its one-student roster (`TEST-P3`). The direct dossier route rendered the branded 404 page, so a faculty dossier view was not established in the browser. R1’s separate authenticated backend checks remain the evidence for the restricted assigned-student payload. |
| `STUDENT_VIEWER` | Fresh login; student portal; fee ledger and receipt; documents; examinations; query `studentId=stu4`; direct peer dossier URL | Portal rendered the logged-in synthetic student (`TEST-P3`), one ₹100 invoice, ₹25 paid, ₹75 outstanding, one receipt, and one verified synthetic document. The results tab displayed one published result and no draft result. Supplying `studentId=stu4` did not change the displayed identity or records. Direct `/modules/students/stu4` rendered the branded 404 page rather than peer data. |

The synthetic preview contains a cross-module mismatch: the logged-in person
named “Synthetic Student BSCIT” is shown with current BSCCS placement, while
the published examination is labelled BSCIT. This is fixture-level evidence
and must not be interpreted as a production record finding. The existing
automated R1 report’s 16/16 results remain separate from this browser
walkthrough.

### Screenshots

Screenshots were retained outside the repository at:

- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\admin-dashboard.png`
- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\faculty-portal.png`
- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\hod-dashboard-scope.png`
- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\hod-bschs-denied.png`
- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\student-published-result.png`
- `C:\Users\ADMIN\AppData\Local\Temp\campusos-g18-r1-browser-evidence\student-documents.png`

### Browser verdict

**PARTIALLY VERIFIED.** Authenticated navigation and representative role
boundaries were observed for all four roles. The HOD dashboard scope, faculty
assigned-dossier browser route, complete document/photo download boundaries,
all module actions, and broader route coverage remain unresolved or untested.
No application source or database was modified during this walkthrough.
