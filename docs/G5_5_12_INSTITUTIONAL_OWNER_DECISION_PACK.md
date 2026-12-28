# RPIHM CampusOS
## G.5.5.12 — Institutional owner decision pack
### Invoice snapshot architecture · Policy and governance proposal

**For institutional discussion.** CampusOS proposes preserving the information recorded when an invoice is issued, together with reliable payment records. This is a proposal for review. Institutional approval, deployment and use for actual college payments have not been established.

G.5.4.3 remains **OPEN / PARTIALLY VERIFIED**. G.5.5.11 is **READY FOR OWNER DECISION**. The authorized institutional decision-maker for each question remains to be confirmed.

## A — Executive brief

An issued invoice should remain a reliable record of what was billed, even after fee structures or student details change. The proposal retains an invoice snapshot, links receipts to the invoice and records successful financial changes together with their audit history. It also gives repeated requests a way to identify the original payment.

A snapshot is a saved copy of the details as billed. An audit record records who made a change and when. Idempotency means repeating the same payment request returns its original result without recording a second payment.

Earlier work examined the existing design and tested selected scenarios with fictional records in separate SQLite databases. Some tests used Prisma, the application’s database tool. The work did not establish production readiness, test PostgreSQL, or reproduce a connection interruption inside commit. Historical evidence, institutional policies and audit governance still need decisions.

The institution is asked to decide what information to retain, what evidence to accept, how to handle exceptions and overdue balances, and which financial workflows and approval gates to authorize. The ten questions below remain pending.

## B — The problem being solved

### B1 — Historical invoice integrity
An invoice was issued for ₹12,000. The college later changes its fee structure. The earlier invoice should still show the original ₹12,000 and the fee descriptions and amounts actually billed. If original line details cannot be established, the system should identify them as unavailable or reconstructed.

### B2 — Duplicate payment prevention
A payment succeeds but confirmation is lost. Repeating the same request should return the original receipt when the matching payment is confirmed. A changed request using that same reference should be rejected.

### B3 — Concurrent payments
An invoice has ₹10,000 outstanding. Two requests each attempt to collect ₹7,000. The system must check the remaining balance when each payment is accepted. Once one is recorded, the other cannot collect ₹7,000 against the remaining ₹3,000.

### B4 — Transaction consistency
Recording a receipt, updating the invoice, keeping a record of the action and saving the request reference should succeed together. If the operation fails before completion, none of those financial changes should remain.

### B5 — Uncertain payment outcome
A timeout may occur before or after a payment is recorded. Confirmed success means the matching receipt and request are present. Confirmed rollback means the operation ended without financial changes. An unknown outcome requires checking the original reference and resolving any operation still in progress. An empty lookup alone does not prove failure.

In database terms, a commit makes a group of changes permanent together. A rollback cancels the group. Concurrent requests are requests arriving at the same time. A migration rehearsal is a practice conversion on an isolated copy before any live change.

## C — Existing investigation and evidence

These are previously reported results. This decision pack does not rerun the experiments.

| Milestone | Investigation | Reported result / evidence | Remaining limitation |
|---|---|---|---|
| G.5.5 / .1 | Architecture and risk review | Static inspection and design recommendations | Historical source fields and policy require decisions |
| G.5.5.2 | Architecture register | Design proposal only | Provider controls need validation |
| G.5.5.3 | Provider feasibility | Static inspection | PostgreSQL behavior untested |
| G.5.5.4 | Owner register | Decision preparation | No institutional approval recorded |
| G.5.5.5 | Conditional test plan | Runtime initially blocked pending authorization | Later prototype authorization did not approve rollout |
| G.5.5.6 | Synthetic SQLite | Reported sealing, rollback and race tests | Application audit protocol has a database-level gap |
| G.5.5.7 | SQLite edges and Prisma | Reported synthetic money, process and transaction checks | Prisma payment concurrency was then outstanding |
| G.5.5.8 | Prisma payments | Reported concurrent payment and replay checks in two journal modes | Timeout classification needs care |
| G.5.5.9 | Retry and recovery | Reported controlled rollback, replay and bounded retry | Specific snapshot conflict and uncertain commit not established |
| G.5.5.10 | Client interruption | Reported controlled process termination and recovery | Commit-internal and response-window interruption not reproduced |
| G.5.5.11 | Readiness review | READY FOR OWNER DECISION | No migration or ERP integration approval |

