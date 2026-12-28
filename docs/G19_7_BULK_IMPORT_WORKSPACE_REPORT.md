# G.19.7 — Bulk Import Workspace UI and End-to-End Integration

**Status: PARTIALLY VERIFIED**

**Access correction:** A follow-up check found that the workspace page and sidebar allowed SYSTEM_ADMIN and HOD, but the shared module middleware did not recognize the new `imports` slug. Direct navigation was therefore denied before the page-level checks ran. The shared module registry now recognizes `imports` and requires `MANAGE_ACADEMICS` for non-admin access; SYSTEM_ADMIN retains its existing full-module bypass. Targeted regression assertions cover SYSTEM_ADMIN and HOD access and deny Faculty and Student roles. Manual browser acceptance remains pending.

Follow-up validation: the disposable G.19.7 route runner passed with the new four-role module-access assertions, and focused ESLint passed for the changed authorization and test files. A fresh full TypeScript check is currently **FAIL** on the unrelated existing `scripts/test_targeted_correction_pass.ts:53` literal comparison (`14` vs `13`); it reported no error in the files changed for this access correction.

**Validation-rendering correction:** The POST validation response previously omitted the CSV headers and sample rows that the workspace renders after validation, while the component assumed those fields existed. The service now returns the same preview display fields as the GET preview contract, and the component guards the optional header list. Regression assertions verify the validation response includes headers and the bounded sample rows.

The authenticated workspace and API integration are implemented and passed targeted disposable SQLite route tests. Manual Brave acceptance was not performed, and no isolated application preview was started. Queueing does not start processing: there is still no managed worker service.

## Implementation

The workspace is available at `/modules/imports`, linked from the administrative sidebar. It offers Student and Faculty categories under the existing authorization policy, a CSV template, real upload progress, detected headers, editable field mapping, sample rows, persisted validation counts, a bounded 100-issue page with navigation and CSV export, approval/request-approval, queue, cancellation and authorized history. It displays server-returned job state. The UI labels `QUEUED` as waiting for a worker and does not invoke the one-shot processor.

New authenticated APIs create/list jobs and expose a safe job status/actions contract. History is scoped to the caller except that SYSTEM_ADMIN can view jobs permitted by the existing authorization service. Each listed or opened job is re-authorized. Request data cannot set role, owner, scope, processing state or worker identity. DTOs omit storage keys, checksum, scope snapshot, mapping JSON, lease owner and raw account IDs. Upload responses omit the checksum. JSON request bodies are size bounded. Read-only preview access was extended to `AWAITING_APPROVAL` and `APPROVED`, allowing an authorized approver to inspect the staged file; processing lifecycle states remain unavailable through that user preview reader.

Approval is tied to the persisted preview fingerprint. Explicit approval and queue actions require confirmation. A changed mapping requires fresh server validation; the lifecycle clears or rejects stale approval. Error export is limited to the currently loaded 100-issue page, not the whole file.

## Files

New:

- `src/app/api/imports/route.ts` — authenticated job creation and history.
- `src/app/api/imports/[jobId]/route.ts` — authorized status, approval, queue and cancellation actions; no processing action.
- `src/app/modules/imports/page.tsx` — authenticated module page.
- `src/components/modules/imports/ImportWorkspace.tsx` — responsive, accessible workflow UI.
- `src/lib/services/importWorkspaceService.ts` — authorization and client-safe job projection.
- `src/lib/services/boundedJsonBody.ts` — bounded JSON request reader.
- `tests/g19_7_import_workspace.test.ts` — authenticated route integration checks.
- `scripts/run_g197_disposable_tests.mjs` — fresh temporary SQLite migration/test runner.
- `docs/G19_7_BULK_IMPORT_WORKSPACE_REPORT.md` — this report.

Modified:

- `src/app/api/imports/[jobId]/file/route.ts` — omits checksum/storage metadata from upload response and removes incompatible segment config.
- `src/lib/services/privateImportFileStaging.ts` — allows authorized preview reads during independent approval and approved states, without allowing upload replacement.
- `src/lib/services/importPreviewService.ts` — returns persisted row outcomes/counts to authorized approvers when the job is waiting for approval or approved.
- `src/app/api/imports/[jobId]/preview/route.ts` — removes Next.js segment config rejected by the repository's Cache Components configuration.
- `src/components/layout/Sidebar.tsx` — adds the protected Bulk Imports navigation link.
- `docs/G19_2_BULK_IMPORT_ARCHITECTURE_DESIGN.md` — G.19.7 addendum.
- `docs/campusos_real_erp_blueprint_and_roadmap.md` — current import-workspace status addendum.

No schema, migration, dependency, `.env`, application database configuration or PostgreSQL changes were made.

## Verification

The final G.19.7 test runner created its fresh database and private file root under:

`C:\Users\ADMIN\AppData\Local\Temp\campusos-g197-2c6037e3a83873b5762f88e2c3d58d1f`

It checked `PRAGMA database_list` and foreign keys before applying the existing SQLite migration chain. Only `g197_fixture.db` in that new directory was migrated.

