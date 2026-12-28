# G.18.0-R1 — Baseline and authorization scope reconciliation

## Outcome

**Reconciled. G.18.1 implementation awaits explicit approval.** The approved programme ceiling is `BSCIT`, `BSCDS-AI`, `BSCCS`. The ceiling is not an individual HOD entitlement. No account-specific grants are inferred in this review.

## Repository count

| Observation | Branch / HEAD | Tracked | Untracked | Total |
| --- | --- | ---: | ---: | ---: |
| G.18.0 initial and final command output | `main` / `52719a471e58fb7945824fbb3d9688e2d727708d` | 89 | 240 | 329 |
| G.18.0 final check after adding its report | same | 89 | 241 | 330 |
| R1 initial check | same | 89 | 241 | 330 |

Counts use `git status --porcelain=v1 --untracked-files=all`. The G.18.0 report was added after its 329-entry baseline and appeared as `??` in the final command output. Its narrative incorrectly says the final count was 329. The extra entry is the report itself, which was absent from the initial full status listing and is not tracked by Git. The earlier final response also omitted the count correction. No change to the prior report is needed for this reconciliation. Counts alone do not establish identical file contents.

## Current scope derivation

- `src/lib/auth/programmeScope.ts:7,19–39` uses a constant list of `ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS` for every `ACADEMIC_ADMIN`. It resolves one active current academic year, fetches matching programme IDs, and derives student IDs from unambiguous enrolled placements. It receives the role alone and never checks the account or its staff assignment. Non-HOD callers receive a null scope and must enforce their own role and ownership checks.
- `prisma/schema.prisma:64,83,211,298` provides `Department.hodStaffId`, programme and staff department links, and a unique optional `UserAccount.staffId`. `hodStaffId` is a nullable unique scalar with no declared staff relation or foreign key. `src/lib/dal/academicRepository.ts:877,920` checks staff existence when setting it. The schema cannot establish an approved multi-programme entitlement, delegation, effective dates or cross-department authority. Staff membership and a role label alone do not establish HOD authority.
- `src/lib/services/noticesService.ts:933–1045` has a separate reporting-scope heuristic involving staff department, administrative/technology department lookup and name/employee identifiers. It is not a reliable authorization grant source. Publication at `:440` checks role and audience shape. Do not reuse the heuristic or interpret it as institutional approval.
- Admissions already limits intake to the three codes in `src/lib/utils/admissionsFunnel.ts:16` and `src/lib/dal/admissionsRepository.ts:23–49`. Existing historical records may remain outside the approved scope.

## Safe technical boundary

1. Use the three approved codes as a hard maximum for HOD programme access. Exclude `ADM`, `TC` and every other code, including in indirect reads and mutations. Do not delete, migrate or reclassify historical records.
2. Intersect that maximum with an explicitly approved, trusted per-account assignment source. No authoritative assignment source is established by the current implementation. Do not automatically grant all three programmes to each HOD. A verified `UserAccount.staffId` and `Department.hodStaffId` match could be a future input only after the institution confirms its meaning and the source is integrity-checked. No new schema is authorized here.
3. Until a reliable mapping and authority are approved, fail closed for HOD programme-scoped operations when the account is unlinked, the mapping is missing/ambiguous/inactive, the programme lies outside the ceiling, or the required current placement is ambiguous. Return a clear forbidden/unavailable-scope outcome. Do not fall back to global access. Preserve authorized system-admin operations and session-bound self-service. Global administration, historical access and exceptional delegation require explicit policy.
4. Derive target scope on the server from the authenticated identity and persisted relationships. Intersect client filters with that scope. Check the actual target and any destination/related records for mutations, exports and downloads. No database writes for denied operations.

## Institutional decisions

| Decision | Required clarification | Safe interim posture |
| --- | --- | --- |
| Individual HOD authority | Which account may oversee which programmes/departments, effective dates, delegation and historical access? Who maintains and approves the mapping? | Deny scoped HOD access without confirmed mapping. Do not infer it from names, titles or department membership. |
| Staff management | May HODs view, edit or assign staff across departments, and who may create or delete staff? | Retain explicit admin control. Block unconfirmed HOD staff mutations and restrict reads to approved scope. |
| Notices | Who can publish campus-wide, department-wide or cross-programme notices and view acknowledgements? | Treat global publication and cross-scope reporting as unapproved for HODs. Preserve recipient self-service. |
| Leave | Who may review student/faculty leave, especially for missing programme/staff links or shared teaching? | Deny review without verified authority and scope. Keep requester self-cancellation distinct from approval. |

## Proposed G.18.1 batches

### 1. Scope resolver and action boundaries

