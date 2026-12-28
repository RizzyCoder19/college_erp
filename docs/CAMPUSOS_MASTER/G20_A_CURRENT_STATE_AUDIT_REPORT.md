# G.20-A Current-State Audit Report

**Date:** 2026-12-28  
**Overall assessment:** **PARTIALLY VERIFIED** — substantial ERP implementation and durable import work exist, but multiple high-risk workflow, authorization, policy, operations and manual acceptance gates remain open. This is an audit/planning milestone only.

## Executive summary

CampusOS is not a new or empty project. The current source contains a Next.js App Router ERP, Prisma SQLite schema with 68 models, dedicated route/action/service/DAL areas for major academic and institutional operations, four application roles, user-bound self-service portals, tests and a substantial G.19 import stack. Several older plans still describe admissions, leave, support, resources, schema size or database state that no longer matches current source. These documents are historical evidence, not current truth.

Implementation existence is materially stronger than complete institutional acceptance. Actual HOD authority remains provisional and not account-specific. Finance exactness/snapshot/accounting choices D01–D10 await owner answers. Official examination computation waits for ratified policy. The worker is a separately launched Node process, not a supervised service; full multi-process stress, 10k/25k managed-worker, abrupt mid-transaction failure, cancellation race, browser acceptance and production storage are unverified. PostgreSQL local staging and candidate artifacts exist, but no accepted G.17.3 migration rehearsal or application integration has occurred. AI is not implemented. The canonical `prisma/dev.db` was treated as protected and only hashed; no DB queries/tests were run in G20-A.

## Fresh repository and database baseline

| Item | Observation |
|---|---|
| Branch / HEAD | `main` / `52719a471e58fb7945824fbb3d9688e2d727708d` |
| Initial `git status --short --untracked-files=all` | 399 pre-existing entries: 91 tracked modifications and 308 untracked paths (captured complete path list in Appendix A). Existing working tree was already heavily modified. |
| Canonical `prisma/dev.db` | SHA-256 `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`; 1,662,976 bytes. Read for file hash only. |
| Toolchain observation | Node v24.19.0, npm 11.17.0; package manifest declares Next 16.4.6, React 19.3.0, Prisma 5.22.x. |
| Code and schema | 68 Prisma models; 17 existing SQLite migration directories; current source uses Prisma SQLite. This count does not mean 68 complete modules. |
| G20-A tests | None run. Test evidence below is explicitly historical and cited to milestone reports. |

No source, schema, migration, environment, dependency or database was changed by the G20-A audit. No PostgreSQL connection, migration, import, deployment or test was run. A dated addendum was made to the existing living roadmap and five requested planning documents were added. Final path reconciliation is in the closing section; baseline inventory path-by-path is Appendix A.

## What was inspected

- Current Next.js routes and API route files under `src/app`.
- Domain actions under `src/lib/actions`, repositories/DAL and services, role/session/scope files under `src/lib/auth`.
- `prisma/schema.prisma`, migration inventory, package scripts/dependency versions, relevant test file inventory and worker runners.
- Existing PRDs/plans including `docs/campusos_real_erp_blueprint_and_roadmap.md`, `docs/MASTER_DELIVERY_PLAN.md`, `docs/ERP_MASTER_BLUEPRINT.md`, `CAMPUSOS_PRODUCT_AUDIT.md`, G.5 finance decision reports, G.6 integrity/exam/performance reports, G.17 PostgreSQL reports, G.18 security/programme reports, and G.19.1–G.19.8 reports.
- Current source entrypoints: `src/app/modules/[slug]/page.tsx`, special imports/help/portal/receipt/dossier pages, `src/components/modules/ModulePlaceholder.tsx`, `src/components/layout/AppShell.tsx`, `src/components/modules/students/StudentsView.tsx`, `src/lib/auth/roles.ts`, `src/lib/auth/programmeScope.ts`, `src/lib/services/importAuthorizationService.ts`, `src/lib/services/importJobLifecycle.ts`, `src/lib/services/importProcessingService.ts` and `src/lib/services/importWorkerCoordinator.ts`.