SQLite is the local database used in the synthetic tests. Prisma-specific results apply to the tested client and scenarios. PostgreSQL, a different database system, remains untested. Process termination does not establish network failure or physical power-loss recovery.

## D — Ten institutional decisions

For each decision, approval authority is **Authorized institutional decision-maker — to be confirmed.** Technical recommendations below are proposals. No approval has been recorded here. Consider D01 alongside D04 for retention, D02 alongside D03 for historical evidence, and D08 alongside D03 for monetary limits. D09 depends on the payment scope in D07. D10 records the gates for all decisions.

### D01 — Billing identity, academic fields, access and retention
**Decision.** Which student and academic details should appear on an invoice, who may see them, and how long should they be retained? These choices affect historical reproduction and privacy.

**Options and consequences.** A minimal set of billing name, identifier, programme, year and invoice context limits retained personal information. A wider set may support additional uses but needs a justified purpose and stronger access and retention controls. A narrower set may limit later reproduction.

**Technical direction and benefit.** Retain the minimum approved fields as issued, with current profile details shown separately. Confirm required invoice fields, access roles and retention periods before design approval.

**Evidence / clarification.** Obtain the proposed invoice field list, access needs and retention requirements.

**Status** PENDING APPROVAL.

### D02 — Evidence standards and historical reconstruction
**Decision.** What evidence is sufficient to confirm original invoice details, and may reconstructed information be shown?

**Options and consequences.** Use independently retained issued documents where available and mark missing fields unavailable. Alternatively, permit clearly labelled reconstruction for specified uses. Reconstruction can aid review but cannot establish original wording or amounts.

**Technical direction and benefit.** Record the source and confidence for each field; current fee heads alone cannot prove historical lines. Confirm acceptable evidence, reviewers and permitted uses of reconstructions.

**Evidence / clarification.** Identify available retained invoices and who can verify them.

**Status** PENDING APPROVAL.

### D03 — Historical monetary reconciliation and exceptions
**Decision.** How should ambiguous historical amounts, including fractions smaller than one paise, be resolved? D08 covers future monetary representation and supported limits.

**Options and consequences.** Hold unclear amounts for review, or approve a documented conversion rule for specified cases. Holding exceptions delays conversion; rounding can change balances and needs reconciliation.

**Technical direction and benefit.** Convert exact values only and retain originals and exception reasons. Obtain financial review of any rounding policy and affected records before conversion.

**Evidence / clarification.** Review a future exception register and document how each discrepancy is resolved.

**Status** PENDING APPROVAL.

### D04 — Audit scope, rejected attempts, retention and alerts
**Decision.** Which actions and rejected attempts need lasting records, who may access them, and who receives failure alerts?

**Options and consequences.** Record successful financial changes with the change itself. A separate minimal record of rejected attempts can improve review, with added privacy and retention obligations. A narrower rejection scope leaves less evidence of failed attempts.

**Technical direction and benefit.** Where an audit record is mandatory, failure to save it must prevent the financial change from being treated as successful. The proposed transaction rolls back the change. Rejected-attempt logging is separate from successful-change auditing. Decide audit access and retention separately from failure alerts and escalation. Database-level audit enforcement remains unestablished.

**Evidence / clarification.** Confirm record access, retention obligations and the escalation contact.

**Status** PENDING APPROVAL.

### D05 — Due-date boundaries, timezone, holidays and partial payments
**Decision.** When is an invoice overdue, including on holidays and after partial payment?

**Options and consequences.** An inclusive due day or a specified cutoff can produce different overdue dates. Holiday adjustments and partial-payment rules also affect classification and need clear guidance.

**Technical direction and benefit.** Preserve current behavior until the institution confirms the timezone, cutoff, holiday treatment and partial-payment rules. Test boundary examples against the approved policy.

**Evidence / clarification.** Obtain the applicable written policy and representative date examples.

**Status** PENDING APPROVAL.

### D06 — Invoice reissue restrictions
**Decision.** Should the existing restriction on reissuing a cancelled invoice remain?

