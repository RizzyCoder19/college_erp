# G.7.1 — Safe Test Infrastructure, Dashboard Data Integrity & HOD Programme-Scope Acceptance

**Date:** 2026-12-25  
**Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `52719a471e58fb7945824fbb3d9688e2d727708d`  

---

## Executive Status

**PARTIALLY VERIFIED**

- **Workstream A (Safe Disposable Test Infrastructure):** **PASS** — `scripts/run_g7_disposable_tests.mjs` built and self-tested (**11/11** guard assertions passed).
- **Workstream B (Dashboard Policy Error Handling — `G62-04`):** **PASS** — Extracted `loadPolicySummary` (`Promise.allSettled`), wired into `src/app/page.tsx`, verified **4/4** unit tests.
- **Workstream C (HOD Programme-Scope Enforcement — `G62-01`):** **PARTIALLY VERIFIED** — Source audit caught and **fixed a real scope bypass in `src/lib/actions/profilePhotos.ts`** across all 3 student profile-photo actions. Full end-to-end authenticated DB matrix execution across all 11 action files, 7 DAL files, and API routes remains pending execution against a populated disposable fixture.

---

## 1. Initial Repository State

- Branch: `main`, HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`, `209` porcelain entries (all pre-existing work preserved).
- Active preview listener: `http://127.0.0.1:3037/login` (untouched).
- No `.env`, schema, migration, dependency, or upgrade-worktree changes were made.

---

## 2. Database Safety Architecture (Workstream A)

Created **`scripts/run_g7_disposable_tests.mjs`** enforcing strict fail-closed guards:
1. Requires an explicit `--db <path>` or `CAMPUSOS_DISPOSABLE_DB` — **never falls back** to `prisma/dev.db` or `prisma/isolated_test.db`.
2. Normalizes paths (including `realpath` & case-insensitive Windows comparison) and **blocks all 5 protected databases**, path traversal attempts, `.bak*` backups, `-wal`/`-shm`/`-journal` files, non-`.db`/`.sqlite` extensions, and URL query params / remote schemes.
3. Passes `APP_ENV=test` and process-only `DATABASE_URL` to the child test command (never modifies `.env`).
4. Snapshots SHA-256 hashes of all 5 protected databases **before and after** execution and exits with code `3` if any hash changes.

### Usage

```powershell
# Run guard self-tests (no database modified)
node scripts/test_g7_disposable_guard.mjs

# Run any test against an explicit disposable SQLite copy
node scripts/run_g7_disposable_tests.mjs --db C:\path\to\disposable.db -- node scripts/your_test.mjs
```

---

## 3. Dashboard Policy Error Correction (Workstream B — `G62-04`)

- Created **`src/lib/dashboard/policySummary.ts`** with `loadPolicySummary(loaders, onError)` using `Promise.allSettled`:
  - **All 3 succeed with nonzero counts:** `status: "OK"`
  - **All 3 succeed with genuine zero counts:** `status: "OK"` (no longer conflated with failure)
  - **1–2 queries reject:** `status: "PARTIAL"` with `unavailableFields` list and safe warning log (no PII/SQL details)
  - **All 3 queries reject:** `status: "UNAVAILABLE"` with `unavailableFields: ["ratified", "provisional", "proposed"]`
- Wired into **`src/app/page.tsx`** (replaces bare `try/catch → { 0, 0, 0 }`).
- Extended **`OperationalPulse["policySummary"]`** in **`src/components/dashboard/ExecutiveOverview.tsx`** with optional `status?` and `unavailableFields?` (fully backward-compatible; zero visual redesign).

---

## 4. HOD Programme-Scope Enforcement Matrix (Workstream C — `G62-01`)

Provisional scope (pending institutional approval): **Allowed:** `ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS`; **Excluded:** `BSC-HS`, `BA-CUL`, `CUL`; **No delete privilege.**

