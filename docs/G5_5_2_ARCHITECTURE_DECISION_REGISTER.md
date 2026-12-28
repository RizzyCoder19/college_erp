# G.5.5.2 Architecture decision register

All entries are recommendations pending review. Owner approval flags distinguish business authority from technical validation. No schema or runtime changes are authorized.

| Decision | Technical problem | Recommended approach | Alternatives considered | Consequences | Owner approval required | Implementation dependency |
|---|---|---|---|---|---|---|
| D01 Reissue | Unique student/structure pair survives cancellation | Preserve no-reissue and historical numbers | Delete or reactivate old invoice; future obligation/attempt model | Existing restriction remains; new attempts need separate identity and numbering design | YES for any policy change | Before changing uniqueness |
| D02 Sealing | Restrictive foreign keys do not prevent edits or extra lines | Atomic seal of header and complete lines, immutable DTOs and database enforcement | Repository-only checks | Provider-specific triggers and controlled backfill required | NO for technical mechanism, subject to validation | Before new issuance |
| D03 Corrections | Administrative edits invalidate history | Preserve originals; only existing eligible cancellation, no replacement yet | In-place edits; future superseding attempt | Correction of paid or cancelled documents remains deferred | YES | Before correction workflows |
| D04 Exact money | Float drift and integer overflow | Parallel signed 64-bit paise, checked arithmetic and decimal exception register | Replace floats immediately; retain floats | Requires reconciliation and dual writes | YES for rounding and exception policy | Before backfill |
| D05 Transport | BigInt cannot be JSON serialized directly | INR plus canonical integer-paise strings in DTOs, audit and exports | Number conversion; global JSON patch | Explicit conversion and formatting at boundaries | NO | Before API cutover |
| D06 Audit | Rollbacks erase transaction-local logs | Mandatory transactional success audit, separate minimal rejected-attempt log if approved | Best-effort success audit; logging rejection in rolled-back transaction | Success fails closed; attempt retention and failure alerts need policy | YES for retention and rejection scope | Before financial writes |
| D07 Idempotency | Retry after timeout can duplicate effects | Unique actor/operation/key plus canonical payload hash and committed result | Reference uniqueness alone | Same key and payload returns prior result; conflicting payload rejected | NO | Before concurrent write acceptance |
| D08 Serialization | Concurrent payments or cancellation can race | Serialize invoice operations, recheck balance/status, bounded whole-transaction conflict retries | Unprotected read then write | SQLite and PostgreSQL need independent tests and provider-specific controls | NO | Before payment cutover |
| D09 Evidence | Current labels cannot prove original content | Field-specific evidence and source references; unavailable by default | Mark matching totals verified | Legacy rendering may lack lines; reconstruction must be labelled | YES for evidence acceptance | Before historical backfill |
| D10 Identity | Student and academic labels change | Snapshot minimal approved billing and academic fields at issue | Live identity everywhere; full profile copy | Requires privacy and retention review | YES | Before snapshot field selection |
| D11 Allocation | One receipt currently belongs to one invoice | Retain multiple receipts per invoice, each linked to one invoice | Split allocation ledger | No split payments, unallocated cash or refunds supported by proposal | YES for expanded workflows | Before any allocation redesign |
| D12 Lifecycle | Overdue dates and draft semantics are unapproved | Retain existing statuses and defer new policy | New draft or automatic overdue transitions | No invented institutional rules | YES for policy changes | Before lifecycle extensions |
| D13 Migration | Partial backfills and post-cutover writes complicate rollback | Expand, checkpoint, reconcile, dual-write and compare before cutover; retain legacy fields | Destructive conversion or old-backup restore | Recovery must preserve later transactions | YES for migration authorization | Before any schema work |

## Open technical validation

Prove SQLite trigger behavior and connection foreign-key settings, and PostgreSQL locking, triggers and isolation independently. Test numeric boundaries and serialization, concurrent writes, audit failure, replay after uncertain commits, partial backfill restart and rollback with subsequent transactions. No provider compatibility or migration execution is claimed.

## Owner approval scope

Confirm billing fields and retention, historical evidence criteria, ambiguous amount handling, rejection logging scope, overdue policy and continued no-reissue behavior. Future reissue, refunds and split allocations require separate decisions. A design approval alone does not authorize a migration.
