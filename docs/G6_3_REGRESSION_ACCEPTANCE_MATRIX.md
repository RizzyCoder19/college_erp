# G.6.3 Regression acceptance matrix

Results refer to the fresh synthetic fixture described in the [corrections report](G6_3_CORE_INTEGRITY_CORRECTIONS_REPORT.md). They do not represent production or browser acceptance.

| ID | Role or scope | Scenario | Expected | Actual | Result | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| F01 | Administrator | Matching programme, semester and year | Issue invoice | Issued | PASS | `g6_3_core_integrity.test.ts` |
| F02 | Administrator | Wrong academic year | Reject without invoice | Rejected | PASS | Same test, mismatch loop |
| F03 | Administrator | Wrong programme or semester, missing enrolment or structure | Reject without invoice | Rejected | PASS | Same test, mismatch loop |
| F04 | Administrator | Duplicate issuance | Reject duplicate | Rejected | PASS | Same test |
| F05 | Administrator | Partial payment | Receipt and partially paid status | Both observed | PASS | Same test |
| P01 | Academic progression | Same programme, next semester, published pass | Complete source and create destination | Both observed | PASS | Same test |
| P02 | Academic progression | Cross-programme, wrong sequence or division | Reject | Rejected | PASS | Same test |
| P03 | Academic progression | Missing published result | Reject and preserve source | Rejected | PASS | Same test |
| A01 | HOD and administrator | Selected authenticated read and mutation scenarios | Scoped results and rejection where appropriate | 15 named cases passed | PASS, limited | `g6_3_authenticated_actions.mjs`, temporary JSON evidence |
| A02 | HOD | Complete acceptance across all backend paths | Full evidence | Not established | BLOCKED | Additional acceptance required |
| T01 | Static | TypeScript and focused ESLint | No errors | Both passed | PASS | Terminal validation |

## Resume verification

| ID | Scope | Scenario | Expected | Actual | Result | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| F01–F05 | Synthetic fixture | Invoice validation, issuance, duplicate prevention and partial payment | Valid operations succeed, mismatches reject | Passed in isolated financial test | PASS | Fresh temporary fixture `campusos-g63-8104526497ce4a41b571951cd7f3e211` |
| P01–P03 | Synthetic fixture | Valid and invalid progression | Only eligible progression succeeds | Passed in isolated academic test | PASS | Same test method |
| A01 | HOD and administrator | Previously tested authenticated cases | Historical evidence retained | 15 prior cases; not rerun | NOT TESTED | Earlier temporary JSON and `g6_3_authenticated_actions.mjs` |
| A02 | HOD and administrator | Remaining authorization acceptance | Complete evidence across relevant paths | Not established | BLOCKED | No new authorization testing |
| T02 | Static | TypeScript and focused ESLint | No errors | Both passed | PASS | TypeScript full no-emit; ESLint on financial and academic repositories and progression service |