This is a source/docs inventory, not a full dynamic test, per-screen browser walk, all-action call-graph proof, full schema data audit or production operations inspection. G20-A intentionally made no database queries or test writes.

## Repository architecture inventory

- **Pages/routes:** root dashboard; login; generic protected module slug page; students/faculty detail pages; finance receipt page; help; imports workspace; student and faculty portals; student receipt portal. API routes include auth/dev utilities, faculty photo, import jobs/file/preview/errors, resource download, student document/photo downloads and verification/design-evidence routes.
- **Actions:** auth, student, faculty, academics, attendance, timetable, examinations, fees, notices, calendar, placements, facilities, reports, settings, governance, policies, student/faculty portals, deletion requests, photos/documents/resources, admissions, leave, support tickets, V1 operations, bulk import, workload and search.
- **Services/DAL:** domain-specific repositories, services for student/faculty/academic/workflow/finance/reporting/portal/import and supporting validation/authorization utilities. Their existence does not establish that every caller is complete or scoped correctly.
- **Schema:** 68 models across academic master data, people/session, enrolment/teaching, timetable/attendance, assessment/result/audits, fees/invoices/receipts, documents, notices/events, governance/policy, placement/facilities, support/admissions/leave and import ledger.
- **Tests:** `tests/` includes module integration, G6/G8, G18 and G19 suites; many scripts use their own DB setup. G20-A did not execute them because every exact runner/database target would need fresh review and the task is audit-only.
- **Operations:** SQLite is the app provider. Import worker is run manually as a separate Node/tsx process. No supervised OS service, production deployment, live browser performance baseline or proven production monitoring was established.

## Module evidence matrix

Status terms are from the requested controlled vocabulary. “Implemented” refers to code presence; “verified” refers only to cited evidence. There is no claim that all manual acceptance happened.

