# CampusOS Technical Blueprint

**Baseline date:** 2026-12-28  
**Purpose:** Evidence-based current architecture and staged target. Current statements refer to repository source; target statements are proposals and are not implemented unless explicitly stated.

## 1. Current implementation

### Runtime and application shape

- Next.js App Router 16.4.6, React 19.3.0, TypeScript, Tailwind, Prisma 5.22.x and SQLite are the current stack (`package.json`, `src/app`, `src/lib/db.ts`). Host inventory reported Node v24.19.0 and npm 11.17.0 during G.20-A.
- Server route `/modules/[slug]` validates authentication/module access, then dispatches a dynamic module client view from `ModulePlaceholder`; special routes exist for imports, help, student/faculty portals, student/faculty dossiers, receipts, APIs and downloads. This mixed model means a route can render a module view without proving the entire operation is DB-backed.
- Server actions are divided by domains under `src/lib/actions/`; repositories/DAL under `src/lib/dal/`; domain services under `src/lib/services/`; session/role/scope logic under `src/lib/auth/`. UI components under `src/components/modules/` include students, faculty, academics, attendance, timetable, examinations, finance, reports, notices, calendar, facilities, placements, settings, help and imports.
- Several module views are loaded dynamically; `src/components/modules/students/StudentsView.tsx` still contains local prototype/reconciliation data paths. Audit which interactions use server persistence before treating the screen as one source of truth.
- There is a separately launched `scripts/import_worker.ts` process. It is not installed as a supervised Windows service, does not auto-start, and production recovery/monitoring are not proven.

### Data architecture

`prisma/schema.prisma` currently declares 68 models. Core identity is `Student`, `Staff`, optional `UserAccount` links and persisted `Session`. Academic truth is represented through `AcademicYear`, `AcademicTerm`, `Department`, `Programme`, `Semester`, `Subject`, `Division`, `Enrolment`, `TeachingAssignment` and timetable/session records. Attendance, examinations/results/audits, fees/invoices/receipts/finance audits, notices/read records, governance, admissions, leave, support, placements, facilities and imports each have models. Use repository queries and lifecycle services as the operational source; a model alone is not evidence that its workflow is complete.

Canonical hierarchy intended by existing code/docs: academic year and term plus department/programme/semester, then division/subject; `Student → Enrolment` supplies time-bound cohort context; `Staff → TeachingAssignment` drives teaching operations. Validate relation constraints and actual caller filters per journey. Initial imports do not hydrate all downstream relationships.

Prisma SQLite is the active application configuration. Historical main-document snapshots are stale; the current database hash is evidence only of bytes at audit time, not that it is writable, authoritative for institution data, migrated to latest schema, or production-ready. Existing tests use several guarded temporary/disposable approaches; never infer a safe DB target from a test name alone.

### Authorization

`src/lib/auth/roles.ts` defines SYSTEM_ADMIN, ACADEMIC_ADMIN, FACULTY_MEMBER and STUDENT_VIEWER permission sets and module permissions. `guards.ts` and `programmeScope.ts` feed server actions/DAL. The current HOD programme scope in `programmeScope.ts` is code-list based (`ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`), not account-specific; `importAuthorizationService.ts` also uses that provisional scope. G18 reports say not to certify it as institutional authority. Server scope must remain fail-closed for absent/ambiguous account assignment, but an actual account assignment source needs an institution-approved design.

### Import architecture, current

`ImportJob`, `ImportRowOutcome`, `ImportChunk` are durable ledger models. Services include `importJobLifecycle`, `importAuthorizationService`, `importPreviewService`, `importWorkspaceService`, `importProcessingService`, `importWorkerCoordinator` and `importIssueExportService`. API routes cover jobs, private file, preview and errors; `scripts/import_worker.ts` supports health, once and poll modes. Staging/upload, preview/mapping, duplicate/conflict validation, fingerprinted approval, chunk writes, ownership leases/fencing and streamed authorized errors have disposable test coverage as detailed in G19 reports. Current practical boundary: Student/Faculty only, manual worker launch, no Windows service supervision, no verified multi-host storage, no production deployment, no full managed 10k/25k stress test, and imports do not automatically create unverified accounts, assignments, results, attendance or financial history.

## 2. Proposed target architecture

### Request path

