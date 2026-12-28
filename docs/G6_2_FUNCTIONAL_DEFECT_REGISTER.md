# G.6.2 Functional Defect Register

Findings are from the [isolated acceptance](G6_2_ISOLATED_RUNTIME_ACCEPTANCE_REPORT.md) and [workflow matrix](G6_2_CORE_WORKFLOW_ACCEPTANCE_MATRIX.md). Severity reflects impact if the provisional G.6.1 scope and workflow rules are adopted. No institutional policy approval is implied. No defects were fixed in this audit.

## G62-01 — HIGH — HOD student scope is not enforced

**Reproduce** with the isolated HOD account and an excluded BSC-HS student. Query the student list by that programme, open its dossier, then update the synthetic student's phone through the student action. **Expected** no excluded records or edits under the proposed scope. **Observed** one excluded student and dossier returned, and the phone update persisted. HOD deletion was rejected separately. Evidence H1–H7 and SQL in the matrix. `src/lib/actions/students.ts:24–75,133–219,229–238` grants academic administrators the unrestricted branch; the tested update action accepted the record. Route-level access alone does not enforce record scope.

**Correction** establish the authorized scope with the owner, then apply a shared scope check to reads and mutations, including identifier lookups and related exports. Verify allowed and excluded programme cases with two synthetic scopes and retain deletion restrictions. Dependency and priority P1, provisional scope approval and a regression fixture.

## G62-02 — HIGH — Invoice structure year can differ from enrolment year

**Reproduce** issue an invoice for `stu0`/`en0` using a structure for the same programme and semester in 2091-92 while enrolment is in 2090-91. **Expected** reject inconsistent year. **Observed** `INV-2091-92-0001` persisted against `en0`; a ₹25 payment was accepted on that invoice. The report then attributed it to the structure year. Evidence F12, F15 and SQL. `src/lib/dal/feeRepository.ts:857–895` validates student, programme and semester but does not compare academic years.

**Correction** validate the structure and enrolment year within issuance, and inspect existing mismatches read-only before any remediation. Test matching and mismatched years and confirm reporting scope. P1, financial workflow correction with no historical data rewrite.

## G62-03 — HIGH — Single-student progression accepts incompatible destination

**Reproduce** call single-student progression for a BSCIT student with a BSCDS-AI semester-two division, with no published result. **Expected** reject the incompatible programme and require the applicable progression gate. **Observed** the prior enrolment became COMPLETED and a new BSCDS-AI enrolment became ENROLLED. Evidence S9 and SQL. `src/lib/dal/studentRepository.ts:2381–2469` validates destination division/semester but does not check source programme or result. The separate cohort path checks sequence and published results in `src/lib/services/academicProgressionService.ts`.

**Correction** align the single-student path with the approved progression rules and explicit exception authority; reject invalid destinations before changing enrolments. Test same-programme success, cross-programme rejection and missing results. P1, requires clarification of any authorized exception policy.

## G62-04 — MEDIUM — Dashboard policy query failure becomes zero

`src/app/page.tsx:177–189` catches policy count failures and returns three zero values. **Expected** distinguish unavailable data from a successful zero count. **Observed** static source finding only. A query failure was not induced and the current visible use of the values was not established. This is a latent accuracy risk, not a verified rendered defect.

**Correction** carry an unavailable state through the consumer and display it only where counts are presented. Verify with a controlled failed query in an isolated fixture. P2, confirm actual presentation first.

## G62-05 — MEDIUM — Visual acceptance evidence incomplete

The isolated browser exposed the student register and dossier ledger through its accessibility view. Screenshot capture returned a blank frame. Console warnings reported incorrect image positioning and aspect-ratio sizing for the sign and logo. No broad visual or mobile pass is established. Evidence in the runtime report.

**Correction** obtain a working authenticated visual capture at desktop and mobile sizes and inspect the affected images before treating them as visual defects. P2, browser capture availability.

## Deferred verification

The matrix lists untested publication, role isolation, reports/export, facilities/placements, and workflow details. These are coverage gaps, not confirmed defects. Complete them with independent synthetic identities and records after the P1 corrections. Keep G.5.4.3 OPEN / PARTIALLY VERIFIED and do not authorize production financial use.
