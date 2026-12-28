# G.5.5.4 Owner decision register

Decision preparation only. G.5.4.3 remains OPEN / PARTIALLY VERIFIED. No institutional approval is recorded. Recommendations below require the authorized institutional owner to decide financial policy and governance. Technical choices require engineering validation and do not authorize deployment.

## Source and terminology

Read G5_5_INVOICE_SNAPSHOT_ARCHITECTURE.md, G5_5_1_INVOICE_SNAPSHOT_RISK_REVIEW.md, G5_5_2_ARCHITECTURE_DECISION_REGISTER.md and G5_5_3_PROVIDER_FEASIBILITY_REPORT.md. The requested G5_5_2_ARCHITECTURE_CONSOLIDATION.md is absent. The actual G.5.5.2 register is used here. Earlier reports remain unchanged.

IDs below are local to G.5.5.4. They do not supersede earlier decisions.

| G.5.5.4 | Prior G.5.5.2 IDs |
|---|---|
| D01 | D10 identity, D09 evidence |
| D02 | D09 evidence |
| D03 | D04 exact money |
| D04 | D06 audit |
| D05 | D12 lifecycle |
| D06 | D01 reissue, D03 corrections |
| D07 | D11 allocation |
| D08 | D04 exact money, D05 transport |
| D09 | D07 idempotency, D08 serialization, D02 sealing |
| D10 | D13 migration |

## D01 — Billing identity snapshot

Business question — Which identifying information must appear on the historical invoice, and for how long must it be retained?

Current behaviour — Invoice links to student, enrolment and structure. Current labels can change. There is no billing snapshot.

Proposed approach — Approve a minimum allowlist of student billing name, PRN or roll identifier, programme and academic-year identifiers and labels, enrolment reference, structure reference, invoice number, due date and total. Include institution name as issued where approved. Capture issue time on new issuance. Address and contact details remain excluded unless specifically required.

Risk — Missing fields impair historical reproduction. Excess fields increase privacy exposure.

Technical implications — Version the snapshot and restrict access through existing financial and student views. Separate current navigation data from historical labels.

Recommended default — Preserve minimum billing identity and academic context. Retention period and access exceptions remain undecided.

Approval required from — Authorized institutional owner for fields, access and retention.

Decision status — OWNER APPROVAL REQUIRED

## D02 — Historical evidence

Business question — What proves each original invoice field?

Current behaviour — Persisted totals and references exist; current heads and names are live data.

Proposed approach — Classify fields as verified at issuance, verified from independently retained evidence, reconstructed or unavailable. Require a retained issued document or contemporaneous immutable record tied to invoice identity, with provenance and corroborated amounts. Record evidence scope and review.

Risk — Matching current totals can conceal changed descriptions or identity.

Technical implications — Store evidence per field or coherent field set. Preserve source and backfill time separately from issue time.

Recommended default — Mark unknown fields unavailable. Label any approved reconstruction visibly. Current fee heads never prove original lines.

Approval required from — Authorized institutional owner for accepted evidence and reconstruction use.

Decision status — OWNER APPROVAL REQUIRED

## D03 — Legacy monetary conversion

Business question — How should ambiguous or sub-paise values be resolved?

Current behaviour — Amounts use Float fields and the current helper rounds Number values to paise.

Proposed approach — Inspect decimal representations per row. Quarantine malformed, out-of-range, sub-paise or conflicting amounts with original value, proposed conversion and reason. Require reviewed disposition before cutover.

Risk — Silent rounding can alter balances and historical receipts.

Technical implications — Maintain an exception register and reconcile row and aggregate totals. Preserve original values.

Recommended default — Convert exact two-decimal amounts only. Do not invent values or silently round exceptions.

Approval required from — Authorized financial owner for exception resolution and rounding rules.

Decision status — OWNER APPROVAL REQUIRED

## D04 — Audit governance

Business question — Which attempts require durable records, and what access and retention apply?

Current behaviour — Some issuance audit writes depend on an actor. Payment and cancellation write transactional audit entries. Rejected transactions can leave no audit entry.

Proposed approach — Require actor and atomic audit for successful issuance, payment, cancellation and financial configuration mutations. Roll back successful mutations if audit persistence fails. Consider a separate minimal rejected-attempt record after rollback.

Risk — Incomplete history or excessive personal data in logs.

Technical implications — Record correlation, actor, outcome and reason without sensitive payloads. Define retention, access, duplicate suppression and failure alerts. A rejection never creates a receipt.

Recommended default — Fail closed for successful mutations. Rejection logging scope and retention await approval.

Approval required from — Authorized institutional owner for governance, retention and rejection scope.

Decision status — OWNER APPROVAL REQUIRED

## D05 — Overdue policy

Business question — When does a due invoice become overdue?

Current behaviour — OVERDUE is an existing status; no new automatic transition is authorized.

Proposed approach — Confirm whether the due date is inclusive, the institutional timezone, date-only versus timestamp interpretation, and handling of partial payments and holidays. Example for discussion only — if inclusive, overdue begins after the local due day ends.

Risk — Incorrect boundary rules can misclassify students.

Technical implications — Store and compare dates consistently using an approved timezone. Test midnight and boundary cases.

Recommended default — Preserve current behaviour and defer automatic transitions.

Approval required from — Authorized financial owner for date and transition policy.

Decision status — OWNER APPROVAL REQUIRED

## D06 — Invoice reissue

Business question — Can a cancelled invoice ever be replaced?

Current behaviour — Unique student/structure pair remains reserved after cancellation. The original number and row remain.

