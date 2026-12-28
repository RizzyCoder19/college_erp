# CampusOS product baseline

## Scope and preview

The shared application is `G:/rpihm-campusos`, branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`. The initial working tree had 192 porcelain entries. Existing changes and untracked files were preserved. HEAD is a checkpoint, and the working tree contains substantial later implementation.

The existing Next.js Turbopack listener was observed on 127.0.0.1:3036, PID 26312. [Open the preview](http://127.0.0.1:3036/login). The isolated R.4 preview uses the sanitized SQLite copy in the user's temporary directory, `campusos-r4-preview-60483e258bea4d80b4177d53db02d00a/campusos_preview.db`. Its source was sanitized from a snapshot by the earlier preview setup. It is a development demonstration, not the institutional production database. The original preview launch and runtime configuration identify this path; no new datasource diagnostic endpoint was added.

Synthetic administrator login is `preview-system_admin-1@example.test`, password `CampusPreviewOnly123`. These credentials are for the isolated local preview only. Existing preview fixture accounts also cover faculty and students. Do not use these accounts in a production environment.

Startup logs report 5.1 seconds to server readiness, followed by a cold /login request of 46 seconds including about 41 seconds of compilation. These are historical startup log observations for this listener, not a new cold-start benchmark. The server was already running and was left running.

## Performance observations

The baseline probe in `scripts/campusos_product_baseline_measure.cjs` uses an existing local Chrome DevTools endpoint, synthetic credentials supplied through process environment variables, and actual rendered readiness markers. It observes network and console events. No credentials are stored in the script. Initial raw summaries are in the ignored `.next/campusos-baseline-timings.json` and `.next/campusos-baseline-after.json`.

| Route | Requests before | Requests after | Before elapsed ms | After elapsed ms |
| --- | ---: | ---: | ---: | ---: |
| Students | 26 | 8 | 2011 | 3364 |
| Academics | 6 | 4 | 1789 | 3958 |
| Attendance | 9 | 7 | 2615 | 4191 |
| Timetable | 8 | 5 | 2474 | 4389 |
| Examinations | 13 | 8 | 2007 | 3531 |
| Finance | 9 | 8 | 1790 | 1732 |

The before run followed a login and the after run reused an existing session. Both include fixed waits, different readiness markers and development compilation. Request counts include Next.js development assets and prefetches, so these are observations, not a controlled speedup measurement. Neither run recorded failed requests or console exceptions in its measured windows. An initial fresh-login probe timed out because it submitted before hydration was complete. Waiting for page completion and a short hydration interval resolved the probe.

A subsequent fresh browser context successfully logged in and navigated all six routes with zero recorded failed requests or console errors. The login page took 6,105 ms including a 2,000 ms settling wait, and login through the dashboard readiness marker took 4,410 ms including the intentional welcome transition and a 700 ms settling wait. Route samples including a 1,200 ms wait were Students 2,006 ms, Academics 1,779 ms, Attendance 1,747 ms, Timetable 1,735 ms, Examinations 1,954 ms and Finance 1,652 ms. Refresh took 2,199 ms including a 700 ms wait. These are single warm development samples. Full probe output is in the ignored `.next/campusos-baseline-fresh.json`.

The module console previously statically imported all fourteen views. `ModulePlaceholder.tsx` now uses Next dynamic imports with server rendering and a visible loading state. The shell previously mounted independent current-user calls in the sidebar and top bar. A shared workspace identity provider now supplies both from one request per shell mount. No data cache, visual redesign, or animation removal was introduced. TypeScript and focused ESLint passed. More reliable production-mode measurements, query profiling, bundle analysis and stable cold/warm repetitions remain necessary.

## Design comparison

Evidence includes the visual reference `ui ux reference/38ba5458c8f9633d2c624295598b5887.jpg`, historical commits 38baa70 and 21106fd, the G.3.5 desktop screenshot under `docs/design-audit-g34/screenshots/`, and [the current rendered dashboard](evidence/product-baseline/current-dashboard-1440.png). The reference is a concept image; historical source and screenshots establish specific earlier states without proving the provenance of every Antigravity interaction.

| Area | Earlier evidence | Current | Difference | Recommendation |
| --- | --- | --- | --- | --- |
| Dashboard | Reference uses compact KPIs and small charts; G.3.5 screenshot has hero, four KPIs and integrity section | Command centre, five KPIs and large treasury plot | More financial detail and vertical demand | Review information density with owner; preserve real data |
| Sidebar | Navy persistent navigation and blue active item | Same structure with glass treatment | More decorative surfaces | Retain navigation and check readability |
| Typography | Compact sans text and serif institutional hero in G.3.5 | Serif headings and denser data text | Similar identity, smaller supporting text in places | Preserve hierarchy and test zoom |
| Colors | Navy, blue active controls, red accent | Navy, blue, red and translucent surfaces | Identity retained | Keep palette |
| Cards and tables | Reference has compact directory and schedule grids | Real data tables and specialized module views | More workflow states and controls | Restore compactness where measured and retain details |
| Forms | Reference shows targeted actions; historical modal code exists | Persistent forms and workflow validation | More actual validation | Preserve accessible error feedback |
| Navigation | Persistent sidebar, quick actions | Same shell plus role portals and year context | More contextual navigation | Verify role transitions in acceptance |
| Motion | G.3.5 glowing search and reveal effects | Search lighting and CSS reveals retained | Motion remains | Profile before changing effects |
| Responsive | Mobile reference and G.3.5 screenshots | Drawer and responsive layouts in code | Current full mobile acceptance not established here | Inspect representative phone screens |
| Module interactions | Reference student detail, weekly grid and fee tabs | Specialized views and detail routes exist | Real relationships and lifecycle constraints | Verify actual actions independently |

## Advancement inventory

Status describes the present working tree and cited evidence. Historical reports are reported evidence, not fresh execution. The role examples describe intended interfaces where full acceptance is outstanding.

| Workstream | Implementation and purpose | Administrator / faculty / student experience | Data and status |
| --- | --- | --- | --- |
| Roles and administration | Auth actions, session handling, role definitions, programme scope and settings | Admin manages settings; faculty and students enter their own workspaces | Integrated; G.6.3 scope acceptance partial; provisional rules |
| Students | Student repository, actions, directory, dossier, documents and progression | Admin registers and reviews records; student sees linked profile; faculty sees relevant rosters | Integrated; G.6.3 financial and progression tests reported; full admission decisions incomplete |
| Faculty | Staff repository, directory, profile and assignments | Admin manages staff; faculty sees assigned work; student sees timetable faculty | Integrated, preview navigation only in this pass |
| Academics | Academic master service and repository for years, programmes, semesters and subjects | Admin manages hierarchy; faculty uses subject assignments; students see enrolment context | Integrated; G.4 reconciliation and G.6 progression tests reported |
| Attendance | Session and record repositories, draft and final states | Faculty marks assigned classes; admin reviews summaries; student sees own attendance | Integrated; preview route rendered, full workflow acceptance pending |
| Timetable | Timetable repository, workload service and weekly grid | Admin provisions slots; faculty sees schedule; student sees division classes | Integrated; G.4.8.6 layout and G.4.8.7 portraits reported |
| Examinations | Examination repository, division service and compilation service | Faculty submits marks; authorized admin moderates and publishes; student sees published results | Integrated code; G.6.4/5 isolated service evidence; official policy and full browser workflow remain open; weighted calculation unsupported |
| Fees and receipts | Fee repository and finance tabs reconcile demands, payments and balances | Admin manages structures and recorded receipts; student sees own ledger | Integrated; G.5.4.3 partially verified, screenshot/live acceptance gaps |
| Invoice lifecycle | Existing issuance and cancellation plus snapshot architecture design | Admin can inspect invoices; receipt remains payment evidence | Snapshot design and isolated prototypes only; historical descriptions can change with fee heads |
| Notices | Notices service and repository with targeting and acknowledgement | Admin prepares notices; faculty and students receive targeted notices | Integrated code; G.4.8 reported, fresh full lifecycle not tested |
| Calendar | Calendar service and repository | Admin manages events; faculty and students view relevant events | Integrated code; date filters require appropriate academic context |
| Facilities | Resource, booking and maintenance repository | Admin views resources and requests; others see permitted views | Integrated code; earlier reconciliation reported passed |
| Placements | Employer, drive and application repository | Admin manages drives; students view eligible opportunities | Integrated code; outcomes require authorized data and policy |
| Reports and exports | Reports repository and report views | Admin filters and exports; role views depend on scope | Integrated code; full cross-module export acceptance incomplete |
| Portals and resources | Faculty/student portal views, academic resource actions | Faculty works on grading and learning resources; students view published material | Integrated code; full authenticated workflow acceptance remains open |
| Data reliability | Prisma configuration, isolated runners, synthetic fixtures and exact-paise utilities | Users benefit from consistent balances and validated changes | SQLite prototype evidence exists; exact-money schema and immutable snapshots remain unimplemented |
| Search and identity | Global search, navigation and shared IdentityPhoto | Search opens relevant records; names and mapped portraits follow identity | Integrated; stock portraits are illustrative, unmapped records use initials |
| Design and performance | CSS design system, glass surfaces, charts, motion and module loading | Shared responsive shell and module-specific controls | Integrated; this pass reduces eager imports and duplicate identity requests; comparative speed unverified |
| Testing | Tests for progression, examinations, timetable, portals and financial fixtures | Engineering acceptance against synthetic records | Isolated tests and historical reports exist; full end-to-end acceptance remains partial |
| Institutional onboarding | Evidence and decision packs, migration plans and provider proposals | Owners review policy and data before deployment | Documentation only; no approved production database or migration |

## Database and migration boundary

| File | Purpose |
| --- | --- |
| `prisma/dev.db` | Protected development database, potentially institutional-like records; never use for this preview |
| `prisma/isolated_dev.db` | Protected historical isolated development database |
| `prisma/isolated_test.db` | Protected historical test database |
| `prisma/g4_1_academic_disposable.db` | Protected synthetic generation source |
| `prisma/g4_8_integration_runtime.db` | Protected G.4 integration copy |
| Temporary R.4 `campusos_preview.db` | Sanitized synthetic preview, currently used by listener 3036 |
| Other `prisma/*.bak`, `*.bak_*`, repair and disposable files | Historical backups, probes and fixtures; preserve pending separate inventory |

No future institutional production database is established by this preview. The schema includes existing migration history through the facilities/placements migration. Pending invoice snapshot and exact-money changes require owner decisions, evidence assessment, backups, provider-specific rehearsals and reconciliation. No migration, merge, data transfer or policy change is authorized here. Historical invoice line evidence may be unavailable; never reconstruct it as verified fact.

## Product decision brief

The current application already contains the navigation, many data-backed consoles and shared identity components. Approval to integrate remaining advancements would make academic administration, faculty submissions and student result visibility work together more consistently. An administrator could follow a student from registration to enrolment and invoice, faculty could work from assigned classes and submit marks, and students could view their own published results and balances. These examples describe the intended experience. Full authenticated acceptance, official grading policy and weighted calculations remain outstanding.

Finance still needs approved historical snapshot and exact-money work. Institutional decisions D01–D10 remain pending. HOD scope remains provisional and incompletely accepted. PostgreSQL runtime validation and direct-SQL audit enforcement remain unresolved. G.5.4.3 remains open. No integration, migration or institutional approval follows automatically from this inventory.

## Status

RUNNING — local preview responds and the rendered administrator dashboard was inspected. PERFORMANCE PARTIALLY VERIFIED — observed request reduction, latency improvement unverified. UI/UX COMPARISON PARTIAL — historical artifacts and current screenshot compared, individual interactions still need acceptance. ADVANCEMENT INVENTORY PARTIAL — implementation and milestone evidence surveyed; exhaustive workflow and historical branch verification remain open.

## Safety and validation

TypeScript and focused ESLint passed for the changed components. The preview was left running. The preview file's shared-read SHA-256 was `75FEBCFB1E10839C9B8925129E945467949138E43901554F234642187D3B4B8E`. Login and session checks can write session rows to that sanitized copy.

Protected file hashes observed at the end matched the previously reported baseline. No protected database connection, migration or seed was used in this pass.

| File | SHA-256 |
| --- | --- |
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |

Changed components are `ModulePlaceholder.tsx`, `AppShell.tsx`, `Sidebar.tsx`, `TopBar.tsx` and the new `WorkspaceIdentityContext.tsx`. The probe, dashboard screenshot and this report are new. No schema, environment or dependency changes were made in this pass.


## Targeted dashboard recovery and synthetic preview — 24 December 2026

The current module designs remain the reference. The old flat checkpoint and dark G.3.7.9 command dashboard are not restoration targets. G.3.7.11 documents the light Liquid Glass greeting and precision Treasury plot. Its screenshot QA was not run, so the exact original rendered appearance still requires manual confirmation.

The greeting image now starts subdued and reveals on hover, following that report. The student KPI bar includes every programme group. Treasury bars retain their blue series colour when selected. Collection dates now use the receipt payment date. No module layout was changed.

The preview is at http://127.0.0.1:3037/login. Port 3036 was reported in use during startup and was left alone. The process uses APP_ENV=test and a process-only DATABASE_URL pointing to `.next/campusos-product-preview-20261224-b/campusos_preview.db`. A separate Prisma connection with the same URL returned that exact path from PRAGMA database_list. This is a disposable preview, not the authoritative database.

The preview was rebuilt from the retained G.4 integration snapshot using `scripts/prepare_product_preview.py`. Identity and contact text is replaced, sessions and document rows are omitted, and synthetic placement examples are added. Existing academic, attendance, finance and facility relationships are retained. The preview contains 389 students, 36 staff, 7 programmes, 34 semesters, 70 subjects, 531 enrolments, 90 timetable entries, 81 attendance sessions, 1,324 attendance records, 4 exam sessions, 1,180 assessment entries, 357 invoices, 243 receipts, 25 notices, 14 events, 12 resources, 20 bookings, 8 maintenance records, 3 fictional employers, 3 fictional drives and 12 applications. Integrity and foreign-key checks passed. Policies remain provisional or proposed. Four existing licensed stock portraits per category are mapped where IDs exist; all other identities use initials. Stock images are illustrative.

The preview account is `preview-system_admin-1@example.test` with password `CampusPreviewOnly123`. These credentials apply only to this synthetic preview. The login page returned HTTP 200. Authenticated rendering and appearance have not been checked in the browser in this pass. Check the greeting reveal, Treasury bars and labels, programme chart, student/faculty portraits, and placement views manually in Brave.

### Database consolidation decision

Keep `prisma/dev.db` protected as the candidate main database pending owner confirmation of authority and reconciliation. Retain a single isolated test target only after moving the existing test runners and verifying reproducibility. `prisma/isolated_test.db` is the current runner target; it contains historical test data and is not yet approved for reuse as the sole test database. Normal development and manual previews should use an explicitly selected synthetic environment until the main data is approved. No automatic fallback to the main database should be used for tests.

The G.4.1 file and G.4.8 copy have matching principal record counts but distinct fingerprints and must be retained with their manifests. The preview generator leaves the source untouched. Its first preview directory ending in `-a` was superseded by `-b` before launch; both are disposable artifacts awaiting approved cleanup.

| Candidate for retirement | Dependency or preservation prerequisite |
| --- | --- |
| `prisma/isolated_dev.db` | G.4.1 source; retain until source manifest and reproducibility are archived. |
| `prisma/g4_1_academic_disposable.db` | G.4 generation scripts and manifest depend on it. Preserve unique batch evidence. |
| `prisma/g4_8_integration_runtime.db` | Historical integration and financial evidence. Retain until references and unique changes are reconciled. |
| `prisma/isolated_notices_migration_test.db` and schema repair probe | Review migration and repair evidence before retirement. |
| `prisma/*.bak*`, `backups/*.db`, journal files | Historical recovery points and incomplete transaction evidence. Verify backups and investigate journals before any deletion. |
| Temporary R3/R4 previews and G.5/G.6 test directories | Preserve reports and reproducibility evidence; retire only after checking active processes and references. |

No database was deleted, merged or migrated. For consolidation, back up and fingerprint each candidate, verify unique records and references, obtain owner approval for the selected main and test targets, rehearse on copies, reconcile counts and money, update runner configuration, then obtain approval for each retirement. Browser caches under `temp_edge_*` are not ERP databases.

The five protected files retained their SHA-256 fingerprints through preview preparation. The preview is development data and has no institutional approval. No schema, migration, environment or dependency changes were made in this pass.

### Repository database inventory

Read-only immutable SQLite inspection. Counts are total rows across user tables, including migration history. File timestamps are local. Hashes identify file contents. Journal sidecars are excluded from the row count and must be preserved with their database.

| File | Bytes | Modified | Tables / rows | Check | SHA-256 |
| --- | ---: | --- | ---: | --- | --- |
| `backups/dev_db_pre_m2a3_20261101_2038.db` | 684032 | 2026-10-31T10:10 | 26 / 309 | ok | `86ff618cc96c421591237b0f589945644540868e6d151c2db789d3a4d7399e41` |
| `backups/dev_db_pre_student_doc_migration_20261102_1325.db` | 684032 | 2026-11-02T12:27 | 26 / 313 | ok | `df7b49bd5e1fbf5b90a36a0658d7dc83d6b21c8948ea1805934bf03608b670ed` |
| `backups/dev_db_pre_targeted_provisioning_20261103.db` | 745472 | 2026-11-03T11:26 | 29 / 326 | ok | `415b64ac68f85d57e32b5aa5f5323cefdb2986d5c44a75e1a4f4e53f153fb3d8` |
| `prisma/dev.db` | 1486848 | 2026-12-22T16:02 | 58 / 416 | ok | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/dev.db.bak_m3_3` | 294912 | 2026-10-20T22:54 | 13 / 177 | ok | `cf4005aac93cae5f02cb2efd8f2817fb5f52b2e228d3828ff67987362950913d` |
| `prisma/dev.db.bak_m5_pre_schema` | 417792 | 2026-10-29T16:37 | 16 / 227 | ok | `015a45da8f77b2f126280c7c9f1647093b301b882684d6f4d4c0a9125eb9d547` |
| `prisma/dev.db.bak_milestone4_1_preflight_20261029_1604` | 417792 | 2026-10-29T15:50 | 16 / 223 | ok | `a778e8f7b7d93240b2fa0d61cc704251d34a63d1d4f3e8aaa5fe8987e3eecd47` |
| `prisma/dev.db.bak_milestone4_preflight` | 319488 | 2026-10-29T14:58 | 13 / 219 | ok | `973dc79c6bf7d994c1fb3be93a8b22a3e8fc723a28c877f8c9b7c62fc4fcae34` |
| `prisma/dev.db.bak_milestone4_schema_ready` | 417792 | 2026-10-29T15:15 | 16 / 219 | ok | `6fc54f9886956657e91c05e9de3ca6d2daae93946abae242de061ceab8919e88` |
| `prisma/dev.db.bak_milestone5_preflight_20261029_1634` | 417792 | 2026-10-29T16:26 | 16 / 224 | ok | `d4d820955174eacc58f231a4566e0e8cfa44062393527b7f0dfb57e2b24902b3` |
| `prisma/dev.db.bak_milestone6_preflight` | 565248 | 2026-10-29T21:51 | 22 / 241 | ok | `8e57d10ce9a3f048298959b4bcb122bf4480ef5001c2e7cb340188b8a52130a3` |
| `prisma/dev.db.bak_phase1` | 303104 | 2026-10-21T01:10 | 13 / 193 | ok | `cacefeb7160b4019ab90050824e1bec3bab13c549f0e75ca32d570bfe3cfc9ac` |
| `prisma/dev.db.bak_phase2` | 303104 | 2026-10-21T13:15 | 13 / 202 | ok | `540de3a4770818ebb3ac54aa7c7efdf1abbede9505b621d305afe6e1337b9fb4` |
| `prisma/dev.db.bak_phase3` | 303104 | 2026-10-21T13:41 | 13 / 203 | ok | `c803edecb83369961cd40640e250a842e305f40b164973cd29fc9166dc1cc463` |
| `prisma/dev.db.bak_phase3_1` | 303104 | 2026-10-21T14:48 | 13 / 204 | ok | `d69d777e613c85594207264e47cb6a351e37c5c02fc303afa2829b6ae05a20f8` |
| `prisma/dev.db.bak_phase3_2` | 319488 | 2026-10-28T21:05 | 13 / 218 | ok | `fd370e0d51041f227a9d26f99f30808b58e9d5e690aa6e0d2ff2ddbd74a15f0f` |
| `prisma/dev.db.corrupted_state_quarantine.bak` | 1486848 | 2026-10-30T19:11 | 27 / 1547 | ok | `288ff4610cd3b7c597ff076e7b3c2580fab58e5b4fdbfd11aab1c75df8e95cd4` |
| `prisma/dev.db.g376_backup_20261222_164839.bak` | 1486848 | 2026-12-22T16:02 | 58 / 416 | ok | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/dev.db.pre_academic_calendar_20261123_132958.bak` | 876544 | 2026-11-23T11:39 | 34 / 392 | ok | `0eb81c644e8efa7175ddcea40e6ecfb5a381334c9fbcac6f54aa3cba49b7d407` |
| `prisma/dev.db.pre_institutional_readiness.bak` | 675840 | 2026-10-30T16:56 | 26 / 256 | ok | `59566fced813d3da161edaaaa9b7f6d621edae987e89e9c2a353eed73a11035a` |
| `prisma/dev.db.pre_milestone1b.bak` | 663552 | 2026-10-30T20:54 | 26 / 256 | ok | `f23dc61a422a17d5e51774aa2737275a5d0612866eb0f4ce97436b842c1a44e8` |
| `prisma/dev.db.pre_notices_migration.bak` | 749568 | 2026-11-21T16:35 | 29 / 357 | ok | `66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26` |
| `prisma/dev.db.pre_schema_repair_20261222_153724_460409.bak` | 913408 | 2026-12-22T15:37 | 35 / 407 | ok | `588e16bde013afa4afa3bda5dadda163fdd8dd0f41ad2d228ee932c3eb01f5cb` |
| `prisma/g4_1_academic_disposable.db` | 4128768 | 2026-12-23T13:28 | 58 / 5639 | ok | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | 4128768 | 2026-12-23T15:11 | 58 / 5641 | ok | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |
| `prisma/isolated_dev.db` | 1564672 | 2026-12-22T15:54 | 58 / 619 | ok | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_notices_migration_test.db` | 847872 | 2026-11-21T17:10 | 33 / 363 | ok | `e130e9d7cd6ecf4e4640529d2dbe91d15d7d42a418e281f861a463909a911779` |
| `prisma/isolated_test.db` | 4100096 | 2026-12-22T00:27 | 58 / 5578 | ok | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/schema_repair_probe_20261222_153724_460409.db` | 1486848 | 2026-12-22T15:37 | 58 / 415 | ok | `97ff9e6afe7ade346335d8ce8597e5b3d3d77ac2707cb85259cab1768139cf89` |
