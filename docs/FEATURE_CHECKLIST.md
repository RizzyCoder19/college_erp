# CampusOS Master Feature Checklist

**Branch:** `test/workflows`  
**Status Legend:**
- `VERIFIED`: Tested on screen in a real browser (isolated Chrome/Playwright harness or verified browser session) with DB/server checks.
- `UNTESTED`: Implemented in source (often with unit/DAL/integration tests), but not yet verified end-to-end on screen in the browser.
- `BROKEN`: Present in source or UI, but fails acceptance or has a known defect.
- `MISSING`: Not yet implemented in the current codebase.

**Architectural & Scope Boundaries:**
- **Principal** = `SYSTEM_ADMIN`; **HOD** = `ACADEMIC_ADMIN` (e.g., Khushali Sharma), with programme/department scope derived from their own account/staff record — never a shared hardcoded list.
- **Excluded Modules:** Library, Hostel, Transport.
- **Infrastructure Constraints:** No Elasticsearch or separate vector database (use PostgreSQL + `pg_trgm` + `pgvector`). Redis only if measured bottlenecks require it.

---

## 1. Logins & Authentication

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Sign in with email & password (rate-limited, scrypt hash, HTTP-only session cookie) | All Roles | VERIFIED | `src/lib/actions/auth.ts`, `src/lib/auth/password.ts`, `tests/workflow_journey_1.test.ts`–`4`, `tests/g18_2_r1_security.test.ts` |
| Create single student login from student profile (one-time temp password, hashed) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` (scoped) | VERIFIED | `StudentDossierView.tsx`, `src/lib/actions/auth.ts`, `tests/workflow_journey_1.test.ts`, `tests/student_login_provisioning.test.ts` |
| Reset student password & revoke active sessions | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` (scoped) | VERIFIED | `tests/workflow_journey_1.test.ts`, `src/lib/auth/session.ts` (`revokeAllUserSessions`) |
| Deactivate / reactivate student login & block deactivated sign-in | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` (scoped) | VERIFIED | `tests/workflow_journey_1.test.ts` (checks `isActive=false`, `revokedAt!=null`, rejected login) |
| Bulk student login provisioning | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | MISSING | No bulk student login generator or credential export UI/action exists. |
| Forced first-login password change (`mustChangePassword`) | `STUDENT_VIEWER`, Staff | MISSING | Not present in `prisma/schema.prisma` (`UserAccount`) or login flow (`src/lib/actions/auth.ts`). |
| Staff account provisioning & password reset | `SYSTEM_ADMIN` | UNTESTED | `adminResetStaffPasswordAction` in `src/lib/actions/auth.ts`; not in browser journey suite. |

---

## 2. Students & Admissions

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Create & enrol student manually with real division loading & no mock fallback | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `StudentFormModal.tsx`, `tests/workflow_journey_1.test.ts`, `tests/loading_stale_enrolment.test.ts` |
| Filter student directory by real divisions (`divisionId`), reset on programme/semester change | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `StudentsView.tsx`, `tests/students_division_filter.test.ts` |
| View student 360° dossier | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `StudentDossierView.tsx`, `tests/workflow_journey_1.test.ts` |
| Upload & verify student profile photos | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `/api/students/[id]/photo` route & `StudentProfilePhoto` model exist; not covered in browser journeys. |
| Admissions funnel: applicant registration, duplicate detection, document tracking | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `AdmissionsFunnelPanel.tsx`, `src/lib/dal/admissionsRepository.ts`, `tests/v1_expansion_db_integration.test.ts` |
| Admissions one-time transactional conversion to Student & Enrolment (capacity checked) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | Covered at DAL/transaction level in `tests/all_routes_division_capacity.test.ts` & `tests/v1_expansion_db_integration.test.ts`; not yet in browser journey. |
| Cohort progression, division transfer & `Division.maxCapacity` enforcement across all routes | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | Enforced transactionally (`tests/all_routes_division_capacity.test.ts`, `tests/import_division_capacity.test.ts`); not yet in browser journey. |

---

## 3. Faculty & Academics

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Manage faculty records & view faculty dossiers | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `src/app/modules/faculty/[id]/page.tsx`, `src/lib/dal/facultyRepository.ts` |
| Manage academic years, programmes, semesters, divisions & subjects | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `src/lib/dal/academicRepository.ts`, `tests/g18_1_programme_compatibility.test.ts` |
| Create & manage teaching assignments and faculty workload | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `tests/workload_service.test.ts`, `tests/g8_3_faculty_assignment_timetable_portal_integration.test.ts` |

---

## 4. Timetable, Attendance & Leave

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Provision conflict-free timetable slot | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `tests/workflow_journey_2.test.ts`, `tests/timetable_workspace.test.ts` |
| Faculty records & finalizes attendance; student sees attendance in portal | `FACULTY_MEMBER`, `STUDENT_VIEWER` | VERIFIED | `FacultyPortalView.tsx`, `StudentPortalView.tsx`, `tests/workflow_journey_2.test.ts` |
| Admin attendance: clear stale cohort on switch, disable submit while loading, reject semester mismatch | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `AttendanceView.tsx`, `attendanceRepository.ts`, `tests/loading_stale_attendance.test.ts` |
| Attendance amendments (post-finalization audit) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `amendAttendanceRecordAction` in `src/lib/actions/attendance.ts`; not in browser journey. |
| Leave submission, overlap check, role-scoped approvals (HOD/Admin), TopBar bell & applicant popup alerts | `STUDENT_VIEWER`, `FACULTY_MEMBER`, `ACADEMIC_ADMIN`, `SYSTEM_ADMIN` | UNTESTED | Backend/action tests pass in `tests/leave_alerts_help_support.test.ts`; browser UI not yet in journey suite. |

---

## 5. Examinations & Results

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Faculty marks entry (draft & submit), clear stale roster, disable actions while loading | `FACULTY_MEMBER` | VERIFIED | `FacultyGradingWorkspace.tsx`, `tests/workflow_journey_3.test.ts`, `tests/loading_stale_marks.test.ts` |
| HOD moderation & division batch approval (HOD blocked from publishing) | `ACADEMIC_ADMIN` | VERIFIED | `ExaminationsView.tsx`, `tests/workflow_journey_3.test.ts` |
| Official compilation (gated by approved policy), semester result approval & Principal publication | `SYSTEM_ADMIN` | VERIFIED | `ExaminationsView.tsx`, `resultCompilationService.ts`, `tests/workflow_journey_3.test.ts`, `tests/results_policy_and_approval.test.ts` |
| Student sees only own published results in Student Portal | `STUDENT_VIEWER` | VERIFIED | `tests/workflow_journey_3.test.ts` |
| Read-only Policy Drawer showing active approved policy or `"No approved policy"` | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `ExaminationsView.tsx`, `tests/examinations_policy_drawer.test.ts` |
| Disable Publish when no approved unpublished dossiers exist | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `ExaminationsView.tsx` (`#exam-publish-results-btn`) |
| Post-publication result amendment audit | `SYSTEM_ADMIN` | UNTESTED | `amendStudentResultAction` in `src/lib/actions/examinations.ts`; not in browser journey. |
| Visual progress bar showing the next step in the exam workflow | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | MISSING | No step-by-step progress bar component exists in `ExaminationsView.tsx`. |

