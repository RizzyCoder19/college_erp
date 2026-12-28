# G.18.0 — Core functional and authorization assessment

## Decision

**PARTIALLY VERIFIED — implementation awaits approval.** Existing workflows are substantial. The first proposed batch is G.18.1, programme and record authorization closure. No application, policy, schema, migration or environment changes are included in this assessment. The approved programme scope is B.Sc. Information Technology (`BSCIT`), B.Sc. Data Science with AI (`BSCDS-AI`) and B.Sc. Computer Science (`BSCCS`). Existing records outside that scope are not to be deleted or silently reclassified.

## Baseline and preservation

At entry and exit, branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 89 tracked entries and 240 untracked entries, 329 total with untracked files expanded. Existing changes span application, tests, schema, dependencies and documentation. They predate this assessment. Counts do not prove byte-for-byte preservation of unrelated files. No existing files were deliberately edited.

| Protected path | Initial / final state |
| --- | --- |
| `prisma/dev.db` | 1,662,976 bytes, SHA-256 `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35` at both checks |
| `prisma/isolated_dev.db`, `prisma/isolated_test.db` | Absent at baseline |
| `prisma/g4_1_academic_disposable.db`, `prisma/g4_8_integration_runtime.db` | Absent at baseline |

The repository file walk found `prisma/dev.db` and browser-profile/cache `.db` files under `.next/campusos-r5-*` and `temp_edge_*` (233 in the latter group). These are non-ERP browser artifacts with unknown retention needs. No cleanup was performed. The walk excluded `.git`, `node_modules` and Python cache directories and did not inventory external temporary directories. The new synthetic fixtures below are disposable. No PostgreSQL connection or upgrade-worktree access occurred.

## Functional and cross-module matrix

Code inspection establishes the paths below. Runtime coverage is limited to the fresh tests listed later. Historical reports are evidence of earlier runs only.

| Journey | Existing path and assessment | Remaining acceptance |
| --- | --- | --- |
| Applicant → stages → enrolment | `src/lib/dal/admissionsRepository.ts:143,257,357` implements registration, transitions and conversion. `src/lib/utils/admissionsFunnel.ts:16` restricts intake to the three programmes. PARTIALLY VERIFIED | Verify concurrent conversion, duplicate applicants and denied scope with persisted state. |
| Enrolment → progression | `src/lib/dal/studentRepository.ts:2130,2454` shares cohort eligibility for single progression. Fresh synthetic test passed valid and rejected cases. | Published-result policy and cross-year edge cases need wider acceptance. |
| Assignments → timetable | `src/lib/actions/timetable.ts:22` and `src/lib/dal/timetableRepository.ts:151,323` check scope/conflicts. PARTIALLY VERIFIED | Concurrent edits, academic-year and assignment boundaries. |
| Timetable → attendance | `src/lib/dal/attendanceRepository.ts:116,522` records/finalizes sessions. G.8.1 reported 13/13. | Verify cross-year, assignment, finalized-only reports and denied writes. |
| Exam → published result | `src/lib/services/assessmentDivisionService.ts:321,576,716` and `resultCompilationService.ts:435,902,930` cover submission, moderation, approval and publication. | Official policy required. Weighted calculation explicitly returns `UNSUPPORTED_POLICY` at line 456. Browser and role handover not freshly tested. |
| Fee → invoice → receipt | `src/lib/dal/feeRepository.ts:863,1149` validates issuance and records payments transactionally. Fresh G.6.3 fixture passed issuance, duplicate, mismatch and partial payment checks. | Historical invoice lines still derive from mutable fee heads (`:1433,1728`). Float persistence (`prisma/schema.prisma:662,686`), payment idempotency and reconciliation need separate approved architecture work. |
| Notice → acknowledgement | `src/lib/services/noticesService.ts:166` validates audience shape and `src/lib/dal/noticesRepository.ts:854` records acknowledgements. | Verify recipient and publisher scope, including cross-programme denial. |
| Faculty → workload | `src/lib/actions/faculty.ts:87` and `src/lib/actions/workloadActions.ts` connect assignments and reporting. G.8.3 reported 15/15. | HOD staff authority is unresolved. Test assignment changes against year-specific workload and portal. |
| Leave → decision | `src/lib/dal/leaveRepository.ts:127,280` supports requests, conditional status update and audit. | Verify unlinked staff, missing programme, competing decisions and privacy. |
| Support → resolution | `src/lib/dal/supportTicketRepository.ts:181,337,404` supports creation, assignment and transitions. | Verify requester isolation, internal notes and concurrent updates. |
| Reporting and portals | `src/lib/actions/reports.ts:75` resolves report scope. `src/lib/actions/portalStudent.ts:228,983` binds student identity. `src/lib/actions/portalFaculty.ts:129` binds staff identity. | Verify all direct actions, exports, downloads and linked/unlinked identities. G.8.2–4 evidence is historical. |
| Governance/settings | `src/lib/actions/governance.ts:30` and `src/lib/actions/settings.ts:32–56` restrict administrative access. `src/lib/dal/policyRepository.ts:331` distinguishes ratified policy. | Confirm authority, audit visibility and retention. No institutional approval inferred. |