1. Route/UI sends a narrowly scoped request.
2. Authentication and active account check derive identity from session.
3. Permission service authorizes operation; scope service derives allowed records server-side.
4. Domain service validates workflow transition, policy and relationships.
5. Repository executes parameterized, bounded query or transaction.
6. Audit records actor/outcome and stable entity references.
7. Response returns only safe, bounded view model.

Do not let page-level filtering, client-supplied scope, local storage, mock fixtures or direct Prisma calls from UI be authoritative. Keep UI client components thin and move non-visual lifecycle policy into service contracts.

### Module boundaries and shared identities

`Student` and `Staff` are canonical people. `UserAccount` binds a login to one of those identities where self-service applies. Academic placement/teaching assignment are separate time-scoped relationships, not fields inferred from name or current UI filters. Every downstream module consumes verified links and has its own invariants. Preserve historical enrolments, published results, invoices/receipts, audit and amendments. Cross-module reconciliation should be an explicit service/test layer rather than hidden client calculations.

## 3. Authorization and security architecture

- Keep role permission definitions centralized; enforce again at each action/API/DAL entrypoint.
- Add/confirm a server-owned account assignment source for HOD programme/department scope only after institutional policy defines assignments and lifecycle. Until then, avoid broadening. Do not synthesize assignment rows.
- Faculty queries must join active teaching assignments to relevant division/subject/year; students’ own routes must derive linked student ID from session. A direct identifier is only a lookup key, never proof of authority.
- Apply ownership and scope to preview, file, job history, export, document/photo, report, receipt, attendance/exam and mutation access. Keyset bounded exports remain server-authorized.
- Use CSRF/session protections appropriate to framework, secure cookies, account state checks, rate-limits, safe logs, dependency/security review and threat-model decisions before production.
- Define threat controls for uploaded CSV content, formula injection, path traversal/symlinks, malicious CSV parsing, prompt injection and denial-of-service.

## 4. Import system target

### Current stages

Private CSV staging → file metadata/hash → bounded preview and map → validation/duplicate classification → scope/file/mapping/version fingerprint → explicit approval → queued ledger → manually invoked one-shot/poll worker → leases/fencing → atomic bounded chunks/outcomes → status/history and streamed errors.

### Target stages

1. Configure storage, limits, retention and tenant/security boundary explicitly.
2. Introduce supervised worker on a selected host with health/readiness/metrics, controlled concurrency, bounded retries, graceful draining, restart policy and operator runbook.
3. Prove independent processes cannot double-commit, including lease expiry, kill during work, ambiguous outcome, cancellation race, SQLite write contention and recovery.
4. Establish scale curves for 1k/2.5k/10k/25k/100k as appropriate using saved repeatable synthetic workloads and real hardware/build profile. Manage SQLite single-writer limitations; assess PostgreSQL only with equivalent workload.
5. Keep user-visible categories to Students and Faculty & Staff until each added category has validated schema, policy, dependency ordering, access, duplicate rules, rollback/compensation and reconciliation.
6. Treat programme/department/year/division/subject data as master data. Establish it before dependent enrolment/assignment/timetable/transaction imports. Transactional/historical imports require immutable source/provenance, financial/exam policy and independent approval.
7. Never bulk-import an entity with guessed links. Row outcomes must distinguish inserted, exact duplicate, in-file duplicate, conflict, invalid relationship and failed write.
8. Decide retention and cleanup institutionally. Keep source-file lifecycle consistent with approval and job state.

### Worker ownership

`ImportJob` ownership is persisted. A claim sets lease owner and a monotonic ownership/fencing version. A chunk commit must verify owner and version inside the same transaction as destination writes, row outcome, chunk state, checkpoint and counters. A stale owner cannot write after reclaim. SQLite tests need independent connections/processes; local worker process is not process supervision. Future worker starts only after safe environment and private storage config are verified and must use the same DB/storage as its app.

## 5. Audit and data integrity

Existing audit models include finance, examination, policy/governance, assessment lifecycle and import outcome/audit relationships. Verify coverage of direct DB writes and whether service bypasses are possible. Audit data must not cascade away when accounts are disabled; store stable actor references/snapshots in line with policy. Use explicit transaction boundaries for multi-entity work. Keep audit append-only where required and enforce with service/database invariants.

Unknown policy means no automatic default: official assessment computation, fee head/invoice snapshots, payment allocation, cancellation/no-reissue, late fees, overdue status, leave approver and wide notice publication are institutional choices.

## 6. Performance approach

