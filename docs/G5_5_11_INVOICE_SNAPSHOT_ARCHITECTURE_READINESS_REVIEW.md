# G.5.5.11 Invoice snapshot architecture readiness review

## Executive conclusion

**READY FOR OWNER DECISION.** The proposal is coherent enough for a policy and scope decision. It is not ready for migration or ERP integration. Provider-specific rehearsal, historical evidence assessment, recovery design and approval gates remain outstanding.

G.5.4.3 — OPEN / PARTIALLY VERIFIED. Earlier milestone statuses remain unchanged.

This is a document review of retained evidence and source scripts. Historical test results were not independently rerun. No runtime tests or migrations were executed for this review.

## Evidence inventory

| Claim | Source | Evidence classification | Limit / remaining question |
|---|---|---|---|
| Historical invoice lines need a snapshot | G.5.5 architecture; G.5.5.1 risk review; schema and fee repository references therein | VERIFIED by static inspection in prior review | Live head values cannot establish original lines. Which retained documents exist? |
| Sealing can protect historical fields and lines | G.5.5.6 prototype script and report, sealing tests | PARTIALLY VERIFIED | Synthetic SQLite triggers and application path only. Real migration, provider and maintenance procedures untested. |
| Exact paise can be transported as strings | G.5.5.7 prototype and report, money and Prisma tests | PARTIALLY VERIFIED | Synthetic BigInt and JSON tests. ERP renderers, exports and legacy conversions remain untested. |
| Atomic payment and replay | G.5.5.7–8 scripts and reports | PARTIALLY VERIFIED | Prisma 5.22 synthetic transactions, concurrent payments, cancellation and duplicate keys passed in recorded runs. Actual ERP paths remain separate. |
| Bounded retries | G.5.5.8–9 scripts and reports | PARTIALLY VERIFIED | Forced P1008 recovery and exhaustion; P1008 alone does not establish rollback. P2034 was a policy example, not observed. |
| Process interruption recovery | G.5.5.10 script and report, IPC barriers and fresh reads | PARTIALLY VERIFIED | Controlled client termination before commit and after acknowledgement. No proof of interruption during commit or between commit and response. |
| Legacy migration and provider portability | G.5.5.2–4 registers and G.5.5.3 provider assessment | DESIGN PROPOSAL ONLY | No migration rehearsal or PostgreSQL runtime evidence. |
| Audit continuity | G.5.5.6 rollback tests and later payment tests | PARTIALLY VERIFIED | Application-mediated success audit atomicity only. Direct SQL can alter lifecycle status without the application audit protocol. Database-level audit enforcement remains UNRESOLVED. |

G.5.5.4 is an owner decision preparation register. G.5.5.5 is a conditional test plan with runtime blocked pending authorization. Both were present. G.5.5.6–10 reports describe subsequent standalone experiments. Their results are historical evidence, not a fresh execution.

## Consolidated architecture assessment

| Area | Established | Uncertain or required |
|---|---|---|
| A. Identity | Proposed versioned billing and academic snapshot, separate live references | Owner must approve minimum fields, retention and access. |
| B. Issuance | Proposed single transaction for number, source reads, header, lines, seal and audit | Validate consistent source reads and numbering under concurrent issuance on each provider. |
| C. Lines | G.5.5.6 reported sealed header and line restrictions, including moves and deletion | Verify custom SQL after provider migrations and table rebuilds; seal only reconciled complete lines. |
| D. Arithmetic | Integer paise and checked sums proposed; synthetic boundaries tested | Legacy Float values need per-row review. No silent rounding. |
| E. Transport | Canonical INR integer-paise strings; BigInt inside arithmetic | Adapt and test all API, React, print, report and CSV boundaries. Never convert unbounded amounts to Number. |
| F. Allocation | One receipt belongs to one invoice; multiple receipts can settle it | Preserve this scope. Split allocation, refunds and reversals require separate decisions. Check student/invoice agreement. |
| G. Idempotency | Scoped actor/operation/key, canonical fingerprint and result committed atomically in prototype | Define actor/key lifetime, canonical payload version and durable retention before rollout. Changed payload must fail. |
| H. Concurrency | Prisma synthetic races in G.5.5.8 preserved balances under DELETE and WAL | No guarantee for other workload or PostgreSQL. Serialize payment and cancellation on the same invoice and re-read state. |
| I. Recovery | Controlled rollback, committed lookup and same-key replay observed | Commit-internal interruption, commit-to-response window and commit-specific timeout NOT REPRODUCED. Unknown outcome stays unknown while an earlier attempt can be in flight. |
| J. Lifecycle | Preserve cancellation history and student/structure uniqueness | No reissue, reactivation or deletion. Future obligation/attempt model requires separate approval. Overdue policy remains open. |
| K. Audit | Successful application mutations and audit in one transaction in prototype | Direct SQL can change lifecycle status without application audit. No database-level audit enforcement established. Rejected-attempt retention and handling require approval. |
| L. Historical evidence | Field-specific verified-at-issuance, independently retained evidence, reconstructed or unavailable | Current heads or matching totals cannot prove original lines. Keep unknown issue time null. Label reconstructions. |
| M. Portability | SQLite prototype tested; PostgreSQL trigger and locking approaches documented | PostgreSQL behavior NOT TESTED. Separate provider SQL, client generation and isolated validation required. |
| N. Migration | Expand, evidence-based backfill, reconcile, dual-read/write, cutover and later contract proposed | No rehearsal. Recovery must preserve transactions after cutover. Stop on unexplained differences. |

