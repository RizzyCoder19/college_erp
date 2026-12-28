# G.4.8 controlled integration report

## G.4.8.4 academic reconciliation

| Module | SQL | Repository | UI and filters | Result |
|---|---|---|---|---|
| Academics | 7 programmes, 34 semesters, 70 subjects, 531 enrolments | Programme details returned all 34 semesters, 70 subjects and 531 enrolments | Seven programme cards and first curriculum dossier opened. Semester and subject master tabs remain to be exhaustively checked. | PARTIAL |
| Timetable | 75 year-scoped, 15 unscoped legacy | 90 unfiltered, 75 for current year | Default programme/semester showed 15 slots. The year is now passed explicitly; legacy rows remain unmapped. Faculty and room filters are client-side. No separate subject filter was found. | PARTIAL |
| Attendance | 75 draft sessions, 1,308 marks; 6 finalized sessions, 16 marks | All 81 sessions returned, cohort subsets vary | Selected BA-CUL semester 1 Div B displayed 7 draft sessions. Summary now restricts to FINALIZED and selected academic year is passed to reads. | PARTIAL |
| Examinations | 4 sessions, 42 components, 80 persisted submissions, 1,180 entries | 4 sessions; planning has 38 components, 75 submissions and 1,176 entries | Four sessions and 83 calculated batches. The overview derives a batch per enrolled division per component, including missing submissions as draft. | PARTIAL |
| Calendar | 10 drafts, 4 published | Window and year scoped | December has no drafts; November shows one published event. Drafts fall in July (3), August (2), January (3), February (2). | PARTIAL |

Four pre-existing marks belong to the active DEMO-SEE-2026-ODD session. The G.4.3 planning session accounts for the other 1,176 entries, including 142 pending. Enrolment programme/semester/division and attendance-to-enrolment relationship checks found zero mismatches.

The attendance summary previously included drafts because it excluded only cancelled sessions. It now counts finalized sessions only. The timetable and attendance views now pass the selected academic-year ID to their read actions. No records were backfilled or finalized.

Browser evidence is under `docs/evidence/g4_8_4/`. Desktop and mobile page captures were obtained where loading completed. The mobile examination capture did not settle and remains unverified. Full filter and detail interaction coverage remains partial. Local runtime is available at http://localhost:3000 while the verification server remains running, using the isolated runtime copy.

## G.4.8.3 reconciliation

Facilities had no missing database records. The repository returns all records without an academic-year filter, the server action returns that overview, and the component sets its data after the action resolves. The initial null state used zero fallbacks in tab labels and chart empty states. The component now shows loading until data arrives, uses a dash in unloaded tab counts and handles rejected requests. No records were changed.

| Module | SQL count | Repository count | Settled UI count | Result |
|---|---|---|---|---|
| Facilities | 12 resources, 8 tickets, 20 pending | 12 / 8 / 20 | 12 / 8 / 20 | PASS |
| Academics | 7 programmes, 34 semesters, 70 subjects, 531 enrolments | Not separately measured | 7 programmes | PARTIAL |
| Timetable | 75 year-scoped, 15 unscoped legacy | 75 year-scoped | Selected cohort only | PARTIAL |
| Attendance | 75 draft sessions, 1,308 records; 6 finalized, 16 records | 75 draft sessions | Selected cohort: 7 drafts | PARTIAL |
| Examinations | 4 sessions, 42 components, 80 submissions, 1,180 entries | 4 sessions | 4 sessions, 83 batches | PARTIAL |
| Finance | 11 active structures, 357 invoices, 243 receipts | 11 active structures | 11 / 357 / 243 | PASS for these counts |
| Calendar | 10 draft and 4 published events | Not separately measured | December: 0 drafts | PARTIAL |
| Placements | 0 drives and applications | Not separately measured | 0 drives | PASS for empty state |

Facilities category distribution is 3 classrooms, 2 kitchen labs, 2 computer labs, 2 meeting rooms, and one each of auditorium, training restaurant and other. Ten resources are available and two are in maintenance. Desktop and mobile settled screenshots are in `docs/evidence/g4_8_3/`. Resource search found G46-DEMO-001.