---

## 6. Fees & Finance (Decisions D01–D10)

| User Task / Technical Control | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Student fee ledger search: clear stale ledger, disable search while loading, ignore late responses | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `FinanceView.tsx`, `tests/loading_stale_finance.test.ts` |
| Integer-paise arithmetic (`toPaise` / `fromPaise` / `sumPaise`) | System | UNTESTED | Implemented with `Number`-based paise helpers over `Float` DB columns (`src/lib/dal/feeRepository.ts`); `BigInt` / exact-money DB columns (D08) not yet migrated. |
| Sequential invoice & receipt numbering, duplicate payment reference protection, basic audit | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | Implemented in `src/lib/dal/feeRepository.ts`, `tests/fc3_finance_calendar_placements_integrity.test.ts`. |
| **D01** Billing identity snapshot on historical invoices | System | MISSING | `docs/G5_5_4_OWNER_DECISION_REGISTER.md` — awaiting owner approval; invoices still link to live student/structure labels. |
| **D02** Historical invoice field provenance / evidence | System | MISSING | Awaiting owner approval (`G5_5_4_OWNER_DECISION_REGISTER.md`). |
| **D03** Legacy monetary conversion exception register | System | MISSING | Awaiting financial owner approval (`G5_5_4_OWNER_DECISION_REGISTER.md`). |
| **D04** Fail-closed atomic audit & rejected-attempt logging | System | UNTESTED | Partial (payment/cancel write audit; rejected attempts may leave no audit). |
| **D05** Overdue policy (timezone, inclusive due date, automatic transitions) | System | MISSING | Awaiting financial owner decision. |
| **D06** Invoice reissue policy (no-reissue preserved) | `SYSTEM_ADMIN` | UNTESTED | Unique `(studentId, feeStructureId)` enforced; no-reissue preserved. |
| **D07** Payment allocation, refunds & **payment reversal** | `SYSTEM_ADMIN` | MISSING | Single-invoice receipts work; split allocation, refunds & **reversals** are missing. |
| **D08** Exact-money architecture (`BigInt` / 64-bit integer paise DB columns) | System | MISSING | Currently `Float` columns with `Number` paise helpers. |
| **D09** Durable idempotency keys & provider-verified concurrency serialization | System | MISSING | Partial unique constraints; durable request-result key table not yet implemented. |
| **D10** Financial migration & reconciliation runbook | Operations | MISSING | Awaiting prior D01–D09 gates and PostgreSQL validation. |

