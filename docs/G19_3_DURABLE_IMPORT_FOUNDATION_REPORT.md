# G.19.3 — Durable Bulk Import Foundation Report

**Status: PARTIALLY VERIFIED**  
**Scope:** durable schema, lifecycle, authorization contract, worker ownership/fencing and disposable SQLite verification. No file upload, student/faculty import execution, frontend, or persistent worker process was implemented.

## Executive result

The durable import ledger was added to the Prisma datamodel and a new SQLite migration. A central lifecycle service enforces allowed transitions, approval fingerprints and current server-derived authority. Worker operations use conditional SQL updates and a monotonically increasing `ownershipVersion`; chunk destination writes, row outcomes, chunk state and job checkpoint/counters run in one interactive Prisma transaction.

The new migration and all 13 targeted checks passed on a fresh disposable SQLite database. The SQLite database was verified through Prisma `PRAGMA database_list` before and after migration; `PRAGMA foreign_keys` was enabled. TypeScript, Prisma schema validation and focused ESLint passed.

The milestone is **PARTIALLY VERIFIED**, not complete: Prisma Client regeneration in the repository could not replace its engine file because a running process holds it. An isolated-output generation attempt was stopped when Prisma warned it could auto-install packages. No dependency installation was allowed or performed. The implementation uses parameterized Prisma raw SQL for the new ledger and does not require the new model delegates at runtime. Multi-process worker recovery and PostgreSQL behavior remain untested.

## Baseline and preservation

- Branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- Initial status inventory: 90 tracked modified paths and 264 untracked paths, 354 total.
- Final status inventory after this report: 90 tracked modified paths and 271 untracked paths, 361 total.
- Path reconciliation: all 354 baseline paths are still present; six implementation/test paths and this report were added. No baseline path disappeared.
- The status baseline was retained outside the repository at `%TEMP%\campusos-g193-baseline-83c784fb39db485badbdfd74f8badf36.json`.
- `prisma/schema.prisma` already appeared as modified at baseline. Its pre-G.19.3 content was separately retained at `%TEMP%\schema-before-g193.prisma`, SHA-256 `671F61EA67A887EEDF5C0C5F664A4E62EA3B0F0505CF9FFD53D3841010848562`. Current schema SHA-256: `1B9DF40F3A01C7ADC09B398D70EE196532A33081420AEEBE0D1BC9EC88A178CF`.
- Canonical `prisma/dev.db` could not be hashed because Windows reported that another process is using the file. No process was stopped or interrupted. The most recent previously recorded baseline is `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`; a fresh before/after hash comparison is **unavailable**.
- The protected DB was not a test target. Each test-runner invocation explicitly supplied a new OS-temp SQLite path and verified the actual connected path before migrations or fixture writes.
- No reset, clean, stash, checkout, revert, commit, push, deploy, dependency install, application configuration change or PostgreSQL access occurred.

## Files introduced or changed by G.19.3

The six implementation/test paths in the final status delta are:

1. `prisma/migrations/20261227150000_add_durable_import_foundation/migration.sql` — new ledger tables, foreign keys, indexes, unique constraints and SQLite `CHECK` rules.
2. `scripts/run_g193_disposable_tests.mjs` — fresh temp DB guard, Prisma path/FK verification, migration runner and focused test runner. A test-process-only temp shim works around this host's Node 24 `os.userInfo()` ENOMEM error inside `tsx`.
3. `src/lib/services/importAuthorizationService.ts` — persisted account/role validation and server-derived student/faculty import authority and scope snapshot checks.
4. `src/lib/services/importJobLifecycle.ts` — transition service, idempotent job creation, upload metadata transition, preview fingerprinting, approval, queue and cancellation operations.
5. `src/lib/services/importWorkerOwnership.ts` — atomic worker claim, lease renewal, retry/finish, fencing and atomic chunk commit contract.
6. `tests/g19_3_import_foundation.test.ts` — 13 focused disposable integration assertions.
7. `docs/G19_3_DURABLE_IMPORT_FOUNDATION_REPORT.md` — this milestone evidence report.

`prisma/schema.prisma` was also changed as part of this milestone, but it was already present in the baseline's modified-path set. It adds the three models and named `UserAccount` relations described below. No other pre-existing path was newly modified by this milestone.

## Schema and migration

The schema uses `String` fields for versioned JSON-shaped metadata (`mappingJson` and `scopeSnapshotJson`). This avoids relying on Prisma 5.22.0 SQLite JSON connector support. JSON is parsed, bounded and canonicalized by the lifecycle service.

### `ImportJob`

Stores category and lifecycle status; initiating and optional approving account; sanitized filename and opaque source key; file hash/length; mapping and server-derived scope snapshot; validator and preview/approval fingerprints; unique submission idempotency key; row counters and cursor; chunk size; attempts and safe error code; retry timing; worker/lease/fencing state; cancellation timestamps; lifecycle timestamps and optional expiry. The two account relations are explicitly named and use restrictive deletion so import evidence does not cascade away with an account.

Indexes cover status/creation polling and history, requester history, and status/lease recovery. Idempotency key is unique.

### `ImportRowOutcome`

Stores one outcome per source row without storing raw source contents. `(jobId,rowNumber)` is unique; job/status/row supports result access. The job relation is restrictive. Status and positive row number are checked in SQLite migration SQL.

### `ImportChunk`

Stores deterministic chunk range, state, attempt and worker identity, ownership version, aggregate counts and timing. `(jobId,chunkNumber)` is unique; status/start and job/status indexes support worker/history access. Range and nonnegative values are checked in SQLite migration SQL.

The migration applies to the normal ordered SQLite chain, which has 15 migrations after this addition. Its SHA-256 is `7584A4066BB27824A34CA3B4AB475651727EF73354058E5199181CC1B82ADA4A`.

The SQLite-only `CHECK` constraints are manually included in the SQL migration because Prisma's current datamodel does not express these `CHECK`s as first-class schema declarations. A future migration generator/schema-diff review must preserve them explicitly. They have not been tested on PostgreSQL.

## Lifecycle and authorization

The service validates legal transitions centrally. User-facing transitions cannot assign worker-owned states. Job creation reuses an existing idempotency key only for the same persisted actor and entity category; a conflicting actor/category is rejected. Approval binds to the exact preview fingerprint, which includes the file hash, canonical mapping, scope snapshot and validator version. A scope change invalidates the preview and approval. Cancellation while processing becomes `CANCEL_REQUESTED`; worker finalization uses its current fence and distinguishes zero-write cancellation from partial cancellation.

Authorization reads persisted `UserAccount` role and active status; no client role is accepted. Faculty/staff (`FACULTY`) import remains `SYSTEM_ADMIN` only. Student imports use the existing `MANAGE_ACADEMICS` permission and the existing provisional HOD programme scope. The scope snapshot is evidence only: current authority is re-derived before use, including processing. This does not create individual HOD assignments or institutional approval policy. Independent approval is supported as a lifecycle option; this milestone does not assert an institution-wide rule requiring it for every import.

## Worker ownership and atomic chunk contract