| Module | Existing implementation / backend and frontend | Security / integration / test evidence | Known defect, missing work, dependency and priority |
|---|---|---|---|
| Admissions | Applicant/Application/Activity models, actions, route/module interactions | Synthetic integration evidence appears in G6/G8 suites; not full user-accepted funnel | Validate duplicate/race/decision/conversion transaction and applicant-to-Student/Enrolment reconciliation. High; depends on G20-B and admission policy. PARTIALLY VERIFIED. |
| Students | `Student`, `Enrolment`, details/docs/photo, server actions, student module and portal | G6.3, G8.2, G18 test reports; record-scope tests partial | `StudentsView.tsx` includes local prototype/reconciliation behavior beside server-backed actions; trace all actions and remove misleading sources only in scoped implementation. Progression/transfer history and all downloads not exhaustive. High. PARTIALLY VERIFIED. |
| Faculty & Staff | `Staff`, assignments/profile photo, actions, view, portal and workload | G8.3 and G18 targeted evidence | Verify complete assigned-student dossier boundary, documents and staff management authority. Faculty CSV remains SYSTEM_ADMIN-only. High. PARTIALLY VERIFIED. |
| Academics | Year/term/department/programme/semester/subject/division models/services/actions/view | G18.1 compatibility evidence; G8 link tests | Historical validity, invalid relationship and scope consistency need full journey coverage. HOD account assignment is unresolved. High. PARTIALLY VERIFIED. |
| Attendance | Session and record models, service/actions/UI, timetable bridge | `g8_1_timetable_attendance_integration.test.ts`, G6 work | Finalized corrections, concurrency and complete roster/report reconciliation not established. High. PARTIALLY VERIFIED. |
| Timetable | Entries/assignments, actions and timetable workspace | `timetable_workspace.test.ts`, `g8_3` historical evidence | Direct mutation/filter matrix, assignment edge cases and actual UI behavior not comprehensively accepted. High. PARTIALLY VERIFIED. |
| Examinations & Results | Exam sessions/components/entries, submissions, result summaries/subjects and audits; service/actions/view | G6.4 lifecycle and G8 / G18 targeted history | Official compilation waits for ratified AcademicPolicy; weighted rules / result approvals policy not established; end-to-end publication not fully tested. Critical and BLOCKED for official use. |
| Finance | Structures/heads/invoices/receipts/sequence/audit; fee repository/actions/view and receipts | G5.4/G5.5 prototype/runtime/reconciliation reports | Float/Number money, mutable fee-head invoice descriptions/snapshot, allocations, idempotency/ambiguous commits, direct audit coverage and D01–D10. Critical, PARTIALLY VERIFIED and policy BLOCKED. |
| Notices | Notice/revision/read/ack models and actions/view | G18 R2 and notice tests historical | Must resolve campus-wide/cross-programme publisher authority; exhaust audience and revision tests. High, PARTIALLY VERIFIED. |
| Calendar | AcademicEvent with actions/view | Source and some journey tests | Registration/audience and comprehensive workflow acceptance missing. Medium, IMPLEMENTED, NOT VERIFIED. |
| Facilities | CampusResource, booking and maintenance records; service/view | Source exists | Verify lifecycle and approval/policy; prior planning doc claims booking deferred while current code has models/services/views. Medium, IMPLEMENTED, NOT VERIFIED. |
| Placements | Employer, drive, application models/actions/view | Source exists; reports in G6 | Eligibility and full application lifecycle/reconciliation need acceptance. Medium, IMPLEMENTED, NOT VERIFIED. |
| Reports & Analytics | Report actions, dashboard queries, view and exports | G8.4 and G18.2-R2 scope history | Verify every aggregate/filter/export per role; exact cross-module reconciliation remains. High, PARTIALLY VERIFIED. |
| Student Portal | Protected route, session-linked student actions, documents/receipts/results | Portal viewport/integration tests and G18 security history | Exhaust two-identity documents, draft/published result, receipt and download access; visual/browser not fully accepted. High, PARTIALLY VERIFIED. |
| Faculty Portal | Protected route, staff identity and assigned workflow actions | G8.3/portal tests historical | Verify all direct actions and assigned vs unrelated records. High, PARTIALLY VERIFIED. |
| Leave | LeaveRequest and audit, actions/UI | Schema and source inspected; not full runtime proof | Leave approver authority when programme/staff identity absent awaits policy; status race/report tests missing. High, IMPLEMENTED, NOT VERIFIED. |
| Help & Support | Ticket, message, audit, protected help route/actions | Source and targeted G18 coverage | Internal notes/assignment/role visibility and full lifecycle evidence incomplete. Medium, IMPLEMENTED, NOT VERIFIED. |
| Governance & Settings | Governance council/member/meeting/decision/audit and policy models/actions | Source and G6/G18 reports | Approval authority and account governance unresolved; do not treat a record as ratified policy without approval. High, PARTIALLY VERIFIED. |
| Bulk Imports | G19 durable job/outcome/chunk, private storage, preview, mapping, validation, approval, processor, manual worker, error API and workspace | G19.3–G19.8 reports; G19.8 501 rows, two competing processes, faculty, recovery, export and integrity | Supervision, 10k/25k multiworker stress, crash mid-transaction, cancellation race, browser acceptance, production storage and downstream relationships not verified. Critical operational priority; PARTIALLY VERIFIED. |
| Library | No current route/domain implementation found; explicitly outside scope | NOT APPLICABLE | Do not add or imply planned implementation without scope approval. |

## Cross-module integrity findings

The intended relationship chain is `Student → Enrolment → programme/semester/division/year`; assignment chain is `Staff → TeachingAssignment → subject/division/year → TimetableEntry → AttendanceSession/Record and assessment entry/submission`. Results are represented by exam/session components and student result records. Finance invoice/receipt records reference student and academic/financial context. Portal identity must bind to the correct person. Existing schema/services provide many of these links, but the audit cannot prove every record is correctly populated or every query uses the same context.

