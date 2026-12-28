# G.6.4 Examination acceptance matrix

| Scenario | Result | Evidence |
| --- | --- | --- |
| Valid session, invalid dates, duplicate code | PASS | `tests/g6_4_examination_lifecycle.test.ts` |
| Valid component, invalid marks limits and duplicate | PASS | Same test |
| Valid marks, negative, excessive and mismatched enrolment | PASS | Same test |
| Unapproved division batch blocks compilation | PASS | Same test |
| Incomplete result blocks approval | PASS | Same test |
| Complete compilation and separate approval | PASS | Same test, synthetic approved batch |
| Draft publication rejected; approved publication and duplicate rejection | PASS | Same test |
| Recompile approved result | PASS | Same test, expected rejection |
| Authenticated faculty submission and moderation | NOT TESTED | Existing workflows reused |
| Student published result in browser | NOT TESTED | Browser acceptance not run |
| Reports and progression from newly published results | NOT TESTED | Further integration evidence required |
| Official institutional policy | BLOCKED | No approval assumed |