The 15 legacy timetable entries have no academic-year ID. Year filtering excludes them. All 531 enrolments match their semester and division programme relationships. Examination planning has 38 components, 75 draft submissions and 1,176 entries. Across all sessions there are 142 pending marks. The UI batch count differs from the 80 submission rows and needs further tracing.

Finance has one inactive structure, explaining 12 total versus 11 active. The manifest identifies 350 generated invoices and 234 generated receipts; the remaining 7 invoices and 9 receipts predate the batch. Persisted totals rounded to paise are INR 16,331,432.25 demand, 8,283,465.99 receipts and 8,047,966.26 outstanding, matching the UI. No invoice had a negative balance. Calendar drafts occur in July/August 2026 and January/February 2027, outside the December view. Full date-filter interaction remains unverified.

TypeScript and focused ESLint passed. SQLite integrity and foreign-key checks passed on the runtime copy. All four protected database hashes matched their initial values. The local server and verification browser were stopped. No publishing, approvals or data generation occurred.

## G.4.8.2 runtime integration

The runtime was started at localhost:3018 with process-only `DATABASE_URL=file:G:/rpihm-campusos/prisma/g4_8_integration_runtime.db` and `APP_ENV=test`. The runtime was created exclusively from the G.4 demonstration database. The settings resolver and Prisma use the same absolute path. The server was stopped after testing. A local administrator login created a session and updated the last-login timestamp in the runtime copy.

### Fingerprints

| Database | Before | After |
|---|---|---|
| dev.db | ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443 | same |
| isolated_dev.db | cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658 | same |
| isolated_test.db | c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833 | same |
| g4_1_academic_disposable.db | 7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb | same |
| g4_8_integration_runtime.db | 7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb | 1ed1f1fab043919c6537cc5c4a7d2d1466f7dbf06522bd3e32c6c0eddf5ad094 |

The source and copy matched immediately after copying and after startup. The runtime hash changed following login. The original manifest remained at 77633c7af2904c381282eb93cc1e103c8c31fba5290b3b9f44e91f5cf3369d13.

### Browser and SQL comparisons

An isolated headless Chrome session opened the module routes at 1440×900, 768×1024 and 390×844. A second pass waited for stable rendered text. The counts below distinguish whole-database totals from filtered views.

| Module | Runtime SQL | Settled UI | Result |
|---|---|---|---|
| Students | 389 students | 389 of 389 | PASS |
| Academics | 3 years, 3 departments, 7 programmes, 34 semesters, 70 subjects, 531 enrolments | 7 programmes | PARTIAL |
| Faculty | 36 staff | 36 of 36 | PASS |
| Timetable | 90 entries | Schedule route loaded, filtered total not reconciled | PARTIAL |
| Attendance | 81 sessions, 75 draft, 6 finalized; 1,324 records | Selected cohort 7 draft sessions | PARTIAL |
| Examinations | 4 sessions, 42 components, 80 division submissions, 1,180 entries | 4 sessions, 83 batches including other records | PARTIAL |
| Finance | 12 structures, 37 heads, 357 invoices, 243 receipts | 11 structures, 357 invoices, 243 receipts | PARTIAL |
| Notices | 25 total, 18 draft, 5 published, 1 archived, 1 superseded | 18 drafts, 24 latest notices | PASS for displayed scope |
| Calendar | 14 events | December view showed 0 drafts; full-year count unconfirmed | PARTIAL |
| Facilities | 12 resources, 8 maintenance, 20 bookings | 12 spaces, 8 maintenance, 20 allocations | PASS |
| Placements | 0 employers, drives and applications | 0 drives | PASS for empty state |

Finance displayed INR 16,331,432.25 demand, 8,283,465.99 collections and 8,047,966.26 outstanding. SQL sums agree at two decimal places. The structure count difference and examination batch scope need further investigation. Full per-invoice reconciliation and search, filter and detail interactions remain unverified.