Measure build/compile separately from runtime. For signed-in flows collect cold/warm navigation, useful-content/render time, API count/p50/p95, slow endpoints, SQL calls, payload bytes, client bundle/hydration/long tasks, image load, memory and DB timings. Repeat equivalent conditions and record browser/build/host/data. Ensure DB-side pagination/filter/sort for large lists; avoid broad relation include and N+1. Use bounded preview/error rendering and chunked imports. Cache only safe public/reference data; do not cross-user cache identity, finance, attendance, exam or authorization results. Do not remove meaningful visuals or state to fake a benchmark.

## 7. PostgreSQL, backup and deployment transition

### Verified boundary

PostgreSQL 16.16 localhost-only, staging database `campusos_g17_staging`, role/HBA setup and candidate files exist per G17 reports. G.17.3 migration chain has not been executed and schema/runtime/catalog/trigger/concurrency/data-reconciliation/backup-restore gates remain unpassed. The application still uses SQLite. No production migration occurred.

### Future gate sequence

1. Candidate audit against all SQLite migration history and actual constraints/indexes/triggers/defaults, including partial/nullable uniqueness.
2. Dedicated isolated staging database and least-privilege roles; verify target identity and empty state.
3. Execute migration as dedicated migrator; inspect live catalogs and run invariant tests.
4. Transfer only synthetic SQLite data and reconcile every table/key/relationship/total, retaining nulls, JSON text, timestamps and money without rounding.
5. Test provider differences, concurrency, transaction failures, query plans and equivalent performance.
6. Verify custom-format dump, independent restore into empty DB, hashes/schema/roles/data reconciliation and retention/access control.
7. Implement separate PostgreSQL adapter/config only in its own approved task, keeping SQLite client/app default unchanged until review.
8. Production cutover is a later owner/institution authorization with rehearsed backups, rollback, data freeze/reconciliation and operational support.

Do not trust any password in logs/docs. Never make Prisma `db push` or destructive sync a migration strategy.

### Backup/recovery/deployment target

Define backup frequency and encryption, retention owner, RPO/RTO, immutable/offsite copy, restore verification schedule, secret management/rotation, environment separation, deployment health checks, logging/metrics/alerts, incident roles, rollback, vulnerability maintenance and data onboarding approval. Current evidence does not establish production monitoring, automated backups, DR or release operation.

## 8. AI architecture proposal (not implemented)

Use a server-side tool/retrieval boundary calling existing authorized service functions, not arbitrary ORM or unrestricted SQL. Every request binds the session and server-derived role/scope; retrieval uses the same filters as screens/actions. Return provenance and freshness to the model; exclude/transform sensitive data unless necessary and approved. Treat retrieved user text as untrusted instructions. Require confirmation and reauthorization for any mutation; keep an auditable human handoff. Add provider policy, token/cost controls, rate limits, retention and evaluation with adversarial scope prompts before pilot.

## 9. Architecture decision record index

| Decision | Current evidence/decision | Status |
|---|---|---|
| A1 active application DB | SQLite/Prisma; canonical `dev.db` protected | Current; not institutionally certified |
| A2 PostgreSQL | Isolated 16.16 staging and candidate only, no accepted rehearsal | Deferred / blocked by G17 gates |
| A3 programme compatibility | Preserve all existing programme support; 3 strategic priorities | Current product direction |
| A4 HOD scope | Existing code-list scope is provisional; no verified individual mapping | Requires institutional and technical closure |
| A5 exam policy | Official lifecycle gated on ratified `AcademicPolicy` | Requires institutional policy |
| A6 finance precision/snapshots | D01–D10 owner decisions and schema design unresolved | Blocked |
| A7 imports | Durable SQLite job/chunk/fencing ledger; current Student/Faculty | Foundation implemented, operational verification partial |
| A8 worker | Separate Node process exists, manually run | OS supervision/monitoring not implemented |
| A9 AI | No provider integration | Future work and policy approval |
| A10 library/hostel/transport | Excluded | Not applicable to current scope |

## 10. Dependencies and recovery boundaries

Product roadmap sequences security/account scope and data-integrity closure before broader import categories; institution policy decisions before official finance/exam workflows; supervised worker and import load reliability before production onboarding; operational backup/recovery before DB cutover; premium UI implementation is separately owned by Antigravity but must consume real contracts; AI follows authorization/data governance; PostgreSQL stays isolated until candidate and operational evidence pass. Changes to protected DBs, production URLs, migrations, services or institutional records require a separate explicit authorization. Never repair by resetting/cleaning user changes.