- `node scripts/run_g197_disposable_tests.mjs` — **PASS**. Student upload, mapping/validation, independent approval request by HOD, administrator approval using the reopened persisted preview, queue-only behavior, cancellation, administrator Faculty upload/preview/approval/queue, faculty non-admin denial, cross-user status/history denial, forged ownership/scope ignored, sensitive DTO fields omitted, malformed request rejected and denied creation left the job count unchanged. The runner logs the workflow acceptance result.
- Isolated preview smoke check — **PASS** at `http://127.0.0.1:3000`: login page 200; unauthenticated import history 401; an authenticated, one-use synthetic administrator session returned two authorized fixture jobs (session then deleted). The Next.js dev server runs as PID 6528 and listens on `127.0.0.1:3000`; process-level `DATABASE_URL` points to `C:\Users\ADMIN\AppData\Local\Temp\campusos-g197-0573ef42624618f0b247ab639a60bf74\g197_fixture.db` and `APP_ENV=test`. No browser automation or visual acceptance was performed.
- `node scripts/run_g194_disposable_tests.mjs` — **PASS**, 15/15 checks, including staged-file privacy, integrity and approved-file replacement protection.
- `node scripts/run_g195_disposable_tests.mjs` — **PASS**, 7/7 checks, including scope, duplicate classification, mapping fingerprint invalidation and response boundaries. Local 1k/10k/25k preview measurements are not production claims.
- `node scripts/run_g196_disposable_tests.mjs` — **PASS** for the existing Student/Faculty processor suite and its disposable fixture; workloads, failure/retry, SQLite integrity and foreign-key checks completed. Its 25k run reported about 79.7 seconds and sampled process RSS near 325 MB, not constant-memory evidence.
- `npx tsc --noEmit --incremental false` — **PASS** after final type corrections.
- Focused ESLint over import routes, workspace/page, service helpers, Sidebar, staging service and G.19.7 test — **PASS**, no findings.

The first live Next.js compile rejected route-level `runtime`/`dynamic` exports because this repository enables Cache Components. Those exports were removed from the import handlers, after which the route smoke checks succeeded. The preview reported server readiness in 3.4 seconds and a cold `/login` compile/response in 21.9 seconds. The overall milestone wall-clock duration was not instrumented, so no combined elapsed-time claim is made.

Manual Brave acceptance is still **NOT TESTED**. The isolated preview is ready at `http://127.0.0.1:3000/login`; at startup, port 3000 had no listener, so the main ERP process was not displaced. The only database configured for this process is the temporary fixture above. Synthetic account emails are `g197-admin@campusos.test` (SYSTEM_ADMIN) and `g197-hod@campusos.test` (ACADEMIC_ADMIN); their generated passwords are provided in the handoff, not stored in this report or repository. The temporary server must be stopped before treating port 3000 as available for any other application.

### Manual Brave checklist

1. Sign in with the synthetic ACADEMIC_ADMIN account. Confirm the Bulk Imports link appears.
2. Select Students, download the template, and upload one synthetic row using the fixture relationships `BSCIT`, `G197-AY`, semester `1`, division `A`. Map columns, validate and check the persisted row counts.
3. Request independent approval. Sign in as the synthetic SYSTEM_ADMIN, open the pending job from history, inspect the row details and counts, then approve the exact preview and queue it.
4. Verify the status says **Queued · waiting for worker** and that no Student record was inserted by queueing.
5. As SYSTEM_ADMIN, inspect Faculty & Staff import using department code `G197IT`; a FACULTY_MEMBER account must not see the category or create a job.
6. Create a separate synthetic job and exercise cancellation. Resize to a phone-width viewport and inspect the tables, mapping controls and status panel.

To stop the isolated preview process tree after inspection: `taskkill /PID 6528 /T /F`. Confirm port 3000 has no listener afterward. This does not stop any other server.

## Preservation and limitations

Initial baseline: branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`, 379 full-status paths, and canonical `prisma/dev.db` SHA-256 `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`. Final verification remained on the same branch and HEAD, with 388 full-status paths: exactly nine additions relative to the saved baseline manifest and no removed baseline entries. Final canonical SHA-256 is the same exact value.

Every G.19.7 test used an OS temporary SQLite database and temporary private file directory. The final hash and full status reconciliation are recorded in the delivery summary. No Git history change, deployment, PostgreSQL use, process stop or package installation occurred.

- **Manual browser acceptance: NOT TESTED.** Next step is visual Brave walkthrough of the ready isolated preview with the synthetic SYSTEM_ADMIN and ACADEMIC_ADMIN accounts.
- **Managed worker: NOT IMPLEMENTED.** Queued jobs wait for a separately managed worker to invoke the existing one-shot processor.
- **Student import:** current MANAGE_ACADEMICS and server-derived programme scope remain in force; no programme allowlist was added.
- **Faculty import:** remains SYSTEM_ADMIN-only.
- **Large preview/error pages:** one bounded page of 100 issues is rendered/exported at once. G.19.5 validator memory growth remains a backend limitation.
- **Completion/failure UI states:** rendered from persisted state, but this milestone did not deploy a worker to produce them.

Recommended next step: establish a safe isolated manual preview and complete Brave acceptance of upload, preview, independent approval, queue/waiting state and cancellation. Do not begin G.19.8 until review.

### Subsequent G.19.8 addendum — 28 December 2026

The previously documented “Managed worker: NOT IMPLEMENTED” describes the G.19.7 checkpoint. G.19.8 added the separately launched Node worker, durable retry/lease discovery, preserved validation counts, and a complete bounded error export. The new worker is not installed or supervised as an operating-system service, and no browser acceptance was performed. See the [G.19.8 report](G19_8_MANAGED_IMPORT_WORKER_REPORT.md) for current evidence and limits.
