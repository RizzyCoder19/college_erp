# G.6.2 Core Workflow Acceptance Matrix

**PARTIALLY VERIFIED / BLOCKED.** Results below use the fresh synthetic fixture described in the [runtime report](G6_2_ISOLATED_RUNTIME_ACCEPTANCE_REPORT.md). PASS means the stated assertion only. Unless marked UI, evidence is authenticated Next server-action execution and/or persisted SQLite state, not a browser interaction. All writes targeted the temporary fixture. IDs refer to the retained JSON results in the temporary directory. NOT TESTED is distinct from a failed assertion.

## Workflow evidence

| ID / module | Preconditions and action | Expected | Actual | Status | Evidence / limitation |
|---|---|---|---|---|---|
| S1, S4 Students | Admin searches existing and newly registered names | One match each | One each | PASS | `workflow-results.json` |
| S2 Students | Admin requests `stu0` dossier for 2090-91 | Same student | `stu0` returned | PASS | `workflow-results.json`; UI ledger also inspected |
| S3 Students | Register synthetic student in p0/s0/div0/ay | Student and enrolment persisted | Both created, SQL confirms | PASS | `workflow-results.json`, `reconcile.py` output |
| S5 Students | Update `stu0` phone | New value persists | `0000000001` | PASS | `extended-results.json`, SQL |
| S6–7 Students | Repeat roll; then use another programme's semester | Reject both | `DUPLICATE_ROLL`; placement validation error | PASS | `extended-results.json` |
| S8 Students | Transfer `en0` to another same-semester division | New division persists | `div0b` | PASS | `supplement-results.json`, SQL |
| S9 Students | Progress BSCIT student to BSCDS-AI semester 2 without a published result | Reject incompatible progression | Accepted, old enrolment COMPLETED, new p0 enrolment ENROLLED | FAIL | `edge-results.json`; `studentRepository.ts:2381–2469`; single-student path differs from cohort policy checks |
| A1–4 Academics | Read programmes, p0 semesters, s0 subjects and divisions | 3 programmes, 1 each for selected scope | 3, 1, 1, 1 | PASS | `workflow-results.json`; subsequent fixture additions changed totals |
| T1–2 Timetable | Read ay/staff then submit overlapping slot | One assignment; conflict rejected | One entry; `FACULTY_SCHEDULE_CONFLICT` | PASS | `workflow-results.json` |
| AT1–3 Attendance | Read summary with draft, finalize synthetic session, reread | Draft excluded, finalized included | 0 then 1 record | PASS | `workflow-results.json`, SQL |
| AT4–5 Attendance | Record draft for enrolled student, amend with reason | Draft created, LATE persisted | Both succeeded; stored LATE | PASS | `attendance-results.json`; an earlier attempt had 409 harness routing and was rerun correctly |
| E1–5 Examinations | Add component, save faculty marks, submit, admin moderate and approve | Valid transition and version checks | Two components; DRAFT v3, SUBMITTED v4, MODERATED v5, APPROVED v6 | PASS | `exam-results.json`, `final-results.json`; SQL shows two entries and six lifecycle audits; initial stale version and incomplete roster were rejected |
| E6 Examinations | Compile/publish and amend published result | Policy-compliant outcomes | Not executed | NOT TESTED | No approved institutional policy was invented |
| F1–4 Finance | Read initial overview, student ledger, collection report, receipts | ₹100 demand, ₹40 paid, ₹60 balance | Matching values; one receipt | PASS | `workflow-results.json`; dossier ledger UI displayed same values |
| F5–8 Finance | Repeat transaction reference, exceed balance, use mismatched programme | Reject each without new payment | Duplicate, overpayment and structure mismatch rejected | PASS | `extended-results.json`, `exam-results.json` |
| F9–11 Finance | Issue invoice for new student, record ₹25 of ₹100, attempt cancellation | Issue and partial payment; reject paid cancellation | Success, success, `CANNOT_CANCEL_PAID_INVOICE` | PASS | `final-results.json`, SQL |
| F12 Finance | Issue with same programme/semester but structure from another academic year | Reject inconsistent year | Accepted, invoice `INV-2091-92-0001` linked to `en0` in 2090-91 | FAIL | `confirm.mjs`, SQL; `feeRepository.ts:889–895` checks programme and semester only |
| F13–16 Finance | Compare ledger and dossier by matching year scope; read collection report | Student all-year ledger ₹200/40/160; year 2090-91 report ₹200/65/135 | Matched when correctly scoped; dossier year view ₹100/40/60 | PASS | `supplement-results.json`, `edge-results.json`; initial F13/F15 assertions used wrong scope or field names and were corrected in the harness |
| F17 Finance | Student reads own receipt | Own receipt | `TEST-REC` returned | PASS | `more-results.json` |
| N1, N3–6 Notices | Admin drafts, publishes synthetic notice, student reads, admin revises | Published feed and revision chain | Draft created, v1 published, v2 published | PASS | `extended-results.json`, `supplement-results.json`; initial N2 used denied route and is not counted |
| N8–9 Notices | Student acknowledges latest revision twice | First acknowledgement then idempotent replay | Both expected results | PASS | `edge-results.json` |
| C2–5 Calendar | Admin creates draft; student reads date window; admin cancels with reason | Draft visible to admin, hidden from student, cancellation succeeds | Matched | PASS | `extended-results.json`, `supplement-results.json`, `edge-results.json` |
| P1, P8–15 Portals | Student reads own profile, curriculum, attendance, timetable, results, fees and documents; faculty reads profile and timetable | Linked records returned | Successful responses | PASS | `workflow-results.json`, `more-results.json`; several collections empty, not proof of full workflow or cross-identity denial |
| R1–4 Reports | Admin reads attendance, exam, defaulter and programme reports | Scoped responses | 1 attendance, 0 published exams, 2 defaulters, 3 programmes | PASS | `more-results.json`; exports and report UI not verified |
| Q1–3 Faculty / facilities / placements | Admin reads directory and overview endpoints | Successful responses | Success | PASS | `additional-results.json`; meaningful workload, booking, maintenance and placement workflows NOT TESTED |
| L1–2 Authentication | Log out student and revisit protected route | Redirect to login | 307 `/login` | PASS | `additional-results.json`; four test-role logins succeeded |
| D1 Permissions | HOD attempts deletion | Reject | `FORBIDDEN` | PASS | `supplement-results.json`; only this deletion path tested |
| H1–6 Permissions | HOD queries excluded BSC-HS programme and dossier | No access under provisional G.6.1 scope | One student and dossier returned | FAIL | `workflow-results.json`, `extended-results.json`, `supplement-results.json`; provisional scope is not approved policy |
| H7 Permissions | HOD edits excluded student's phone | Reject | Update persisted | FAIL | `edge-results.json`, SQL; same missing scope as H1–6 |
| Routes | Unauthenticated protected routes; cross-portal and unauthorized module routes; unknown slug | Login redirect or denied route | 307 `/login` unauthenticated, 404 denied/unknown | PASS | `acceptance.mjs`, `confirm.mjs` terminal output; no claim of 403 |
| UI | Admin register, dossier and Fees & Ledger via browser | Render synthetic data | Four students, then ₹100/40/60 for selected year | PASS | Authenticated accessibility inspection; screenshot blank, visual quality and mobile BLOCKED |

