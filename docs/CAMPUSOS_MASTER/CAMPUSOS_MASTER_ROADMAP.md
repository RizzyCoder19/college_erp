# CampusOS Master Development Roadmap

**Baseline date:** 2026-12-28  
**Status source:** Current source plus milestone evidence; not a declaration that a complete ERP is production-ready. Detailed current audit: [G20-A report](G20_A_CURRENT_STATE_AUDIT_REPORT.md).

## Current-state summary

CampusOS is a substantial Next.js/Prisma/SQLite ERP with 68 schema models, a broad module ecosystem, role-aware routes/actions, domain services, synthetic test runners and a durable CSV import foundation. Current implementation is materially beyond older prototype-only docs. Some domain workflows are implemented but only partially verified; official exam policy, finance architecture, account-specific HOD authority, supervised worker operation, PostgreSQL migration, production operations and manual UI acceptance remain open. The canonical SQLite DB is protected. Existing programme ecosystem is preserved; BSCIT, BSCDS-AI and BSCCS are priorities only.

## Evidence status of completed/recent milestones

| Milestone | State at current plan | Evidence / limit |
|---|---|---|
| G.18.0/R1 | Assessment and scope reconciliation reports exist | Historical assessment; do not substitute for current source. |
| G.18.1 | Programme compatibility assessment exists | Preserve all programmes; HOD per-account authority remains unresolved. |
| G.18.2/R1/R2 | Targeted security checks, backend regressions, HOD dashboard scope/fixture report exist | Reports retain limits; browser screenshots/flows do not prove all role/module behavior. |
| G.19.1 | Reliability audit partially verified | Initial import paths/batches examined; not a production import certification. |
| G.19.2 | Architecture design | Design evidence only. |
| G.19.3/R1 | Durable schema/lifecycle/worker ownership and separate-process closure evidence | Historical disposable SQLite evidence; Prisma/runtime/process limits should be checked against current report. |
| G.19.4 | Private CSV staging | Disposable tests; no policy-approved retention/production storage. |
| G.19.5 | Preview/mapping | Bounded previews and synthetic sizes; memory increases with large row count; no destination writes at that stage. |
| G.19.6 | Student/faculty processor | One-shot processing and historical 1k/10k/25k synthetic SQLite timings; not supervised-worker stress. |
| G.19.7 | Workspace | Backend/UI integration evidence, but manual/browser acceptance remains outstanding. |
| G.19.8 | PARTIALLY VERIFIED | Standalone Node worker, 501-row two-worker test, resume/lease/cancel/export evidence; not an installed supervisor. Full TS fails only at `scripts/test_targeted_correction_pass.ts(53,10)` TS2367 (literal 14 vs 13) per report. 10k/25k multiworker, kill-in-transaction, cancel race and browser acceptance remain unverified. |
| G.17 | BLOCKED / NOT REHEARSED | PostgreSQL 16.16 localhost staging and roles/HBA/candidate exist; no accepted candidate migration execution or app integration. |
| G.5.4.3 / G.5.5 | PARTIALLY VERIFIED / owner decisions open | Finance prototype/rehearsal evidence does not authorize production money/schema behavior. D01–D10 open. |
| G.6.3–G.6.5 | Partially verified / policy gated | Student lifecycle and examination work exists; authenticated end-to-end acceptance and approved policy remain incomplete. |

Historical status descriptions in reports should be read at their stated dates. Do not add their counts together as if they are fresh current results.

## Ordered milestones

### G.20-A — Current-state audit and master plan (this milestone)