Student/Staff import is not full institution data onboarding: it must not create invoices, receipts, attendance, exams/results, user credentials, admissions history or faculty assignments absent verified source. Add later relationships through their own validated workflows. Historical transfer/progression/inactive handling needs reconciliation before production onboarding. Similar names are not identity proof.

## Security and governance assessment

The four roles are centralized in `src/lib/auth/roles.ts`; routes and actions apply server guards, but a role map alone is not acceptance. G18 reports establish targeted denials and R2 dashboard scope evidence only. `programmeScope.ts` contains shared provisional HOD code scope `ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`; it is not derived from an individual account assignment. Do not grant all priority programmes, `ADM` or `TC` to every HOD as institutional authority. Scope the account-assignment dependency and explicit fail-closed behavior in G20-B/C.

Open decisions: individual HOD programme/department authority; staff manager boundaries; institution-wide/cross-programme notice publication; leave approval where submitter identity/scope is incomplete; finance roles and D01–D10; official grading/progression/result changes; credential rotation and incident/retention policies. Direct download/export and linked-record entrypoints require the same scope as page reads.

## Bulk import status and full roadmap

Current public categories are Students and Faculty & Staff. Durable ledger models and services support private staging, preview/mapping, row error outcomes, fingerprinted approval, queueing, processing and exported issues. Report G19.8 says Student/Faculty processing uses isolated disposable tests; it does not say an OS service or production supervisor is installed. Manual process must use same explicitly verified database and private storage as app. Current preview may show queued/waiting if no worker is running.

Additional categories must be dependency-ordered rather than exposed uniformly:

1. **Master references:** programmes/departments, academic years/terms, semesters/divisions, subjects. Validate existing master data and authority; do not overwrite.
2. **People and placement:** student/staff identities, then explicit enrolment and teaching assignments sourced from verified mappings. Resolve duplicates against canonical keys plus evidence; no automatic user credentials.
3. **Operational histories:** timetable/session/attendance only with session and class references; exam data only under ratified grading/exam policy; finance data only under approved exact-money/snapshot/allocation/reconciliation controls.
4. **Each category:** validation, dry run, source hash/provenance, authorization, approval, idempotency, chunk/fencing, audit, partial failure/retry, compensating action, row report, scale/privacy and reconciliation acceptance before UI activation.

G19.8 gates: close the existing TypeScript diagnostic; separate-process managed scale and kill/restart/cancellation races; select/test OS supervision and health; define storage/retention; manual Brave acceptance; reconcile import counts with actual destination and relationship records. Keep progress counts separated into validated vs execution totals. Do not certify “ERP-wide integration” until downstream joins are populated by explicit verified workflows and reconciled.

## Current defects, risks and blockers (prioritized)

| Priority | Finding | Evidence and consequence | Planned closure |
|---|---|---|---|
| P0 | HOD scope is provisional, not account-specific | `programmeScope.ts`; potentially wrong scope for a real HOD; institution authority cannot be guessed | G20-B/C: account assignment source plus fail-closed tests, owner decision |
| P0 | Finance is not production-accounting ready | G5.4.3/G5.5 owner decision pack; Float/Number and snapshot/reconciliation questions | G20-C/E; approved decision pack then exact-money design/test |
| P0 | Official exam results are policy gated | `resultCompilationService.ts` requires approved `AcademicPolicy` | G20-C/E; no invented grades; policy acceptance |
| P0 | Worker supervision and operational reliability incomplete | G19.8 manual process; no OS service/autorestart, limited concurrent scale evidence | G20-F; supervised isolation and recovery evidence |
| P1 | Full end-to-end and cross-module identity reconciliation incomplete | Models and tests span domains but no universal proof; import not all relationships | G20-B/D/F; durable journey and source-to-report checks |
| P1 | Test/static gates are mixed historical evidence | G19.8 `tsc` TS2367 at `scripts/test_targeted_correction_pass.ts:53`; no G20-A tests run | Narrow separate fix + targeted regression in G20-F/B |
| P1 | Browser acceptance is outstanding across screens | Older G6/G18/G19 evidence explicitly partial/not tested; screenshots only cover subset and are historical | G20-H and each workflow manual acceptance |
| P1 | PostgreSQL runtime migration not rehearsed | G17.3 report blocked/not executed; app remains SQLite | G20-J after isolated authorization |
| P2 | Stale docs contradict source | Master delivery plan says admissions/leave/support not implemented; current source has models/actions/pages. Older blueprints describe prototype/data architecture | G20 docs supersede claims prospectively; leave historical reports intact |
| P2 | Monitoring/backups/DR/production support not established | Scripts and old drills are not an operational policy/restore cadence | G20-K with approved RPO/RTO and restore game-day |