| Files / actions | Proposed change and expected behaviour |
| --- | --- |
| `src/lib/auth/programmeScope.ts`, `roles.ts`, `session.ts` | Cap programme codes, resolve authenticated account identity against the approved assignment source once available, distinguish unrestricted admin from denied/unresolved scope. Require active unambiguous mapping. Do not expand role permissions. Any new assignment persistence requires separate schema approval. |
| `src/lib/actions/students.ts` directory, ID/dossier, create/update, placement, progression, transfer; `src/lib/actions/admissions.ts`; `src/lib/dal/studentRepository.ts`, `admissionsRepository.ts` | Apply source and destination checks, including cohort members, programme/year/semester/division consistency and search filters. Keep existing eligibility checks and historical data. |
| `src/lib/actions/academics.ts`, `timetable.ts`, `attendance.ts`, `examinations.ts` | Apply approved scope to academic entity reads and changes, timetable and attendance sessions, exam components, rosters, marks and publication. Review global master-data actions separately for admin-only authority. Preserve faculty assignment checks by year and division. |
| `src/lib/actions/fees.ts`, `reports.ts`, `search.ts`, `workloadActions.ts` | Scope invoice/receipt reads, payment and cancellation, report filters and export data, search results and workload. Validate related IDs on the server; no client-supplied scope override. Financial policy and snapshot changes remain out of scope. |
| `src/lib/actions/studentDocuments.ts`, `profilePhotos.ts`; `src/app/api/students/[id]/photo/route.ts`, `src/app/api/students/[id]/documents/[docId]/download/route.ts` | Enforce student ownership or approved staff scope on each direct file request. Verify document-to-student linkage and deny unlinked sessions. Preserve authorization on storage access. |
| `src/lib/actions/faculty.ts`, `src/lib/dal/facultyRepository.ts` | Pending staff authority, constrain list/ID/dossier and update/assignment/removal actions to approved departments and target subjects. Check both old and proposed department/assignment. HOD deletion remains denied. |
| `src/lib/actions/notices.ts`, `src/lib/services/noticesService.ts` | Pending publishing policy, check actor scope on draft creation/update, publish, revision, archive, admin lookup and acknowledgement reports. Check existing and new audiences. Keep recipient eligibility separate. Remove reliance on name-based authority heuristics when approved mapping is available. |
| `src/lib/actions/leave.ts`, `src/lib/dal/leaveRepository.ts`, `src/lib/utils/leaveManagement.ts` | Bind self-submissions to session identity, verify programme against persisted enrolment, and require approved reviewer authority for review. Deny missing or contradictory links. Distinguish cancellation from approval. |
| `src/lib/actions/portalStudent.ts`, `portalFaculty.ts`, `src/lib/dal/reportsRepository.ts`, `src/lib/dal/supportTicketRepository.ts` | Retain self/assigned identity binding; check indirect relationships, exports and ticket access for consistent scope. Include these surfaces in regression coverage even where no change is needed. |

### 2. Acceptance matrix

- Use synthetic accounts and records in a fresh guarded disposable database. Include each approved code, `ADM`, `TC`, another excluded programme, two departments, historical placements and ambiguous/missing links. Assign test scopes explicitly in fixtures only after the authority model is approved.
- SYSTEM_ADMIN — valid administrative operations succeed, invalid relationships reject, historical read access follows approved policy. HOD — assigned approved programme succeeds, unassigned approved programme and all outside-ceiling programmes deny, missing mapping denies, deletion denies.
- FACULTY_MEMBER — own profile and assigned year/division attendance and marks succeed, unassigned and financial administration deny. STUDENT_VIEWER — own published records and permitted document operations succeed, peer records, draft results and administrative writes deny. Unlinked identities deny.
- Exercise server actions directly with session identities, list/search and ID lookups, related records, report exports, receipt and document downloads, photos and mixed-scope exam sessions. Check both allowed controls and excluded IDs. Assert row counts, statuses, audit and related records are unchanged after each rejected mutation. Verify allowed writes and their audit records.
- Test notice audience changes and cross-programme publishing, staff transfer and leave approval with missing links. Exercise concurrent status changes where relevant. Record each path as PASS, FAIL or NOT TESTED with persisted-state evidence. Run focused existing regressions, TypeScript and lint only after validating their database targets.
- First implement the ceiling and fail-closed resolver within approved scope. Hold policy-dependent grants and workflow expansion until the owner confirms the authority source. No production authorization or migration is implied.

## Safety and stop point

This reconciliation inspected source and Git status only. It did not run database tests, change database files, schemas, migrations, environment, PostgreSQL or application code. Only this report is created. No Git history operations, deployment or upgrade-worktree access occurred. G.18.1 awaits explicit implementation approval.