Proposed approach — Preserve no-reissue. A future obligation with separate issuance attempts and supersession links would need its own policy, unique active attempt constraint and new number per attempt.

Risk — Deletion or reactivation can erase history or duplicate demand.

Technical implications — Keep existing uniqueness and references. Future attempts require separate concurrency and audit design.

Recommended default — No reissue, deletion or reactivation.

Approval required from — Authorized institutional owner for any change to reissue policy.

Decision status — OWNER APPROVAL REQUIRED

## D07 — Payment allocation

Business question — Is one invoice per receipt sufficient?

Current behaviour — Each receipt links to one invoice; multiple receipts can settle an invoice.

Proposed approach — Retain this relationship. Split allocation, unallocated cash, refunds and reversals need separate approved workflows and reconciliation.

Risk — Treating a receipt as several payments could double-count collections.

Technical implications — Derive student from invoice and verify matching ownership. Keep receipt references unique.

Recommended default — Retain current allocation scope.

Approval required from — Authorized financial owner for any expanded payment workflow.

Decision status — OWNER APPROVAL REQUIRED

## D08 — Exact-money architecture

Business question — Which representation and limits support approved financial amounts?

Current behaviour — Float storage with Number-based paise helpers.

Proposed approach — Parallel signed 64-bit integer paise columns during transition, checked arithmetic and canonical INR plus decimal integer-paise strings at JSON boundaries. Format rupees without unsafe Number conversion.

Risk — Overflow or loss of precision can corrupt totals.

Technical implications — Validate database range and nonnegative amounts, sums and products. JavaScript safe integer range is smaller than signed 64-bit. Test serialization and provider mappings.

Recommended default — Use BigInt internally and strings for transport. Engineering can validate representation and bounds; financial exceptions remain D03.

Approval required from — Technical review for representation, owner for financial bounds and migration.

Decision status — TECHNICAL DECISION

## D09 — Idempotency and concurrency

Business question — How should retries and simultaneous payment or cancellation requests behave?

Current behaviour — Transactions, unique references and selected retries exist. No durable request-result contract is established.

Proposed approach — Scope request keys by actor and operation, store a canonical payload fingerprint and committed result atomically. Return the prior result for identical requests and reject changed payloads. Query the key after uncertain commit. Serialize payment and cancellation on the same invoice and recheck balance and status.

Risk — Duplicate payments or conflicting status changes.

Technical implications — Validate provider-specific locking, isolation and bounded whole-transaction retries. Test lost responses and concurrent requests.

Recommended default — Technical protocol with fail-closed validation. Do not claim concurrency safety before provider tests.

Approval required from — Technical review; owner authorization before financial write rollout.

Decision status — TECHNICAL DECISION

## D10 — Migration authorization

Business question — When may a financial migration proceed?

Current behaviour — No snapshot or exact-money migration has been authorized.

Proposed approach — Separate approvals for backup, expansion, backfill, reconciliation, dual writes, cutover and rollback. Retain legacy fields and preserve post-cutover transactions during recovery.

Risk — Partial backfill or restoring an old backup can lose later financial activity.

Technical implications — Verify consistent backups, checkpoints, per-row and aggregate reconciliation and restartability. Stop on unexplained differences.

Recommended default — No migration until the owner authorizes each applicable gate.

Approval required from — Authorized institutional owner and designated technical reviewers.

Decision status — OWNER APPROVAL REQUIRED

## Implementation readiness gates

| Stage | Prerequisites | Permitted activities after explicit authorization | Prohibited | Required evidence | Exit criteria |
|---|---|---|---|---|---|
| A Architecture approval | D01–D10 review and recorded owner decisions | Approve scope and technical design | Schema changes or live writes | Signed decision record and unresolved exceptions | Approved scope and named next gate |
| B Disposable SQLite harness | A plus separate harness authorization | Create isolated temporary fixture and test harness | Protected database access or migrations | Explicit path guard and fixture provenance | Isolation demonstrated |
| C SQLite trigger and concurrency tests | B and approved test plan | Test sealing, races, audit failure and retries on fixture | Operational writes | Reproducible results and failure cases | All agreed SQLite checks pass |
| D PostgreSQL validation | Separate provider authorization | Validate provider-specific SQL and isolation in approved isolated environment | Production connection or assuming SQLite equivalence | Trigger, locking, serialization and migration tests | Independent provider acceptance |
| E Financial migration rehearsal | Separate migration rehearsal approval and validated provider | Backup and rehearse expansion, backfill, reconciliation, dual writes and rollback on copy | Production cutover | Hashes, exception register, reconciliation and recovery results | Reviewed reconciliation and rollback evidence |
| F Production migration | Explicit production authorization after prior applicable gates | Execute approved runbook only | Unapproved policy or destructive cleanup | Verified backup, change approval, monitored reconciliation | Owner acceptance or controlled rollback |

Each stage requires its own authorization. Approval of one stage does not authorize the next.

## WHAT THIS DOCUMENT DOES NOT AUTHORIZE

No schema change, financial code change, database migration, provider connection or production cutover is authorized. No database writes, harness creation, seeds, resets, browser automation or deployment are authorized. Technical recommendations do not constitute institutional approval.

## Safety verification

Repository documentation and filenames were inspected. Only this document was created for G.5.5.4. No application, schema, environment or database changes were made. Previous milestone reports remain untouched.

G.5.4.3 — OPEN / PARTIALLY VERIFIED

G.5.5.4 — OWNER DECISION REGISTER COMPLETE / AWAITING INSTITUTIONAL APPROVAL
