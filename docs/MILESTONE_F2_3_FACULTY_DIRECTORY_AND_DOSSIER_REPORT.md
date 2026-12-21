# RPIHM CampusOS — Milestone F.2.3: Faculty Directory, Dedicated Faculty Dossier & Academic-Year Integration Report

**Date:** 2026-12-20  
**Branch:** `main`  
**HEAD:** `a86912c6282979f1c57750b3b085c2b94220ac05`  
**Milestone Verdict:** **Provisionally Complete** *(All core Faculty Directory, dedicated `/modules/faculty/[id]` dossier, multi-year/legacy-NULL assignment separation, F.2.1 `StaffProfilePhoto` workflow, CSV formula-injection defense, RBAC, automated tests, and 6 settled desktop/mobile Chrome CDP screenshots verified; live Supabase bucket verification, staff HR document vault, and institutional photo consent/retention policies remain pending.)*

---

## A. What changed (Simple explanation)

Before F.2.3, faculty members only had a directory table and pop-up quick-view modals — there was **no dedicated profile page** for a teacher, and no way to review their multi-year teaching history or official profile photo in one organized place.

Now, clicking any faculty member in the **Faculty Directory** opens their own institutional profile page at `/modules/faculty/[id]` with five clear tabs:
1. **Overview:** Permanent identity (name, employee ID, designation, department, date of joining), contact/office details, portal login status, and recorded credentials. Missing fields say *"Not recorded"* instead of inventing data.
2. **Teaching Assignments:** Full multi-year history of subjects taught (built on the F.2.0 multi-year schema fix). Older assignments without an assigned academic year are honestly labelled **"Unmapped legacy"** instead of being silently guessed as `2026-27`.
3. **Timetable & Workload:** Scheduled weekly slots and workload hours filtered to whichever academic year is selected at the top of the screen.
4. **Documents:** Clearly states that a general staff HR document vault (contracts, certificates) is not yet built — only profile photographs exist today.
5. **Photo & Verification:** Connects directly to the secure F.2.1 photograph system (JPEG/PNG up to 2 MB, private storage, *Pending Review* until approved by Principal/HOD).

The **Faculty Directory** also gained `IdentityPhoto` monogram avatars, direct links to each faculty dossier, and a **formula-safe Export CSV** button.

---

## B. What you should understand as the project owner

- **How academic-year selection works:** Switching the top academic-year selector updates **year-dependent** figures (assigned hours for that year, timetable slots, recorded attendance sessions), while keeping the faculty member's **permanent identity** and full multi-year assignment history visible.
- **Why Prof. Aparna Gokhale shows `0` assignments in `2026-27` and `2 unmapped legacy`:** In the isolated demonstration database, her two teaching assignments currently have `academicYearId = NULL` (no recorded academic year). CampusOS refuses to guess which year they belong to — so it shows them honestly as amber **"Unmapped legacy"** badges rather than inventing current-year workload.
- **How CSV security works:** If someone enters a malicious spreadsheet formula like `=SUM(A1:A2)` or `+cmd` inside a text field, our new `escapeCsvCell` helper adds a leading apostrophe (`'`) so Excel/Sheets treats it as harmless plain text instead of running it.
- **Who can view a faculty dossier:**
  - **Principal (`SYSTEM_ADMIN`) & HOD (`ACADEMIC_ADMIN`):** Full institutional read access.
  - **Faculty (`FACULTY_MEMBER`):** Can open **only their own** profile (`403 Access denied` for any other faculty member).
  - **Students (`STUDENT_VIEWER`):** Cannot open faculty dossiers (`403 Access denied`).
  - **Not signed in:** Blocked (`401 Unauthorized` / redirect to `/login`).

---

## C. Technical implementation

### Files Modified
- `src/lib/dal/facultyRepository.ts` — Added `FacultyDossierData` DTO and `FacultyRepository.getFacultyDossier(id, { academicYearCode? })` preserving full multi-year assignment history, flagging `isLegacyUnmapped: a.academicYearId === null`, scoping timetable/attendance/workload to `viewingYear`, and excluding password hashes/salts/storage keys.
- `src/lib/actions/faculty.ts` — Added `getFacultyDossierAction(id, academicYearCode?)` enforcing unauthenticated (`UNAUTHORIZED`), student (`FORBIDDEN`), self-only faculty (`FORBIDDEN` including opaque denial for missing IDs), and admin (`READ_FACULTY`) permissions.
- `src/components/modules/faculty/FacultyView.tsx` — Integrated `IdentityPhoto` monogram avatars (`status="NONE"` to avoid N+1 private photo requests on list load), linked names/IDs/avatars to `/modules/faculty/[id]`, and added formula-safe **Export CSV** button using `buildCsvDocument`.

### Files Created
- `src/lib/utils/csv.ts` — Reusable RFC 4180 CSV escaping + spreadsheet formula-injection protection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- `src/app/modules/faculty/[id]/page.tsx` — Server Component route with session check & strict RBAC (`isAdmin || isSelfFaculty`, else redirect `/forbidden`).
- `src/components/modules/faculty/FacultyDossierView.tsx` — 5-tab year-aware Faculty Profile Dossier integrating `useAcademicYear()`, `IdentityPhoto`, and F.2.1 `StaffProfilePhoto` upload/verify/reject actions.
- `scripts/test_milestone_f2_3_faculty_dossier.ts` — 29-assertion focused test suite.
- `docs/MILESTONE_F2_3_FACULTY_DIRECTORY_AND_DOSSIER_REPORT.md` — This report.

