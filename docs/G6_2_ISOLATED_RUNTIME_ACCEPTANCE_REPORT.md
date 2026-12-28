# G.6.2 Isolated Runtime Acceptance

**PARTIALLY VERIFIED / BLOCKED.** The isolated application and several backend workflows ran. Full authenticated visual acceptance and all critical workflows remain incomplete. This is an acceptance audit, not implementation approval. See the workflow matrix and defect register for evidence and scope.

## Baseline and isolation

Repository `G:\rpihm-campusos`, branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`. Baseline `git status --porcelain=v1 -uall` contained 195 entries, including existing tracked and untracked work. The approximately 192 entries quoted by G.6.1 are not an exact comparable inventory. HEAD matches its reported baseline; the origin of individual dirty changes cannot be established from HEAD alone.

Read the three G.6.1 reports, project instructions, package and schema configuration, authentication and relevant repositories and scripts. Existing test runners were not assumed safe. In particular, the regression runner targets a protected database and the finance test copies a protected database, so neither was executed. No seed or migration was applied to a project database.

Created a new temporary application copy and synthetic database at `C:\Users\ADMIN\AppData\Local\Temp\campusos-g62-8f6c14747e6e4b77bb1c95828d7f01f9\g62_fixture.db`. The copy contains application source, configuration and dependencies, without `.env` or operational database contents. Prisma generated SQL from the copied schema using `migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`; Python SQLite applied it only to the new file. `fixture.py` supplied fictional accounts and records. No external services were used. The project database files were never connected to or copied.

Started Next.js 16.4.6 with `next dev --webpack` in the temporary copy, on `127.0.0.1:3027`, using process-level `DATABASE_URL=file:C:/Users/ADMIN/AppData/Local/Temp/campusos-g62-8f6c14747e6e4b77bb1c95828d7f01f9/g62_fixture.db`, `APP_ENV=test` and temporary private storage. No `.env` edits. The launched listener was PID 29540 at the last inspection. The audit server was stopped after testing; existing listeners on 3000 and 3018 were not stopped or used for acceptance. Node 24.19.0, Prisma 5.22.0, Python 3.12.10 were observed.

An independent Prisma client using the same explicit datasource returned the exact file through `PRAGMA database_list`, read three initial students and one initial invoice, and checked the schema. Authenticated server actions on the isolated preview wrote synthetic records subsequently read through that same database. This establishes the isolated preview's effective data path through configuration and persisted outcomes; no in-process diagnostic endpoint was added. The temporary fixture has four synthetic students after registration. Final `PRAGMA integrity_check` returned `ok` and `foreign_key_check` returned no rows.

## Browser and runtime evidence

Four synthetic roles logged in successfully. The in-app browser authenticated as the test administrator and displayed the student register with four synthetic records, opened `stu0`'s dossier, and showed the Fees & Ledger tab with ₹100 demand, ₹40 paid and ₹60 outstanding for the then-selected academic year. Browser navigation retained the session. The isolated preview's browser console reported image sizing/position warnings for the sign and logo. A screenshot returned a blank frame, so it is not visual evidence. Brave's existing window could not be captured reliably. Desktop accessibility inspection is partial, and mobile visual acceptance and screenshots are **BLOCKED**. No visual-quality PASS is claimed. No real institutional account was used.

HTTP route checks used synthetic sessions. Unauthenticated protected routes redirected to `/login` with 307. Student/faculty cross-portal and unauthorized module routes returned 404, and an unknown module returned 404. These are actual observed responses, not a claim of HTTP 403. Logout invalidated the tested student session and subsequent protected access redirected to login. All listed administrative module routes returned 200, which proves route reachability only.

The action harness submitted real Next server actions with session cookies to an available permitted route. Some initial requests returned 409 `Server Action unavailable` because the route did not contain the action. These are harness limitations, not permission-denial passes. Subsequent tests used routes containing the action. An initial notice request on a denied route likewise does not count as UI acceptance. Browser checks and backend checks are separated in the matrix.

## Protected file evidence

SHA-256 values below are file hashes only, obtained without opening a database connection. The first four match their pre-test values. The fifth was locked for the initial hash attempt; a shared-read hash was obtained during testing and matched at the end. Its pre-test hash is therefore unavailable.

| File | Before | After |
|---|---|---|
| `prisma/dev.db` | `BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443` | same |
| `prisma/isolated_dev.db` | `CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658` | same |
| `prisma/isolated_test.db` | `C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833` | same |
| `prisma/g4_1_academic_disposable.db` | `7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB` | same |
| `prisma/g4_8_integration_runtime.db` | unavailable before testing; during `BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A` | `BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A` |

No application source, schema, migration, environment or dependency changes were made. No Git mutation or deployment was performed. The temporary evidence remains in the directory above, including `workflow-results.json`, `extended-results.json`, `exam-results.json`, `supplement-results.json`, `edge-results.json`, `attendance-results.json`, `more-results.json`, and `reconcile.py`. The fixture and harness are retained for review; the original source files in the repository were not used as a runtime write target.

## Exit assessment

Runtime isolation and representative backend workflows passed within the stated limitations. The provisional HOD scope and invoice academic-year relationship failed; single-student progression also accepted a cross-programme destination. Browser visual acceptance, export coverage, exhaustive role/workflow checks and examination compilation/publication remain incomplete. G.5.4.3 remains **OPEN / PARTIALLY VERIFIED**. No fixes were applied. Prioritize the confirmed defects in the register before expanding features.