---

## 7. Institutional Operations & Self-Service

| User Task | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Notices: programme-scoped draft, publish, TopBar bell, intended vs out-of-scope isolation | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `STUDENT_VIEWER` | VERIFIED | `tests/workflow_journey_4.test.ts` |
| Help & Support: role-defaulted guide filter, persistent ticketing, internal notes hidden from students | All Roles | UNTESTED | Backend/actions verified in `tests/leave_alerts_help_support.test.ts`; not yet in browser journey. |
| Academic calendar events | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER`, `STUDENT_VIEWER` | UNTESTED | `src/lib/dal/calendarRepository.ts`, `tests/fc3_finance_calendar_placements_integrity.test.ts` |
| Facilities & resource bookings / maintenance | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `src/lib/dal/facilitiesRepository.ts`, `tests/fc3_finance_calendar_placements_integrity.test.ts` |
| Placements (employers, drives, student applications) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `STUDENT_VIEWER` | UNTESTED | `src/lib/dal/placementsRepository.ts`, `tests/fc3_finance_calendar_placements_integrity.test.ts` |
| Governance & Settings (academic policy registry, system health) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | `src/lib/dal/policyRepository.ts`, `src/lib/actions/settings.ts` |
| Reports & formula-safe CSV exports | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER` | UNTESTED | `tests/fc1_reports_register_enrolment_integrity.test.ts`, `tests/g8_4_cross_module_reporting_dashboard_reconciliation.test.ts` |
| Bulk imports with private staging, preview, validation & managed worker recovery | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | UNTESTED | Covered by `tests/g19_3_*` through `tests/g19_8_managed_worker.test.ts`; not yet in browser journey. |

---

## 8. Product, AI Assistant & UI

