# RPIHM CampusOS — Milestone F.2.4: Unified Student & Faculty Closure, CSV Security Hardening & Runtime Evidence Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Milestone Verdict:** **Complete** *(for the F.2.4 closure scope; external institutional/production dependencies — live Supabase bucket testing, PostgreSQL staging cutover, and approved photo consent/retention policies — remain clearly documented below.)*

---

## 1. Beginner-Friendly Explanation of Changes

Between **F.2.0 and F.2.3**, we fixed multi-year teaching assignments, added a secure private profile-photo system, upgraded the Student Directory & 360° Dossier, and built a dedicated Faculty Dossier. **F.2.4** closes the small remaining loose ends without rebuilding anything:

1. **One safe CSV export everywhere:** Previously, the Student Directory had its own small CSV escaping function, and the Faculty Directory had **two** *Export CSV* buttons — where the older header button pasted text directly without protecting against malicious Excel formulas (like `=SUM(A1:A2)` or `+cmd`). Now **both** directories share one hardened helper (`src/lib/utils/csv.ts`) and Faculty has **one** clearly placed *Export CSV* button.
2. **Smarter number handling:** Real negative numbers (like `-42.5`) stay clean numbers in spreadsheets, while untrusted text that starts with `=`, `+`, `-`, `@` (even after spaces!) gets a protective apostrophe (`'`) so Excel/Sheets treats it as harmless plain text.
3. **Minor cleanup:** Removed an unused `initials` variable in `StudentDossierView.tsx` left behind after switching to `IdentityPhoto`.
4. **Closed the 3 remaining F.1.3 browser screenshots:** All three previously incomplete views (current-year Dashboard with settled TopBar, Student Portal with all widgets loaded, and authenticated Attendance Report) are now captured and visually verified in their settled states.

---

## 2. Files Modified & Created

- **Modified:**
  - `src/lib/utils/csv.ts` — Preserves finite numbers (`typeof value === "number" && Number.isFinite(value)`), neutralizes formula prefixes even after leading whitespace (`/^[\t\r]|^\s*[=+\-@]/`), preserves Unicode/Devanagari names and RFC 4180 escaping.
  - `src/components/modules/students/StudentsView.tsx` — Replaced inline CSV helper with shared `buildCsvDocument`.
  - `src/components/modules/faculty/FacultyView.tsx` — Upgraded pre-existing header `exportCSV` handler to use `buildCsvDocument` with `Blob` download (replacing raw `"${f.fullName}"` interpolation + `encodeURI`) and removed the duplicate `Export CSV` button from the directory strip (verified: exactly `1` `Export CSV` button remains).
  - `src/components/modules/students/StudentDossierView.tsx` — Removed genuinely unused `initials` variable.
- **Created:**
  - `scripts/test_milestone_f2_4_csv_and_consistency.ts` — 29-assertion CSV security & dossier consistency test suite.
  - `docs/MILESTONE_F2_4_UNIFIED_IDENTITY_AND_CLOSURE_REPORT.md` — This report.

---

## 3. CSV Formula-Injection & Security Test Outcomes

All cases verified in `scripts/test_milestone_f2_4_csv_and_consistency.ts` (**29 passed, 0 failed**):
- `=SUM(A1:A2)` → `"'=SUM(A1:A2)"` (neutralized)
- `+cmd` → `"'+cmd"` (neutralized)
- `"-1+2"` → `"'-1+2"` (neutralized)
- `@SUM(A1:A2)` → `"'@SUM(A1:A2)"` (neutralized)
- `"   =SUM(A1:A2)"` & `"  +cmd"` → leading-whitespace formulas neutralized
- `"\t=1+1"` & `"\r=1+1"` → tab and CR prefixes neutralized
- `-42.5` & `0` → preserved as clean numeric strings (`"-42.5"`, `"0"`)
- Embedded comma, doubled quotes (`""`), embedded newline, empty/`null`/`undefined`, Devanagari Unicode (`अद्वैत जोशी (रोल 1)`) → all handled per RFC 4180
- Neither CSV export includes `passwordHash`, `salt`, or `storageKey`.

---

## 4. Student vs. Faculty Dossier Consistency Findings

| Aspect | Student Dossier (`/modules/students/[id]`) | Faculty Dossier (`/modules/faculty/[id]`) |
| :--- | :--- | :--- |
| **Identity photo** | Shared `IdentityPhoto` (monogram fallback, `StudentDocument` `PHOTOGRAPH`) | Shared `IdentityPhoto` (monogram fallback, `StaffProfilePhoto`) |
| **Photo verification** | Upload → `PENDING_VERIFICATION` → Principal/HOD verify or reject with reason | Same strict workflow; faculty self-upload allowed, self-verify blocked |
| **Academic-year selector** | Bound to shared `AcademicYearContext` | Bound to shared `AcademicYearContext` |
| **Persistent vs. scoped** | Identity + full enrolment timeline persistent; Attendance/Exams/Fees scoped | Identity + full multi-year assignment history persistent; Timetable/Workload/Sessions scoped |
| **Legacy `NULL` years** | Never silently inferred or mapped | Flagged honestly as amber **`Unmapped legacy`** badges |
| **Back-navigation** | `Back to Directory` → `/modules/students` | `Back to Directory` → `/modules/faculty` |
| **Unavailable data** | Honest empty states | Honest empty state for staff HR documents (not yet implemented) |