## Institutional decision register

IDs below refer to G.5.5.4; G.5.5.2 uses different numbering as mapped in that register. All decisions remain pending where owner approval is required.

| ID | Decision / recommendation | Reasoning and alternatives | Approval / status |
|---|---|---|---|
| D01 | Approve minimum billing identity and academic fields, access and retention | More fields improve reproduction but increase retained personal data; fewer may limit reproduction | Owner required, open |
| D02 | Approve evidence standards and labelled reconstruction | Unavailable fields preserve uncertainty; reconstruction adds context without proving history | Owner required, open |
| D03 | Convert only unambiguous exact paise; quarantine exceptions | Rounding may change balances; unresolved exceptions block cutover | Financial owner required, open |
| D04 | Atomic success audit; decide rejected-attempt scope, retention and failure alerts | Broader rejection logs improve traceability with privacy and retention costs | Owner required for governance, open |
| D05 | Decide due-date inclusivity, timezone, holidays and partial-payment treatment | Different boundaries change overdue classification | Financial owner required, open |
| D06 | Retain no-reissue restriction | A future separate obligation/attempt model supports replacement with new numbers and additional controls | Owner required for change, open |
| D07 | Retain one invoice per receipt | Split allocation and reversals require a separate ledger design | Owner required for expansion, open |
| D08 | Checked signed 64-bit paise and canonical INR strings | Float or unsafe Number conversion risks precision loss | Technical recommendation; financial bounds and exceptions require owner |
| D09 | Scoped keys, atomic result and serialized balance checks | Unkeyed retries risk duplicates; a timeout alone cannot establish rollback | Technical protocol; owner approval before rollout |
| D10 | Separate approvals for backup, expansion, backfill, reconciliation and cutover | Immediate replacement risks losing history and post-cutover writes | Owner and technical review required, open |

## Migration readiness

Before any rehearsal, record owner decisions and scope, establish an isolated copy and verify a consistent backup. Expand nullable exact-money and snapshot fields without removing legacy fields or uniqueness. Preserve IDs, numbers, statuses and receipt references. Backfill only supported evidence, record field provenance and exception disposition, and checkpoint each batch for safe restart. Reconcile per invoice and per receipt, then totals by year and status. Compare dual reads and atomic dual writes before a separately approved cutover. Retain old fields until separate retirement approval.

Rehearse interrupted backfill and rollback with post-cutover transactions. Stop writes on mismatch, preserve current state and audit, reconcile subsequent transactions, and revert only to compatible reads/writes. Never restore a stale backup over new financial activity. SQLite table rebuilds require trigger and foreign-key checks; PostgreSQL needs separately reviewed SQL and transaction tests.

## Next gate and non-authorization

Seek a formal owner decision on D01–D10 and unresolved exceptions. After approvals, request separate authorization for a disposable migration rehearsal with provider-specific evidence and reconciliation. PostgreSQL validation remains a separate track.

UNRESOLVED ARCHITECTURE LIMITATION — OUTSIDE G.5.5.11 SCOPE.

Direct SQL can alter lifecycle status without following the application-level audit protocol. No database-level audit enforcement has been established. This review does not investigate bypass techniques or resolve the limitation.

No application changes, schema changes, migration, financial writes, ERP integration, provider connection or production cutover are authorized by this review.

## Inspection and safety

Inspected the G.5.5 architecture document, G.5.5.1 risk review, G.5.5.2 decision register, G.5.5.3 feasibility report, G.5.5.4 owner register, G.5.5.5 plan and G.5.5.6–10 reports. Reviewed the standalone scripts in scripts/g5556_sqlite_prototype.py, scripts/g557_sqlite_edge_validation.py, scripts/g558_prisma_payment_concurrency.py, scripts/g559_prisma_retry_recovery.py and scripts/g5510_prisma_commit_recovery.py. No test results were reproduced in this review.

Protected file SHA-256 values at start and end are recorded below. No database connection was opened.

| File | SHA-256 |
|---|---|
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |
| g4_8_integration_runtime.db | BC6D5ED5CF3216C771189E65FAC91756586DC4ACCB0679896C5A35ABD5D2554A |