- **Objective/why:** Reconcile docs and source into one executable PRD, blueprint, roadmap and traceability map before further features.
- **Scope:** Read-only source/docs/schema/test inventory and five planning documents; dated reference from existing living roadmap.
- **Non-goals:** Any source/schema/DB/config/test execution, redesign, provider switch or implementation.
- **Prerequisites:** Current baseline and retained user-owned working tree.
- **Likely files:** Five `docs/CAMPUSOS_*` and `docs/G20_A_CURRENT_STATE_AUDIT_REPORT.md`; addendum to `docs/campusos_real_erp_blueprint_and_roadmap.md`.
- **Security/data:** Protect all DBs and original Git paths; distinguish source inspection from test evidence.
- **Verification/manual:** Reconcile path inventory and DB SHA; reviewer verifies plans and status semantics.
- **Recovery:** Documentation-only; revert only the new G20 documents through explicit owner-reviewed edits, never broad Git commands.
- **Deliverables/exit:** All five docs created; route/module status matrix, decisions and evidence provenance included; zero pre-existing path losses; no claim of production readiness.

### G.20-B — Backend identity, authorization and data-integrity closure

- **Objective/why:** Close record-boundary and relationship issues before enlarging datasets or UI polish.
- **Scope:** Confirm per-account scope source; identify/fix proven server-action/DAL bypasses; canonical identity bindings; cross-module invariants; audit coverage and no-write denial assertions.
- **Non-goals:** Programme restriction, new institutional policy, finance schema changes, broad rewrite.
- **Prerequisites:** Institutional HOD/department authority mapping and account policy; safe disposable test harness.
- **Likely files:** `src/lib/auth/*`, relevant actions/services/repos, targeted tests; schema only if separately approved.
- **Security:** Direct IDs, imports, exports/downloads, self-service ownership and role scope.
- **Data integrity:** No canonical DB writes; transaction/foreign-key/reconciliation assertions.
- **Automated/manual:** Role/action matrix against fresh synthetic DB; manual reviewer confirms policy choices.
- **Recovery:** Narrow reversible service changes; forward-only migration only if separately approved.
- **Deliverables/exit:** Every high-risk role boundary tested; no denied writes; ambiguous HOD scope fails closed without invented assignments; priority and representative other programme journeys pass.

### G.20-C — Institutional policy decision gate (parallel governance work)

- **Objective/why:** Resolve choices engineering must not invent.
- **Scope:** HOD assignments, staff management, notice scope, leave approvers, D01–D10, result/grading/progression/attendance correction, retention and institutional data authority.
- **Non-goals:** Implement unapproved assumptions.
- **Prerequisites:** HOD, finance/accounting, examination and institutional owner participation.
- **Likely files:** Decision register and policy documents; no app mutation until approved.
- **Security/data:** Record decision owner, effective date, scope and audit expectations.
- **Tests/manual:** Signed decision records plus testable examples/boundaries.
- **Recovery:** Versioned policy changes; preserve prior decisions/history.
- **Exit:** All policy-dependent G.20-D/G.20-E work has explicit authority or remains blocked.

### G.20-D — Functional module and connected-workflow closure

- **Objective/why:** Prove users can complete end-to-end institutional work rather than isolated screens.
- **Scope:** Admissions-to-enrolment, progression, assignment-to-timetable-to-attendance, exam lifecycle, finance reconciliation, notices, leave, support, reports and portals.
- **Non-goals:** Bulk historical imports, UI redesign, AI, production deployment.
- **Prerequisites:** G.20-B; G.20-C for policy gates; fixtures with verified canonical relationships.
- **Likely files:** Domain services/actions/DAL for defects established by journey tests; module regression tests.
- **Security/data:** Multi-role persisted synthetic fixtures; verify all denied partial writes and history.
- **Automated/manual:** Per-journey contract + authenticated browser acceptance; cross-module total reconciliation.
- **Recovery:** Isolated change per workflow; compensating correction documented for irreversible persisted states.
- **Exit:** Accepted journey matrix with no unexplained integrity differences; explicit BLOCKED policy rows remain not passed.

### G.20-E — Financial and examination integrity closure (separate subtracks)