| Surface | Enforcement Mechanism | Audit Result |
| --- | --- | --- |
| `src/lib/auth/programmeScope.ts` | Central helper (`getProgrammeScope`, `requireScopedStudent`, `requireScopedProgramme`, `requireScopedInvoice`, `requireScopedSemester`, `requireScopedSession`, `requireScopedComponent`, `requireScopedExamSession`, `requireScopedAcademicEntity`) | **Implemented** (fails closed on missing/ambiguous active year or placement) |
| `src/lib/actions/students.ts` | `getProgrammeScope`, `requireScopedStudent`, `requireScopedProgramme` | Wired (prior G.6.3) |
| `src/lib/actions/academics.ts` | `getProgrammeScope`, `requireScopedAcademicEntity` | Wired (prior G.6.3) |
| `src/lib/actions/attendance.ts` | `getProgrammeScope`, `requireScopedSemester`, `requireScopedSession`, `requireScopedStudent` | Wired (prior G.6.3) |
| `src/lib/actions/examinations.ts` | `getProgrammeScope`, `requireScopedComponent`, `requireScopedExamSession`, `requireScopedSemester`, `requireScopedStudent` | Wired (prior G.6.3) |
| `src/lib/actions/fees.ts` | `getProgrammeScope`, `requireScopedStudent`, `requireScopedProgramme`, `requireScopedInvoice` | Wired (prior G.6.3) |
| `src/lib/actions/placements.ts` | `getProgrammeScope`, `requireScopedStudent` | Wired (prior G.6.3) |
| `src/lib/actions/reports.ts` | `getProgrammeScope` | Wired (prior G.6.3) |
| `src/lib/actions/search.ts` | `getProgrammeScope` | Wired (prior G.6.3) |
| `src/lib/actions/deletionRequests.ts` | `requireScopedStudent`, `requireScopedAcademicEntity` | Wired (prior G.6.3) |
| `src/lib/actions/studentDocuments.ts` | `requireScopedStudent` on get/upload/verify/replace | Wired (prior G.6.3) |
| **`src/lib/actions/profilePhotos.ts`** | **MISSING prior to G.7.1!** | **DEFECT FOUND & FIXED** — added `requireScopedStudent` to `uploadStudentProfilePhotoAction`, `verifyStudentProfilePhotoAction`, and `getStudentProfilePhotoStateAction` for `ACADEMIC_ADMIN`. *(Staff photo actions intentionally left unscoped to student IDs.)* |
| `src/app/api/students/[id]/photo/route.ts` | `requireScopedStudent` check at line 31 | Verified in source (`403` on out-of-scope `ACADEMIC_ADMIN`) |
| `src/app/api/students/[id]/documents/[docId]/download/route.ts` | `requireScopedStudent` check at line 32 | Verified in source (`403` on out-of-scope `ACADEMIC_ADMIN`) |
| `src/lib/actions/faculty.ts` | Staff directory/dossier/assignments | Scoped by role permissions (`WRITE_FACULTY`), **not** student programme scope (institutional confirmation needed on whether HOD faculty edits should be department-scoped) |

---

## 5. Every Changed / Created File

- **Created:** `scripts/run_g7_disposable_tests.mjs`
- **Created:** `scripts/test_g7_disposable_guard.mjs`
- **Created:** `src/lib/dashboard/policySummary.ts`
- **Created:** `tests/g7_1_policy_summary.test.ts`
- **Modified:** `src/app/page.tsx` (wired `loadPolicySummary`)
- **Modified:** `src/components/dashboard/ExecutiveOverview.tsx` (added optional `status?` / `unavailableFields?` to `policySummary` type)
- **Modified:** `src/lib/actions/profilePhotos.ts` (closed `ACADEMIC_ADMIN` out-of-scope student photo bypass on all 3 student actions)
- **Created:** `docs/G7_1_SAFE_TEST_INFRASTRUCTURE_AND_SCOPE_CLOSURE_REPORT.md`

---

## 6. Tests Executed & Exact Results

| Test / Check | Result | Details |
| --- | --- | --- |
| `node scripts/test_g7_disposable_guard.mjs` | **PASS** | **11/11** assertions passed (`exit 0`) |
| `.\node_modules\.bin\tsx.cmd tests/g7_1_policy_summary.test.ts` | **PASS** | **4/4** assertions passed (`exit 0`) — nonzero, genuine zero, total failure, partial failure |
| `.\node_modules\.bin\tsc.cmd --noEmit --incremental false` | **PASS** | `exit 0` |
| `.\node_modules\.bin\eslint.cmd` (4 changed source files, `--quiet`) | **PASS** | `exit 0` (`0` errors, `0` warnings) |
| Protected DB SHA-256 verification | **PASS** | All 5 match baseline byte-for-byte |

### Tests Not Executed & Why

- **Legacy `scripts/run_isolated_regression_suite.mjs`:** Not run because it still hard-codes protected `prisma/isolated_test.db`.
- **Full authenticated HOD scope HTTP/DB matrix against a fresh disposable fixture:** Deferred to dedicated fixture run before marking `G62-01` fully CLOSED (so we do not claim full runtime closure from static inspection alone).

---

## 7. Protected Database Hash Comparison

All five protected databases remained **byte-for-byte identical** before and after G.7.1:

| Protected Database | Size (Bytes) | SHA-256 (Unchanged) |
| --- | ---: | --- |
| `prisma/dev.db` | `1,486,848` | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `1,564,672` | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `4,100,096` | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `4,128,768` | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `4,128,768` | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

---

## 8. Remaining Authorization & Policy Blockers

1. **Official institutional approval** is still pending for the provisional HOD programme list (`ADM`, `TC`, `BSCDS-AI`, `BSCIT`, `BSCCS` vs. excluded `BSC-HS`, `BA-CUL`, `CUL`).
2. **Faculty department-scoping policy** for `ACADEMIC_ADMIN` (HOD) in `src/lib/actions/faculty.ts` needs owner confirmation.
3. **Full authenticated runtime execution** of the HOD scope matrix against a fresh disposable fixture DB should be completed before closing `G62-01`.

---

## 9. G.7.2 Readiness Assessment

**READY to proceed to G.7.2** (Core Academic, Student, Faculty & Timetable Acceptance), now that the safe disposable test runner (`scripts/run_g7_disposable_tests.mjs`), `G62-04`, and the `profilePhotos.ts` scope bypass are all fixed and verified. No automatic start of G.7.2 has been performed.