## Role and action matrix

The matrix states intended acceptance and inspected implementation, not a certification. `src/lib/auth/roles.ts:6,59,88` defines four roles. `guards.ts:29,69` checks session and permission, and `session.ts:64,89` creates hashed tokens and checks expiry, revocation and active users.

| Role | Intended allow | Intended deny / evidence |
| --- | --- | --- |
| SYSTEM_ADMIN | Institution-wide supported administrative operations | Invalid relationships and illegal lifecycle transitions remain denied. Fresh fixture exercised scoped helper access and financial/progression validation, not every authenticated action. |
| ACADEMIC_ADMIN / HOD | Provisional programme-scoped student, academic, exam and fee workflows | Excluded programmes and deletion denied. `programmeScope.ts:7,19,42,70` currently includes `ADM` and `TC` alongside the three approved codes and applies one shared scope to every HOD. It does not establish individual department authority. `faculty.ts:9,81,87` uses broad faculty permissions. Approval required. |
| FACULTY_MEMBER | Own profile and assigned teaching, attendance and marks | No unassigned cohort access, financial administration or back-office workspace. `portalFaculty.ts:129,555,849` checks session staff/assignment. Verify all year/division combinations and direct actions. |
| STUDENT_VIEWER | Own published results, attendance, fees and documents | No peer records, draft results or administrative mutations. `portalStudent.ts:228,983,1144` binds identity; `students.ts:26,87,153` also contains self checks. Test unlinked sessions and downloads. |

`getProgrammeScope` returns no restriction for non-HOD roles, so callers must independently enforce authentication, role and ownership. `roles.ts` grants HOD fee collection and academic management and students some read permissions. These broad grants are development assumptions. The HOD programme list is wider than approved intake and the decision register remains pending. No new institutional authority is established here.

## Prioritized defect register and acceptance batches