---

## D. Verification evidence

| Check | Result | Notes |
| :--- | :--- | :--- |
| `scripts/test_milestone_f2_3_faculty_dossier.ts` | **29 passed, 0 failed** (exit 0) | RBAC/self-only, multi-year F.2.0 separation, legacy `NULL`, workload consistency, photo workflow, no secret leaks, CSV formula-injection neutralization |
| `scripts/test_milestone_f2_1_profile_photographs.ts` | **40 passed, 0 failed** (exit 0) | F.2.1 regression green |
| `scripts/test_milestone_f2_0_teaching_assignment_uniqueness.ts` | **21 passed, 0 failed** (exit 0) | F.2.0 regression green |
| `scripts/test_milestone_f1_academic_year.ts` | **20 passed, 0 failed** (exit 0) | F.1 regression green |
| `npm run db:test-guard` | **26 passed, 0 failed** (exit 0) | Database safety guard green |
| `npx tsc --noEmit` | **Exit 0 (0 errors)** | Strict TypeScript check passes |
| `npm run lint` | **Exit 0 (0 errors, 86 warnings)** | Full ESLint check passes |
| Isolated `npx next build` (`prisma/isolated_test.db`) | **Exit 0 (16/16 pages)** | Built `/modules/faculty/[id]` and all existing routes cleanly |

### Chrome CDP Settled-State Screenshots (`http://localhost:3001`, `prisma/isolated_dev.db`)
All 4 temporary QA sessions were deleted immediately after capture (`DELETED_TEMP_SESSIONS: 4`). Zero waiter timeouts occurred.

| Screenshot | Verified Result |
| :--- | :--- |
| `f23_01_faculty_directory.png` | **Settled:** Live counts (`25` staff, `20` teaching, `25` active, `5 hrs/wk`), `IdentityPhoto` monograms (`AP`, `MD`), direct dossier links, **Export CSV**. |
| `f23_02_faculty_dossier_overview.png` | **Settled:** Prof. Aparna Gokhale overview with `AG` monogram, Institutional Identity, Contact & Office, Recorded Credentials (`Not recorded` honestly shown). |
| `f23_03_faculty_dossier_assignments.png` | **Settled:** Both legacy rows honestly tagged **`Unmapped legacy`**; AY `2026-27` scoped count shows `0` (`2 unmapped legacy`). |
| `f23_04_faculty_dossier_timetable.png` | **Settled:** Honest empty state for AY `2026-27` clearly distinguishing missing schedule slots from actual teaching activity. |
| `f23_05_faculty_dossier_photo.png` | **Settled:** `Official Profile Photograph` tab with `AG` monogram, `Current status: NONE`, JPEG/PNG ≤ 2 MB rule, and `Upload Photo`. |
| `f23_06_faculty_dossier_mobile.png` | **Settled (`390×844`):** Clean responsive layout, 2×2 KPI grid, horizontally scrolling tabs, zero page overflow. |

---

## E. Remaining limitations

- **Implemented and verified:** Faculty dossier route, RBAC/self-only guard, multi-year + legacy `NULL` assignment display, year-scoped timetable/workload summary, F.2.1 `StaffProfilePhoto` workflow integration, formula-safe CSV export helper, desktop & mobile CDP captures.
- **Deliberate performance trade-off:** Directory rows render `IdentityPhoto` monograms (`status="NONE"`) to avoid firing 25+ extra private photo requests on list load; verified photos load inside `/modules/faculty/[id]`.
- **Minor UI cleanup opportunity:** `FacultyView.tsx` has a pre-existing header `Export CSV` button alongside the new directory-strip `Export CSV` button (both work cleanly).
- **Not implemented:** General faculty HR document vault (contracts/certificates), faculty personal attendance/leave tracking (no schema models exist).
- **External / institutional dependencies:** Live remote Supabase bucket verification, PostgreSQL staging validation of F.2.0/F.2.1 reference SQL migrations, and approved institutional photo consent & retention policies before real data onboarding.

---

## F. Safety evidence

- Branch: `main` | HEAD: `a86912c6282979f1c57750b3b085c2b94220ac05`
- Working-tree entries: `200` (all pre-existing modifications and untracked files preserved; zero commits, pushes, resets, stashes, or deployments)
- `prisma/dev.db`: SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (**unchanged**)
- `prisma/dev.db.pre_notices_migration.bak`: SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**)
- Zero operational database writes, migrations, seeds, real faculty records, or real photographs imported.

---

## G. Next milestone recommendation

Proceed to **Milestone F.2.4 — Settled Verification Closeout & Cleanup** (optional small pass):
1. Remove the duplicate `Export CSV` button in `FacultyView.tsx` and swap `StudentsView.tsx` CSV export to reuse `src/lib/utils/csv.ts` (bringing formula-injection protection to Student CSV exports too!).
2. Clear the unused `initials` warning in `StudentDossierView.tsx`.
3. Capture the 3 remaining settled F.1.3 browser screenshots (current Dashboard TopBar, Student Portal settled widgets, authenticated Attendance Report) so the entire F.1 + F.2 sequence has complete settled visual evidence.