- **Objective/why:** Deliver trustworthy sensitive transactions and official result lifecycle.
- **Scope:** Finance: implement only owner-approved money/snapshot/allocation/idempotency/audit design. Exams: implement ratified calculation/approval/publication and amendment policy.
- **Non-goals:** Assume float-to-decimal conversion, generate fake policy or migrate production data.
- **Prerequisites:** G.20-C and reviewed migration/data reconciliation designs.
- **Likely files:** `feeRepository.ts`, money utilities, financial actions/services, examination service/actions, migration/tests only after approval.
- **Security/data:** Financial audit and exact reconciliation; exam scope/publication and immutable amendment history.
- **Automated/manual:** Boundary/rounding/concurrency/ambiguous commit/rollback tests; authorized accounting/HOD/exam owner acceptance.
- **Recovery:** Backups, forward migration and reversible/compensating correction plan.
- **Exit:** Approved rules implemented and independently reconciled on disposable/staging DB; no production data cutover implied.

### G.20-F — Bulk import operational reliability and relationship completion

- **Objective/why:** Make the existing Student/Faculty import safe to operate, recover and support legitimate growth.
- **Scope:** Repair G.19.8 TS diagnostic in a separately reviewed narrow task; managed-worker multiworker 1k/10k/25k tests, interruption/cancellation race, health, supervision design, retention config, private storage; connect imports to only explicitly supplied verified initial relationships.
- **Non-goals:** Broad category expansion or guessed downstream records.
- **Prerequisites:** G.20-B; approved storage/retention/worker host/concurrency; current G19 reports and target-safe tests.
- **Likely files:** `scripts/import_worker.ts`, import coordinator/processor/workspace/error export, targeted runners; operations scripts/config separately approved.
- **Security:** Reauthorization on every job, fenced atomic commits, PII-safe logging, owner/category checks.
- **Data integrity:** Resume idempotently, reconcile chunks/counters/outcomes and relationships, no invoice/result/attendance invention.
- **Automated/manual:** Separate processes and failure injection; manual ops runbook and synthetic workflow acceptance.
- **Recovery:** Existing committed chunks remain; replay with idempotency; protected DB untouched.
- **Exit:** Multi-process scale/restart/concurrency gates, supportable supervision and truthful status/error export verified. Faculty remains admin-only.

### G.20-G — Performance and scale engineering

- **Objective/why:** Establish authenticated performance baseline and prove realistic data-scale behavior.
- **Scope:** Query plans/counts, pagination, client lists, payload/bundles, sessions, DB contention, benchmark methodology and rate limiting/caching decisions.
- **Non-goals:** Unmeasured optimization, cache sensitive data across users, assert PostgreSQL is inherently faster.
- **Prerequisites:** Stable G.20-B/D workflows and isolated representative fixtures/host.
- **Likely files:** DAL/services/list views and benchmark harness after evidence identifies bottlenecks.
- **Security/data:** Same role filters in all optimized queries; cache invalidation and no cross-user leak.
- **Automated/manual:** Repeatable cold/warm measurements, p50/p95, representative 2.5k/10k+ datasets, load/concurrency.
- **Recovery:** Baseline captured; each optimization revertible and contract-tested.
- **Exit:** Agreed SLOs and measured improvement with unchanged result sets and authorization; remaining limits documented.

### G.20-H — Premium ERP-wide UX (Antigravity-led)

- **Objective/why:** Finish the coherent institutional experience without discarding working module flows.
- **Scope:** Design tokens/shell/components and screen-by-screen interaction/refinement, responsive accessibility, real visual assets, meaningful charts/states.
- **Non-goals:** Generic redesign or static demo data presented as real.
- **Prerequisites:** Stable data/action contracts and current baseline visual evidence; Antigravity authority for UI.
- **Likely files:** `src/components/**`, `src/app/globals.css`, design assets; avoid backend changes unless defect is separately scoped.
- **Security/data:** UI indicators never substitute for server authorization; avoid leaking aggregate counts.
- **Automated/manual:** Component/accessibility checks, then owner’s Brave evidence for every role/module and workflow.
- **Recovery:** Small screen batches, preserve original current module designs and functional service contracts.
- **Exit:** Accepted coherent visual language, no broken workflows, actual browser evidence and responsive interaction review.