| Item | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Student & Faculty Portals (dedicated self-service tabs & navigation) | `STUDENT_VIEWER`, `FACULTY_MEMBER` | VERIFIED | `tests/workflow_journey_1.test.ts`–`3`, G.8.6 owner confirmation |
| Unified global search bar (`Ctrl+K`, student search excludes employee IDs) | All Roles | UNTESTED | `GlobalSearchModal.tsx`, `tests/sec07_sec04_security_regression.test.ts` |
| "Needs your attention" home / dashboard summary | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN`, `FACULTY_MEMBER` | UNTESTED | `getV1OperationalSummaryAction` in `src/lib/actions/v1Operations.ts` |
| Combined student profile (dossier + login provisioning + ledger + docs) | `SYSTEM_ADMIN`, `ACADEMIC_ADMIN` | VERIFIED | `StudentDossierView.tsx`, `tests/workflow_journey_1.test.ts` |
| AI Assistant (permission-scoped, guides via `pgvector`, escalation to reception, confirmation before actions) | All Roles | MISSING | No AI assistant, `pgvector` embeddings, or chat action confirmation exists in `src/`. |
| UI: Navy & crimson glass style, official logo, faculty profile cards, readable charts, campus hero hover, custom search bar | All Roles | UNTESTED | Visual design implemented across `src/components/`; not systematically audited on mobile + desktop post-G.20A. |
| UI: Mobile responsiveness & zero `"demo"` wording (drafts/specimens stay marked) | All Roles | BROKEN / UNTESTED | `Footer` / login / banners still contain `"Demonstration Environment"` / demo wording in places; mobile audit incomplete (`tests/portal_viewports.test.ts` covers portals only). |

---

## 9. Operations & Production Readiness

| Item | Role(s) | Status | Evidence / Notes |
| --- | --- | --- | --- |
| PostgreSQL production provider & migration cutover | Operations | UNTESTED / BLOCKED | `prisma/schema.prisma` targets `sqlite` (`env("DATABASE_URL")`); staging rehearsal documented (`G17_*`), live PG cutover pending Fees D01–D10. |
| PostgreSQL `pg_trgm` trigram search | Operations | MISSING | Not configured until PostgreSQL migration. |
| Private file staging outside repo (`CAMPUSOS_IMPORT_STORAGE_DIR`) | Operations | UNTESTED | Implemented in `src/lib/services/privateImportFileStaging.ts` & tested in `tests/g19_4_private_staging.test.ts`. |
| Automatic off-device backups & restore drill | Operations | UNTESTED | Scripts exist & WAL/restore drills pass (`tests/backup_restore_drill.test.ts`, `tests/backup_wal_mode_drill.test.ts`); automated off-device schedule not provisioned. |
| Monitoring, HTTPS, secrets rotation, rollback runbook, named maintenance owner | Operations | MISSING / UNTESTED | Secrets validation exists (`envValidation`), external credential rotation & production HTTPS/monitoring/owner assignment pending deployment. |

---

## 10. Classification of `tests/` Files

| Category | Files | Purpose |
| --- | --- | --- |
| **Mandatory (`npm test` via `scripts/run_stage_tests.mjs`)** | `stage1_access_regression.test.ts`, `g18_2_authenticated_acceptance.ts`, `g18_2_r1_security.test.ts`, `import_division_capacity.test.ts`, `all_routes_division_capacity.test.ts`, `leave_alerts_help_support.test.ts`, `student_login_provisioning.test.ts`, `results_policy_and_approval.test.ts` | Core RBAC, isolation, capacity, leave/help, student login & policy unit/DB gates. |
| **Browser (`npm run test:browser` + stale/loading suites)** | `students_division_filter.test.ts`, `examinations_policy_drawer.test.ts`, `workflow_journey_1.test.ts`, `workflow_journey_2.test.ts`, `workflow_journey_3.test.ts`, `workflow_journey_4.test.ts`, `loading_stale_attendance.test.ts`, `loading_stale_marks.test.ts`, `loading_stale_enrolment.test.ts`, `loading_stale_finance.test.ts`, `portal_viewports.test.ts` | End-to-end production-build Chrome CDP tests against isolated temp DBs. |
| **Domain / Feature Regression (Run as needed / targeted)** | `batch2_auth_matrix.test.ts`, `batch3_integration_journeys.test.ts`, `fc1_reports_register_enrolment_integrity.test.ts`, `fc2_notices_exams_integrity.test.ts`, `fc3_finance_calendar_placements_integrity.test.ts`, `sec07_sec04_security_regression.test.ts`, `backup_restore_drill.test.ts`, `backup_wal_mode_drill.test.ts`, `g18_1_programme_compatibility.test.ts`, `g18_2_r2_dashboard_scope.test.ts`, `g19_1_bulk_import_reliability.test.ts`, `g19_3_import_foundation.test.ts`, `g19_3_separate_process.test.ts`, `g19_4_private_staging.test.ts`, `g19_5_import_preview.test.ts`, `g19_6_import_processing.test.ts`, `g19_7_import_workspace.test.ts`, `g19_8_legacy_schema_preview.test.ts`, `g19_8_managed_worker.test.ts`, `workload_service.test.ts`, `timetable_attendance_bridge.test.ts`, `timetable_workspace.test.ts`, `v1_expansion_domain_lifecycle.test.ts`, `v1_expansion_db_integration.test.ts` | Targeted module, security, backup, and bulk-import worker tests. |
| **Historical (Milestone-specific)** | `g6_3_core_integrity.test.ts`, `g6_3_authenticated_actions.mjs`, `g6_3_fixture.py`, `g6_4_examination_lifecycle.test.ts`, `g6_5_academic_workflow.test.ts`, `g7_1_policy_summary.test.ts`, `g8_1_timetable_attendance_integration.test.ts`, `g8_2_student_enrolment_portal_integration.test.ts`, `g8_3_faculty_assignment_timetable_portal_integration.test.ts`, `g8_4_cross_module_reporting_dashboard_reconciliation.test.ts`, `g11_demo_db_and_bulk_import.test.ts` | Early milestone verification scripts preserved for audit trail. |
| **Helpers / Fixtures** | `helpers/browserHarness.mjs`, `g18_2_browser.mjs`, `g18_2_fixture.py`, `g18_2_r1_fixture.py`, `g19_3_worker_process_child.ts` | Shared test harnesses and fixture generators. |

---

## 11. Recommended Finishing Order

1. **Fees & Finance Closure (D01–D10) — MUST precede PostgreSQL migration:** Finalize institutional owner decisions (D01–D07, D09–D10), implement invoice snapshots, payment reversal/refund workflow, durable idempotency keys, and `BigInt`/integer-paise DB columns (D08).
2. **PostgreSQL & Search Migration:** Migrate `prisma/schema.prisma` to PostgreSQL, enable `pg_trgm` for search, rehearse full SQLite-to-PostgreSQL data migration with exact-money reconciliation, and verify locking/concurrency.
3. **Operations & Production Hardening:** Provision automated off-device backups + restore drills, HTTPS, external secret rotation, monitoring/alerting, rollback runbook, and a named maintenance owner.
4. **Remaining ERP Gaps & UI Polish:** Add bulk student login provisioning, forced first-login password change, examination workflow progress bar, remove remaining `"Demonstration Environment"` wording, and complete mobile viewport acceptance.
5. **AI Assistant (Last):** Add permission-scoped AI assistant using PostgreSQL `pgvector` for guides, reception escalation, and explicit user confirmation before any write action.
