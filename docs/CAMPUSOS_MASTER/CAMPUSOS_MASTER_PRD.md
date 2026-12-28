# CampusOS Master Product Requirements

**Current planning baseline:** 2026-12-28  
**Authority:** Current repository source and the milestone evidence cited in [G20_A_CURRENT_STATE_AUDIT_REPORT.md](G20_A_CURRENT_STATE_AUDIT_REPORT.md). This document supersedes conflicting earlier product claims prospectively; historical reports remain unchanged.  
**State:** Product requirements and acceptance targets. It does not certify production readiness or institutional approval.

## 1. Product vision and institutional context

CampusOS is the R. P. Institute of Hospitality & Management's institutional ERP: one connected system for admissions, academic operations, student and staff records, finance, communication, service workflows and reporting. The objective is trustworthy institutional operations with preserved history, authorized access and reliable workflows—not a set of independent CRUD screens.

Three programmes are strategic validation priorities: B.Sc. Information Technology (`BSCIT`), B.Sc. Data Science with AI (`BSCDS-AI`) and B.Sc. Computer Science (`BSCCS`). They are not an exclusive allowlist. Existing programme records and supported workflows must remain available unless a separately approved institutional scope change says otherwise. `ADM`, `TC`, `BA-CUL`, `BSC-HS`, `DIP-BC`, `DIP-FP` and other records must not be deleted or reclassified merely because they are not priorities.

## 2. Users and capabilities

| Persona / current role | Intended work | Product boundary / unresolved authority |
|---|---|---|
| System administrator (`SYSTEM_ADMIN`) | Manage institutional configuration, accounts, records, operations, reports and imports | Broad technical access must be protected with strong authentication, audit and least privilege. Actual institutional account assignment and credential rotation require owner action. |
| Academic administrator / HOD (`ACADEMIC_ADMIN`) | Academic oversight, student and faculty administration, academic lifecycle, timetable, attendance, exams, notices, reports and student imports | Current scope uses a provisional shared programme-code rule, not a verified account-to-department/programme assignment. Never describe it as approved individual authority. |
| Faculty (`FACULTY_MEMBER`) | Own profile, assigned teaching work, timetable, attendance, marks and service workflows | Access must derive from current assignments and linked staff identity; deny unrelated students, divisions and sessions. |
| Student (`STUDENT_VIEWER`) | Own profile/documents, attendance, published results, own financial records, notices, leave and support | Account must map to exactly the correct student. Never permit peer-record access. |
| Accounts, reception, operations and other staff | Existing modules may support some operational actions through current roles | No independent role/authority model is established in evidence. Do not invent one or silently delegate financial, staff, leave or institution-wide publishing authority. |

## 3. Product-wide requirements

### 3.1 Identity, relationships and history

1. Maintain one canonical `Student` identity and one canonical `Staff` identity. `UserAccount` is a login identity linked through explicit optional student/staff relations; identity matching must be verified, not guessed from similar names.
2. Represent academic placement as a time-bound `Enrolment` relationship to academic year, programme, semester and division. Preserve historical enrolments when students progress, transfer, graduate or become inactive.
3. Teaching responsibilities are explicit `TeachingAssignment` records tied to staff, subject, division and academic year. Timetables, attendance and marks authority must derive from these verified assignments.
4. Admissions conversion creates only relationships supported by verified applicant and programme data. Student import does not invent an applicant history or downstream transactions.
5. Student/faculty import must not manufacture invoices, receipts, attendance, exam history, results, staff assignments or portal accounts. These require their own verified data/workflows.
6. Retain origin/provenance, actor, timestamps and audit evidence for sensitive mutations. Rejected operations must not leave partial writes.
7. Preserve distinct people even when names look similar, including the established Khan Umar student versus Kane Umar staff/dean warning.

### 3.2 Functional requirements by module

Statuses describe the current evidence, not aspirations. Detailed evidence and acceptance gates are in the audit and traceability documents.