### G.20-I — Role-aware ERP AI assistant

- **Objective/why:** Provide grounded assistance without bypassing institutional access controls.
- **Scope:** Authorized retrieval, citations/source data, prompt-injection handling, safe answers, search/navigation, support handoff; actions only with confirmation.
- **Non-goals:** Generic chatbot, unrestricted SQL, fabricated policy, provider integration before approval.
- **Prerequisites:** Stable authorization/data services; provider/privacy/cost/retention/consent decisions; security threat model.
- **Likely files:** New isolated AI service boundary and tests only after provider decision; existing services reused.
- **Security/data:** Scope enforcement, minimization, rate/cost controls, audit and human escalation.
- **Automated/manual:** Adversarial cross-role/prompt-injection tests and role-specific evaluation against real synthetic facts.
- **Recovery:** Feature flag, no effect to core operations, provider outage fallback and disable path.
- **Exit:** No unauthorized disclosure, grounded answers with provenance, approved retention and measured cost, human handoff verified.

### G.20-J — PostgreSQL staging, migration rehearsal and comparative benchmark

- **Objective/why:** Determine through runtime evidence whether PostgreSQL is a justified future platform.
- **Scope:** Candidate audit, isolated migration, live catalogs/triggers/constraints, synthetic-data transfer/reconciliation, concurrency, backup/restore and equivalent benchmarks.
- **Non-goals:** Application switch, canonical SQLite changes, production migration or provider claim based on static validation.
- **Prerequisites:** Explicit authorization for only named staging DB; role/password interaction safe; candidate issues resolved.
- **Likely files:** `prisma/postgres/**`, staging scripts/docs and separate PG tests; never default Prisma client or `.env` in initial rehearsal.
- **Security/data:** localhost/least privilege, synthetic-only source, target identity verified before any write.
- **Automated/manual:** Catalog assertions, mutation tests, data hash/key/financial reconciliation, independent dump/restore, query/load comparison.
- **Recovery:** Empty DB baseline, verified backup, never overwrite existing staging; abandon target only with separate authorization.
- **Exit:** Runtime acceptance gates all pass; separate decision document recommends stay SQLite or stage integration. Production cutover still separate.

### G.20-K — Deployment, disaster recovery and institutional acceptance

- **Objective/why:** Make the accepted software operable and institution-approved.
- **Scope:** Hosting, environment/secrets, HTTPS/domain, monitoring, alerts, backups, restore, incident response, rollback, support, data onboarding, training and signoff.
- **Non-goals:** Deploy or migrate merely because staging works.
- **Prerequisites:** G.20-B through required workflows; G20-J decision if provider change; approved policies, budget and institutional owner.
- **Likely files:** Deployment/config/operations docs and infrastructure assets; all separate approvals honored.
- **Security/data:** Least privilege, secret rotation, privacy, backup encryption, audit and retention.
- **Automated/manual:** Staging release, security checks, restore drill, operational runbook game-day and user acceptance.
- **Recovery:** Tested rollback/restore with RPO/RTO and data reconciliation.
- **Exit:** Production readiness reviewed; institution separately accepts policy, user/role setup, data and operations. No implicit cutover.

## Priorities, dependencies and definition of done

P0: G.20-B authorization/identity and data-integrity closure plus G.20-C policy decisions. P1: G.20-D functional journeys, then G.20-E policy-gated finance/exam and G.20-F imports. G.20-G measurement uses stable flows. G.20-H can overlap after evidence and remains Antigravity-owned. G.20-I follows secure retrieval maturity. G.20-J is isolated and can run in parallel only after candidate/authorization gates, not as app cutover. G.20-K follows all operational gates.

Every milestone must leave a baseline, use disposable or approved staging targets, preserve full working-tree inventory, state exact evidence and limitations, add targeted tests, reconcile data, include manual acceptance where needed, and stop on policy/infrastructure ambiguity. Overall product is not 100% complete because individual tests pass. “Demo-ready”, “production-ready” and “institution-ready” require separate acceptance.
