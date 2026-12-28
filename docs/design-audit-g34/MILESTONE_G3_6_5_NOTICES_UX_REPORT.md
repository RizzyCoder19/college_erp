# RPIHM CampusOS — Milestone G.3.6.5: Institutional Notices UX Transformation

**Date:** 2026-12-21  
**Branch:** `main`  
**Base Checkpoint:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db` (`http://localhost:3001/modules/notices?ay=2026-27`)  
**Verdict:** **PROVISIONALLY COMPLETE** *(UI, TypeScript, ESLint, browser, responsive, RBAC, and DB integrity verified; legacy `isolated_test.db` script runs noted below)*

---

## 1. Files Changed

- **Modified:** [`src/components/modules/notices/NoticesView.tsx`](file:///G:/rpihm-campusos/src/components/modules/notices/NoticesView.tsx)
- **Modified:** [`src/components/modules/notices/NoticeDetailModal.tsx`](file:///G:/rpihm-campusos/src/components/modules/notices/NoticeDetailModal.tsx)
- **Created:** [`docs/design-audit-g34/MILESTONE_G3_6_5_NOTICES_UX_REPORT.md`](file:///G:/rpihm-campusos/docs/design-audit-g34/MILESTONE_G3_6_5_NOTICES_UX_REPORT.md)

---

## 2. Implemented Experiences & Interactions

1. **Institutional Communication Centre Header:**
   - Replaced the faded banner image with a crisp `#0B1528` navy / `#D92534` crimson header (`Institutional Communication Centre`, `AY {selectedYearCode}` via `useAcademicYear()`), a compact `GlassSurface` summary strip (`Published` + `Ack Required`), and `TactileButton` actions (`Refresh`, `New Notice Draft`).
2. **Real Metrics Strip:**
   - Preserved `getNoticeMetricsAction()` counts: `Published` (`5`), `Drafts` (`0`), `Ack Required` (`4`), `Archived` (`1`) with `.rpihm-tabular` typography and interactive status filtering.
3. **Discovery, Filtering & Sorting:**
   - Scrollable `13px` status tab strip (`All Notices`, `Published`, `Drafts`, `Archived`), `.rpihm-input-recessed` search input, Category/Priority/Audience filters, client-side **Sort By** (`Newest First`, `Oldest First`, `Urgency (Urgent First)`, `Title (A–Z)`), and working `Reset Filters` `TactileButton`.
4. **Master–Detail Feed & Focused Reading Pane:**
   - Unified card-based notice feed across desktop and mobile (no compressed desktop tables) with clear `URGENT` crimson accents, version badges, audience/author metadata, and direct `Read`, `Edit`, `Publish`, `Delete`, `Revise`, `Archive`, `Ack Report`, and `Revision History` actions.
   - Selecting any notice title opens a sticky right-hand desktop **Reading Pane** (`lg:col-span-7`) for comfortable inline reading without squeezing long circulars into a modal, alongside an `Open Official Circular View` button for the printable letterhead modal (`NoticeDetailModal`).
5. **Typography & Modal Polish:**
   - Upgraded `NoticeDetailModal.tsx` content prose to `15px` `leading-relaxed` and metadata grid to `13px`.

---

## 3. Preserved Functionality, Safeguards & Limitations

- **Preserved:** All `src/lib/actions/notices.ts` server actions, `NoticesRepository` / `NoticesService` contracts, RBAC gates, atomic sequential numbering, corrigenda lineage, archival justification, and the administrator exclusion rule for campus-wide acknowledgements.
- **No fabricated features:** Scheduled publishing and file attachments are not implemented in the underlying `InstitutionalNotice` workflow here and were not faked.
- **Legacy Test Script Limitations (`prisma/isolated_test.db`):**
  - `scripts/test_notices_workflow.ts` exited at preflight (`P3009`: pre-existing failed migration record `20261218010000_add_academic_lifecycle_and_master_audit` in `prisma/isolated_test.db`).
  - `scripts/test_stage_3b_portal_notices.ts` exited at fixture lookup (`Faculty actor resolved: undefined` in `prisma/isolated_test.db`).
  - Neither database migration history nor test fixtures were altered during this UI milestone.

---

## 4. Verification Results

- **`npx tsc --noEmit`:** Exit `0`
- **`npx eslint src/components/modules/notices/NoticesView.tsx src/components/modules/notices/NoticeDetailModal.tsx`:** Exit `0` (`0` errors, `0` warnings)
- **Chrome CDP Browser & Responsive QA (`http://localhost:3001/modules/notices?ay=2026-27`):**
  - `NOTICES_1440_OK: true`, `ARTICLES: 6`
  - `READING_PANE_OPENED: { openedPane: true, hasPane: true }`
  - `1440×900` (`scrollW: 1434`), `1024×768` (`1018`), `768×1024` (`768`), `430×932` (`430`), `390×844` (`390`), `360×800` (`360`) — all `overflow: false`
  - `STUDENT_ROLE_STATUS_ON_NOTICES: 404` (`STUDENT_VIEWER` concealed)
  - `CONSOLE_ERRORS_COUNT: 0 []`; `DELETED_TEMP_SESSIONS: 4`

### Screenshots
- Overview Desktop: [`g365_notices_overview_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g365_notices_overview_desktop.png)
- Reading Pane Desktop: [`g365_notices_reading_pane_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g365_notices_reading_pane_desktop.png)
- Official Circular Modal: [`g365_notices_detail_modal_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g365_notices_detail_modal_desktop.png)
- Filter & Sort (`Urgency`): [`g365_notices_filter_sort_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g365_notices_filter_sort_desktop.png)
- Mobile (`390×844`): [`g365_notices_mobile.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g365_notices_mobile.png)

---

## 5. Git State & Protected Database Fingerprints

- **Git:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (`41` working-tree entries prior to this report)
- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

**Stopped after G.3.6.5 (Institutional Notices).**