| Module | Required product capability | Current requirements/known gap |
|---|---|---|
| Admissions | Applicant registration, application stages, review, decisions, conversion and history | Models/actions/UI exist. Verify full authenticated funnel, duplicate handling, authorized decisions and atomic conversion. |
| Students | Search, dossier, identity, enrolment/progression, documents/photos, status and history | Real actions and DB models exist, plus legacy client/local prototype reconciliation in `StudentsView`; validate each mutation and replace no data with mock state. |
| Faculty & Staff | Staff directory/profile, assignments, workload, documents/photos, leave and history | Staff model/actions/views exist. Preserve SYSTEM_ADMIN-only faculty/staff bulk import; verify assignment-based scope and staff-management policy. |
| Academics | Academic years/terms, programmes, departments, semesters, subjects, divisions and curriculum links | Models/actions/views exist. Validate uniqueness, temporal consistency, referential integrity and institutional rules. |
| Attendance | Session lifecycle, assigned-class roster marking, finalization and correction history | Services/actions and timetable bridge exist; verify assignment scope, final-state amendments, concurrency and reporting reconciliation. |
| Timetable | Schedule creation, conflict checks, filters and relevant class/staff links | Workspace and actions exist; validate grid interactions, assignment validity, conflict policy and direct-action authorization. |
| Examinations & Results | Assessment setup, marks, submissions, moderation, approval, publication and amendments | Lifecycle and audit models/actions exist. Official compilation/publication remains gated on ratified `AcademicPolicy`; weighted calculations and rules cannot be invented. |
| Finance | Fee structures, invoices, receipts, allocations, balances, cancellations, audit and reports | Functional persistence exists, but exact-money, invoice snapshots, receipt reconciliation, idempotency and owner decisions D01–D10 remain unresolved. Not production-finance certified. |
| Notices | Create/revise, audience target, publish, read/acknowledge and audit | Backend and UI exist; confirm audience policy and campus-wide/cross-programme authority. |
| Calendar | Events and institutional calendar | Models/actions/views exist; event-registration and audience workflows need acceptance evidence. |
| Facilities | Resources, bookings and maintenance where configured | Models/services/views exist; inspect actual operational use and approvals. Do not call all booking workflows accepted from a page existing. |
| Placements | Employers, drives, eligibility and applications | Models/actions/view exist; verify eligibility, lifecycle and report consistency. |
| Reports & analytics | Authorized, filter-consistent reports and exports based on persisted module data | Actions and dashboards exist; enforce scope in server queries and reconcile totals. |
| Student portal | Own records, documents, attendance, published results, fees/receipts, notices, leave/support | Dedicated route/actions exist; require identity binding and authenticated record-level acceptance. |
| Faculty portal | Own profile, assigned schedule/students, attendance/marks, leave/support | Dedicated route/actions exist; assignment-specific access must be independently tested. |
| Leave | Request, decision, cancellation and audit | Models/actions exist. Approver authority where staff/programme identity is missing awaits policy. |
| Help & Support | Create, assign, message, resolve and audit ticket | Models/actions/route exist. Verify assignment, internal-note visibility and role boundaries. |
| Governance & Settings | Policies, council/member/meeting/agenda/decision records, configuration and audit | Models/actions exist. Separate technical controls from institutional approvals; never synthesize approved policy. |
| Bulk imports | Authorized student and faculty CSV staging, preview, approval, queue, processing, outcomes and export | G.19.3–G.19.8 foundations exist, but worker is manually launched and lacks OS supervision; no claim of production-scale or complete ERP-wide relationship hydration. |
| Library | No current implementation | Explicitly outside current approved scope. Do not add as part of this plan. |

### 3.3 Cross-module journeys

The product must support and reconcile these journeys with persisted data and authorized actors:

1. Applicant → application review/stages → approved decision → student identity and initial enrolment.
2. Student identity → valid enrolment/progression/transfer → historical academic records retained.
3. Programme/year/division/subject → verified faculty teaching assignment → conflict-checked timetable.
4. Valid timetable/session → eligible roster → attendance mark/finalize/amend → scoped reports.
5. Exam session/components → assigned marks entry → division submission → moderation/approval → policy-governed publication → student-owned result view.
6. Approved fee structure → version-safe invoice → payment/receipt/allocation → reconciled balances and reports.
7. Notice → server-derived audience → authorized publication → recipient read/acknowledgement.
8. Staff assignment → workload and teaching reports.
9. Leave request → policy-authorized decision/cancellation → complete audit/reporting.
10. Support request → authorized assignment/messages → resolution without exposing internal notes to requesters.
11. Student/faculty imports → master identity and explicitly supplied initial relationships only; follow-on workflows create other links from verified information.

Every rejected mutation must leave no unauthorized record, status transition or partial related write. A workflow must reconcile IDs and totals across its related modules, not merely render a successful screen.

## 4. Security, privacy and governance requirements

