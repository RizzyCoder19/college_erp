# RPIHM CampusOS — Milestone G.3.6.12: Calendar & Institutional Events Studio

**Date:** 2026-12-22  
**Branch:** `main`  
**Base Checkpoint:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db` (`http://localhost:3001/modules/calendar?ay=2026-27`)  
**Verdict:** **PASS**

---

## 1. What Was Implemented

Transformed [`src/components/modules/calendar/CalendarView.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/CalendarView.tsx) and enhanced [`EventDetailModal.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/EventDetailModal.tsx) and [`EventFormModal.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/EventFormModal.tsx) into the **Institutional Calendar & Events Studio** — keeping the calendar itself as the hero experience rather than overloading it with charts:

- **Studio Header:** White institutional card accented by the navy-to-blue-to-crimson bar (`Institutional Calendar & Events Studio`, `AY {selectedYearCode}` via `useAcademicYear()`, `Asia/Kolkata (IST)` pill), compact `GlassSurface` live status strip (`Confirmed | Drafts` for admins), `TactileButton` actions (`Export CSV`, `+ Schedule Event`).
- **3 Interactive Views:**
  - **Month View:** 42-day Monday–Sunday grid with category-coded event pills (desktop), color dot indicators (mobile), dashed amber `[Draft]` distinction, strikethrough `Cancelled` distinction, quick `+` schedule trigger per day (admin), and a dedicated **Selected Day** side panel showing full timings, venues, and status badges.
  - **Week View:** 7-column Monday–Sunday schedule (`Mon 21 Dec – Sun 27 Dec`) with today highlighted in `#0B1528`, per-day `+` actions (admin), and readable event cards.
  - **Agenda View:** Chronological date-grouped event list with **`All in Period` / `Upcoming Only`** toggle, category badges, department codes, venues, and status distinctions.
- **Navigation & Filters:** Previous/Next period stepper (month or week depending on active view), `Today` shortcut, search input, category dropdown, department dropdown, status filter (`Confirmed`, `Draft`, `Cancelled`, admin only), `Reset` button, and refresh button.
- **Compact Real-Data Summary Strip:**
  - **Events by Category (Active Window)** — clickable horizontal progress bars that filter the calendar by category, computed live from database records.
  - **Window Snapshot** — live `Confirmed`, `Draft`, and `Cancelled` counts.
- **Draft & Confirmation Workflow:** Added `Publication Status` selector (`Published` / `Draft (Admin only)`) to `EventFormModal.tsx` and explicit `Confirmed` / `Draft` / `Cancelled` pills in `EventDetailModal.tsx`.
- **Formula-Safe CSV Export:** Exports the active filtered view via shared [`buildCsvDocument`](file:///G:/rpihm-campusos/src/lib/utils/csv.ts) (RFC 4180 escaping with spreadsheet formula-injection protection).

---

## 2. Files Changed

- **Modified:** [`src/components/modules/calendar/CalendarView.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/CalendarView.tsx)
- **Modified:** [`src/components/modules/calendar/EventDetailModal.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/EventDetailModal.tsx)
- **Modified:** [`src/components/modules/calendar/EventFormModal.tsx`](file:///G:/rpihm-campusos/src/components/modules/calendar/EventFormModal.tsx)
- **Created:** [`docs/design-audit-g34/MILESTONE_G3_6_12_CALENDAR_UX_REPORT.md`](file:///G:/rpihm-campusos/docs/design-audit-g34/MILESTONE_G3_6_12_CALENDAR_UX_REPORT.md)

Zero schema migrations, zero new dependencies, and zero changes to server actions or repositories.

---

## 3. Visual QA Fix Caught & Resolved

During screenshot inspection, `<Icon name="chevron-left" />`, `<Icon name="magnifying-glass" />`, and `<Icon name="plus" />` were found to be unsupported names in `src/components/common/Icon.tsx`, causing them to fall back to the default info circle icon. Replaced them in `CalendarView.tsx` with supported icons (`chevron-right` rotated `180°`, `search`, and literal `+` glyphs) and verified cleanly in the final screenshots.

---

## 4. Data Sources & Existing Workflows Preserved

- **Database Model:** `AcademicEvent` (`prisma/isolated_dev.db` contained `4` pre-existing rows: 3 earlier in AY 2026-27 and `"Common party"` on Nov 29–30, 2026 visible at the top edge of the December 2026 grid).
- **Preserved:** `getCalendarEventsAction`, `createCalendarEventAction`, `updateCalendarEventAction`, `cancelCalendarEventAction`, `deleteCalendarEventAction`, server-side IST half-open interval normalization, audience/department tenancy scoping, draft visibility restriction, and `SYSTEM_ADMIN` / `ACADEMIC_ADMIN` mutation guards.
- **No Unapproved Photography:** No fabricated event photos were added; neutral calendar surfaces and category indicators are used throughout.

---

## 5. Validation Matrix

| Check | Status | Result |
|-------|--------|--------|
| `npx tsc --noEmit` | **PASS** | Exit `0` |
| `npx eslint` (`CalendarView.tsx`) | **PASS** | Exit `0` (`0` errors, `0` warnings after memoization/effect cleanup) |
| HTTP RBAC (`SYSTEM_ADMIN` / `STUDENT_VIEWER` / `FACULTY_MEMBER`) | **PASS** | `admin: 200`, `student: 404`, `faculty: 404` |
| Authenticated Selected-Day Empty State (`Tue, 22 Dec, 2026`) | **PASS** | Rendered with `System Administrator` header and honest empty prompt |
| Populated Month View (4 temporary events) | **PASS** | `MONTH_VIEW: true` (Confirmed, Draft, Cancelled, multi-day All-Day) |
| Event Detail Modal | **PASS** | `DETAIL_MODAL: true` (`EXAMINATION`, `Campus-Wide`, `Confirmed`, IST time, venue, provenance) |
| Week View (`Mon 21 Dec – Sun 27 Dec`) | **PASS** | `WEEK_VIEW: true` with category summary strip below |
| Agenda View (`All in Period` / `Upcoming Only`) | **PASS** | `AGENDA_VIEW: true` |
| Responsive Overflow Sweep (`1440`, `1024`, `768`, `430`, `390`, `360`) | **PASS** | All 6 viewports `overflow: false` |
| Browser Console Errors | **PASS** | `0` errors |
| CSV File Download Click in Headless CDP | **NOT RUN** | Integrated via shared formula-safe `buildCsvDocument` |
| Temporary Test Data & Session Cleanup | **PASS** | `CLEANUP_REMAINING_EVENTS: 4` (exact original baseline); temp sessions deleted |
| Protected Databases Unchanged | **PASS** | Exact SHA-256 and byte-size match (below) |

### Screenshots
- Authenticated Initial State (`Tue, 22 Dec` empty, Nov 30 existing event visible): [`g3612_calendar_empty_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_empty_desktop.png)
- Month View (Populated with 4 temp events): [`g3612_calendar_month_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_month_desktop.png)
- Event Detail Modal: [`g3612_calendar_detail_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_detail_desktop.png)
- Week View + Category Summary Strip: [`g3612_calendar_week_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_week_desktop.png)
- Agenda View: [`g3612_calendar_agenda_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_agenda_desktop.png)
- Mobile Calendar (`390×844`): [`g3612_calendar_mobile.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3612_calendar_mobile.png)

---

## 6. Git State & Protected Database Fingerprints

- **Git:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (no commits, pushes, resets, or migrations performed)
- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

---

## 7. Remaining Limitations

- **`EventFormModal.tsx`** retains 1 pre-existing ESLint warning (`react-hooks/set-state-in-effect`, line 122).
- **CSV browser download click** remains `NOT RUN` in headless CDP (shared release-quality checklist item alongside Facilities).
- **Pre-existing out-of-scope note:** `npm run build` static prerender error on `/modules/help` remains untouched (from G.3.6.2).

**Stopped after G.3.6.12 (Calendar).**


---

## Addendum — 2026-12-22: G.3.7.2 Glass Refinements + Calendar D3 Visual Intelligence

### 1. Targeted G.3.7.2 Refinements Applied
- **Ambient canvas & translucent depth (`src/app/globals.css`, `src/components/ui/glass/glass.css`):** Deepened `.bg-workspace` radial blue/cyan/crimson/navy ambient gradients (without `background-attachment: fixed`) so frosted panels visibly refract background colour. Adjusted `.rpihm-glass-panel` (`0.72 → 0.56 → 0.66`, `blur(22px) saturate(170%)`), `.rpihm-glass-frame-navy`, and `.rpihm-glass-sidebar` for clearer optical separation while keeping `.rpihm-card-tactile`, dense tables, forms, ledgers, and chart plots solid.
- **Treasury balance (`src/components/viz/TreasuryIntelligenceChart.tsx`):** Tightened padding/vertical spacing (`p-4 sm:p-6 space-y-4`) so the Treasury Intelligence panel integrates more evenly beneath the hero.
- **Hero background image check:** Confirmed `public/images/campus-illuminated-sign.png` (`797,137` bytes) is an existing project asset alongside `campus-front-gate.jpg`, `campus-corridor.png`, `campus-gate.jpeg`, `campus-staircase.png`, and `campus-walkway.png`.
- **Self-constructing visual animations:** Hardened `src/lib/viz/useInViewGrow.ts` (`threshold: 0.04`, `rootMargin: "0px 0px 40px 0px"`, immediate viewport check, `1800ms` safety fallback) and fixed `<clipPath>` placement in `src/components/viz/ProgrammeTreemapChart.tsx`. Slowed transitions (`1100–1900ms`, calm `120–170ms` staggers).

### 2. Calendar D3 Visual Intelligence (`src/components/modules/calendar/CalendarView.tsx`)
- Upgraded the bottom summary strip to `.rpihm-glass-panel` cards.
- Added a **Monthly Distribution** D3-scaled vertical bar chart (`d3-scale` `scaleBand` + `scaleLinear`) powered solely by real `AcademicEvent` rows grouped by IST month (`Asia/Kolkata`). Clicking a month bar jumps straight to that month in `MONTH` view. Empty state shown when no events exist.
- Wired `useInViewGrow` + `.rpihm-grow-x` / `.rpihm-grow-y` slow smooth animations into both **Events by Category** and **Monthly Distribution**.
- Preserved all existing server actions, RBAC, academic-year scoping, CSV export, and event create/edit/detail modals.

### 3. Verified Results
- `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors)
- `npx eslint src/components/modules/calendar/CalendarView.tsx src/components/viz/TreasuryIntelligenceChart.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings)
- Isolated DB `academicEvent` inventory verified unchanged: **4 rows** (`HOLIDAY`, `ACADEMIC_TERM`, `CULINARY_WORKSHOP`, `GUEST_LECTURE`). Temporary QA session cleaned up (`cleanedSessions: 1`).

### 4. Visual Verification & Database Safety Blockers (Honestly Reported)
- **Live port `3001` dev server / fresh screenshots NOT RUN:** Next.js 16 blocked starting a second `next dev` server on port `3001` because PID `30480` is already running `next dev` for `G:\rpihm-campusos` on port `3000` (which uses `.env`'s default `DATABASE_URL="file:./dev.db"` and holds a file lock on `prisma/dev.db`).
- PID `30480` was **not** terminated, and `prisma/dev.db` was **never** written to, migrated, replaced, or repaired.
- **Database fingerprints:**
  - `prisma/dev.db`: `1,486,848` bytes (locked by PID `30480` — SHA-256 unreadable while locked; acknowledged as diverged from earlier baseline and **not** treated as resolved).
  - `prisma/dev.db.pre_notices_migration.bak`: `749,568` bytes | SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (**unchanged**).
  - `prisma/isolated_dev.db`: `1,564,672` bytes | SHA-256 `4785891DEEE2D5481BF52E21A42689F9AB5439F81E25411081C3FC2EA23FA967`.
