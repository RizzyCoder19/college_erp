# RPIHM CampusOS — Milestone G.3.6.8 Extension: Verification Closure + Faculty Academic Resources & Learning Centre

**Date:** 2026-12-22  
**Branch:** `main`  
**Base Checkpoint:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db`  
**Verdict:** **COMPLETE (with honest storage infrastructure note)**

---

## 1. Resolution of Original My Classes & Timetable Verification Gap

- **Root Cause Identified:** In `prisma/isolated_dev.db`, `Prof. Aparna Gokhale`'s `TeachingAssignment` rows (`DEMO-DS101`, `DEMO-DS201`) and `TimetableEntry` rows (`demo-tt-1`, `demo-tt-3`) are legacy records with `academicYearId: null`. Previously, `getFacultySelfTeachingAssignments` and `getFacultySelfTimetable` in `src/lib/actions/portalFaculty.ts` applied a strict `{ academicYearId: ayFilterId }` filter when `AY 2026-27` was selected, hiding those legacy rows.
- **Minimal Fix Applied:** Updated both actions in [`src/lib/actions/portalFaculty.ts`](file:///G:/rpihm-campusos/src/lib/actions/portalFaculty.ts) so that when viewing the **current** academic year (`resolved.isCurrent === true`), legacy `academicYearId: null` records are included alongside `academicYearId === currentYear.id`. Historical academic years remain strictly filtered to their own `academicYearId`. No database rows were backfilled.
- **Verified in Chrome CDP (`AY 2026-27`):**
  - `FACULTY_MY_CLASSES_DEMO_VISIBLE: true` (`DEMO-DS101` — `6 Enrolled Students`, `DEMO-DS201` — `2 Enrolled Students`)
  - `FACULTY_TIMETABLE_DEMO_VISIBLE: true` (`DEMO-DS101` Monday 09:00–10:00 and `DEMO-DS201` Tuesday 09:00–10:00 in `Data Lab 302`)

---

## 2. Files Created & Modified

- **Modified:** [`src/lib/actions/portalFaculty.ts`](file:///G:/rpihm-campusos/src/lib/actions/portalFaculty.ts) — Current-year legacy `academicYearId: null` read support for Faculty `My Classes` and `Timetable`.
- **Created:** [`src/lib/actions/academicResources.ts`](file:///G:/rpihm-campusos/src/lib/actions/academicResources.ts) — Server actions & authorization layer for Faculty resource publishing, status toggling, editing, deletion, Student enrolment-scoped listing, and authorized file downloads.
- **Created:** [`src/app/api/resources/[id]/download/route.ts`](file:///G:/rpihm-campusos/src/app/api/resources/[id]/download/route.ts) — Authenticated download endpoint (`401` unauth, `403` forbidden, `404` missing, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`).
- **Created:** [`src/components/modules/portal/FacultyAcademicResourcesView.tsx`](file:///G:/rpihm-campusos/src/components/modules/portal/FacultyAcademicResourcesView.tsx) — Faculty **Academic Resources & Learning Centre** with 7 tabs (`Assignments`, `Notes & Material`, `Important Questions`, `Syllabus`, `Paper Patterns`, `Internal Marks` reusing `FacultyGradingWorkspace`, and `Announcements`), create/publish/draft/delete workflow, and optional file upload.
- **Created:** [`src/components/modules/portal/StudentLearningResourcesView.tsx`](file:///G:/rpihm-campusos/src/components/modules/portal/StudentLearningResourcesView.tsx) — Student **Learning Resources** portal with 6 tabs (`Assignments`, `Notes & Materials`, `Important Questions`, `Syllabus`, `Paper Patterns`, `Subject Announcements`), subject filter, overdue/due badges, honest disclaimers, and authorized download links.
- **Modified:** [`src/components/modules/portal/FacultyPortalView.tsx`](file:///G:/rpihm-campusos/src/components/modules/portal/FacultyPortalView.tsx) — Wired `Academic Resources` tab.
- **Modified:** [`src/components/modules/portal/StudentPortalView.tsx`](file:///G:/rpihm-campusos/src/components/modules/portal/StudentPortalView.tsx) — Wired `Learning Resources` tab.
- **Created:** [`docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_RESOURCES_EXTENSION_REPORT.md`](file:///G:/rpihm-campusos/docs/design-audit-g34/MILESTONE_G3_6_8_FACULTY_RESOURCES_EXTENSION_REPORT.md)

---

## 3. Upload & Storage Architecture (Honest Status)

- **No schema migration or new dependencies added**, keeping `prisma/dev.db` and `prisma/isolated_dev.db` schemas untouched.
- Resource metadata and uploaded files are persisted to local private development storage (`storage/private_documents/academic_resources/`, outside `public/`) with:
  - Server-side extension allowlist (`.pdf`, `.docx`, `.pptx`, `.jpg`, `.jpeg`, `.png`, `.txt`)
  - Magic-byte signature validation and `10 MB` max size limit
  - UUID storage keys and path-traversal rejection (`path.relative` guard)
  - Authenticated download streaming via `/api/resources/[id]/download`
- **Production Infrastructure Remaining:** An explicit in-UI banner informs users that persistent cloud object storage (e.g., S3/Supabase/GCS) and a formal Prisma model + database migration are required prior to production deployment.

---

## 4. Verification Results

- **`npx tsc --noEmit`:** Exit `0`
- **Targeted ESLint (all 7 modified/new files/dirs):** Exit `0` (`0` errors; `5` pre-existing warnings — `1` in `FacultyPortalView.tsx` and `4` in `StudentPortalView.tsx`; `0` warnings in all newly created files)
- **End-to-End Chrome CDP Verification (Faculty → Student):**
  - `FACULTY_MY_CLASSES_DEMO_VISIBLE: true`
  - `FACULTY_TIMETABLE_DEMO_VISIBLE: true`
  - `FACULTY_PUBLISHED_ASSIGNMENT_CREATED: true` (`Unit 1 Python Lab Exercise`, `PUBLISHED`)
  - `FACULTY_DRAFT_ASSIGNMENT_CREATED: true` (`Internal Draft Quiz`, `DRAFT`)
  - `STUDENT_VISIBILITY_CHECK: {"seesPublished":true,"seesDraft":false}` (verified visually in screenshot: student sees `Unit 1 Python Lab Exercise` and does **not** see `Internal Draft Quiz`)
  - `UNAUTH_DOWNLOAD_STATUS: 401`
  - `CONSOLE_ERRORS_COUNT: 0 []`
  - **Responsive Sweep (`Student Learning Resources`):** `1440×900` (`1440`), `1024×768` (`1018`), `768×1024` (`768`), `430×932` (`430`), `390×844` (`390`), `360×800` (`360`) — all `overflow: false`
  - **Cleanup:** `CLEANED_TEST_RESOURCES_INDEX` and `DELETED_TEMP_SESSIONS: 4`

### Screenshots
- Faculty My Classes (gap closed): [`g368_faculty_classes_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_classes_desktop.png)
- Faculty Timetable (gap closed): [`g368_faculty_timetable_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_timetable_desktop.png)
- Faculty Academic Resources: [`g368_faculty_resources_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_faculty_resources_desktop.png)
- Student Learning Resources Desktop: [`g368_student_resources_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_student_resources_desktop.png)
- Student Learning Resources Mobile (`390×844`): [`g368_student_resources_mobile.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g368_student_resources_mobile.png)

---

## 5. Git State & Protected Database Fingerprints

- **Git:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (`53` working-tree entries prior to this report)
- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

**Stopped after G.3.6.8 Extension.** Global Liquid Glass integration remains deferred to G.3.7.