- All permission decisions are server-side in guards/actions/APIs/services. Hidden buttons do not grant or deny access.
- Re-derive role, active account, ownership, programme, department and teaching scope from trusted server data. Client filters, role claims, IDs and stored import snapshots are not grants.
- Keep the four current roles and all programme compatibility. Individual HOD assignment and department authority are unresolved; use a documented fail-closed approach for ambiguous scope rather than granting all priority programmes.
- Test direct IDs, search/filter, exports, downloads, related records and mutation routes, not just pages.
- Protect student documents/photos, financial details, examination data and staff records; apply explicit scope on every access path.
- Record audit actor/outcome for security- and finance-sensitive operations. Determine whether direct database paths can bypass service-level audit.
- Define credential rotation, session expiry/revocation, secrets handling, rate limiting, incident response, retention and least-privilege operational accounts before production.
- Do not send sensitive records to AI providers without approved minimization, provider/retention policy, authorization and audit design.

## 5. Bulk-import requirements

### Visible categories and staged expansion

The initial user-facing categories remain **Students** and **Faculty & Staff**. Student imports use existing `MANAGE_ACADEMICS` and server-derived provisional scope. Faculty/staff imports remain SYSTEM_ADMIN-only. Future categories—programmes/departments, years/divisions, subjects/courses, faculty assignments, timetables, attendance, exams, approved fee structures and verified finance history—are dependency-ordered proposals, not currently enabled promises.

### Required lifecycle

Private bounded upload → checksum/content validation → ownership-bound durable job → preview and column mapping → batched relationship and duplicate checks → fingerprinted validation → explicit authorized approval → queued work → supervised worker claim with lease/fencing → bounded atomic chunk commits → durable row/chunk outcomes and reconciliation → complete authorized error export → history, recovery and retention.

### Safety requirements

- File extension/MIME are advisory; validate content/encoding/headers/rows, size and safe storage containment. Never put files under public static assets.
- Fingerprint must bind file hash, mapping/version and server-derived scope; replacing inputs invalidates preview and approval.
- Distinguish new inserts, exact duplicates, within-file duplicates, conflicts, invalid relationships and failures. A matching identifier alone is not exact equivalence. Never silently overwrite existing identities.
- Each chunk transaction must atomically persist destination writes, row outcomes, chunk state, checkpoint and counters under current owner/fencing token. Earlier chunks may remain committed after a later failure; resume must be idempotent and reconciled.
- Import a Student + an explicitly supported initial Enrolment only from verified source columns. Import Staff and supported department relationship only when explicit valid values are supplied. Never create unrelated financial, academic, account or assignment history automatically.
- Keep error exports authorization-checked and bounded/streamed; neutralize spreadsheet formula content.
- Use synthetic records only for engineering tests; do not seed the canonical ERP to produce impressive demos.

### Scale acceptance targets (proposed engineering workloads, not institutional counts)

Use reproducible 1k, 2.5k, 10k, 25k and staged 100k fixtures where meaningful; record import category, DB, rows, chunk size/count, duration, peak/sampled RSS, query count, contention, accepted/rejected/duplicate/conflict outcomes and integrity. Current 1k/10k/25k processing timings are historical one-shot local SQLite measurements; G.19.8 only exercised multi-process worker competition at 501 rows. Do not promote those measurements to production guarantees. Establish measurable SLOs after deployment shape and hardware are selected.

## 6. Non-functional requirements and acceptance

| Area | Requirement / acceptance evidence |
|---|---|
| Correctness | Cross-module journeys reconcile canonical IDs, temporal academic context, balances and statuses on disposable datasets. Invalid changes roll back. |
| Authorization | Role × action × scope tests cover direct action/API/download/export and both allowed and forbidden records. No denied mutation changes persisted state. |
| Reliability | Independent-process contention, worker restart/reclaim/fencing, transaction rollback, backup restore and failure recovery are demonstrated on disposable infrastructure. |
| Performance | Authenticated user-path timings, APIs, query counts, payloads, large-list behavior and import memory are measured under stated hardware/build/data conditions. No claims from repository-only timings. |
| Scale | Database-backed pagination/filtering, bounded client rendering and controlled chunk work for large datasets; SQLite contention is explicitly characterized. |
| Privacy | No secrets or raw uploaded rows in logs; private assets require authorization; synthetic data clearly marked; retention approved rather than invented. |
| Accessibility | Keyboard operation, focus visibility, semantic headings/labels, contrast, reduced-motion behavior and responsive checks for each primary role. |
| Operability | Health/readiness, structured safe logs, backup schedule, restore proof, monitoring, incident and rollback procedures are defined before deployment. |
| Compatibility | Existing programme/module records remain supported; PostgreSQL is adopted only after staged schema, data, constraint, concurrency, recovery and equivalent workload gates. |

