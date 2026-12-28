# G.6.3 Core integrity corrections

## Status

**PARTIALLY VERIFIED / BLOCKED.** The financial and academic integrity checks below passed on synthetic data. Full acceptance of the programme-access work has not been established. G.5.4.3 remains OPEN / PARTIALLY VERIFIED. No production-readiness claim is made.

## Financial integrity

Invoice issuance previously did not establish that the fee structure and enrolment belonged to the same academic year. The issuance transaction now compares the persisted year IDs and checks programme, semester, division and the uniqueness of the active placement before allocating an invoice number. Existing invoices are not rewritten. The existing duplicate-invoice check and payment workflow remain in use.

## Academic progression

The individual path previously allowed progression without the cohort path's published-result checks. It now delegates to cohort progression, which checks the source and destination programme, next semester, division, academic year sequencing and the published result associated with the source enrolment. No new pass thresholds or exception policies were introduced. A rejected candidate retains the source enrolment.

## Files and scope

The milestone includes changes in `src/lib/dal/feeRepository.ts`, `src/lib/dal/studentRepository.ts` and `src/lib/services/academicProgressionService.ts`. The related application actions and repositories also contain programme-scope changes. The new shared file is `src/lib/auth/programmeScope.ts`.

Related files touched during this milestone include `src/lib/actions/academics.ts`, `attendance.ts`, `deletionRequests.ts`, `examinations.ts`, `fees.ts`, `placements.ts`, `reports.ts`, `search.ts`, `studentDocuments.ts`, `students.ts` and `timetable.ts` under the same actions directory. Related DAL files include `academicRepository.ts`, `assessmentDivisionRepository.ts`, `attendanceRepository.ts`, `examRepository.ts`, `placementsRepository.ts`, `reportsRepository.ts` and `timetableRepository.ts`. The student photo and document-download API routes were also touched. These files had existing working-tree changes; the complete Git diff includes work predating this milestone.

New test files are `tests/g6_3_fixture.py`, `tests/g6_3_core_integrity.test.ts` and `tests/g6_3_authenticated_actions.mjs`. The acceptance matrix is `docs/G6_3_REGRESSION_ACCEPTANCE_MATRIX.md`.

## Validation

The isolated synthetic database was `C:/Users/ADMIN/AppData/Local/Temp/campusos-g63-fb90261cf1744859bcb4e4fa20e975cb/g63_fixture.db`. The Prisma connection's database list was checked by the focused test. One Node test method passed, covering invoice validation, valid issuance, duplicate prevention, partial payment and progression acceptance and rejection. TypeScript with `--noEmit --incremental false` and focused ESLint passed. A separate isolated Next server was stopped after testing. No browser acceptance is claimed.

The authenticated action harness ran 15 named cases successfully. Its responses used HTTP 200 with application-level results. These cases do not establish full coverage of all access paths. Evidence was retained in the temporary application directory `C:/Users/ADMIN/AppData/Local/Temp/campusos-g63-1ef925a89f0d464fa973aa667642b47c/action-results-g63.json`.

## Protected database fingerprints

The following SHA-256 values matched before and after testing. Only file hashes were read; the tests used the fresh temporary database.

| File | Before and after |
| --- | --- |
| `prisma/dev.db` | `BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443` |
| `prisma/isolated_dev.db` | `CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658` |
| `prisma/isolated_test.db` | `C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833` |
| `prisma/g4_1_academic_disposable.db` | `7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB` |
| `prisma/g4_8_integration_runtime.db` | `BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A` |

## Remaining work

Full programme-access acceptance remains outstanding. The configured programme rules are provisional development assumptions. Dashboard query failure handling, invoice snapshots and migrations, examination publication, portal identity isolation and broader reporting remain deferred. No schema, migration, environment or dependency changes were made for this milestone. No commit, push or deployment was performed. The separate upgrade worktree was not used.

The next step is to complete the remaining access acceptance before declaring G.6.3 complete, then prioritize examination publication and portal identity work.

## Resume verification

The repository is still on `main` at `52719a471e58fb7945824fbb3d9688e2d727708d`. The working tree contains extensive pre-existing changes. The earlier milestone report identifies the G.6.3 files, but a complete pre-milestone file snapshot is unavailable, so individual hunks in shared dirty files cannot reliably be attributed. No source files were changed during this resumed verification.

The financial and academic portion of the existing test was run from the isolated application copy with a newly created synthetic database at `C:/Users/ADMIN/AppData/Local/Temp/campusos-g63-8104526497ce4a41b571951cd7f3e211/g63_fixture.db`. The copy of the relevant financial and academic source, database initializer and schema matched the repository by SHA-256. The test checked Prisma's actual database path before exercising the repositories. One test method passed. The temporary copy excluded the role-scope assertions; the original repository test was preserved. Initial test launches failed before execution due to a missing temporary helper and an invalid Windows ESM path. Copying the existing helper to the temporary project resolved the launch issue.

TypeScript (`tsc --noEmit --incremental false`) and ESLint on the three financial and academic source files passed. No server was started in this resumed pass. The earlier 15 authenticated cases are historical evidence only and were not rerun. Full authorization acceptance remains BLOCKED. No access-control testing or remediation was performed in this resumed pass.

The five protected database file hashes were checked before and after this test and matched the values in the table above. No protected database connection was opened. No schema, environment, dependency or Git state changes were made by this pass.

## G.6.4 handover

G.6.3 remains PARTIALLY VERIFIED / BLOCKED. The authorized reviewer should use `src/lib/auth/programmeScope.ts`, the related student, finance, attendance, examination and reporting actions and repositories, and `tests/g6_3_authenticated_actions.mjs` and `tests/g6_3_core_integrity.test.ts`. The previous run reported 15 authenticated cases. Remaining evidence should cover the provisional allowed and excluded programmes, historical placements, indirect reads and mutations, document and photo access, deletion restrictions and administrator behaviour. Record actual results separately; the historical cases do not establish complete acceptance.