- Worker identity is generated by the server-side worker object, not supplied as an authorization claim.
- Claims use conditional SQL updates against observed job state/version and lease data; each successful claim increments `ownershipVersion`.
- Reclaim requires an expired `PROCESSING` lease or eligible `RETRY_WAIT` state. A new lease receives a greater fencing token.
- Lease renewal and retry scheduling are conditional on current owner, token and unexpired lease.
- Chunk commit begins with a conditional update of the job row matching status, owner, fencing token and live lease, inside the same transaction as destination writes and ledger updates.
- Destination callback writes, row outcomes, chunk `COMMITTED`, job counters and next-row checkpoint commit or roll back together.
- Cancellation is rechecked by the same fenced commit gate; after cancellation state changes, a worker cannot commit another chunk.

The two-independent-client race test observed exactly one successful claimant. The expired-lease test observed a newer fence, rejected the stale worker before its destination callback, then verified rollback and a successful current-worker commit. These checks use independent Prisma clients/connections in one process, not a multi-process stress test. SQLite single-writer behavior and multi-host deployment are not claimed as verified. The architecture remains single-host; no worker process was started or added.

## Test and validation evidence

Successful final command:

```text
node scripts/run_g193_disposable_tests.mjs
```

Final isolated DB: `C:\Users\ADMIN\AppData\Local\Temp\campusos-g193-f086e4fd28e2f528a182cb8723ceed38\g193_fixture.db` (retained; no cleanup). The runner confirmed this exact path with Prisma `PRAGMA database_list` before and after the 15-migration deploy, with foreign keys enabled.

| # | Test | Result |
|---:|---|---|
| 1 | `prisma-target-and-foreign-keys-verified` | PASS |
| 2 | `role-and-category-authorization` | PASS |
| 3 | `idempotency-key-reuses-only-same-actor-and-category` | PASS |
| 4 | `file-metadata-is-server-keyed-and-validation-is-explicit` | PASS |
| 5 | `legal-illegal-and-server-owned-state-transitions` | PASS |
| 6 | `preview-fingerprint-and-independent-approval` | PASS |
| 7 | `changed-hod-programme-scope-invalidates-preview-and-approval` | PASS |
| 8 | `foreign-keys-checks-and-unique-ledger-keys` | PASS |
| 9 | `database-check-constraints-reject-invalid-status-and-negative-counters` | PASS |
| 10 | `two-independent-workers-cannot-both-claim-one-job` | PASS |
| 11 | `expired-lease-reclaim-fences-stale-worker-and-atomic-chunk-reconciles` | PASS |
| 12 | `cancellation-stops-future-chunks-and-finishes-partial-state` | PASS |
| 13 | `final-sqlite-integrity-and-foreign-key-check` | PASS |

The SQLite run ended with `PRAGMA integrity_check = ok` and zero rows from `PRAGMA foreign_key_check`. Expected rejected-operation errors appeared in Prisma logs for FK, uniqueness and CHECK assertions; those are the asserted outcomes, not test failures.

