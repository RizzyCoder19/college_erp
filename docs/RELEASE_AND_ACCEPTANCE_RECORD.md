# RPIHM CampusOS — Release & Acceptance Record

**Last Updated:** 2026-12-26 (**G.9** consolidated; **G.8.6** portal navigation **COMPLETE & MANUALLY VERIFIED**)  
**Current Release Readiness:** **NOT READY FOR PRODUCTION** *(pending `D01–D10`, credential rotation, official `AcademicPolicy`, UI/UX Phase 4, and PostgreSQL staging Phase 5)*

---

## Verified Automated Checks (2026-12-25)

| Check | Result | Scope / Evidence |
| --- | --- | --- |
| **Batch 3: Cross-module Journeys A–F + B1–B4** (`tests/batch3_integration_journeys.test.ts`) | **PASS** | **`11/11` PASSED (`exit 0`)** on fresh disposable copy of `prisma/dev.db` |
| **Batch 2: 4-role authenticated auth matrix** (`tests/batch2_auth_matrix.test.ts`) | **PASS** | **`33/33` PASSED (`exit 0`)** — re-run as regression after Batch 3 |
| **Safe package test wrapper** (`scripts/run_safe_package_test.mjs`) | **PASS** | Exits `2` (fail-closed) when `CAMPUSOS_DISPOSABLE_DB` is missing; all 7 `package.json` `test:*` scripts repointed off protected `prisma/isolated_test.db` |
| **Disposable test runner guard** (`node scripts/test_g7_disposable_guard.mjs`) | **PASS** | `11/11` assertions |
| **Dashboard policy summary** (`tsx tests/g7_1_policy_summary.test.ts`) | **PASS** | `4/4` assertions (`OK`, genuine zero, `PARTIAL`, `UNAVAILABLE`) |
| **Reconciliation engine** (`node scripts/test_reconciliation_engine.js`) | **PASS** | `30/30` assertions |
| **Exact backup SHA-256** (`dev.db` vs `dev.db.g376_backup_20261222_164839.bak`) | **PASS** | Both equal `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| **Focused ESLint (Batch 3 source files, `--quiet`)** | **PASS** | `exit 0` (`0` errors, `0` warnings) |
| **G.7.2 Visible Feature Wiring** (`ReportsView`, `FacilitiesView`, `ExecutiveOverview`, duplicate action rename) | **PASS** *(automated; booking UI superseded by G.7.3)* | `tsc` `exit 0`, focused ESLint `exit 0` (`0` errors, `0` warnings), Batch 3 `11/11`, Batch 2 `33/33`, `policySummary` `4/4`, preview `127.0.0.1:3037` `HTTP 200`. Resource Booking UI later removed in G.7.3. |
| **G.7.3 Resource Booking De-scoping** (`FacilitiesView.tsx`) | **PASS** *(automated)* | Removed `ALLOCATION` tab, Request Booking form/button, Pending/Approved Bookings KPIs, booking CSV/filters/table, and Cancel modal (`+20/-397` lines; `0` lingering refs). `tsc` `exit 0`, ESLint `exit 0`, Batch 3 `11/11`, Batch 2 `33/33`, preview `127.0.0.1:3037` `HTTP 200` (`19,416` B). Backend/DB preserved as **DEFERRED**. Manual Brave check pending. |
| **G.8.1 Timetable ↔ TeachingAssignment ↔ Attendance** (`timetableRepository.ts`, `attendanceRepository.ts`, `attendance.ts`, `AttendanceView.tsx`, `portalFaculty.ts`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/g8_1_timetable_attendance_integration.test.ts`: **`13/13` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**, focused ESLint: **`exit 0`**, `tsc --noEmit --incremental false`: **`exit 0`**. All 5 protected DB SHA-256 hashes unchanged. |
| **G.8.2 Student Enrolment, Progression & Portal Integrity** (`studentRepository.ts`, `portalStudent.ts`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/g8_2_student_enrolment_portal_integration.test.ts`: **`14/14` (`exit 0`)**, G.8.1: **`13/13` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**, focused ESLint: **`exit 0`**. All 5 protected DB SHA-256 hashes unchanged. |
| **G.8.3 Faculty → TeachingAssignment → Timetable → Faculty Portal** (`portalFaculty.ts`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/g8_3_faculty_assignment_timetable_portal_integration.test.ts`: **`15/15` (`exit 0`)**, G.8.2: **`14/14` (`exit 0`)**, G.8.1: **`13/13` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**. All 5 protected DB SHA-256 hashes unchanged. |
| **G.8.4 Cross-Module Reporting & Dashboard Reconciliation** (`reportsRepository.ts`, `src/app/page.tsx`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/g8_4_cross_module_reporting_dashboard_reconciliation.test.ts`: **`8/8` (`exit 0`)**, G.8.3: **`15/15` (`exit 0`)**, G.8.2: **`14/14` (`exit 0`)**, G.8.1: **`13/13` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**. All 5 protected DB SHA-256 hashes unchanged. |
| **FC-1 Reports Register & Enrolment Integrity** (`reportsRepository.ts`, `reports.ts`, `ReportsView.tsx`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/fc1_reports_register_enrolment_integrity.test.ts`: **`4/4` (`exit 0`)**, G.8.4: **`8/8` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, focused ESLint: **`exit 0`** (`0` errors, `1` pre-existing warning). Fixed `DRAFT`/`CANCELLED` & cross-year leakage + `EXCUSED` denominator in `getStudentAttendanceRegister`; added optional `academicYearId` scoping & `ENROLLED + ACTIVE` filtering in `getProgrammeEnrolmentReport`. All 5 protected DB SHA-256 hashes unchanged. |
| **FC-2 Notices Integrity & Examinations Workflow Integrity** (`search.ts`, `noticesService.ts`, `examinations.ts`, `examRepository.ts`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/fc2_notices_exams_integrity.test.ts`: **`9/9` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, G.8.4: **`8/8` (`exit 0`)**. Fixed Global Search notice audience/expiry/`isLatest` filter; atomic `publishNotice` & expired-draft rejection; `recordReadReceipt` active/expiry check; `FACULTY_MEMBER` unpublished/cross-cohort result leak in `getStudentResultSummariesAction`; `publishSessionResults` approval gate; finite-score & session-lock guards in moderation/amendment. All 5 protected DB SHA-256 hashes unchanged. |
| **FC-3 Finance, Calendar, Facilities & Placements Integrity** (`feeRepository.ts`, `calendarService.ts`, `facilitiesRepository.ts`, `placementsRepository.ts`) | **PARTIALLY VERIFIED** *(automated PASS; manual Brave `NOT TESTED`)* | `tests/fc3_finance_calendar_placements_integrity.test.ts`: **`8/8` (`exit 0`)**, FC-1: **`4/4` (`exit 0`)**, FC-2: **`9/9` (`exit 0`)**, Batch 2: **`33/33` (`exit 0`)**, Batch 3: **`11/11` (`exit 0`)**, G.8.4: **`8/8` (`exit 0`)**. Scoped `totalStructures`/`totalReceipts` in `getFinanceOverview`; atomic `cancelStudentInvoice`; blocked `ARCHIVED` event cancellation + `eventType`/`departmentId` validation on update; blocked `RETIRED`/missing resource maintenance & reopening `RESOLVED` maintenance; restricted placement applications to `OPEN` drives + terminal drive/application status locks + `P2002` duplicate mapping. All 5 protected DB SHA-256 hashes unchanged. |
| **G.8.5-R3 / R4 Authenticated Read-Only Browser Acceptance** (`http://127.0.0.1:3037`, `PID 6704`) | **BLOCKED** *(MCP pinned to default Chrome profile)* | `/login` → `HTTP 200`; all 15 protected routes → `HTTP 307` unauthenticated redirect. Isolated Chrome (`Chrome/159.0.8154.113`, temp profile) exposed CDP on `127.0.0.1:9222/json/version`, but Chrome DevTools MCP strictly reads `C:\Users\ADMIN\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` (default profile untouched). All 4 roles (`SYSTEM_ADMIN`, `FACULTY_MEMBER` A/B, `STUDENT_VIEWER`) remain **`NOT TESTED`** interactively; write tests **`DEFERRED`**. No source files modified; all 5 protected DB hashes unchanged. |
| **G.8.6 Faculty & Student Portal Navigation Recovery** (`FacultyPortalView.tsx`, `StudentPortalView.tsx`) | **COMPLETE & VERIFIED** *(owner manually confirmed in browser)* | Added `searchParams.get("tab")` → `activeTab` `useEffect` sync + `ensureTabData()` lazy loader + `window.history.pushState`. Regressions: G.8.2 **`14/14` (`exit 0`)**, G.8.3 **`15/15` (`exit 0`)**, Batch 2 **`33/33` (`exit 0`)**, `ESLINT_EXIT=0`, `TSC_EXIT=0`. Do not reopen without evidence. |
| **G.9 Complete ERP Functional Closure Assessment & Master Feature Register** | **COMPLETE (Assessment)** | Consolidated all 19 intended domains, workflow-level Master Feature Register, security/policy blockers, preserved AI & UI/UX specs, and Phases A–F roadmap into `docs/MASTER_DELIVERY_PLAN.md`. Zero source/schema/DB modifications; all 5 protected DB SHA-256 hashes unchanged. |
| **G.10 Original Database Identification, Provenance & HOD Demo Data Strategy** | **COMPLETE (Identification & Planning)** | Read-only SQLite provenance check confirmed `prisma/dev.db` (`58` tables, all 4 identities) as the canonical full-schema baseline vs `dev_db_pre_targeted_provisioning_20261103.db` (`29` tables, missing Jeicy Sahaya & Khan Umar link). Documented 3-programme scope conflicts (`4` out-of-scope hospitality/culinary programmes + `ADM`/`TC` in `HOD_PROGRAMME_CODES`) and bulk-import gaps (`dataProvenance.ts` validators exist; parser/UI/batch/audit missing). Zero DB/source/schema changes; all 5 protected DB hashes unchanged. |
| **G.11 Isolated HOD Demo Database & Reusable Bulk Import** (`campusos_hod_demo_g11.db`, `seed_g11_hod_demo.ts`, `bulkImport.ts`) | **PARTIALLY VERIFIED** *(demo DB later retired in G.12; bulk-import code retained)* | Fresh copy of `prisma/dev.db` verified **`8/8` (`exit 0`)**. Reusable RFC-4180 CSV bulk import retained in `src/`. Demo DB removed during G.12 single-database consolidation. |
| **G.12 Single Canonical Database Consolidation** (`prisma/dev.db`) | **COMPLETE (Automated PASS; browser walkthrough on `dev.db` pending)** | `PRAGMA integrity_check = ok`, **`0` FK violations**, **`57/57` Prisma models**, `0` hardcoded alt DB paths in `src/`, `0.92 ms` 6-table count benchmark. **`115/115`** regressions PASS against disposable copies of `prisma/dev.db` (`G.8.1` `13/13`, `G.8.2` `14/14`, `G.8.3` `15/15`, `G.8.4` `8/8`, `FC-1` `4/4`, `FC-2` `9/9`, `FC-3` `8/8`, `Batch 2` `33/33`, `Batch 3` `11/11`). Removed **`28`** obsolete `.db`/`.bak`/`.db-journal` files from `prisma/` & `backups/`; **only `prisma/dev.db`** remains. `dev.db` SHA-256 unchanged (`BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443`). |
| **G.13 Canonical Database Runtime Acceptance** (`http://127.0.0.1:3037` → `prisma/dev.db`) | **PARTIALLY VERIFIED** *(live server + benchmarks + HTTP guards PASS; authenticated browser UI `NOT TESTED`)* | Stopped obsolete `PID 6704`, deleted `.next/campusos-product-preview-20261224-{a,b}/` + 4 stale journals. Live `next dev` bound directly to `G:\rpihm-campusos\prisma\dev.db` (`PRAGMA database_list` verified). Cold `/login` `30.2s` (Turbopack), **warm `/login` `HTTP 200` `490ms`**, all 16 protected routes `HTTP 307` (`28–903ms` warm), Prisma queries `11.7–91.4ms`. Zero `src/` changes (`115/115` regressions, `TSC_EXIT=0`, `ESLINT_EXIT=0` carry forward). |
| **G.14 Full Authenticated Browser Acceptance** (`http://127.0.0.1:3037` → `prisma/dev.db`) | **PARTIALLY VERIFIED** *(4 roles, 34 routes PASS in isolated Chrome CDP; minor UX bug fixed)* | Real headless Chrome (`Chrome/159.0.8154.113`, temp profile) logged in all 4 roles (`SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`) with **`0` console errors**, **`0` overflow**, and **`HTTP 404` denials** on `/modules/finance` & `/modules/reports` for Faculty & Student. Fixed `TopBar` `"Guest Session / Unauthenticated"` flash while loading (`WorkspaceIdentityContext.tsx`, `TopBar.tsx`; `ESLINT_EXIT=0`, `TSC_EXIT=0`, re-verified `hasGuest: false`). Flagged HOD `/` showing institution-wide totals (pending `DEC-HOD-01/02`) and `/modules/students` slow/empty-after-7s cold screenshot for follow-up. |
| **G.8.5 / G.8.5-R2 Manual Brave Acceptance** (`http://127.0.0.1:3037/login`) | **IN PROGRESS** *(Phase 1 read-only ready; Phase 2 writes **DEFERRED**)* | [G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md](G8_5_MANUAL_BRAVE_ACCEPTANCE_GUIDE.md). `PID 6704` holds an exclusive OS lock on `campusos_preview.db` (no WAL/SHM); offline backup/rollback cannot run while live, so first Brave session is **strictly read-only**. No application code modified. |
| **TypeScript (`tsc --noEmit --incremental false`)** | **PASS** | **`exit 0`** (verified post-G.7.2) |

---

## Protected Database Fingerprints (Verified Unchanged)

| Database | Size (Bytes) | SHA-256 |
| --- | ---: | --- |
| `prisma/dev.db` | `1,486,848` | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `1,564,672` | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `4,100,096` | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `4,128,768` | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `4,128,768` | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

---

## Required End-to-End Acceptance Journeys (Honest Batch 3 Status)

*(Note: Passing Batch 3's **11/11** defined integration checks does **not** establish complete institutional acceptance of all six journeys.)*

- **Journey A** (Academic setup → student → enrolment → portal): **PARTIALLY VERIFIED** *(linked student resolves portal; unlinked fails closed; full UI walkthrough pending)*
- **Journey B** (Faculty → assignment → attendance → student summary): **PARTIALLY VERIFIED** *(auth bypass closed + summary reconciled; timetable/UI walkthrough pending)*
- **Journey C** (Exam → marks → student roster blocked; official compile/publish): **BLOCKED** *(marks entry & student isolation PASS; official compilation/publication requires ratified `AcademicPolicy`)*
- **Journey D** (Fee structure → invoice → payment → report == dashboard): **PARTIALLY VERIFIED** *(core reconciliation verified; immutable snapshots, exact-money, and reversal policies blocked on `D01–D10`)*
- **Journey E** (Notice draft hidden → publish → read receipt): **PARTIALLY VERIFIED** *(DB/lifecycle check passed; cross-role UI delivery walkthrough pending)*
- **Journey F** (Cross-module reports & dashboard consistency — B2/B3/B4): **PARTIALLY VERIFIED** *(workload report, placement summary, and finance dashboard↔report verified; UI/CSV browser download check pending)*
- **Manual Brave browser verification:** **NOT TESTED** — see [MANUAL_BRAVE_ACCEPTANCE_CHECKLIST.md](MANUAL_BRAVE_ACCEPTANCE_CHECKLIST.md)


---

## V1 Functional Expansion — Schema Proposal & Domain Verification (2026-12-27)

- **Runtime Port Consolidation:** Switched local preview from `3037` (`PID 14044` stopped) to canonical `http://127.0.0.1:3000` (`HTTP 200` on `/login`) against `prisma/dev.db`.
- **Prepared Schema & Migration Proposal (Stopped Before DB Apply):**
  - `prisma/proposed_v1_expansion.prisma`
  - `prisma/proposed_v1_expansion.sql`
  - Additive-only (`SupportTicket`, `SupportTicketMessage`, `SupportTicketAudit`, `AdmissionApplicant`, `AdmissionApplication`, `AdmissionActivity`, `LeaveRequest`, `LeaveDecisionAudit`); `prisma/dev.db` untouched.
- **Verified Domain Logic & UI Status:**
  - `src/lib/utils/supportTicketing.ts`
  - `src/lib/utils/admissionsFunnel.ts`
  - `src/lib/utils/leaveManagement.ts`
  - `src/components/modules/help/HelpSupportView.tsx`
- **Verification Results:**
  - `npx tsx tests/v1_expansion_domain_lifecycle.test.ts` → **5/5 PASS**
  - Focused ESLint → **EXIT 0**
  - `npx tsc --noEmit --incremental false` → **EXIT 0**

### V1 Migration & Functional Implementation Verified (2026-12-27)
- **Migration:** `20261227133000_add_v1_support_admissions_leave` applied (`PRAGMA integrity_check = ok`, `0` FK violations, `58 → 66` tables, `prisma/dev.db` post-migration SHA-256 `07E819FFC74E44DA848E4D43A8C3212BDE50AD399226F2C557FE3BE1B140F5EC`).
- **Automated Verification:**
  - `tests/v1_expansion_domain_lifecycle.test.ts`: **5/5 PASS**
  - `tests/v1_expansion_db_integration.test.ts` (isolated disposable copy of `dev.db` in OS `%TEMP%`): **3/3 PASS**
  - Focused ESLint: **0 errors** (4 `react-hooks/set-state-in-effect` warnings in new client panels)
  - `npx tsc --noEmit --incremental false`: **EXIT 0**

### V1 Integration Completion Verification (2026-12-27)
- **V1 Domain Lifecycle (`tests/v1_expansion_domain_lifecycle.test.ts`):** **5/5 PASS**
- **V1 E2E Workflow & Isolation (`tests/v1_expansion_db_integration.test.ts`, disposable OS `%TEMP%` DB):** **5/5 PASS** (Help & Support E2E + internal-note isolation, Admissions E2E + duplicate guard + idempotent conversion, Student Leave E2E, Faculty Leave E2E, Cross-module operational summary scoping)
- **TypeScript (`npx tsc --noEmit --incremental false`):** **EXIT 0**
- **ESLint:** **0 errors**, **0 warnings** across all new V1 client/server files (`SupportTicketingPanel.tsx`, `AdmissionsFunnelPanel.tsx`, `LeaveManagementPanel.tsx`, `V1OperationalReportsPanel.tsx`, `v1Operations.ts`).
- **Port `3000` Runtime Check:** `/login` (`HTTP 200`), protected V1/portal routes (`/modules/help`, `/modules/students`, `/modules/attendance`, `/modules/reports`, `/portal/student`, `/portal/faculty`) redirect cleanly (`HTTP 307`) when unauthenticated. Automated Playwright browser E2E remains pending (`playwright` not installed).

### SEC-07 & SEC-04 Verification Record (2026-12-27)
- **SEC-07 & SEC-04 Regression (`tests/sec07_sec04_security_regression.test.ts`):** **5/5 PASS** (4-role independent verification: `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER`).
- **Regression Totals (Disposable Temp DB):** `batch2_auth_matrix.test.ts` (`33/33`), `g8_2` (`14/14`), `g8_3` (`15/15`), `g8_4` (`8/8`), `v1_expansion_domain_lifecycle.test.ts` (`5/5`), `v1_expansion_db_integration.test.ts` (`5/5`).
- **TypeScript (`tsc --noEmit --incremental false`):** **EXIT 0**
- **Focused ESLint:** **EXIT 0** (`0` errors; `1` pre-existing `react-hooks/set-state-in-effect` warning in `GlobalSearchModal.tsx`).
- **Open Blocker:** External credential rotation for accounts/environments historically tied to `e1d41af` remains required before historical exposure is neutralized.

### Database Backup & Disaster Recovery Drill (2026-12-27)
- **Backup & Restore Drill (`tests/backup_restore_drill.test.ts`):** **7/7 PASS** (SQLite Online Backup API on disposable `dev.db` copy, SHA-256 verification, lockfile & storage fail-safe, staged Prisma restoration + relationship checks, corruption/tamper/missing rejection, retention & last-known-good preservation).
- **Canonical DB Invariance:** `prisma/dev.db` untouched (`SHA-256 = 031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`).
- **Awaiting Institutional Approval:** Production backup schedule activation, off-device backup storage target, and formal RPO/RTO ratification.