## Documentation reconciliation

- `docs/ERP_MASTER_BLUEPRINT.md` and older prototype plans are useful historical context but no longer describe the full repository.
- `docs/MASTER_DELIVERY_PLAN.md` is dated 2026-12-26 and states admissions, leave and support are open/not implemented. Current schema/actions/routes include those workflows; it is stale for those claims. Its historical test results and limitations remain retained.
- `docs/campusos_real_erp_blueprint_and_roadmap.md` contains earlier idealized and some stale architecture/status sections, but has later G19.8 addendum. It is retained and receives a G20-A pointer, not rewritten as if old content was current.
- G5.4/G5.5 reports properly retain finance uncertainties; G6.3–G6.5 preserve partially verified lifecycle/policy gates; G17 docs distinguish candidate prep from live migration; G19 reports are sequential historical evidence, not blanket completion.
- These G20 documents become the current consolidated reference while preserving each milestone's historic truth.

## Testing evidence and limitations

No tests, Prisma generation, migrations, application server startup, HTTP requests or DB queries were run in G20-A. Static inventory of scripts/tests only. Historical evidence worth retaining: G19.8 reports its disposable worker runner with a 501-row two-worker test, restart/reclaim/cancel/export assertions and SQLite integrity pass; historical one-shot G19.6 1k/10k/25k timings are not managed multiworker scale. G19.8 reports focused ESLint and Prisma validation passed and full TypeScript failed only at `scripts/test_targeted_correction_pass.ts(53,10)` TS2367. Historical G18 reports cover targeted security and HOD dashboard scope, not whole-ERP acceptance. G17 migration rehearsal did not pass. See source reports for exact commands and fixture paths.

## Recommended first implementation milestone

Start with **G.20-B: account-specific authorization and identity/data-integrity closure**, only after institution supplies HOD programme/department assignments and role authority decisions. This is first because imports, reports, portals, finance and AI all depend on trustworthy identity and scope. In parallel, obtain G.20-C policy decisions. Until then, fail closed for ambiguous operations and keep finance and official result use gated. Do not start a broad UI redesign, provider cutover or new import categories first.

## Final G20-A reconciliation