| Validation | Command / outcome |
|---|---|
| Prisma datamodel | `node node_modules/prisma/build/index.js validate --schema prisma/schema.prisma` — PASS |
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit --incremental false` — PASS, exit 0 |
| Focused ESLint | ESLint on the three services, test and runner (runner included with `--no-ignore`) — PASS, exit 0, no warnings |
| Prisma Client generation | **BLOCKED** — standard generation could not replace the locked engine file held by a running process. A temporary-output attempt was stopped after Prisma warned auto-install might be attempted; no install was allowed or performed. Existing client was not replaced. |
| PostgreSQL | NOT TESTED; no PostgreSQL connection made. |
| Browser / actual import UI | NOT TESTED; no upload or UI is in this scope. |

## Commands and migration attempts

Executed validation and test commands:

```text
node node_modules/prisma/build/index.js validate --schema prisma/schema.prisma
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js --no-warn-ignored --no-ignore scripts/run_g193_disposable_tests.mjs src/lib/services/importAuthorizationService.ts src/lib/services/importJobLifecycle.ts src/lib/services/importWorkerOwnership.ts tests/g19_3_import_foundation.test.ts
node scripts/run_g193_disposable_tests.mjs
```

The runner invokes installed Prisma 5.22.0 `migrate deploy --schema prisma/schema.prisma` only after creating a unique temp SQLite file and verifying its resolved path. Initial disposable attempts exposed test guard/assertion issues, which were corrected; the final fresh run passed 13/13. No failed run targeted a protected database.

## Limitations and next gate

- New model delegates are not present in the current generated client. The new ledger services use Prisma's existing parameterized `$queryRaw`, `$executeRaw` and `$transaction` APIs; existing model delegates are used only for test-only synthetic Student/Enrolment writes.
- Regeneration is still needed when the held client engine is safely available; do not stop the process holding it. This is why status is PARTIALLY VERIFIED.
- No durable file staging, streaming parser, import category execution, retention cleanup, persistent worker process, operational monitoring or recovery after actual process restart exists yet.
- Expiration timestamps are schema fields only. No 50 MiB limit or retention period is fixed as institutional policy; those remain configurable decisions for later work.
- SQLite fencing/atomicity checks passed for this disposable fixture. PostgreSQL SQL/catalog compatibility, multi-process stress and ambiguous process/network interruption remain untested.
- G.19.4 must not begin until review and explicit authorization. The useful next step is to arrange a safe window for Prisma Client regeneration without interrupting unrelated processes, then repeat focused tests and add a separate multi-process claim/fence exercise before connecting uploads or import execution.

## Before/after path inventory

The path lists below are generated from the captured baseline status manifest and final `git status --short --untracked-files=all`. Status prefixes are retained so pre-existing modifications remain distinguishable. The complete baseline contains 354 entries; the final inventory contains those same paths plus the six entries listed above.

### Baseline inventory (354 paths)


``text
 M CAMPUSOS_PRODUCT_AUDIT.md
 M docs/PRODUCTION_READINESS_AND_DATABASE_MIGRATION_PLAN.md
 M docs/campusos_real_erp_blueprint_and_roadmap.md
 M next.config.ts
 M package-lock.json
 M package.json
 M prisma/schema.prisma
 M scripts/provision_targeted_accounts.ts
 M src/app/api/students/[id]/documents/[docId]/download/route.ts
 M src/app/api/students/[id]/photo/route.ts
 M src/app/globals.css
 M src/app/modules/help/page.tsx
 M src/app/page.tsx
 M src/components/auth/AnimatedLampLogin.tsx
 M src/components/auth/CinematicWelcomeTransition.tsx
 M src/components/common/AnimatedReveal.tsx
 M src/components/common/GlobalSearchModal.tsx
 M src/components/common/IdentityPhoto.tsx
 M src/components/common/NotificationPopover.tsx
 M src/components/common/ProfileModal.tsx
 M src/components/dashboard/ExecutiveOverview.tsx
 M src/components/dashboard/ModuleSwitchboard.tsx
 M src/components/layout/AppShell.tsx
 M src/components/layout/Sidebar.tsx
 M src/components/layout/TopBar.tsx
 M src/components/modules/AcademicsView.tsx
 M src/components/modules/ModulePlaceholder.tsx
 M src/components/modules/academics/AcademicAuditPanel.tsx
 M src/components/modules/attendance/AttendanceView.tsx
 M src/components/modules/attendance/timetableLayout.ts
 M src/components/modules/calendar/CalendarView.tsx
 M src/components/modules/calendar/EventDetailModal.tsx
 M src/components/modules/calendar/EventFormModal.tsx
 M src/components/modules/examinations/ExaminationsView.tsx
 M src/components/modules/facilities/FacilitiesView.tsx
 M src/components/modules/faculty/FacultyDossierView.tsx
 M src/components/modules/faculty/FacultyView.tsx
 M src/components/modules/finance/FinanceView.tsx
 M src/components/modules/help/HelpSupportView.tsx
 M src/components/modules/notices/NoticeDetailModal.tsx
 M src/components/modules/notices/NoticesView.tsx
 M src/components/modules/placements/PlacementsView.tsx
 M src/components/modules/portal/FacultyPortalView.tsx
 M src/components/modules/portal/RecipientNoticeDetailModal.tsx
 M src/components/modules/portal/StudentPortalView.tsx
 M src/components/modules/reports/ReportsView.tsx
 M src/components/modules/settings/SettingsView.tsx
 M src/components/modules/students/StudentDossierView.tsx
 M src/components/modules/students/StudentsView.tsx
 M src/lib/actions/academics.ts
 M src/lib/actions/attendance.ts
 M src/lib/actions/deletionRequests.ts
 M src/lib/actions/examinations.ts
 M src/lib/actions/facilities.ts
 M src/lib/actions/faculty.ts
 M src/lib/actions/fees.ts
 M src/lib/actions/placements.ts
 M src/lib/actions/portalFaculty.ts
 M src/lib/actions/portalStudent.ts
 M src/lib/actions/profilePhotos.ts
 M src/lib/actions/reports.ts
 M src/lib/actions/search.ts
 M src/lib/actions/studentDocuments.ts
 M src/lib/actions/students.ts
 M src/lib/actions/timetable.ts
 M src/lib/auth/academicYearContext.ts
 M src/lib/dal/academicRepository.ts
 M src/lib/dal/assessmentDivisionRepository.ts
 M src/lib/dal/attendanceRepository.ts
 M src/lib/dal/examRepository.ts
 M src/lib/dal/facilitiesRepository.ts
 M src/lib/dal/facultyRepository.ts
 M src/lib/dal/feeRepository.ts
 M src/lib/dal/placementsRepository.ts
 M src/lib/dal/reportsRepository.ts
 M src/lib/dal/settingsRepository.ts
 M src/lib/dal/studentRepository.ts
 M src/lib/dal/timetableRepository.ts
 M src/lib/db.ts
 M src/lib/services/academicProgressionService.ts
 M src/lib/services/assessmentDivisionService.ts
 M src/lib/services/calendarService.ts
 M src/lib/services/noticesService.ts
 M src/lib/services/resultCompilationService.ts
 M src/lib/utils/dataProvenance.ts
 M src/lib/utils/facultyMapper.ts
 M src/lib/utils/studentMapper.ts
 M src/types/faculty.ts
 M src/types/student.ts
 M tests/timetable_workspace.test.ts
?? Animated-Logout-Button.zip
?? Kinetic-Morph-Loading-Animtion.zip
?? docs/CAMPUSOS_PRODUCT_BASELINE_RESET.md
?? docs/CLAUDE_INDEPENDENT_TECHNICAL_HANDOVER.md
?? docs/DATABASE_BACKUP_AND_DISASTER_RECOVERY.md
?? docs/DEFECT_AND_SECURITY_REGISTER.md
?? docs/G17_2_STAGING_DATABASE_VERIFICATION_REPORT.md
?? docs/G17_3_CROSS_DATABASE_ISOLATION_REVIEW.md
?? docs/G17_3_HBA_IMPLEMENTATION_READINESS.md
?? docs/G17_3_HBA_ISOLATION_IMPLEMENTATION_REPORT.md
?? docs/G17_3_HBA_ISOLATION_PREFLIGHT.md
?? docs/G17_3_POSTGRESQL_MIGRATION_REHEARSAL_REPORT.md
?? docs/G17_3_ROLE_VERIFICATION_REPORT.md
?? docs/G17_POSTGRESQL_LIVE_STAGING_VALIDATION_REPORT.md
?? docs/G18_0_CORE_FUNCTIONAL_AUTHORIZATION_ASSESSMENT.md
?? docs/G18_0_R1_AUTHORIZATION_SCOPE_RECONCILIATION.md
?? docs/G18_1_PROGRAMME_COMPATIBILITY_AND_PRIORITY_VALIDATION_REPORT.md
?? docs/G18_2_R1_SECURITY_REGRESSION_REPORT.md
?? docs/G18_2_R2_HOD_DASHBOARD_SCOPE_AND_FIXTURE_REPORT.md
?? docs/G19_1_BULK_IMPORT_RELIABILITY_AUDIT.md
?? docs/G19_1_R1_PRESERVATION_RECONCILIATION.md
?? docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md
?? docs/G4_8_5_UX_PERFORMANCE_STABILIZATION_REPORT.md
?? docs/G4_8_6_WEEKLY_TIMETABLE_LAYOUT_REPORT.md
?? docs/G4_8_7_TIMETABLE_AND_FACULTY_PORTRAIT_REPORT.md
?? docs/G4_8_CONTROLLED_INTEGRATION_REPORT.md
?? docs/G4_8_OFFICIAL_IMAGE_ASSET_INVENTORY.md
?? docs/G4_8_OFFICIAL_RPIHM_INSTITUTIONAL_RESEARCH.md
?? docs/G5_1_IDENTITY_AND_PORTRAIT_EXPERIENCE_REPORT.md
?? docs/G5_1_PORTRAIT_ASSET_INVENTORY.md
?? docs/G5_2_PRESENTATION_REFINEMENT_REPORT.md
?? docs/G5_3_ENVIRONMENT_IDENTITY_AND_ROADMAP.md
?? docs/G5_4_2_FINANCIAL_RUNTIME_ACCEPTANCE.md
?? docs/G5_4_3_FINANCIAL_CROSS_MODULE_ACCEPTANCE.md
?? docs/G5_4_FINANCIAL_RECONCILIATION_AND_LIFECYCLE.md
?? docs/G5_5_10_PRISMA_CONNECTION_INTERRUPTION_REPORT.md
?? docs/G5_5_11_INVOICE_SNAPSHOT_ARCHITECTURE_READINESS_REVIEW.md
?? docs/G5_5_12_INSTITUTIONAL_OWNER_DECISION_PACK.md
?? docs/G5_5_13_DECISION_PACK_FINAL_REVIEW.md
?? docs/G5_5_14_FINAL_PRECISION_CORRECTIONS_REPORT.md
?? docs/G5_5_1_INVOICE_SNAPSHOT_RISK_REVIEW.md
?? docs/G5_5_2_ARCHITECTURE_DECISION_REGISTER.md
?? docs/G5_5_3_PROVIDER_FEASIBILITY_REPORT.md
?? docs/G5_5_4_OWNER_DECISION_REGISTER.md
?? docs/G5_5_5_SQLITE_PROTOTYPE_VALIDATION_REPORT.md
?? docs/G5_5_6_SQLITE_PROTOTYPE_VERIFICATION_REPORT.md
?? docs/G5_5_7_SQLITE_EDGE_AND_PRISMA_VALIDATION_REPORT.md
?? docs/G5_5_8_PRISMA_PAYMENT_CONCURRENCY_REPORT.md
?? docs/G5_5_9_PRISMA_RETRY_AND_AMBIGUOUS_COMMIT_REPORT.md
?? docs/G5_5_INVOICE_SNAPSHOT_ARCHITECTURE.md
?? docs/G6_10_RUNTIME_STABILITY_PERFORMANCE_REPORT.md
?? docs/G6_1_COMPREHENSIVE_ERP_FUNCTIONAL_AUDIT.md
?? docs/G6_1_ERP_COMPLETION_ROADMAP.md
?? docs/G6_1_EXECUTIVE_DEMO_READINESS.md
?? docs/G6_2_CORE_WORKFLOW_ACCEPTANCE_MATRIX.md
?? docs/G6_2_FUNCTIONAL_DEFECT_REGISTER.md
?? docs/G6_2_ISOLATED_RUNTIME_ACCEPTANCE_REPORT.md
?? docs/G6_3_CORE_INTEGRITY_CORRECTIONS_REPORT.md
?? docs/G6_3_REGRESSION_ACCEPTANCE_MATRIX.md
?? docs/G6_4_EXAMINATION_RESULTS_ACCEPTANCE_MATRIX.md
?? docs/G6_4_EXAMINATION_RESULTS_IMPLEMENTATION_REPORT.md
?? docs/G6_6_PERFORMANCE_OPTIMIZATION_REPORT.md
?? docs/G6_7_AUTHENTICATED_PERFORMANCE_REPORT.md
?? docs/G6_7_UI_RESTORATION_HANDOFF.md
?? docs/G6_8_UI_RESTORATION_REPORT.md
?? docs/G6_9_DASHBOARD_PERFORMANCE_TIMETABLE_UX_REPORT.md
?? docs/G7_0_FUNCTIONAL_COMPLETION_ASSESSMENT.md
?? docs/G7_1_SAFE_TEST_INFRASTRUCTURE_AND_SCOPE_CLOSURE_REPORT.md
?? docs/G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md
?? docs/G8_CORE_ERP_INTEGRATION_PLAN.md
?? docs/INSTITUTIONAL_DECISION_REGISTER.md
?? docs/MANUAL_BRAVE_ACCEPTANCE_CHECKLIST.md
?? docs/MASTER_DELIVERY_PLAN.md
?? docs/POSTGRESQL_COMPATIBILITY_ASSESSMENT.md
?? docs/POSTGRESQL_MIGRATION_ACCEPTANCE_PLAN.md
?? docs/POSTGRESQL_STAGING_AND_DEPLOYMENT_REPORT.md
?? docs/POSTGRESQL_STAGING_SETUP_GUIDE.md
?? docs/PRODUCTION_DEPLOYMENT_READINESS.md
?? docs/RELEASE_AND_ACCEPTANCE_RECORD.md
?? docs/design-audit-g34/MILESTONE_G3_5_6_AUTHENTIC_SEARCH_BAR_AND_POINTER_LIGHTING_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_7_SEARCH_AND_COMMAND_DIALOG_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_8_LIQUID_GLASS_DESIGN_SYSTEM_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_GLOBAL_DESIGN_SYSTEM_IMPLEMENTATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_0_DESIGN_SYSTEM_VERIFICATION_AND_STUDENTS_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_10_PLACEMENTS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_11_FACILITIES_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_12_CALENDAR_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_13_SETTINGS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_14_DASHBOARD_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_1_ACADEMICS_AND_EVIDENCE_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_2_ATTENDANCE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_3_TIMETABLE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_4_EXAMINATIONS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_5_NOTICES_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_6_REPORTS_ANALYTICS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_7_STUDENT_PORTAL_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_PORTAL_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_RESOURCES_EXTENSION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_RESOURCES_SECURITY_CLOSURE.md
?? docs/design-audit-g34/MILESTONE_G3_6_9_FINANCE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_0_PREMIUM_VISUALISATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_10_PREMIUM_INSTITUTIONAL_GLASS_DASHBOARD_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_11_ORIGINAL_LIQUID_GLASS_AND_TREASURY_PRECISION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_1_VISUAL_INTELLIGENCE_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_2_GLOBAL_LIQUID_GLASS_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_3_EXECUTIVE_DASHBOARD_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_4_TREASURY_INTELLIGENCE_REBUILD_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_5_TREASURY_VISUAL_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_6_TREASURY_REBUILD_AND_DATABASE_CONSOLIDATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_7_TREASURY_GRAPH_RESTORATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_8_TREASURY_FINAL_CHART_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_9_EXECUTIVE_DASHBOARD_COMMAND_CENTRE_REPORT.md
?? docs/g18-2-admin-dashboard.jpg
?? docs/g18-2-admin-faculty.jpg
?? docs/g18-2-admin-finance.jpg
?? docs/g18-2-admin-notices.jpg
?? docs/g18-2-admin-students.jpg
?? docs/g18-2-admin-timetable.jpg
?? docs/g18-2-login.jpg
?? prisma/migrations/20261227133000_add_v1_support_admissions_leave/migration.sql
?? prisma/postgres/migrations/0001_baseline/migration.sql
?? prisma/postgres/migrations/0002_custom_invariants/migration.sql
?? prisma/postgres/migrations/migration_lock.toml
?? prisma/postgres/schema.prisma
?? prisma/proposed_v1_expansion.prisma
?? prisma/proposed_v1_expansion.sql
?? public/images/demo-portraits/faculty/2955239-160.webp
?? public/images/demo-portraits/faculty/2955239-480.webp
?? public/images/demo-portraits/faculty/36781271-160.webp
?? public/images/demo-portraits/faculty/36781271-480.webp
?? public/images/demo-portraits/faculty/6326064-160.webp
?? public/images/demo-portraits/faculty/6326064-480.webp
?? public/images/demo-portraits/faculty/8423883-160.webp
?? public/images/demo-portraits/faculty/8423883-480.webp
?? public/images/demo-portraits/students/16329567-160.webp
?? public/images/demo-portraits/students/16329567-480.webp
?? public/images/demo-portraits/students/16461275-160.webp
?? public/images/demo-portraits/students/16461275-480.webp
?? public/images/demo-portraits/students/41639410-160.webp
?? public/images/demo-portraits/students/41639410-480.webp
?? public/images/demo-portraits/students/5538007-160.webp
?? public/images/demo-portraits/students/5538007-480.webp
?? scripts/__pycache__/g5556_sqlite_prototype.cpython-312.pyc
?? scripts/__pycache__/g558_prisma_payment_concurrency.cpython-312.pyc
?? scripts/backup_database.ts
?? scripts/campusos_product_baseline_measure.cjs
?? scripts/g17_3_prepare_staging_roles.sql
?? scripts/g4_1_academic_foundation.py
?? scripts/g4_2_teaching_operations.py
?? scripts/g4_3_examination_foundation.py
?? scripts/g4_4_finance_demonstration.py
?? scripts/g4_5_notices_calendar_demonstration.py
?? scripts/g4_6_facilities_demonstration.py
?? scripts/g5510_prisma_commit_recovery.py
?? scripts/g5556_sqlite_prototype.py
?? scripts/g557_sqlite_edge_validation.py
?? scripts/g558_prisma_payment_concurrency.py
?? scripts/g559_prisma_retry_recovery.py
?? scripts/g66_notice_read_test.ts
?? scripts/g66_readonly_profile.ts
?? scripts/prepare_postgres_staging.mjs
?? scripts/prepare_product_preview.py
?? scripts/restore_database_staging.ts
?? scripts/run_g7_disposable_tests.mjs
?? scripts/run_safe_package_test.mjs
?? scripts/seed_g11_hod_demo.ts
?? scripts/test_financial_acceptance.ts
?? scripts/test_g7_disposable_guard.mjs
?? scripts/verify_backup.ts
?? src/app/api/design-evidence/[filename]/route.ts
?? src/app/api/resources/[id]/download/route.ts
?? src/app/design-evidence/page.tsx
?? src/app/design-system/page.tsx
?? src/components/common/ui/FilterBar.tsx
?? src/components/common/ui/ModuleSearchInput.tsx
?? src/components/common/ui/PageHeader.tsx
?? src/components/common/ui/StatusPill.tsx
?? src/components/common/ui/index.ts
?? src/components/dashboard/viz/CollectionAreaChart.tsx
?? src/components/dashboard/viz/RadialGauge.tsx
?? src/components/dashboard/viz/RankedBarChart.tsx
?? src/components/dashboard/viz/SegmentedPipeline.tsx
?? src/components/design-system/DesignSystemPrototype.tsx
?? src/components/layout/AnimatedSearchBar.tsx
?? src/components/layout/WorkspaceIdentityContext.tsx
?? src/components/modules/attendance/LeaveManagementPanel.tsx
?? src/components/modules/help/SupportTicketingPanel.tsx
?? src/components/modules/portal/FacultyAcademicResourcesView.tsx
?? src/components/modules/portal/StudentLearningResourcesView.tsx
?? src/components/modules/reports/V1OperationalReportsPanel.tsx
?? src/components/modules/students/AdmissionsFunnelPanel.tsx
?? src/components/modules/timetable/TimetableView.tsx
?? src/components/modules/timetable/timetableColors.ts
?? src/components/ui/glass/GlassSurface.tsx
?? src/components/ui/glass/glass.css
?? src/components/ui/glass/index.ts
?? src/components/ui/tactile/RecessedInput.tsx
?? src/components/ui/tactile/TactileButton.tsx
?? src/components/ui/tactile/TactileToggle.tsx
?? src/components/ui/tactile/index.ts
?? src/components/viz/ProgrammeTreemapChart.tsx
?? src/components/viz/TreasuryIntelligenceChart.tsx
?? src/components/viz/WorkflowPipelineChart.tsx
?? src/lib/actions/academicResources.ts
?? src/lib/actions/admissions.ts
?? src/lib/actions/bulkImport.ts
?? src/lib/actions/leave.ts
?? src/lib/actions/supportTickets.ts
?? src/lib/actions/v1Operations.ts
?? src/lib/auth/programmeScope.ts
?? src/lib/backup/backupService.ts
?? src/lib/backup/restoreService.ts
?? src/lib/backup/sqliteEngine.ts
?? src/lib/backup/verifyService.ts
?? src/lib/config/envValidation.ts
?? src/lib/dal/admissionsRepository.ts
?? src/lib/dal/leaveRepository.ts
?? src/lib/dal/supportTicketRepository.ts
?? src/lib/dashboard/dashboardScope.ts
?? src/lib/dashboard/policySummary.ts
?? src/lib/glass/filters.ts
?? src/lib/sqliteDatabasePath.ts
?? src/lib/utils/admissionsFunnel.ts
?? src/lib/utils/bulkImport.ts
?? src/lib/utils/demoPortraits.ts
?? src/lib/utils/displayIdentity.ts
?? src/lib/utils/leaveManagement.ts
?? src/lib/utils/optimisticNoticeRead.ts
?? src/lib/utils/supportTicketing.ts
?? src/lib/viz/autoSelect.ts
?? src/lib/viz/types.ts
?? src/lib/viz/useInViewGrow.ts
?? tests/backup_restore_drill.test.ts
?? tests/backup_wal_mode_drill.test.ts
?? tests/batch2_auth_matrix.test.ts
?? tests/batch3_integration_journeys.test.ts
?? tests/fc1_reports_register_enrolment_integrity.test.ts
?? tests/fc2_notices_exams_integrity.test.ts
?? tests/fc3_finance_calendar_placements_integrity.test.ts
?? tests/g11_demo_db_and_bulk_import.test.ts
?? tests/g18_1_programme_compatibility.test.ts
?? tests/g18_2_authenticated_acceptance.ts
?? tests/g18_2_browser.mjs
?? tests/g18_2_fixture.py
?? tests/g18_2_r1_fixture.py
?? tests/g18_2_r1_security.test.ts
?? tests/g18_2_r2_dashboard_scope.test.ts
?? tests/g19_1_bulk_import_reliability.test.ts
?? tests/g6_3_authenticated_actions.mjs
?? tests/g6_3_core_integrity.test.ts
?? tests/g6_3_fixture.py
?? tests/g6_4_examination_lifecycle.test.ts
?? tests/g6_5_academic_workflow.test.ts
?? tests/g7_1_policy_summary.test.ts
?? tests/g8_1_timetable_attendance_integration.test.ts
?? tests/g8_2_student_enrolment_portal_integration.test.ts
?? tests/g8_3_faculty_assignment_timetable_portal_integration.test.ts
?? tests/g8_4_cross_module_reporting_dashboard_reconciliation.test.ts
?? tests/sec07_sec04_security_regression.test.ts
?? tests/v1_expansion_db_integration.test.ts
?? tests/v1_expansion_domain_lifecycle.test.ts
?? "ui ux reference/38ba5458c8f9633d2c624295598b5887.jpg"
?? "ui ux reference/mobile reference.jpg"
?? "ui ux reference/mobile.jpg"
``

### Final inventory (360 paths)


``text
 M CAMPUSOS_PRODUCT_AUDIT.md
 M docs/PRODUCTION_READINESS_AND_DATABASE_MIGRATION_PLAN.md
 M docs/campusos_real_erp_blueprint_and_roadmap.md
 M next.config.ts
 M package-lock.json
 M package.json
 M prisma/schema.prisma
 M scripts/provision_targeted_accounts.ts
 M src/app/api/students/[id]/documents/[docId]/download/route.ts
 M src/app/api/students/[id]/photo/route.ts
 M src/app/globals.css
 M src/app/modules/help/page.tsx
 M src/app/page.tsx
 M src/components/auth/AnimatedLampLogin.tsx
 M src/components/auth/CinematicWelcomeTransition.tsx
 M src/components/common/AnimatedReveal.tsx
 M src/components/common/GlobalSearchModal.tsx
 M src/components/common/IdentityPhoto.tsx
 M src/components/common/NotificationPopover.tsx
 M src/components/common/ProfileModal.tsx
 M src/components/dashboard/ExecutiveOverview.tsx
 M src/components/dashboard/ModuleSwitchboard.tsx
 M src/components/layout/AppShell.tsx
 M src/components/layout/Sidebar.tsx
 M src/components/layout/TopBar.tsx
 M src/components/modules/AcademicsView.tsx
 M src/components/modules/ModulePlaceholder.tsx
 M src/components/modules/academics/AcademicAuditPanel.tsx
 M src/components/modules/attendance/AttendanceView.tsx
 M src/components/modules/attendance/timetableLayout.ts
 M src/components/modules/calendar/CalendarView.tsx
 M src/components/modules/calendar/EventDetailModal.tsx
 M src/components/modules/calendar/EventFormModal.tsx
 M src/components/modules/examinations/ExaminationsView.tsx
 M src/components/modules/facilities/FacilitiesView.tsx
 M src/components/modules/faculty/FacultyDossierView.tsx
 M src/components/modules/faculty/FacultyView.tsx
 M src/components/modules/finance/FinanceView.tsx
 M src/components/modules/help/HelpSupportView.tsx
 M src/components/modules/notices/NoticeDetailModal.tsx
 M src/components/modules/notices/NoticesView.tsx
 M src/components/modules/placements/PlacementsView.tsx
 M src/components/modules/portal/FacultyPortalView.tsx
 M src/components/modules/portal/RecipientNoticeDetailModal.tsx
 M src/components/modules/portal/StudentPortalView.tsx
 M src/components/modules/reports/ReportsView.tsx
 M src/components/modules/settings/SettingsView.tsx
 M src/components/modules/students/StudentDossierView.tsx
 M src/components/modules/students/StudentsView.tsx
 M src/lib/actions/academics.ts
 M src/lib/actions/attendance.ts
 M src/lib/actions/deletionRequests.ts
 M src/lib/actions/examinations.ts
 M src/lib/actions/facilities.ts
 M src/lib/actions/faculty.ts
 M src/lib/actions/fees.ts
 M src/lib/actions/placements.ts
 M src/lib/actions/portalFaculty.ts
 M src/lib/actions/portalStudent.ts
 M src/lib/actions/profilePhotos.ts
 M src/lib/actions/reports.ts
 M src/lib/actions/search.ts
 M src/lib/actions/studentDocuments.ts
 M src/lib/actions/students.ts
 M src/lib/actions/timetable.ts
 M src/lib/auth/academicYearContext.ts
 M src/lib/dal/academicRepository.ts
 M src/lib/dal/assessmentDivisionRepository.ts
 M src/lib/dal/attendanceRepository.ts
 M src/lib/dal/examRepository.ts
 M src/lib/dal/facilitiesRepository.ts
 M src/lib/dal/facultyRepository.ts
 M src/lib/dal/feeRepository.ts
 M src/lib/dal/placementsRepository.ts
 M src/lib/dal/reportsRepository.ts
 M src/lib/dal/settingsRepository.ts
 M src/lib/dal/studentRepository.ts
 M src/lib/dal/timetableRepository.ts
 M src/lib/db.ts
 M src/lib/services/academicProgressionService.ts
 M src/lib/services/assessmentDivisionService.ts
 M src/lib/services/calendarService.ts
 M src/lib/services/noticesService.ts
 M src/lib/services/resultCompilationService.ts
 M src/lib/utils/dataProvenance.ts
 M src/lib/utils/facultyMapper.ts
 M src/lib/utils/studentMapper.ts
 M src/types/faculty.ts
 M src/types/student.ts
 M tests/timetable_workspace.test.ts
?? Animated-Logout-Button.zip
?? Kinetic-Morph-Loading-Animtion.zip
?? docs/CAMPUSOS_PRODUCT_BASELINE_RESET.md
?? docs/CLAUDE_INDEPENDENT_TECHNICAL_HANDOVER.md
?? docs/DATABASE_BACKUP_AND_DISASTER_RECOVERY.md
?? docs/DEFECT_AND_SECURITY_REGISTER.md
?? docs/G17_2_STAGING_DATABASE_VERIFICATION_REPORT.md
?? docs/G17_3_CROSS_DATABASE_ISOLATION_REVIEW.md
?? docs/G17_3_HBA_IMPLEMENTATION_READINESS.md
?? docs/G17_3_HBA_ISOLATION_IMPLEMENTATION_REPORT.md
?? docs/G17_3_HBA_ISOLATION_PREFLIGHT.md
?? docs/G17_3_POSTGRESQL_MIGRATION_REHEARSAL_REPORT.md
?? docs/G17_3_ROLE_VERIFICATION_REPORT.md
?? docs/G17_POSTGRESQL_LIVE_STAGING_VALIDATION_REPORT.md
?? docs/G18_0_CORE_FUNCTIONAL_AUTHORIZATION_ASSESSMENT.md
?? docs/G18_0_R1_AUTHORIZATION_SCOPE_RECONCILIATION.md
?? docs/G18_1_PROGRAMME_COMPATIBILITY_AND_PRIORITY_VALIDATION_REPORT.md
?? docs/G18_2_R1_SECURITY_REGRESSION_REPORT.md
?? docs/G18_2_R2_HOD_DASHBOARD_SCOPE_AND_FIXTURE_REPORT.md
?? docs/G19_1_BULK_IMPORT_RELIABILITY_AUDIT.md
?? docs/G19_1_R1_PRESERVATION_RECONCILIATION.md
?? docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md
?? docs/G19_3_DURABLE_IMPORT_FOUNDATION_REPORT.md
?? docs/G4_8_5_UX_PERFORMANCE_STABILIZATION_REPORT.md
?? docs/G4_8_6_WEEKLY_TIMETABLE_LAYOUT_REPORT.md
?? docs/G4_8_7_TIMETABLE_AND_FACULTY_PORTRAIT_REPORT.md
?? docs/G4_8_CONTROLLED_INTEGRATION_REPORT.md
?? docs/G4_8_OFFICIAL_IMAGE_ASSET_INVENTORY.md
?? docs/G4_8_OFFICIAL_RPIHM_INSTITUTIONAL_RESEARCH.md
?? docs/G5_1_IDENTITY_AND_PORTRAIT_EXPERIENCE_REPORT.md
?? docs/G5_1_PORTRAIT_ASSET_INVENTORY.md
?? docs/G5_2_PRESENTATION_REFINEMENT_REPORT.md
?? docs/G5_3_ENVIRONMENT_IDENTITY_AND_ROADMAP.md
?? docs/G5_4_2_FINANCIAL_RUNTIME_ACCEPTANCE.md
?? docs/G5_4_3_FINANCIAL_CROSS_MODULE_ACCEPTANCE.md
?? docs/G5_4_FINANCIAL_RECONCILIATION_AND_LIFECYCLE.md
?? docs/G5_5_10_PRISMA_CONNECTION_INTERRUPTION_REPORT.md
?? docs/G5_5_11_INVOICE_SNAPSHOT_ARCHITECTURE_READINESS_REVIEW.md
?? docs/G5_5_12_INSTITUTIONAL_OWNER_DECISION_PACK.md
?? docs/G5_5_13_DECISION_PACK_FINAL_REVIEW.md
?? docs/G5_5_14_FINAL_PRECISION_CORRECTIONS_REPORT.md
?? docs/G5_5_1_INVOICE_SNAPSHOT_RISK_REVIEW.md
?? docs/G5_5_2_ARCHITECTURE_DECISION_REGISTER.md
?? docs/G5_5_3_PROVIDER_FEASIBILITY_REPORT.md
?? docs/G5_5_4_OWNER_DECISION_REGISTER.md
?? docs/G5_5_5_SQLITE_PROTOTYPE_VALIDATION_REPORT.md
?? docs/G5_5_6_SQLITE_PROTOTYPE_VERIFICATION_REPORT.md
?? docs/G5_5_7_SQLITE_EDGE_AND_PRISMA_VALIDATION_REPORT.md
?? docs/G5_5_8_PRISMA_PAYMENT_CONCURRENCY_REPORT.md
?? docs/G5_5_9_PRISMA_RETRY_AND_AMBIGUOUS_COMMIT_REPORT.md
?? docs/G5_5_INVOICE_SNAPSHOT_ARCHITECTURE.md
?? docs/G6_10_RUNTIME_STABILITY_PERFORMANCE_REPORT.md
?? docs/G6_1_COMPREHENSIVE_ERP_FUNCTIONAL_AUDIT.md
?? docs/G6_1_ERP_COMPLETION_ROADMAP.md
?? docs/G6_1_EXECUTIVE_DEMO_READINESS.md
?? docs/G6_2_CORE_WORKFLOW_ACCEPTANCE_MATRIX.md
?? docs/G6_2_FUNCTIONAL_DEFECT_REGISTER.md
?? docs/G6_2_ISOLATED_RUNTIME_ACCEPTANCE_REPORT.md
?? docs/G6_3_CORE_INTEGRITY_CORRECTIONS_REPORT.md
?? docs/G6_3_REGRESSION_ACCEPTANCE_MATRIX.md
?? docs/G6_4_EXAMINATION_RESULTS_ACCEPTANCE_MATRIX.md
?? docs/G6_4_EXAMINATION_RESULTS_IMPLEMENTATION_REPORT.md
?? docs/G6_6_PERFORMANCE_OPTIMIZATION_REPORT.md
?? docs/G6_7_AUTHENTICATED_PERFORMANCE_REPORT.md
?? docs/G6_7_UI_RESTORATION_HANDOFF.md
?? docs/G6_8_UI_RESTORATION_REPORT.md
?? docs/G6_9_DASHBOARD_PERFORMANCE_TIMETABLE_UX_REPORT.md
?? docs/G7_0_FUNCTIONAL_COMPLETION_ASSESSMENT.md
?? docs/G7_1_SAFE_TEST_INFRASTRUCTURE_AND_SCOPE_CLOSURE_REPORT.md
?? docs/G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md
?? docs/G8_CORE_ERP_INTEGRATION_PLAN.md
?? docs/INSTITUTIONAL_DECISION_REGISTER.md
?? docs/MANUAL_BRAVE_ACCEPTANCE_CHECKLIST.md
?? docs/MASTER_DELIVERY_PLAN.md
?? docs/POSTGRESQL_COMPATIBILITY_ASSESSMENT.md
?? docs/POSTGRESQL_MIGRATION_ACCEPTANCE_PLAN.md
?? docs/POSTGRESQL_STAGING_AND_DEPLOYMENT_REPORT.md
?? docs/POSTGRESQL_STAGING_SETUP_GUIDE.md
?? docs/PRODUCTION_DEPLOYMENT_READINESS.md
?? docs/RELEASE_AND_ACCEPTANCE_RECORD.md
?? docs/design-audit-g34/MILESTONE_G3_5_6_AUTHENTIC_SEARCH_BAR_AND_POINTER_LIGHTING_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_7_SEARCH_AND_COMMAND_DIALOG_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_8_LIQUID_GLASS_DESIGN_SYSTEM_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_5_GLOBAL_DESIGN_SYSTEM_IMPLEMENTATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_0_DESIGN_SYSTEM_VERIFICATION_AND_STUDENTS_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_10_PLACEMENTS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_11_FACILITIES_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_12_CALENDAR_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_13_SETTINGS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_14_DASHBOARD_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_1_ACADEMICS_AND_EVIDENCE_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_2_ATTENDANCE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_3_TIMETABLE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_4_EXAMINATIONS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_5_NOTICES_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_6_REPORTS_ANALYTICS_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_7_STUDENT_PORTAL_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_PORTAL_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_RESOURCES_EXTENSION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_6_8_RESOURCES_SECURITY_CLOSURE.md
?? docs/design-audit-g34/MILESTONE_G3_6_9_FINANCE_UX_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_0_PREMIUM_VISUALISATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_10_PREMIUM_INSTITUTIONAL_GLASS_DASHBOARD_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_11_ORIGINAL_LIQUID_GLASS_AND_TREASURY_PRECISION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_1_VISUAL_INTELLIGENCE_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_2_GLOBAL_LIQUID_GLASS_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_3_EXECUTIVE_DASHBOARD_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_4_TREASURY_INTELLIGENCE_REBUILD_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_5_TREASURY_VISUAL_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_6_TREASURY_REBUILD_AND_DATABASE_CONSOLIDATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_7_TREASURY_GRAPH_RESTORATION_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_8_TREASURY_FINAL_CHART_REDESIGN_REPORT.md
?? docs/design-audit-g34/MILESTONE_G3_7_9_EXECUTIVE_DASHBOARD_COMMAND_CENTRE_REPORT.md
?? docs/g18-2-admin-dashboard.jpg
?? docs/g18-2-admin-faculty.jpg
?? docs/g18-2-admin-finance.jpg
?? docs/g18-2-admin-notices.jpg
?? docs/g18-2-admin-students.jpg
?? docs/g18-2-admin-timetable.jpg
?? docs/g18-2-login.jpg
?? prisma/migrations/20261227133000_add_v1_support_admissions_leave/migration.sql
?? prisma/migrations/20261227150000_add_durable_import_foundation/migration.sql
?? prisma/postgres/migrations/0001_baseline/migration.sql
?? prisma/postgres/migrations/0002_custom_invariants/migration.sql
?? prisma/postgres/migrations/migration_lock.toml
?? prisma/postgres/schema.prisma
?? prisma/proposed_v1_expansion.prisma
?? prisma/proposed_v1_expansion.sql
?? public/images/demo-portraits/faculty/2955239-160.webp
?? public/images/demo-portraits/faculty/2955239-480.webp
?? public/images/demo-portraits/faculty/36781271-160.webp
?? public/images/demo-portraits/faculty/36781271-480.webp
?? public/images/demo-portraits/faculty/6326064-160.webp
?? public/images/demo-portraits/faculty/6326064-480.webp
?? public/images/demo-portraits/faculty/8423883-160.webp
?? public/images/demo-portraits/faculty/8423883-480.webp
?? public/images/demo-portraits/students/16329567-160.webp
?? public/images/demo-portraits/students/16329567-480.webp
?? public/images/demo-portraits/students/16461275-160.webp
?? public/images/demo-portraits/students/16461275-480.webp
?? public/images/demo-portraits/students/41639410-160.webp
?? public/images/demo-portraits/students/41639410-480.webp
?? public/images/demo-portraits/students/5538007-160.webp
?? public/images/demo-portraits/students/5538007-480.webp
?? scripts/__pycache__/g5556_sqlite_prototype.cpython-312.pyc
?? scripts/__pycache__/g558_prisma_payment_concurrency.cpython-312.pyc
?? scripts/backup_database.ts
?? scripts/campusos_product_baseline_measure.cjs
?? scripts/g17_3_prepare_staging_roles.sql
?? scripts/g4_1_academic_foundation.py
?? scripts/g4_2_teaching_operations.py
?? scripts/g4_3_examination_foundation.py
?? scripts/g4_4_finance_demonstration.py
?? scripts/g4_5_notices_calendar_demonstration.py
?? scripts/g4_6_facilities_demonstration.py
?? scripts/g5510_prisma_commit_recovery.py
?? scripts/g5556_sqlite_prototype.py
?? scripts/g557_sqlite_edge_validation.py
?? scripts/g558_prisma_payment_concurrency.py
?? scripts/g559_prisma_retry_recovery.py
?? scripts/g66_notice_read_test.ts
?? scripts/g66_readonly_profile.ts
?? scripts/prepare_postgres_staging.mjs
?? scripts/prepare_product_preview.py
?? scripts/restore_database_staging.ts
?? scripts/run_g193_disposable_tests.mjs
?? scripts/run_g7_disposable_tests.mjs
?? scripts/run_safe_package_test.mjs
?? scripts/seed_g11_hod_demo.ts
?? scripts/test_financial_acceptance.ts
?? scripts/test_g7_disposable_guard.mjs
?? scripts/verify_backup.ts
?? src/app/api/design-evidence/[filename]/route.ts
?? src/app/api/resources/[id]/download/route.ts
?? src/app/design-evidence/page.tsx
?? src/app/design-system/page.tsx
?? src/components/common/ui/FilterBar.tsx
?? src/components/common/ui/ModuleSearchInput.tsx
?? src/components/common/ui/PageHeader.tsx
?? src/components/common/ui/StatusPill.tsx
?? src/components/common/ui/index.ts
?? src/components/dashboard/viz/CollectionAreaChart.tsx
?? src/components/dashboard/viz/RadialGauge.tsx
?? src/components/dashboard/viz/RankedBarChart.tsx
?? src/components/dashboard/viz/SegmentedPipeline.tsx
?? src/components/design-system/DesignSystemPrototype.tsx
?? src/components/layout/AnimatedSearchBar.tsx
?? src/components/layout/WorkspaceIdentityContext.tsx
?? src/components/modules/attendance/LeaveManagementPanel.tsx
?? src/components/modules/help/SupportTicketingPanel.tsx
?? src/components/modules/portal/FacultyAcademicResourcesView.tsx
?? src/components/modules/portal/StudentLearningResourcesView.tsx
?? src/components/modules/reports/V1OperationalReportsPanel.tsx
?? src/components/modules/students/AdmissionsFunnelPanel.tsx
?? src/components/modules/timetable/TimetableView.tsx
?? src/components/modules/timetable/timetableColors.ts
?? src/components/ui/glass/GlassSurface.tsx
?? src/components/ui/glass/glass.css
?? src/components/ui/glass/index.ts
?? src/components/ui/tactile/RecessedInput.tsx
?? src/components/ui/tactile/TactileButton.tsx
?? src/components/ui/tactile/TactileToggle.tsx
?? src/components/ui/tactile/index.ts
?? src/components/viz/ProgrammeTreemapChart.tsx
?? src/components/viz/TreasuryIntelligenceChart.tsx
?? src/components/viz/WorkflowPipelineChart.tsx
?? src/lib/actions/academicResources.ts
?? src/lib/actions/admissions.ts
?? src/lib/actions/bulkImport.ts
?? src/lib/actions/leave.ts
?? src/lib/actions/supportTickets.ts
?? src/lib/actions/v1Operations.ts
?? src/lib/auth/programmeScope.ts
?? src/lib/backup/backupService.ts
?? src/lib/backup/restoreService.ts
?? src/lib/backup/sqliteEngine.ts
?? src/lib/backup/verifyService.ts
?? src/lib/config/envValidation.ts
?? src/lib/dal/admissionsRepository.ts
?? src/lib/dal/leaveRepository.ts
?? src/lib/dal/supportTicketRepository.ts
?? src/lib/dashboard/dashboardScope.ts
?? src/lib/dashboard/policySummary.ts
?? src/lib/glass/filters.ts
?? src/lib/services/importAuthorizationService.ts
?? src/lib/services/importJobLifecycle.ts
?? src/lib/services/importWorkerOwnership.ts
?? src/lib/sqliteDatabasePath.ts
?? src/lib/utils/admissionsFunnel.ts
?? src/lib/utils/bulkImport.ts
?? src/lib/utils/demoPortraits.ts
?? src/lib/utils/displayIdentity.ts
?? src/lib/utils/leaveManagement.ts
?? src/lib/utils/optimisticNoticeRead.ts
?? src/lib/utils/supportTicketing.ts
?? src/lib/viz/autoSelect.ts
?? src/lib/viz/types.ts
?? src/lib/viz/useInViewGrow.ts
?? tests/backup_restore_drill.test.ts
?? tests/backup_wal_mode_drill.test.ts
?? tests/batch2_auth_matrix.test.ts
?? tests/batch3_integration_journeys.test.ts
?? tests/fc1_reports_register_enrolment_integrity.test.ts
?? tests/fc2_notices_exams_integrity.test.ts
?? tests/fc3_finance_calendar_placements_integrity.test.ts
?? tests/g11_demo_db_and_bulk_import.test.ts
?? tests/g18_1_programme_compatibility.test.ts
?? tests/g18_2_authenticated_acceptance.ts
?? tests/g18_2_browser.mjs
?? tests/g18_2_fixture.py
?? tests/g18_2_r1_fixture.py
?? tests/g18_2_r1_security.test.ts
?? tests/g18_2_r2_dashboard_scope.test.ts
?? tests/g19_1_bulk_import_reliability.test.ts
?? tests/g19_3_import_foundation.test.ts
?? tests/g6_3_authenticated_actions.mjs
?? tests/g6_3_core_integrity.test.ts
?? tests/g6_3_fixture.py
?? tests/g6_4_examination_lifecycle.test.ts
?? tests/g6_5_academic_workflow.test.ts
?? tests/g7_1_policy_summary.test.ts
?? tests/g8_1_timetable_attendance_integration.test.ts
?? tests/g8_2_student_enrolment_portal_integration.test.ts
?? tests/g8_3_faculty_assignment_timetable_portal_integration.test.ts
?? tests/g8_4_cross_module_reporting_dashboard_reconciliation.test.ts
?? tests/sec07_sec04_security_regression.test.ts
?? tests/v1_expansion_db_integration.test.ts
?? tests/v1_expansion_domain_lifecycle.test.ts
?? "ui ux reference/38ba5458c8f9633d2c624295598b5887.jpg"
?? "ui ux reference/mobile reference.jpg"
?? "ui ux reference/mobile.jpg"
``