**Options and consequences.** Cancelling an incorrect invoice retains its original number and history. Issuing a separately authorized corrected invoice would require a new number, eligibility rules and a link to the original. Reactivating a cancelled invoice changes the original document’s status and is outside the proposed workflow.

**Technical direction and benefit.** Preserve no-reissue and the original history. No cancellation, corrected issuance or reactivation is authorized by this proposal. Confirm eligibility and approval requirements before considering any change.

**Evidence / clarification.** Confirm which corrections are permitted and who authorizes them.

**Status** PENDING APPROVAL.

### D07 — One-receipt-to-one-invoice allocation
**Decision.** Is one invoice per receipt sufficient for the intended workflows?

**Options and consequences.** Retaining the current relationship supports multiple receipts against one invoice. Splitting a payment across invoices or handling unallocated cash requires additional allocation records and reconciliation.

**Technical direction and benefit.** Retain the current relationship for this proposal. Confirm whether separate future work is needed for split payments, refunds or reversals.

**Evidence / clarification.** Review required collection and refund scenarios with the financial owner.

**Status** PENDING APPROVAL.

### D08 — Integer-paise representation and monetary limits
**Decision.** What monetary bounds should future invoices and reports support? Historical conversion and exception policy belong to D03.

**Options and consequences.** Whole paise allow exact arithmetic within a defined range. Retaining floating-point storage leaves precision concerns; choosing a different exact representation requires its own validation.

**Technical direction and benefit.** Engineering should validate checked whole-paise arithmetic and INR displays and exports. The institution confirms business limits and reporting needs. The representation is a technical recommendation.

**Evidence / clarification.** Confirm maximum supported amounts and aggregate reporting needs.

**Status** PENDING APPROVAL.

### D09 — Idempotency, concurrency and retry protocol
**Decision.** What recovery and escalation process should apply when requests overlap or confirmation is missing?

**Options and consequences.** Matching a repeated request to its original result reduces duplicates. Unresolved outcomes may need manual review and delay confirmation. Automatic retries without confirmed outcomes can duplicate payments.

**Technical direction and benefit.** Preserve the original request reference, check the committed result, serialize balance checks and limit retries to confirmed transient failures. Confirm who resolves unknown outcomes and how they are communicated.

Evidence covers the tested application and database scenarios only. End-to-end exactly-once payment processing has not been established. External gateway callbacks, settlement reconciliation, refunds and chargebacks require separate scope and validation if introduced.

**Evidence / clarification.** Agree on escalation responsibilities and obtain provider-specific recovery evidence.

**Status** PENDING APPROVAL.

### D10 — Migration approval gates
**Decision.** Who may authorize each stage of any future migration?

**Options and consequences.** Separate approvals allow review of backups, conversion, reconciliation and recovery before moving on. A single approval reduces checkpoints but gives less opportunity to stop on discrepancies.

**Technical direction and benefit.** Require staged approval and preserve transactions made after any future cutover. Confirm responsible decision-makers and required evidence for each gate.

Conditional approval applies only to its recorded scope and conditions. It does not authorize an unapproved engineering or migration stage.

**Evidence / clarification.** Identify the approval authority and required sign-off for each stage.

**Status** PENDING APPROVAL.

## E — Unresolved technical limitations

| Limitation | Required follow-up |
|---|---|
| 1. Commit-internal interruption not reproduced | Engineering must retain the uncertainty in recovery design |
| 2. Commit-to-response interruption not reproduced | Engineering must distinguish a lost response from known commit |
| 3. Commit-specific timeout not reproduced | Timeout alone cannot establish the outcome |
| 4. General ambiguous-commit classification partially verified | Define escalation when the outcome remains unknown |
| 5. PostgreSQL runtime not validated | Separate provider-specific testing is required |
| 6. Direct SQL can alter lifecycle status outside the application audit protocol | Separate architecture and governance review |
| 7. Database-level audit enforcement not established | Engineering and governance must agree on a defensible approach |
| 8. Historical evidence may be incomplete | Institution decides acceptable evidence and reconstruction |
| 9. Legacy floating-point values need reconciliation | Financial owner decides exceptions with engineering evidence |

## F — Proposed approval sequence