| ID / severity | Evidence, consequence and cause | Correction and acceptance | Dependencies / approval |
| --- | --- | --- | --- |
| G18-A01 HIGH | `programmeScope.ts:7,19`: shared provisional allowlist includes ADM/TC, and all HODs share the same set. Access can exceed stated programme scope. | G.18.1 constrain new scope to approved programme identities and define account-specific assignment policy. Test every allowed/excluded programme on reads and mutations, missing/current-year ambiguity, and admin control. | Institutional confirmation of individual HOD authority required before final sign-off. |
| G18-A02 HIGH | `faculty.ts:9,81,87` grants broad staff reads/writes to HOD through `roles.ts:59`; no department check at these action boundaries. Staff management may cross intended departments. | G.18.1 confirm scope, then enforce server-side record and assignment checks. Test direct reads/updates with different departments, unchanged denied rows. | Institutional decision DEC-HOD-02 required. |
| G18-A03 HIGH | `notices.ts:58,94` uses academic permission; `noticesService.ts:166` validates audience shape. Verify publisher authority for campus-wide and cross-programme notices. Exposure is a risk pending runtime confirmation. | G.18.1 map audience authorization to approved role scope. Test denied publication and recipient acknowledgement isolation. | Notice authority policy required. |
| G18-A04 HIGH | `feeRepository.ts:1433,1728` reads live fee heads; schema `:662,686` stores Float. Historical descriptions and precise reconciliation remain at risk. | Separate G.18.3 design/approval for immutable snapshots, exact-paise persistence and idempotency. Test historical rendering, concurrent payments, rollback and audit. | D01–D10 financial decisions and separate schema authorization required. G.5.4.3 OPEN / PARTIALLY VERIFIED. |
| G18-A05 HIGH | `resultCompilationService.ts:456` rejects weighted calculations; `examinations.ts:286,301` requires official policy. Official publication cannot be assumed. | G.18.2 test full role handover with explicitly synthetic policies and rejection of unratified policies. | DEC-ACAD-01 required for official rules and weighted formula. |
| G18-A06 MEDIUM | `leaveRepository.ts:280` checks HOD scope only when `programmeId` exists and faculty checks depend on staff identity. Missing links and shared records require review. | G.18.1 test missing identity and null programme paths, define who may review; fail closed where authority is absent. | Institutional leave authority and scope confirmation required. |
| G18-A07 MEDIUM | `bulkImport.ts:162,167,222` commits chunks independently and logs audit to console. Later failure can leave earlier chunks committed without durable job recovery. | Later G.18.4 or separate scale batch: persistent job history, idempotent resume, explicit partial outcomes and rollback policy. Test interruption and duplicate retries. | Import design and retention approval required. No schema changes in G.18.0. |
| G18-A08 MEDIUM | `rateLimit.ts:15–25` uses process-local counters. Multiple instances do not share limits. | Separate security batch: select shared throttling and test distributed enforcement before deployment. | Infrastructure approval required. |
| G18-A09 MEDIUM | `supportTicketRepository.ts:337,404` implements assignment and transitions. `reports.ts:75` scopes reports. Full race and cross-role acceptance remains unverified. | G.18.2 exercise support, leave and report reconciliation with synthetic users and independent operations. | Clarify staff responsibilities. |
| G18-A10 LOW | `src/lib/utils/bulkImport.ts:80` rejects XLSX binary files. | Separate bulk-import batch to add approved parser and mapping tests if required. | Dependency and import scope approval required. |

## Test evidence

The existing runner `scripts/run_g7_disposable_tests.mjs:20–106,135–165` rejects named protected paths, resolves existing paths, requires an explicit existing target and sets process-level `APP_ENV=test` and `DATABASE_URL`. It compares protected hashes after execution. It does not by itself constrain all accepted paths to a temporary directory or stop arbitrary child commands. Each test target and child script must be inspected separately. No `.env` was changed.

| Test | Target and writes | Current result |
| --- | --- | --- |
| `tests/g6_3_core_integrity.test.ts` | Fresh synthetic `C:/Users/ADMIN/AppData/Local/Temp/campusos-g63-a1c5e2948d0440dd9be27cbbe86e05d1/g63_fixture.db`; writes | PASS 1 Node test method. Checked database_list, HOD allowed/denied, admin helper, mismatch rejection with no invoice, valid issuance, duplicate prevention, partial receipt and status, invalid and valid progression. |
| Same test, reused fixture | Separate earlier synthetic `campusos-g63-a09c37a4d6a04de585fb4ae69b8316f4/g63_fixture.db`; writes | FAIL at line 57, valid issuance expected on a fixture already containing the issued invoice. Read-only inspection found one matching invoice and one receipt. Fresh-fixture rerun above passed. No assertion changed. |
| `tests/g7_1_policy_summary.test.ts` | Pure logic, no DB | PASS 4/4 cases for success, zero, partial failure and total failure. |
| `tests/v1_expansion_domain_lifecycle.test.ts` | Pure logic, no DB | PASS 5/5 cases for support, admissions and leave rules. |
| TypeScript | `tsc --noEmit --incremental false --pretty false` | PASS exit 0. |

The first `tsx` invocation hit `uv_os_get_passwd ENOMEM` before tests started. A temporary Node host compatibility shim allowed the isolated test runner to start. Pure tests ran through Node built-in type stripping with extension resolution for relative imports. No tests were weakened. The fresh fixture was generated from an offline datamodel diff and `tests/g6_3_fixture.py`. No protected data was copied.