The first viewport pass captured loading states, so the table uses the settled pass. Page text and document width were inspected at the three sizes. A desktop facilities screenshot showed a pre-existing banner image; its institutional provenance was not established. No complete visual review of all viewport screenshots or console logs was performed. No draft was published or finalized.

TypeScript and focused ESLint passed. Runtime SQLite integrity returned `ok` and foreign-key checks returned no rows. Existing mutation suites were not run because they target other databases. Browser role checks and write workflows were outside this run. No official content or photographs were added.

## G.4.8.1 correction

The settings diagnostic now resolves the SQLite file from `DATABASE_URL` relative to the Prisma schema directory. Unsupported or in-memory URLs have no local file metadata. TypeScript, focused ESLint and 12 path assertions passed without opening a database. Runtime integration remains stopped pending separate authorization. Website research remains contextual evidence and does not establish verified institutional records.

## Routing gate — FAIL

The checked-in schema uses SQLite with `env("DATABASE_URL")`. The local .env specifies `file:./dev.db`; no process override was present during inspection. The shared Prisma client in `src/lib/db.ts` uses the datasource environment. Repositories, server actions and API handlers that use this client inherit that routing.

| Component | Access method | Isolated routing |
|---|---|---|
| Prisma client | Environment datasource | Supported by process override |
| Settings repository | Prisma plus direct filesystem access | FAIL |
| Direct SQLite access in application source | No separate SQLite driver found in the inspected source matches | No independent connection identified |
| API routes and server actions | Shared Prisma through repositories where used | Inherits Prisma routing; full runtime unverified |

`src/lib/dal/settingsRepository.ts:372` resolves `prisma/dev.db` directly. Lines 376–380 stat and read it for hashing, and line 457 reports that path. The SQLite health branch therefore still reads operational database bytes when Prisma is pointed at a different file. It also enumerates local backup snapshots under the prisma directory. The smallest proposed correction is to derive the diagnostic file path from the configured SQLite datasource and restrict snapshot enumeration to the selected environment. No application changes were authorized for this blocker.

## Execution boundary

Application startup stopped. The runtime copy was not created, and no effective runtime path was established. No browser, HTTP, UI counts, filters, detail views, workflow or role tests ran. No institutional database records were enriched. Public research is recorded separately with evidence limitations. Image downloads and integration remain pending usage permission and original-image verification.

## Database fingerprints

The following initial SHA-256 values were recorded before runtime work. Final file hashes matched all four values. No database writes were performed.

| Database | Initial SHA-256 |
|---|---|
| dev.db | ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443 |
| isolated_dev.db | cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658 |
| isolated_test.db | c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833 |
| g4_1_academic_disposable.db | 7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb |

## Integration matrix

DB records here means runtime comparison, which has not run. No UI or RBAC verification is claimed.

| Module | DB records | UI records | Filters | RBAC | Provenance | Official content | Result |
|---|---|---|---|---|---|---|---|
| Students | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Academics | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL | NOT RUN |
| Faculty | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Timetable | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Attendance | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Examinations | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Finance | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| Notices | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL | NOT RUN |
| Facilities | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL | NOT RUN |
| Placements | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | PARTIAL | NOT RUN |

## Remaining work

Resolve the settings diagnostic dependency before starting an isolated runtime. Then create and hash the byte-for-byte runtime copy, confirm the process-level datasource, compare module counts, draft states and finance reconciliation, and inspect desktop, tablet and mobile layouts. TypeScript, ESLint, SQLite integrity and runtime checks remain NOT RUN for this milestone.

### G.4.8.5 UX stabilization addendum

The dashboard fee indicator and amount now occupy separate rows. Treasury uses fewer vertical ticks, and weekly timetable cards wrap their content. Timetable read requests share in-flight work. See [the stabilization report](G4_8_5_UX_PERFORMANCE_STABILIZATION_REPORT.md) for sampled timings, screenshots and remaining performance limitations.
