# G.6.1 — ERP completion roadmap

This is a proposed sequence. It authorizes no implementation, database changes or institutional policies. Complexity describes engineering work, not a delivery estimate. Use a separately authorized disposable fixture for future write tests.

| Priority and milestone | Objective and scope | Dependencies | Deliverable and acceptance | Tests and risks | Complexity |
| --- | --- | --- | --- | --- | --- |
| P0 G.6.2 | Establish a repeatable isolated acceptance environment and validate core workflows across roles | Explicit fixture and runtime authorization; provisional role scope confirmation | Document effective database, scoped routes and supported workflows; reconcile reads and verify role-specific views | Independent fixture checks and authenticated browser checks; risk of stale runtime or wrong scope | HIGH |
| P0 G.6.3 | Close student registration, enrolment and academic lifecycle gaps | G.6.2; agreed admission scope and year rules | Demonstrate registration, editing, division transfer, progression and historical dossiers with consistent year context | Invalid placement, duplicate enrolment, transfer and history tests; institutional progression rules need confirmation | HIGH |
| P1 G.6.4 | Complete teaching operations across timetable, workload and attendance | Stable academic relationships and approved attendance correction rules | Verify conflict handling, schedule changes, draft/final separation and amendment history | Collision, roster, year filter and final-only summary tests; concurrent edits require explicit validation | HIGH |
| P1 G.6.5 | Close examination and results workflow acceptance | Approved assessment and publication policies | Demonstrate marks, submission, moderation, compilation and publication with correct student history | Boundary marks, pending submissions, amendments and visibility tests; policy approval blocks official use | HIGH |
| P1 G.6.6 | Close current finance acceptance and identify owner decisions | G.5.4.3 remains open; D01–D10 pending | Verify dossier and report reconciliation with matched filters and complete outstanding authenticated evidence; retain separate fees, invoices and receipts | Integer-paise ledger, cancellation and duplicate-payment fixture tests; snapshot migration requires separate authorization | HIGH |
| P1 G.6.7 | Verify notice lifecycle and calendar delivery | Academic scope and notice audience rules | Show draft, publication, expiry, acknowledgement and calendar filtering in isolated acceptance | Audience, revision and date-window tests; prevent accidental notifications | MEDIUM |
| P2 G.6.8 | Complete faculty and student self-service acceptance | Core academic, teaching, document and finance flows | Verify faculty assignments, rosters and resources and student dossiers, documents, timetable and results | Authenticated role-specific browser tests, identity binding and file lifecycle; missing mappings can block tests | HIGH |
| P2 G.6.9 | Reconcile operational reports and administration | Stable source definitions and approved settings | Match reports to source records under identical scopes; verify exports, settings persistence and audit coverage | Filter and export reconciliation, settings readback and audit checks; historical scope differences require labels | MEDIUM |
| P2 G.6.10 | Verify placements, facilities and events | Academic identity and resource relationships | Demonstrate eligibility, booking decisions and maintenance lifecycle with isolated records | Duplicate applications, booking conflicts and lifecycle tests; institutional approvals remain external | MEDIUM |
| P3 G.6.11 | Refine usability and performance after workflows stabilize | Acceptance evidence from preceding milestones | Review responsive layouts, keyboard operation, loading states and measured page latency | Browser viewport and timing checks; avoid hiding content to improve apparent speed | MEDIUM |

## Approval and risk register

| Risk | Mitigation |
| --- | --- |
| Provisional role scope treated as institutional policy | Obtain owner confirmation before changing role scope. |
| Historical invoices follow mutable fee heads | Keep snapshot proposal separate pending owner decisions and migration authorization. |
| Legacy Float values and differing report scopes | Reconcile per record in paise and label filters; escalate ambiguous amounts. |
| Drafts mistaken for official outcomes | Preserve draft states and require explicit approval and publication workflows. |
| Test or demo data used as real institutional records | Keep isolated fixtures and provenance visible; never transfer synthetic records to production. |
| Historical test results mistaken for current verification | Record fresh runs, exact configuration and limitations at each acceptance gate. |

No migrations, production onboarding or deployment are included in this roadmap. Snapshot architecture approval and provider validation are separate decisions. See the [functional audit](G6_1_COMPREHENSIVE_ERP_FUNCTIONAL_AUDIT.md).