Historical evidence in `docs/G8_CORE_ERP_INTEGRATION_PLAN.md` reports G.8.1 13/13, G.8.2 14/14, G.8.3 15/15, G.8.4 8/8, Batch 2 33/33 and Batch 3 11/11. `docs/G6_3_REGRESSION_ACCEPTANCE_MATRIX.md` records 15 named authenticated cases with incomplete overall HOD coverage. These suites and browser acceptance were not rerun here. Fresh full authenticated authorization, concurrency and end-to-end browser tests remain NOT TESTED.

## Implementation sequence and acceptance gates

1. **G.18.1 — Authorization closure**, high risk, medium–high effort. Resolve the three-programme boundary and obtain HOD/staff/notice authority decisions. Build an explicit positive/negative direct-action matrix with synthetic admin, HOD, faculty and student accounts. Cover IDs, indirect reads, downloads, mutations, unlinked accounts and zero writes after rejection. Require allowed controls and unchanged protected hashes. Do not mark unapproved policy decisions complete.
2. **G.18.2 — Cross-module acceptance**, medium–high effort. Run the ten journeys above on fresh guarded fixtures, reconcile persisted relationships and status, check denied operations leave no partial records, and obtain official grading decisions separately. Require explicit evidence for each path and mark missing coverage NOT TESTED.
3. **G.18.3 — Financial architecture**, high effort and risk. Obtain D01–D10 decisions and separate approval for schema/persistence work. Validate snapshot immutability, exact money, replay, concurrent payment and reconciliation in isolation. Preserve the unresolved direct-SQL audit limitation.
4. **G.18.4 — Bulk reliability and scale**, high effort. Specify durable import jobs, CSV/Excel mapping, dry-run, deduplication, relationship resolution, retry, history and rollback. Initial engineering targets are 2,500 students, 150 faculty, 5,000 attendance rows and 25 simultaneous users. Increase volumes after measuring throughput, p95 latency and memory. No institutional population is implied.

## Additional readiness findings

The active application uses SQLite through `src/lib/db.ts` and `prisma/schema.prisma:5`. The separate PostgreSQL candidate uses `STAGING_DATABASE_URL` in `prisma/postgres/schema.prisma:6`. The service was running at inspection. G.17.2 historically verified staging, and the HBA implementation report records successful role-specific tests. The migration rehearsal report remains BLOCKED with no migration executed. Catalog validation, PostgreSQL backup/restore, application integration and comparative benchmarks remain NOT TESTED. No live PostgreSQL query was performed here.

Performance is PARTIALLY VERIFIED. `docs/G6_7_AUTHENTICATED_PERFORMANCE_REPORT.md` measured direct repository calls on a small synthetic preview, including student page size 100 at warm p50 61.3 ms and p95 86.6 ms, and attendance at 98.6/108.2 ms. Finance had a noisy 125.7/995.5 ms tail. These are not current authenticated browser timings. `src/components/modules/ModulePlaceholder.tsx:18` lazy-loads views. `programmeScope.ts:27` loads current enrolments for scope resolution and is a scaling concern. Measure authenticated navigation, query plans, payloads and memory under controlled load before optimizing.

The UI has a shared shell, module views and distinct student/faculty portals. No fresh visual, accessibility or mobile acceptance was performed. Prior timetable interaction fixes are recorded in G.6.10. Review information density, keyboard navigation, focus, loading/error states and responsive behaviour per role with actual browser evidence before making quality claims. A dedicated accounts role is absent from the four-role definition. No UI changes are proposed here.

No ERP-wide AI assistant was identified in the inspected source. A future assistant should use session-bound, server-authorized retrieval, cite records, minimize sensitive data, enforce cost limits and log appropriately. Escalation, retention and provider selection require approval. No provider was connected.

## Stop point

G.18.1 is recommended for explicit approval. No implementation, migrations, production operations, commits, pushes or deployments were performed. The assessment creates only this report. The canonical hash matched before and after, and the Git branch, HEAD and entry counts were preserved.
