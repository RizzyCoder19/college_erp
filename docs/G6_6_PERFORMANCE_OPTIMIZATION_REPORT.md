# G.6.6 — Product performance and experience stabilization

## Status

PARTIALLY VERIFIED. Read-only repository profiling, targeted batching and notice interaction tests completed. Authenticated browser rendering and production-mode performance remain unverified. No schema or database migration was applied.

## Baseline and method

Main at 52719a471e58fb7945824fbb3d9688e2d727708d. The working tree already contained 196 entries. The existing preview on 127.0.0.1:3037 uses the synthetic product-preview-b database. The profiler checks the explicit URL and Prisma database_list before querying. It records SQL event counts and durations without parameters. Each job has one first run and seven subsequent runs in the same process. These are repository timings, with warm p50 and nearest-rank p95. First-run measurements do not establish a cold OS cache. Runs were sequential on a busy development machine, so timing changes are not causal speedup guarantees. Raw samples are in .next/g66-before.json and .next/g66-after.json.

| Repository | Queries before / after | Warm p50 ms before / after | Warm p95 ms before / after |
| --- | ---: | ---: | ---: |
| Dashboard counts | 4 / 4 | 3.4 / 7.6 | 4.6 / 16.6 |
| Students 20 | 7 / 7 | 17 / 27.7 | 20.3 / 32.7 |
| Students 100 | 7 / 7 | 84.5 / 81.6 | 103.6 / 204.2 |
| Faculty | 7 / 7 | 47.4 / 21.9 | 149.4 / 31.3 |
| Academics | 3 / 3 | 18.6 / 6.6 | 52.6 / 10.1 |
| Attendance | 8 / 8 | 151.3 / 87.5 | 169.4 / 108 |
| Timetable | 7 / 7 | 71.5 / 50.2 | 117.8 / 55.5 |
| Examinations | 3 / 3 | 5.6 / 3 | 9.6 / 6.1 |
| Finance | 4 / 4 | 85.9 / 69 | 148.8 / 111.3 |
| Placements | 9 / 9 | 45.3 / 13.4 | 68.8 / 19.2 |
| Facilities | 8 / 8 | 14.4 / 19.8 | 54.7 / 32.5 |
| Notices | 7 / 7 | 41.1 / 33.4 | 74.8 / 83.9 |
| Faculty assessment cards | 17 / 12 | 47.1 / 44.9 | 438.7 / 153.3 |

Dashboard counts is a four-query aggregate sample, not the full dashboard. Query events include Prisma relation loading. Students 20 and 100 both used seven statements. The assessment-card loop previously issued three operations per card. The replacement batches submissions, enrolment counts and graded entries. It uses the same filters and preserves card ordering.

## HTTP checks

Unauthenticated requests only. Redirects prove route gating and response latency, not rendered module performance. Five samples per route, first followed by four warm samples. Warm p50 uses the lower median and p95 the maximum. Development compilation and browser execution are not isolated. No browser or desktop control was used.

| Route | Status | First ms | Warm p50 ms | Warm p95 ms |
| --- | ---: | ---: | ---: | ---: |
| /login | 200 | 507 | 184 | 241 |
| / | 307 | 172 | 10 | 17 |
| /modules/students | 307 | 18 | 10 | 26 |
| /modules/academics | 307 | 23 | 10 | 14 |
| /modules/attendance | 307 | 9 | 10 | 39 |
| /modules/timetable | 307 | 9 | 10 | 17 |
| /modules/examinations | 307 | 10 | 10 | 13 |
| /modules/finance | 307 | 15 | 11 | 14 |
| /modules/placements | 307 | 17 | 15 | 20 |
| /modules/facilities | 307 | 10 | 11 | 14 |
| /modules/notices | 307 | 10 | 10 | 15 |
| /modules/faculty | 307 | 11 | 9 | 14 |

## Changes and findings

- Faculty assessment cards batch related reads in assessmentDivisionRepository.ts. 106 cards across 27 staff were reconciled against the original per-card query definitions for counts, status, version and submitter.
- Attendance finalization now groups ledger reads by student and status. Student updates remain per row inside the existing transaction. The original inclusion rules are preserved. 100 rates were checked against individual reads with updates captured in memory. Write transaction integration was NOT TESTED.
- Notice metrics load on mount and after mutations, independently of list filters. Search is debounced 250 ms and obsolete list responses are ignored. Notice read receipts show a pending marker immediately, confirm on success and roll back with an error on failure. Duplicate in-flight requests are suppressed. Acknowledgement remains server-confirmed.
- React cache memoizes the official current-year lookup and department counts within a server render request. There is no cross-user persistent cache or cached financial/permission data. Request scope expires automatically. Dashboard year lookup no longer duplicates the default query.
- Student list and programme metadata initialization now run concurrently. The greeting remains prioritized and supplies responsive image sizes. Existing portrait components use lazy loading, async decoding, fixed dimensions and fallback initials. No image assets were replaced. Dashboard chart and visual layout remain unchanged.

## Index recommendations

Existing indexes cover enrolment divisionId and assessment componentId. SQLite EXPLAIN QUERY PLAN on the isolated preview used those indexes. A contains search on Student.fullName scanned the table; an ordinary B-tree does not generally accelerate a leading-wildcard search. Consider a separate full-text search design only if representative volumes justify its storage and write cost. No index migration is proposed without further measurements. Recheck the grouped enrolment query under larger datasets before considering a divisionId/semesterId/status composite index. Such an index adds write and storage overhead. A future isolated rehearsal should compare query plans and read/write timings before approval.

## Validation

- PASS: read-only Prisma profile for all listed repositories and final assessment/attendance reconciliation.
- PASS: three notice-read scenarios covering pending, success, rejection and thrown errors. Browser rendering and live rollback remain NOT TESTED.
- PASS: HTTP login and unauthenticated redirects. Authenticated page latency, client render profiling and bundle analysis remain NOT TESTED.
- SQLite integrity and protected hashes are recorded below. No test runner targeting isolated_test.db was run. No production build was run because it could overwrite the active preview output.
- PASS: TypeScript with `--noEmit --incremental false`. Focused ESLint returned zero errors and six warnings, including two ignored script paths and four existing StudentsView warnings. Repository-wide ESLint with `--quiet` returned zero errors.
- PASS: All five protected SHA-256 values matched their pre-test fingerprints. The preview database passed SQLite integrity and foreign-key checks. No protected database was opened for writing.

## Limitations

The profiler measures direct repository calls, which omit server actions, session resolution, client hydration and browser rendering. Repeated SQL text can represent legitimate distinct parameters. Batch reads still transfer matching assessment rows; very large datasets may benefit from grouped SQL after measurement. No database schema, environment files or dependencies were changed. No authenticated visual acceptance or full end-to-end claim is made.

## Protected database fingerprints

| File | SHA-256 |
| --- | --- |
| prisma/dev.db | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| prisma/isolated_dev.db | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| prisma/isolated_test.db | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| prisma/g4_1_academic_disposable.db | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| prisma/g4_8_integration_runtime.db | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

Preview integrity_check: ok. Foreign-key violations: 0.

## Reproduction

Build the standalone profile with the installed esbuild: `node -e "require('esbuild').buildSync({entryPoints:['scripts/g66_readonly_profile.ts'],outfile:'.next/g66-profile.cjs',bundle:true,platform:'node',format:'cjs',packages:'external',tsconfig:'tsconfig.json'})"`. Set APP_ENV=test and DATABASE_URL to the exact product-preview-b file URL for the process, then run `node .next/g66-profile.cjs` or append `--verify`. Do not use the default datasource. The script refuses other paths.
