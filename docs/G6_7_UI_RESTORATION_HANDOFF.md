# G.6.7 — UI restoration handoff for Antigravity

## Purpose and evidence standard

The user will restore the interface in Antigravity. This handoff records the reported issues and compares them with available source, historic reports and saved screenshots. It does not claim a fresh visual inspection of the running page. No current browser screenshot or recording from this task was supplied in the repository.

The supported reference chain includes the G.3.5.7 animated institutional search, G.3.5.8 Liquid Glass and tactile component system, G.3.6.0 Students, G.3.6.3 Timetable, G.3.6.4 Examinations, G.3.6.5 Notices, G.3.6.9 Finance, G.3.6.10–13 module experiences, G.3.6.14 dashboard, G.3.7.10 light institutional dashboard, and G.3.7.11 dashboard precision corrections. Several reports explicitly say screenshot QA was not run, so written specifications must not be treated as fresh screenshot proof.

## Regression inventory

| Severity | Area | Current source and evidence | Expected behavior supported by evidence | Backend state | Antigravity action |
| --- | --- | --- | --- | --- | --- |
| HIGH, reported; visual confirmation pending | Buttons and visual hierarchy | `src/components/ui/tactile/TactileButton.tsx` maps four variants to shared classes. G.3.5.8 documents navy, red and glass tactile controls. Current task reports color and hierarchy degradation, but no current screenshot is in the workspace. | Preserve clear primary, secondary, glass and destructive hierarchy, size, hover, focus and disabled states under the established navy/red Liquid Glass system. | Action and permission behavior is separate from the shared button styling. | Compare current controls against G.3.5.8 tokens and saved G.3.6 module screenshots. Restore shared tokens/variants only where a visible mismatch is confirmed. Keep disabled and pending states legible. |
| HIGH, reported; location confirmation pending | Drawers and overlays | Current Timetable detail uses a right-side drawer (`src/components/modules/timetable/TimetableView.tsx`, `fixed ... justify-end`). The historic G.3.6.3 screenshot `g363_timetable_session_detail.png` also shows a right drawer. Student and faculty detail dialogs currently center (`StudentDetailModal.tsx`, `FacultyDetailModal.tsx`). | Timetable's recorded design remains a side drawer. Historical evidence for converting every student/faculty central detail modal into a drawer was not found in reviewed material. | Existing details/actions remain wired in their components. | Identify the exact reported panel by screenshot before moving it. Keep confirmed forms and confirmation dialogs modal. Restore a drawer only when the relevant historic screen supports it. |
| HIGH, reported; current code preserves interaction | Timetable grid | `TimetableView.tsx` owns selected-entry state and renders the right drawer. `TimetableMatrixGrid.tsx` filters entries, computes day layouts and calls `onSelectEntry` from slot buttons. G.3.6.3 documents weekly grid, filters, navigation, detail actions and mobile day view. Saved references include `g363_timetable_weekly_desktop.png`, `g363_timetable_weekly_mobile.png` and `g363_timetable_session_detail.png`. | Clicking a slot should select that slot and expose its details in the side drawer while maintaining shared grid alignment, week/day navigation and current filters. | Create, update, cancel, workload and query contracts are implemented in the current module. | Compare current click, hover, selected and drawer states with the G.3.6.3 screenshots. Keep timetable repository/action behavior intact. No source regression in drawer positioning was found in this read-only pass. |
| HIGH, performance and presentation review | Students | `src/components/modules/students/StudentsView.tsx` loads all authoritative pages in sequence at 100 records/page, then filters in the client. For 389 preview students this is four page calls before loading clears. It maps the filtered list for both desktop and mobile representations. Current source uses Liquid Glass KPIs, filters, a dense table and mobile cards. G.3.6.0 has directory, search/filter and dossier screenshots. | Keep the documented readable table, consistent filters and mobile cards, with responsive parity. Show useful content while later records load and avoid excessive duplicated DOM work. | Student actions, repositories, mapping, dossier, documents and progression remain connected. | Restore the reported presentation against G.3.6.0 captures. In a separate approved frontend/performance pass, progressively render or paginate data and avoid mounting both full list representations simultaneously. Preserve server-side scope and reconciliation fail-closed behavior. |
| MEDIUM, performance and presentation review | Faculty & Staff | `src/components/modules/faculty/FacultyView.tsx` also fetches the complete paginated directory, then departments, with client filtering. The workspace identity provider and module each fetch the current user separately. For 36 preview staff the list is one page. Desktop and mobile representations both map the filtered list. | Preserve the documented faculty directory, portrait/profile identity, filters and actions. No exact historical screenshot proving a different drawer behavior was established for the directory. | Faculty repository, dossier, profile photos and actions remain wired. | Restore appearance only from confirmed faculty directory/profile evidence. Share identity state when safe and measured, and avoid parallel full table/card trees while keeping the mobile layout. |
| MEDIUM, confirmation required | Search | `AnimatedSearchBar.tsx`, `TopBar.tsx` and `GlobalSearchModal.tsx` retain the G.3.5.7 ambient navy/red glow, pointer interaction, keyboard operation and contextual result flow. The historical report states pointer movement does not cause React rerenders. Current report of changed appearance has no paired screenshot. | Keep branded animated search with keyboard access and clear results. | Search remains server-action backed; no search service replacement is recommended. | Compare resting, focus, open, results and mobile states with G.3.5.7 screenshots. Keep the established interaction and avoid changing result contracts. |
| MEDIUM, reported; visual proof pending | Dashboard and charts | G.3.6.14 documents the Institutional Command Centre. G.3.7.10 documents the light Liquid Glass command dashboard, KPI hierarchy, Treasury and programme charts. G.3.7.11 records precise chart colors and greeting reveal. G.3.7.11 itself reports screenshot QA NOT RUN. G.6.6 changed dashboard image sizes only. | Preserve the light command centre, real values, precision Treasury axes and series colors, programme views and intentional greeting motion described in the later reports. | Dashboard reads live repository data; G.6.6 changed no chart calculations or layout. | Confirm current screenshots against G.3.7.10–11 and the saved G.3.6.14 evidence. Keep chart data and click targets connected. Verify greeting LCP image treatment. |
| LOW, image warning verified; visual confirmation pending | Shell, sidebar and logo | G.3.7.10 records the light shell and persistent navy sidebar. Preview log reports `/images/rpihm-logo-transparent.webp` with `fill` but no `sizes`. | Maintain shell contrast, branded logo scale and navigation hierarchy. | Navigation and route authorization remain in place. | Check logo crop and size. Supply responsive image sizes only after confirming the actual layout. Avoid changing shell structure while module restoration proceeds. |
| LOW, warning verified | Dashboard hero image | Preview log reports `/images/campus-illuminated-sign.png` detected as LCP without eager loading. G.3.7.11 intended a subtle hover reveal. | Keep the established greeting appearance and reveal. Load the above-fold hero promptly where browser trace confirms it is LCP. | Image is an existing local asset. | Inspect a real browser LCP trace, then adjust Next Image preload/eager behavior without changing layout or motion. |
| LOW, no regression established | Other modules | G.3.6.4 Examinations, G.3.6.5 Notices, G.3.6.9 Finance, G.3.6.10–13 and later G.4–G.6 reports document distinct designs and functioning action/repository layers. Notices has a right reading pane plus a central printable circular modal. | Retain each module's own information structure, confirmation dialogs and backend-linked actions. | Examinations, Finance, Facilities, Placements, Notices, Calendar and Reports retain current services/actions. Module-specific acceptance is incomplete in several areas. | Request current screenshots for any alleged regression. Restore visual defects only; do not replace services, action contracts, permission gates or validated workflows. |

