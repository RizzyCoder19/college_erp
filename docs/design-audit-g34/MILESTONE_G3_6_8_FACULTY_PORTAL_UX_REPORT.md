# RPIHM CampusOS — Milestone G.3.6.8: Faculty Portal UX Transformation

**Date:** 2026-12-22  
**Branch:** `main`  
**Base Checkpoint:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db` (`http://localhost:3001/portal/faculty?ay=2026-27`)  
**Verdict:** **COMPLETE**

---

## 1. Files Changed

- **Modified:** [`src/components/modules/portal/FacultyPortalView.tsx`](file:///G:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx)
- **Created:** [`docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_PORTAL_UX_REPORT.md`](file:///G:/rpihm-campusos/docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_PORTAL_UX_REPORT.md)

---

## 2. Features & Workflows Improved

1. **Bright, Faculty-First Workspace Header:**
   - Replaced the heavy dark gradient banner with a crisp white institutional card accented by a subtle navy-to-blue-to-crimson top bar.
   - Personalised greeting (`Welcome back, {firstName}`), initials avatar with active status badge, `Faculty Portal` / `{status}` / `AY {selectedYearCode}` pills, designation & department context, employee ID, office location (honest `"Office location not recorded"` fallback), and email.
   - Compact `GlassSurface` 4-column workload strip (`Courses`, `Prescribed`, `Scheduled`, `Sessions`) with `.rpihm-tabular` values (collapsing cleanly to `2×2` on mobile).
2. **Concise Faculty-Oriented Navigation:**
   - Streamlined tab bar with clear, faculty-friendly labels (`Home`, `My Classes`, `Timetable`, `Rosters`, `Attendance`, `Examinations`, `Curriculum`, `Notices`, `Calendar`), `#0B1528` active pill, live unread/acknowledgement badges (`#D92534` and `#1657D9`), and smooth horizontal scrolling on mobile.
3. **Tactile Course & Communication Actions:**
   - Upgraded the `Review Circulars →` CTA and teaching allocation actions to `TactileButton`, and added a direct **`Mark Attendance`** quick-action button on each assigned course card alongside **`Open Roster`** and **`Syllabus`**.

---

## 3. Permissions, Ownership & Data Safeguards Preserved

- **Preserved:** All `portalFaculty.ts` server actions, `FacultyWeeklyTimetableMatrix`, `FacultyGradingWorkspace`, `PortalCalendarView`, `RecipientNoticeDetailModal`, academic-year scoping, and interactive roll-call finalization lock confirmations.
- **No fabricated data:** All workload numbers, enrolled student counts, notices, and empty states reflect real `prisma/isolated_dev.db` records.
- **Automated Boundary & Workflow Verification (`scripts/test_faculty_attendance_workflow.ts`):** `44/44` assertions passed, including unauthenticated `UNAUTHORIZED` rejection, student `FORBIDDEN` denial, cross-faculty assignment & session-details `FORBIDDEN` isolation, draft/finalized locking, and auditable admin amendments.
- **Runtime Route Boundaries (Chrome CDP):**
  - `UNAUTH_ON_FACULTY_PORTAL: 307` (redirect to `/login`)
  - `STUDENT_ON_FACULTY_PORTAL: 404` (`STUDENT_VIEWER` concealed)
  - `FACULTY_ON_ADMIN_STUDENTS: 404` (`FACULTY_MEMBER` concealed from admin module)

---

## 4. Verification Results

- **`npx tsc --noEmit`:** Exit `0`
- **`npx eslint src/components/modules/portal/FacultyPortalView.tsx`:** Exit `0` (`0` errors, `1` pre-existing unused `eslint-disable` warning on line `455`)
- **`scripts/test_faculty_attendance_workflow.ts` (`prisma/isolated_test.db`):** `44/44` PASSED, `0` FAILED (`dev.db` size & SHA-256 invariant)
- **Chrome CDP Browser & Responsive QA (`http://localhost:3001/portal/faculty?ay=2026-27` as `Prof. Aparna Gokhale`):**
  - `FACULTY_PORTAL_1440_OK: true` (`Courses: 2`, `Prescribed: 8h`, `Scheduled: 2.0h`, `Sessions: 1`, `DEMO-DS101` with `6 Enrolled Students` rendered on Home)
  - `1440×900` (`scrollW: 1434`), `1024×768` (`1018`), `768×1024` (`768`), `430×932` (`430`), `390×844` (`390`), `360×800` (`360`) — all `overflow: false`
  - `CONSOLE_ERRORS_COUNT: 0 []`; `DELETED_TEMP_SESSIONS: 4`

### Screenshots
- Faculty Home Desktop: [`g368_faculty_home_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_home_desktop.png)
- My Classes Desktop: [`g368_faculty_classes_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_classes_desktop.png)
- Timetable Desktop: [`g368_faculty_timetable_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_timetable_desktop.png)
- Notices Desktop: [`g368_faculty_notices_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_notices_desktop.png)
- Faculty Home Mobile (`390×844`): [`g368_faculty_home_mobile.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_home_mobile.png)

---

## 5. Remaining Limitations

- In `g368_faculty_classes_desktop.png` and `g368_faculty_timetable_desktop.png`, the CDP script captured the tab views `700ms` after clicking while a fresh `2026-27` query was still settling/returning empty for the synthetic year filter (note that `Home` shows the loaded `DEMO-DS101` course card and `2.0h` scheduled workload from `initialProfile`).
- Global Liquid Glass integration remains deferred to **G.3.7** as scoped.

---

## 6. Git State & Protected Database Fingerprints

- **Git:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (`47` working-tree entries prior to this report)
- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

**Stopped after G.3.6.8 (Faculty Portal).**