- Five requested planning documents were added; existing `docs/campusos_real_erp_blueprint_and_roadmap.md` was updated only with a dated pointer/addendum (historical content preserved).
- Final `git status --short --untracked-files=all`: 404 entries. All 399 pre-existing paths remain; five new untracked paths are the requested G20 documents. The 91 pre-existing tracked paths remain modified and all 308 pre-existing untracked paths remain present. No pre-existing path disappeared.
- Final branch/HEAD remain `main` / `52719a471e58fb7945824fbb3d9688e2d727708d`.
- Final canonical `prisma/dev.db` SHA-256: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`, unchanged from the G20-A baseline.
- No application/schema/migration/config/database/dependency change; no tests run; no PostgreSQL connection.
- Only new files: `docs/CAMPUSOS_MASTER_PRD.md`, `docs/CAMPUSOS_TECHNICAL_BLUEPRINT.md`, `docs/CAMPUSOS_MASTER_ROADMAP.md`, `docs/CAMPUSOS_REQUIREMENTS_TRACEABILITY.md`, `docs/G20_A_CURRENT_STATE_AUDIT_REPORT.md`. Existing modified living document: `docs/campusos_real_erp_blueprint_and_roadmap.md` (dated addendum only).
- Wall-clock duration: 12 minutes 51 seconds, from baseline capture at 2026-12-28 13:59:24 UTC through final verification at 2026-12-28 14:12:15 UTC. No test command runtime applies because no tests were run.

## Appendix A — Complete pre-existing Git status path inventory

Captured at task start from `git status --short --untracked-files=all`. Status prefixes are retained; all listed entries were already present before G20-A.

```text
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
 M src/lib/auth/roles.ts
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
?? docs/G19_3_R1_CLOSURE_AND_EXECUTION_EFFICIENCY_REPORT.md
?? docs/G19_4_PRIVATE_FILE_STAGING_REPORT.md
?? docs/G19_5_IMPORT_PREVIEW_MAPPING_REPORT.md
?? docs/G19_6_STUDENT_FACULTY_IMPORT_PROCESSING_REPORT.md
?? docs/G19_7_BULK_IMPORT_WORKSPACE_REPORT.md
?? docs/G19_8_MANAGED_IMPORT_WORKER_REPORT.md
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
?? prisma/migrations/20261228070000_add_import_file_metadata/migration.sql
?? prisma/migrations/20261228160000_separate_import_validation_counts/migration.sql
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
?? scripts/import_worker.ts
?? scripts/prepare_postgres_staging.mjs
?? scripts/prepare_product_preview.py
?? scripts/restore_database_staging.ts
?? scripts/run_g193_disposable_tests.mjs
?? scripts/run_g194_disposable_tests.mjs
?? scripts/run_g195_disposable_tests.mjs
?? scripts/run_g196_disposable_tests.mjs
?? scripts/run_g197_disposable_tests.mjs
?? scripts/run_g198_disposable_tests.mjs
?? scripts/run_g198_legacy_schema_tests.mjs
?? scripts/run_g7_disposable_tests.mjs
?? scripts/run_safe_package_test.mjs
?? scripts/seed_g11_hod_demo.ts
?? scripts/test_financial_acceptance.ts
?? scripts/test_g7_disposable_guard.mjs
?? scripts/verify_backup.ts
?? src/app/api/design-evidence/[filename]/route.ts
?? src/app/api/imports/[jobId]/errors/route.ts
?? src/app/api/imports/[jobId]/file/route.ts
?? src/app/api/imports/[jobId]/preview/route.ts
?? src/app/api/imports/[jobId]/route.ts
?? src/app/api/imports/route.ts
?? src/app/api/resources/[id]/download/route.ts
?? src/app/design-evidence/page.tsx
?? src/app/design-system/page.tsx
?? src/app/modules/imports/page.tsx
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
?? src/components/modules/imports/ImportWorkspace.tsx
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
?? src/lib/services/boundedJsonBody.ts
?? src/lib/services/importAuthorizationService.ts
?? src/lib/services/importIssueExportService.ts
?? src/lib/services/importJobLifecycle.ts
?? src/lib/services/importPreviewService.ts
?? src/lib/services/importProcessingService.ts
?? src/lib/services/importWorkerCoordinator.ts
?? src/lib/services/importWorkerOwnership.ts
?? src/lib/services/importWorkspaceService.ts
?? src/lib/services/privateImportFileStaging.ts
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
?? tests/g19_3_separate_process.test.ts
?? tests/g19_3_worker_process_child.ts
?? tests/g19_4_private_staging.test.ts
?? tests/g19_5_import_preview.test.ts
?? tests/g19_6_import_processing.test.ts
?? tests/g19_7_import_workspace.test.ts
?? tests/g19_8_legacy_schema_preview.test.ts
?? tests/g19_8_managed_worker.test.ts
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
```