## Specific answers for the reported issues

### Buttons

The reusable tactile button remains in source with `primary`, `secondary`, `glass` and `destructive` variants. Styles are shared through CSS classes. The historical report defines these roles, but the current perceived colors and states cannot be confirmed without a current screenshot. Begin with shared classes and token overrides before touching individual button markup.

### Drawers and overlays

Timetable details are still positioned at the right edge in current source, and the saved G.3.6.3 detail screenshot confirms that this was the intended timetable behavior. Student and faculty profile detail overlays are central dialogs in current source. The inspected reports show dedicated student dossier pages and module-specific dialogs, but do not establish that those detail dialogs were previously side drawers. Confirm exact screens before converting them. Notices intentionally combines a right reading pane with a central printable document modal.

### Timetable

The weekly grid's slot-selection handler remains connected to selected-entry state, and the selected entry renders its side panel. The pure layout code computes shared time bounds and overlap positions. A visual or interaction regression could still exist in runtime, but it is not demonstrated by the code inspected. Use the G.3.6.3 weekly and drawer screenshots as references and inspect click/close/edit/cancel behavior during restoration.

### Students

The data path still uses authenticated actions and repositories. The strongest evidenced pressure is the client fetch strategy: all 389 records are requested through four sequential page actions, local search/filtering follows, and both responsive representations are mounted. The page should remain functional while later data arrives and should avoid duplicate desktop/mobile row trees. Do not remove server-side authorization or the full-record reconciliation checks used before destructive local-storage pruning.

### Faculty

The directory still uses the faculty action, mapper, repository, profile links and role-guarded mutation actions. The directory has one all-record page for the current preview size. It repeats a small user identity request already made by the shared shell. Profile presentation, portrait crop, filter clarity and loading behavior need current screenshot confirmation.

### Search

The search system retains the implemented visual and interaction features documented in G.3.5.7. The report identifies no verified regression in its code path. Compare actual idle/focused/open states before changing it.

### Remaining modules

G.3.6 reports provide specific references for Academics, Attendance, Timetable, Examinations, Notices, Finance, Placements, Facilities, Calendar and Settings. Current source keeps these as independently routed module views behind the shared navigation. No current screenshots were inspected for those routes, so the reports are references, not proof of present visual acceptance.

## Restoration order

1. Capture current dashboard, shell and representative module screenshots at desktop and mobile sizes. Compare against the saved G.3.6 and G.3.7 artifacts.
2. Confirm which reported central overlays were historically side drawers. Restore only evidenced panels.
3. Restore shared button tokens and search states.
4. Restore timetable interaction and layout details against G.3.6.3.
5. Restore Students and Faculty presentation. Address paginated loading and responsive duplicate trees without weakening server authorization or workflow validation.
6. Review remaining modules against their own G.3.6 references.
7. Validate actual clicks, filters, detail actions, browser errors and responsive overflow while keeping the active isolated preview database.

## Backend behavior to preserve

- Server-side permission checks in the existing actions.
- Student and Faculty repositories, pagination metadata, record mappers and fail-closed reconciliation checks.
- Timetable academic-year filters, weekly/faculty/room/workload views and create/update/cancel server actions.
- Finance integer-paise calculations, invoice and receipt workflows.
- Examination, attendance, notices, facilities, placement, report and export services.
- G.6.6 request-scoped React cache, assessment batching, attendance grouped ledger reads, notice rollback and asynchronous list controls.

Any visual restoration should reuse these current application data paths. Keep the observed development compile time separate from warm authenticated page rendering when timing the restored screens.