## Coverage gaps

| Area | Scenario | Status | Reason |
|---|---|---|---|
| Faculty | Workload changes and timetable propagation; faculty dossier UI | NOT TESTED | Directory, assignment and timetable reads only |
| Timetable | Slot changes and all filter combinations | NOT TESTED | Conflict and one staff/year query only |
| Attendance | Finalized amendment and full roster reconciliation | NOT TESTED | Draft amendment and finalization tested separately |
| Exams | Compilation, publication and published amendment history | NOT TESTED | No approved policy or publication fixture exercised |
| Finance | Unpaid cancellation, cancelled payment rejection, historical snapshot behavior | NOT TESTED | Paid cancellation rejected; no cancelled-payment scenario in this run |
| Notices / calendar | Full audience matrix, revision history and event registration | NOT TESTED | One campus-wide notice and event lifecycle only |
| Portals | Private records across two student or faculty identities; document workflows | NOT TESTED | Only one linked identity per portal role |
| Reports | CSV/print exports and full filter combinations | NOT TESTED | Report actions only |
| Facilities / placements | Booking decisions, maintenance lifecycle, eligibility and application lifecycle | NOT TESTED | Overview reads only |
| UX | Desktop and mobile visual inspection, forms, dialogs and failure injection | BLOCKED | Browser screenshot returned blank; accessibility inspection is partial |
| Dashboard | Inject policy query failure and observe rendered state | NOT TESTED | Source catch returns zero counts, but visible impact not established; see defect register |

## Cross-module reconciliation

The initial directory and dossier both resolved `stu0` in p0/s0/div0. After transfer, `en0` moved to `div0b` while the original timetable and attendance remained in `div0`. This is expected historical linkage to inspect when defining transfer policy; no automatic timetable rewrite was tested. The new student's enrolment and draft attendance were persisted. Final SQL integrity check returned `ok` and no foreign-key violations.

Final finance fixture contained three invoices of ₹100 each and two receipts of ₹40 and ₹25. All-year overview and report returned ₹300 demand, ₹65 paid, ₹235 outstanding. The 2090-91 report scopes by fee-structure year, giving ₹200/65/135. The 2091-92 invoice was incorrectly issued against a 2090-91 enrolment, so numerical reconciliation alone does not establish valid academic relationships. `stu0` all-year ledger was ₹200/40/160, while its year-filtered dossier showed ₹100/40/60. Amounts were compared in paise for reconciliation.

The exam submission reached APPROVED without published result summaries; the published-results report returned zero. Approval is not publication. No inference is made about full end-to-end result processing.
