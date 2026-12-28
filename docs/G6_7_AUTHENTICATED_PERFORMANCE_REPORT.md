# G.6.7 — Performance regression investigation and backend stabilization

## Status

**PARTIALLY VERIFIED.** The sanitized preview and its SQLite source were independently checked. Repository-level measurements and read-only reconciliations completed. No backend change met the evidence threshold for a safe correction in this pass. Authenticated browser timings, API timings, hydration, main-thread work, image transfer sizes and visual acceptance remain **NOT TESTED**. The UI restoration findings are in [the Antigravity handoff](G6_7_UI_RESTORATION_HANDOFF.md).

## Scope and preserved state

- Repository `G:\rpihm-campusos`, branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`.
- Initial working tree contained 202 modified or untracked entries. Existing entries were preserved. No application source, schema, migration, dependency or environment files were changed for G.6.7.
- Port 3037 still had a listener (PID 6704). It was left running. The preview database was `G:\rpihm-campusos\.next\campusos-product-preview-20261224-b\campusos_preview.db`.
- The read-only profiler checked `APP_ENV=test`, the explicit database URL and SQLite `PRAGMA database_list`. A relative URL trial failed before opening the database. Retrying with the absolute isolated path succeeded.

## Runtime and dataset evidence

SQLite runtime 3.49.1 reported `integrity_check = ok` and zero foreign-key violations. The preview file is 3,973,120 bytes and has 58 application tables. Largest tables were AttendanceRecord 1,324, StudentAssessmentEntry 1,180, FinanceAuditLog 595, Enrolment 531, Student 389, StudentFeeInvoice 357, FeeReceipt 243, TeachingAssignment 94, TimetableEntry 90 and AttendanceSession 81. These are synthetic sanitized preview records as described in the product baseline report.

This database is small. It contains enough data to reveal sequential paging and unnecessary client-side rendering, but it does not establish performance at larger institutional scale.

## Measurement method and results

The installed standalone G.6.6 profiler ran against the explicit preview. It calls repositories directly, outside an authenticated HTTP request. It records Prisma query event counts and durations without parameters. Each operation has one first sample and seven warm samples. Warm p50 is the middle sample and p95 is the highest of seven samples. These are noisy local development-host measurements, not API or browser timings. The full raw run is retained in ignored `.next/g67-repository-profile.json`.

| Repository operation | SQL events | Warm p50 | Warm p95 | Interpretation |
| --- | ---: | ---: | ---: | --- |
| Dashboard count sample | 4 | 12.5 ms | 29.7 ms | Four aggregate reads, not full dashboard render |
| Students, page size 20 | 7 | 13.1 ms | 21.9 ms | Direct repository call |
| Students, page size 100 | 7 | 61.3 ms | 86.6 ms | Larger mapped result |
| Faculty, page size 20 | 7 | 29.3 ms | 46.5 ms | Direct repository call |
| Academics programmes | 3 | 8.3 ms | 25.7 ms | Direct repository call |
| Attendance sessions | 8 | 98.6 ms | 108.2 ms | 81 sessions, summarized from attendance children |
| Timetable | 7 | 31.6 ms | 60.1 ms | Direct repository call |
| Examinations | 3 | 36.2 ms | 73.2 ms | Direct repository call |
| Finance overview | 4 | 125.7 ms | 995.5 ms | Large tail; maximum warm Prisma query event was 3 ms |
| Placements overview | 11 | 3.1 ms | 10.2 ms | Direct repository call |
| Facilities overview | 8 | 4.4 ms | 28.2 ms | Direct repository call |
| Notices overview and list | 7 | 6.5 ms | 31.0 ms | Direct repository calls |
| Faculty assessment cards | 12 | 15.6 ms | 27.3 ms | 106 cards across 27 staff reconciled |

The first Finance call recorded 14,027,606 ms while its largest query event reported 14,024,538 ms. The host clock advanced by approximately four hours during that run. An immediate repeat of the same read-only method completed in 72.1 ms across four SQL events, with a maximum database event of 3 ms. This long first sample was not reproduced and no SQLite error was observed. It is retained as an unexplained interruption or host scheduling event, not attributed to the database. The seven warm calls ranged from 21.6 to 995.5 ms. Their largest database event was 3 ms, so the wall-time tail still does not establish a slow SQLite statement. A stable Finance or host-latency cause remains unverified.

G.6.6's earlier before/after sample reported fewer assessment-card queries (17 to 12) and lower warm p50 for that operation (47.1 to 44.9 ms; p95 438.7 to 153.3 ms). This G.6.7 run confirms the new query shape and reconciles 106 cards. A later sample's 15.6 ms p50 is directionally consistent, but the runs were not controlled, so no causal speedup is claimed. G.6.6's other before/after timings were mixed. The fresh G.6.7 values also vary, which reinforces that repeated repository samples cannot explain the browser complaint by themselves.

## Demonstrated workload and likely pressure points

### Client fetch and rendering work

`StudentsView` calls `fetchAllAuthoritativePages` at page size 100. The helper obtains later pages sequentially and does not clear the loading state until all pages and programme metadata finish. With 389 preview students, this means four page requests. The repository profile measured seven SQL events for one 100-record page. Actual action calls also perform their authorization check, which the repository profiler excludes. Search and filters run against the fully loaded array. The view maps each filtered student array once for desktop rows and again for mobile cards. At the current dataset size, both responsive representations are mounted in the component tree and CSS hides one. This is a clear source of avoidable client work, though browser render cost was not measured.

`FacultyView` uses the same all-pages helper. The 36-record preview fits one 100-record page. Its initial loader then fetches department metadata in sequence. It also separately asks for the current user after the workspace identity provider has already requested the session identity. This repeats a small authenticated lookup. The same separate role lookup exists in `StudentsView`. These are client loading refinements for the next visual restoration pass.

The module shell uses `next/dynamic` with server rendering enabled and a loading state. This keeps unselected module code out of the initial client bundle. The tradeoff is a first-use chunk and data wait on each module. Preserve code splitting while improving visible loading progress and considering route prefetch only after authenticated measurement.

### Database and mapping work

The attendance session listing reads 81 sessions and their 1,324 child attendance status rows, then calculates per-session counts in the repository. It measures around 99 ms p50 in this run, but the slowest database event was 4 ms. This indicates that database engine execution alone does not account for the measured repository wall time. No grouped rewrite is justified until authenticated action/API timings confirm it is a user-visible bottleneck and the result is reconciled.

Finance reads invoice records with receipts and totals payment amounts in JavaScript, then obtains structure and receipt counts. This preserves current business semantics. The uneven wall samples and short query events do not establish a stable database bottleneck. Do not replace this calculation with a new aggregate query without a separately reconciled performance and financial correctness test.

G.6.6's SQLite query-plan inspection found an index used for division enrolment filtering. Student `contains` search scanned the table, as expected for leading-wildcard matching. A full-text search or index migration is not justified by this small dataset and is outside this pass.

### Development startup and images

The port 3037 preview is a Next.js development server. Its retained log reports route compile durations including 35.4, 20.8, 15.3, 18.4, 19.5 and 11.1 seconds. These delays apply to development compilation, particularly the dynamic module route, and should not be presented as production runtime latency. The log also reports that the above-the-fold campus greeting image was detected as LCP without eager loading, and that the logo image using `fill` lacks `sizes`. Both are actionable Next Image warnings. The greeting's preload/eager decision should be checked with a real browser trace. The logo sizes hint is a safe follow-up after layout confirmation. No image changes were made during this UI-freeze pass.

## Caching and consistency review

- G.6.6 wraps the official current academic year and department lookup with React `cache`. This is render-request scoped, not a durable cross-user cache. It must not be described as caching across separate server actions or requests.
- Notice metrics are separate from filtered list state. Search is debounced and stale list responses are ignored. The read marker rolls back if its server action rejects or throws. Three pure interaction scenarios passed in G.6.6.
- The pending-read map in `TimetableView` deduplicates only concurrent identical reads and removes entries after settlement. It does not retain stale results after the request completes.
- No shared cache of financial, attendance, examination, identity or role data was introduced.

## Historical regression map

The available Git history ends at checkpoint `52719a4` for this working-tree state. The G.3.5–G.6 implementation is primarily represented by working-tree source and milestone reports rather than a committed sequence suitable for a clean file-by-file bisect. G.3.5.7 and G.3.5.8, G.3.6 module reports and G.3.7.10–G.3.7.11 reports establish intended features and styles. They do not establish which later edit caused the user's reported button, drawer or layout regressions. The current screenshot supplied in this G.6.7 task is not present in the workspace, so no unobserved visual change is attributed to a source line.

Verified preservation points include the light Liquid Glass institutional command centre and Treasury precision chart documented in G.3.7.10–G.3.7.11, module-specific G.3.6 designs, the G.6.6 dashboard adjustments, server-side authorization, repository contracts and module loading. The full issue-by-issue handoff records evidence and uncertainty.

## Validation

| Check | Result | Evidence |
| --- | --- | --- |
| `tsc --noEmit --incremental false` | PASS | Re-run in G.6.7; exit 0 |
| ESLint | PARTIALLY VERIFIED | G.6.6's `eslint src --quiet` completed with exit 0. Two G.6.7 reruns, repository-wide and focused, produced no output for over a minute and were interrupted. No application source changed in G.6.7. |
| Reconciliation regression tests | PASS | `scripts/test_reconciliation_engine.js`: 30/30 assertions |
| Notice read interaction | PASS | Existing compiled G.6.6 test: 3/3 scenarios |
| Read-only G.6.6 repository reconciliation | PASS | 100 attendance-rate values captured in memory and checked; 106 assessment cards across 27 staff checked |
| Preview SQLite integrity | PASS | `integrity_check = ok`; zero foreign-key violations |
| Authenticated navigation / browser timings | NOT TESTED | No browser takeover or synthetic login was performed |
| API latency, hydration, main-thread tasks, image bytes | NOT TESTED | No authenticated browser trace was available |
| Existing database-writing suites | NOT RUN | The suite wrapper hard-codes protected `prisma/isolated_test.db`; it was not executed |

All five protected database hashes matched the recorded G.6.6 values after read-only profiling and tests. No protected database was opened for writing.

| Protected database | SHA-256 |
| --- | --- |
| `prisma/dev.db` | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

## Decisions and next work

No backend optimization was applied because the measured database events did not establish a stable backend bottleneck. The next restoration session should first capture authenticated cold and warm navigation timing, network request counts and console errors with the user's approved test session. In Antigravity, prioritize progressive/page-bounded student loading, avoiding duplicate responsive list trees, sharing workspace identity for module-level display permissions, and preserving actual existing module workflows. Profile the Finance tail and attendance summary in a controlled environment before changing their query shapes. Confirm the image warnings with a browser LCP trace. Any schema index recommendation requires a separate query-plan and write-cost comparison.

The preview remains at [http://127.0.0.1:3037/login](http://127.0.0.1:3037/login). Its authenticated UX and current visual state remain for user inspection.