## 7. Future UI/UX requirements (not implemented in G.20-A)

The product direction is a premium institutional interface using RPIHM navy and crimson, professional enterprise minimalism, selective glass/skeuomorphic detail, excellent readable typography and information density, meaningful charts, coherent module patterns, responsive layout, accessible focus/contrast, restrained transitions, and honest loading/empty/error/success states. Avoid generic repeated gradient cards, fabricated contact details, fake metrics and placeholders presented as official data.

Faculty/staff references request charcoal and deep-crimson surfaces, prominent legitimate portraits, profile cards, faculty metrics, and department navigation/filtering. Use only licensed or authorized assets and resolve all image paths with fallbacks. Antigravity owns visual implementation and browser acceptance; future work should supply concrete screen-level evidence, preserve current desired module experiences and repair demonstrated defects instead of inventing a replacement design.

## 8. Future ERP-wide AI assistant requirements

The assistant is a future major workstream, not an existing feature. It must retrieve current data through server-side services with the same role, ownership, programme, department and record filters as ordinary application actions; cite/identify data basis; distinguish policy from records; never invent institutional rules; minimize data sent to a provider; defend retrieved content against prompt injection; audit and rate-limit use/cost; require confirmation for sensitive actions; and escalate to authorized staff. Provider, model, retention, residency, budget, consent and human handoff policies require institutional decision. Do not connect a provider before those gates.

## 9. PostgreSQL and operational requirements

SQLite remains the application provider. The canonical `prisma/dev.db` remains protected. Local PostgreSQL 16.16 and `campusos_g17_staging` plus staging roles/HBA isolation are preparation evidence only. G.17.3 migration rehearsal is not executed/accepted; static candidate checks do not establish PostgreSQL runtime compatibility. Do not change application configuration or production DB until a new approved milestone.

Before any production/provider decision: validate candidate schema and all SQLite behaviors (nullable uniqueness, triggers, check constraints, UUID/time/boolean defaults, cascades, indexes), migrate a fully synthetic SQLite source to a separately authorized staging target, reconcile row/key/null/timestamp/JSON/money values, exercise constraints and concurrency, perform `pg_dump`/restore drill, compare equivalent workloads, verify roles/HBA/backups and decide rollback. Deployment requires controlled secrets, connection pool limits, monitoring, alerts, backups, restore RPO/RTO, incident response and institutional signoff.

## 10. Explicit exclusions

This PRD does not authorize institutional-data migration, protected DB writes, finance monetary/schema redesign, grading-policy creation, restrictive programme allowlisting, library/hostel/transport feature creation, broad UI redesign, AI provider integration, PostgreSQL cutover, infrastructure spending, production deployment or unreviewed data retention rules.

## 11. Decisions and open questions

1. Which programme and department assignments belong to each HOD account, and how are they maintained?
2. Who can manage all staff, publish campus-wide/cross-programme notices, approve leave, and perform sensitive account operations?
3. What are approved grading, result approval/amendment, attendance correction, progression and publication policies? Weighted assessment rules?
4. Resolve exact meanings and owner decisions D01–D10 for money units, rounding, fee-head snapshots, invoice issue/cancellation, receipt allocation, duplicate/idempotency behavior, ambiguous commit, audit, overdue/no-reissue and migration/recovery boundaries. Preserve the decision pack as the source until owner approval.
5. Define finance reconciliation/accounting controls and who is authorized to act; no general ledger is currently approved as a requirement.
6. Define identity source, admission conversion rules, required master-data import relationships and any legitimate historical record source/provenance.
7. Define import size/row defaults, retention, cancellation/compensation, worker service host, supervision and allowed simultaneous jobs.
8. Select production deployment, managed backup, monitoring, secrets, recovery targets, cost and support owners.
9. Approve AI provider, retention/data handling, acceptable actions, escalation and cost policy.
10. Confirm real institute data onboarding and institutional/HOD acceptance processes. Demo-ready, production-ready and institution-ready are separate gates.

## 12. Definition of product acceptance

CampusOS is institution-ready only after high-risk role boundaries and workflow state transitions pass authenticated tests, cross-module relationships and financial/academic totals reconcile, all critical routes and downloads are covered, import processing is supervised/recoverable under representative loads, backup restore and operational controls are proven, and the institution accepts its policies, roles, data, design and deployment. Passing a test suite or completing a demo does not by itself satisfy this definition.