1. Institutional owner reviews D01–D10 and records decisions.
2. Technical team reconciles decisions and updates the architecture.
3. Obtain separate authorization for disposable SQLite migration rehearsal.
4. Obtain separate authorization for PostgreSQL provider validation.
5. Assess historical evidence and reconcile financial data under approved scope.
6. Rehearse migration and verify rollback without losing subsequent transactions.
7. Seek separate authorization for ERP integration.
8. Seek separate production migration authorization if appropriate.

Passing a gate does not authorize the next one.

## G — What approval does not mean

Architecture approval does not authorize application implementation, schema changes, migrations, historical financial modifications, production database access, actual payment collection, ERP integration or deployment. Each requires its own scope and authorization.

## H — Questions for the institutional meeting

- Which details must appear on an invoice, and who can access them?
- How long should invoice and audit records be retained?
- What evidence and financial exceptions should reviewers accept?
- Which rejected attempts should be recorded, and who reviews alerts?
- When does an invoice become overdue, including holidays and partial payments?
- What correction or reissue arrangements, if any, should be considered?
- Should each receipt apply to one invoice, or is a broader workflow needed?
- Who resolves uncertain payments and approves each future stage?

## I — Decision record

Complete only through the institution’s formal approval process. Blank fields do not indicate approval. For print circulation, use a landscape page or copy the fields below onto one page per decision.

Status options are APPROVED, REJECTED, DEFERRED and CONDITIONALLY APPROVED. Conditional approval applies only to the recorded scope and conditions. It does not authorize an unapproved engineering or migration stage.

| Decision ID | Option or alternative | Conditions | Remarks | Responsible person / designation | Meeting / reference number | Date | Subsequent review date | Signature / formal approval reference | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | | | | | | | | | |
| D02 | | | | | | | | | |
| D03 | | | | | | | | | |
| D04 | | | | | | | | | |
| D05 | | | | | | | | | |
| D06 | | | | | | | | | |
| D07 | | | | | | | | | |
| D08 | | | | | | | | | |
| D09 | | | | | | | | | |
| D10 | | | | | | | | | |

## Source note

Based on the G.5.5 architecture proposal, G.5.5.1 risk review, .2 decision register, .3 feasibility report, .4 owner register, .5 conditional plan, .6–.10 prototype reports and .11 readiness review. The earlier .5 plan was conditional; later prototype authorization covered disposable testing only. No historical tests were rerun for this pack.

The .2 and .4 registers use different decision IDs. This pack retains .4 IDs. The .6 report records seven passing prototype methods while .11 retains a PARTIALLY VERIFIED / BLOCKED milestone status. Passing those methods does not close the broader milestone. The .7 report establishes a direct SQLite snapshot conflict, while .9 did not reproduce the equivalent through Prisma. The .10 report records controlled process termination and known outcomes, with the commit-internal and response-window interruptions still unobserved.

### Source documents

- [Architecture proposal](G5_5_INVOICE_SNAPSHOT_ARCHITECTURE.md), [risk review](G5_5_1_INVOICE_SNAPSHOT_RISK_REVIEW.md), [decision register](G5_5_2_ARCHITECTURE_DECISION_REGISTER.md)
- [Provider feasibility](G5_5_3_PROVIDER_FEASIBILITY_REPORT.md), [owner decisions](G5_5_4_OWNER_DECISION_REGISTER.md), [conditional plan](G5_5_5_SQLITE_PROTOTYPE_VALIDATION_REPORT.md)
- [SQLite prototype](G5_5_6_SQLITE_PROTOTYPE_VERIFICATION_REPORT.md), [SQLite and Prisma](G5_5_7_SQLITE_EDGE_AND_PRISMA_VALIDATION_REPORT.md), [Prisma concurrency](G5_5_8_PRISMA_PAYMENT_CONCURRENCY_REPORT.md)
- [Retry and recovery](G5_5_9_PRISMA_RETRY_AND_AMBIGUOUS_COMMIT_REPORT.md), [process interruption](G5_5_10_PRISMA_CONNECTION_INTERRUPTION_REPORT.md), [readiness review](G5_5_11_INVOICE_SNAPSHOT_ARCHITECTURE_READINESS_REVIEW.md)