---

## 5. Lint Warning Comparison

- **Before F.2.4 (end of F.2.3):** `0 errors, 86 warnings`
- **After F.2.4:** `0 errors, 85 warnings` *(1 fewer warning — cleared unused `initials` in `StudentDossierView.tsx`; remaining 85 warnings are pre-existing across older modules and were intentionally not refactored or suppressed.)*

---

## 6. Automated Regression & Build Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `scripts/test_milestone_f2_4_csv_and_consistency.ts` | **29 passed, 0 failed** (exit 0) | Initial run 28/29 due to whole-file string check; narrowed to exact CSV export function slices → 29/29 pass |
| `scripts/test_milestone_f2_3_faculty_dossier.ts` | **29 passed, 0 failed** (exit 0) | Faculty dossier regression green |
| `scripts/test_milestone_f2_2_student_dossier.ts` | **22 passed, 0 failed** (exit 0) | Student dossier regression green |
| `scripts/test_milestone_f2_1_profile_photographs.ts` | **40 passed, 0 failed** (exit 0) | Profile photos regression green |
| `scripts/test_milestone_f2_0_teaching_assignment_uniqueness.ts` | **21 passed, 0 failed** (exit 0) | Multi-year uniqueness regression green |
| `scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** (exit 0) | Academic-year architecture regression green |
| `npm run db:test-guard` | **26 passed, 0 failed** (exit 0) | Database safety guard green |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | Strict TypeScript passes |
| `npm run lint` | **Exit 0 (0 errors, 85 warnings)** | Full ESLint passes |
| Isolated `npx next build` (`prisma/isolated_test.db`) | **Exit 0 (16/16 pages)** | Clean Turbopack production build |

---

## 7. Settled Browser Screenshots Closing F.1.3 Visual Evidence

Executed via headless Chrome CDP (`http://localhost:3001`, `prisma/isolated_dev.db`, disposable profile). All 4 temporary QA sessions were deleted immediately after capture (`DELETED_TEMP_SESSIONS: 4`). Zero timeouts occurred.

| Screenshot | Verified Result |
| :--- | :--- |
| `f24_01_dashboard_current_settled.png` | **Settled:** TopBar resolved to `2026-27 (Current)`, KPIs (`39`, `7`, `25`, `38`), integrity monitor green, active Principal session visible. |
| `f24_02_student_portal_settled.png` | **Settled:** ALL widgets loaded — `Advait Joshi`, `2026-27 (Current)`, `3 subjects`, `FEE CLEARANCE: ₹0 Due / CLEARED`, circular notice banner (`3`), Sunday schedule widget, and Fee Ledger Summary (`₹55,000` demand / `₹55,000` paid / `₹0` outstanding / `View Receipt`). Zero loading spinners. |
| `f24_03_reports_attendance_auth.png` | **Settled:** Authenticated as `Dr. Principal (Demo)` on `2026-27 (Current)` — honestly renders *"No attendance records found for the selected scope."* because the 6 isolated attendance sessions in `isolated_dev.db` are unmapped legacy (`academicYearId = NULL`) rows. |

---

## 8. Remaining Limitations (External / Future Scope)

- **Directory thumbnail photos:** Both directories intentionally render `IdentityPhoto` monograms (`status="NONE"`) on list load to avoid N+1 private photo requests; verified photographs load inside each individual dossier.
- **External / institutional dependencies:** Live remote Supabase bucket verification, PostgreSQL staging runtime validation of reference SQL migrations (`prisma/migrations_postgres/`), and approved institutional photo consent & retention policies remain required before real data onboarding.
- **Unimplemented schema areas:** General faculty HR document vault and faculty personal attendance/leave tracking.

---

## 9. Protected Database & Git Safety Verification

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working-tree entries: `202` (all pre-existing modifications and untracked files preserved; zero commits, pushes, resets, stashes, or deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)

---

## 10. Recommended Next Milestone

With the **F.1 (Academic-Year Foundation)** and **F.2 (Student & Faculty Identity/Dossiers)** tracks closed on isolated databases, the next logical institutional milestone is either:
- **F.3 — Help & Support / Facilities / Placements Operationalization** *(if continuing prototype feature completeness)*, **or**
- **G.1 — Staging Infrastructure Validation** *(live Supabase private bucket verification + PostgreSQL migration cutover rehearsal)* once credentials and institutional policies are supplied.
