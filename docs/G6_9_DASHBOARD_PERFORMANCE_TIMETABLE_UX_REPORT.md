# G.6.9 — Dashboard Performance & Timetable UX Correction Report

**Date:** 2026-12-25  
**Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Preview URL:** `http://127.0.0.1:3037/login` (verified `HTTP 200`, `19,419` bytes)

---

## 1. Executive Status

**PARTIALLY VERIFIED**

Every user-observed problem had a concrete, confirmed root cause in the source code and was resolved with minimal, reversible edits without altering backend contracts, business logic, auth, schema, or protected databases. TypeScript (`tsc --noEmit --incremental false`) passed with exit `0`, and `ExecutiveOverview.tsx` passed focused ESLint cleanly with `0` errors. All five protected databases remained byte-for-byte identical.

Live browser frame-rate profiling, LCP measurement, and visual acceptance in Brave remain **PENDING** user inspection.

---

## 2. Actual Dashboard Bottlenecks Discovered

1. **Full-dashboard React re-render on hero hover (`ExecutiveOverview.tsx`):** `greetingHovered` was stored as `useState` at the top of the 751-line `ExecutiveOverview` component. Moving the mouse onto or off the hero card re-rendered all charts (Treasury, Treemap, Pipeline, Workforce Donut, Attendance, Recent Results, Activity, Quick Actions).
2. **Full-width SVG displacement refraction on the hero card (`GlassSurface.tsx`):** The giant hero card ran `refraction={true}` (real-time SVG displacement `backdrop-filter: url(#...)`) combined with `interactiveLight={true}` (continuous CSS-var updates on pointer move) above 5 nested `backdrop-blur-md` KPI cards.
3. **Expensive animated CSS filter & transition (`ExecutiveOverview.tsx`):** The hero image used `transition-all duration-700` and animated `filter: contrast(...) saturate(...)` alongside `opacity`, `transform`, and two animating gradient overlays.
4. **Unmemoized `WorkforceDonutCard` filter:** `stages.filter((s) => s.value > 0)` ran outside `useMemo`, invalidating `segments` memoization on every render.

---

## 3. Before / After Performance Comparison

| Area | Before (Confirmed in Source) | After | Live Browser Trace |
| --- | --- | --- | --- |
| **Hero hover React re-renders** | Re-rendered entire `ExecutiveOverview` + all charts on every pointer enter/leave | **0 React re-renders** on desktop hover (pure CSS `group-hover:`); touch tap isolated inside `HeroGreetingSurface` | **NOT MEASURED** (needs Brave trace) |
| **Hero `GlassSurface` compositor cost** | Full-width SVG displacement `backdrop-filter: url(#...)` + `interactiveLight` pointer CSS var updates | `refraction={false}`, `interactiveLight={false}`, `fallbackMode="frosted"` (keeps Liquid Glass frost, border, and specular rim) | **NOT MEASURED** |
| **Hero image hover animation** | `transition-all` + animated `filter: contrast/saturate` + `opacity` + `transform` | GPU-only `transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform]` | **NOT MEASURED** |
| **`WorkforceDonutCard` memoization** | `nonZero` array recreated on every render | Memoized with `useMemo` | **NOT MEASURED** |

*Note: Next.js dev-server compilation delays (`11.1–35.4s` observed in G.6.7 logs) are separate from browser rendering latency.*

---

## 4. Greeting Image Quality Diagnosis & Correction

- **Source Asset Inspected:** `public/images/campus-illuminated-sign.png`
  - **Dimensions:** **`810 × 594` px** (`797,137` bytes, `Format32bppArgb` PNG).
- **Causes of Blur Found:**
  1. **Next.js downscaling via `sizes`:** The `<Image>` used `sizes="(max-width: 640px) 100vw, (max-width: 1024px) 75vw, 60vw"`, instructing Next.js to serve a smaller resized variant on desktop instead of the full native resolution.
  2. **Upscaling limitation (Asset):** Because the source PNG is only `810 × 594` px, stretching it across a `~1100px+` desktop hero card (and especially on 1.25×–2× Retina screens) causes intrinsic softness.
  3. **Compositing/filter softening:** Animating `filter: contrast(...) saturate(...)` inside a refracting `GlassSurface` added further perceived blur and lag.
- **Correction Applied:**
  - Updated `<Image>` to `quality={90}` and `sizes="(max-width: 1024px) 100vw, 1200px"` so Next.js serves the full native resolution.
  - Removed animated `filter:` and switched to GPU-only `opacity`/`transform` reveal (`opacity-[0.07] scale-[1.03]` → `opacity-[0.34] scale-100`).
  - Preserved subdued default appearance, greeting text, hero layout, and touch-device tap toggle (`touchRevealed`).
- **Action Requested from Owner (Asset Limit):** The source file itself was **not** swapped with stock imagery. For razor-sharp 2× Retina clarity on wide desktops, please provide a higher-resolution authentic RPIHM campus photo (`>= 1600px` wide) when available.

---

## 5. Timetable Multiple-Session Root Cause & Visual Correction

- **Root Cause (`TimetableView.tsx`):** `dayGroups` legitimately groups overlapping classes sharing a time interval (e.g., different divisions, subjects, or rooms). However, the grid previously collapsed multi-entry blocks into **one ambiguous card** labeled `"Subject A + others / 2 classes · View →"`, hiding all other subject names, divisions, and rooms until clicked.
- **Correction Applied (without merging or altering scheduling data):**
  - Multi-class blocks on the weekly grid now render a **`N classes` badge** in the slot header and **distinct stacked session rows** inside the block (each with subject colour dot, subject code + title, division, room, and faculty name). Overflowing blocks show `+X more · Click to choose →`.
  - Upgraded the **`"Classes at this time"` chooser dialog** (`slotChoices`) with distinct colour accents, subject code + session type pill, division, room, and faculty details before opening the right-side detail drawer.
  - Preserved the existing right-side session detail drawer (`fixed inset-0 z-50 flex items-center justify-end`), Edit Slot, and Remove Slot actions.

---

## 6. Timetable Day Filter — Before & After

- **Root Cause (`TimetableView.tsx` line 342):** `weeklyOverview` iterated over `displayDays` (which shrinks to `[dayFilter]` when a day is selected) instead of `ACADEMIC_DAYS`. Selecting Monday made Tuesday–Saturday **disappear** from the overview strip, trapping the user until opening the dropdown or clicking Reset Filters.
- **Correction Applied:**
  - Computed `weeklyOverview` across all `ACADEMIC_DAYS` using `nonDayFilteredEntries` (respects faculty, room, division, and academic-year filters, ignoring `dayFilter`).
  - Added a visible **`All Days`** button next to the overview strip (active navy state when `dayFilter === "ALL"`, showing total session count).
  - Clicking an already-selected day chip toggles `dayFilter` back to `"ALL"` without resetting programme, faculty, room, or academic-year filters.
  - Added clear `aria-pressed` states and active ring highlight on the selected day.
  - Added an inline banner above the grid whenever a single day is selected (`Day filter active: Monday (N sessions) · Show All Days →`).

---

## 7. Changed Files

1. `src/components/dashboard/ExecutiveOverview.tsx`
   - Extracted isolated `HeroGreetingSurface` (pure CSS desktop hover + isolated touch toggle).
   - Disabled full-width hero SVG `refraction` / `interactiveLight` (set `fallbackMode="frosted"`).
   - Fixed hero `<Image>` `sizes` and `quality={90}`, removed animated CSS `filter:` / `transition-all`.
   - Memoized `nonZero` in `WorkforceDonutCard`.
2. `src/components/modules/timetable/TimetableView.tsx`
   - Kept all days visible in `weeklyOverview` via `nonDayFilteredEntries`.
   - Added visible `All Days` toggle button, click-again-to-clear day selection, `aria-pressed` states, and inline single-day active banner.
   - Rendered distinct stacked session rows inside multi-class grid slots and enhanced the `"Classes at this time"` chooser dialog.
3. `docs/G6_9_DASHBOARD_PERFORMANCE_TIMETABLE_UX_REPORT.md` (this report).

---

## 8. Tests & Actual Results

| Check | Result | Details |
| --- | --- | --- |
| `.\node_modules\.bin\tsc.cmd --noEmit --incremental false` | **PASS** | Exit code `0` |
| `.\node_modules\.bin\eslint.cmd` on `ExecutiveOverview.tsx` | **PASS** | `0` errors, `0` warnings |
| `.\node_modules\.bin\eslint.cmd` on `TimetableView.tsx` | **2 pre-existing errors** | Lines `923` & `1202`: `react/jsx-no-undef` on `IdentityPhoto` (false positive/config quirk; `IdentityPhoto` is imported at line 5 and `tsc` exited `0`) |
| Live authenticated browser timings / console / LCP | **NOT RUN** | Pending manual Brave inspection |

---

## 9. Protected Database Hash Verification

All five protected databases matched their exact baseline byte sizes and SHA-256 hashes (zero writes):

| Protected Database | Size (Bytes) | SHA-256 (Unchanged) |
| --- | ---: | --- |
| `prisma/dev.db` | `1,486,848` | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `1,564,672` | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `4,100,096` | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `4,128,768` | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `4,128,768` | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

---

## 10. Outstanding Issues & Unverified Items

1. **Intrinsic source image resolution:** `public/images/campus-illuminated-sign.png` is `810 × 594` px. Replacing it with a `>= 1600px`-wide authentic campus photograph will eliminate upscaling softness on large/Retina monitors.
2. **Live browser performance trace** (FCP, LCP, long tasks, frame rate during hover) remains unverified until inspected in Brave.
3. **Pre-existing ESLint config quirk** reporting `IdentityPhoto` as undefined on `TimetableView.tsx` lines 923 & 1202 (unrelated to G.6.9 edits; TypeScript passes cleanly).
4. **No commits, pushes, schema changes, dependency updates, `.env` edits, or deployments** were performed.

---

## 11. Running Preview URL

- **Verified live preview:** `http://127.0.0.1:3037/login` (`HTTP 200`, `19,419` bytes; synthetic sanitized copy).

---

## 12. Manual Brave Inspection Checklist

1. **Dashboard (`/`):** Hover slowly on and off the greeting hero box. Confirm smooth, lag-free reveal with no full-page stutter and sharper image rendering (note whether you'd like to supply a `>= 1600px` replacement photo).
2. **Dashboard Charts:** Confirm Treasury, Treemap, Pipeline, Workforce Donut, Attendance, Recent Results, and Activity remain intact and responsive.
3. **Timetable (`/modules/timetable`) — Multi-Class Slots:** Locate a time slot with multiple overlapping classes. Confirm distinct stacked rows show subject code/title, division, room, and faculty. Click the slot → verify the `"Classes at this time"` dialog clearly separates every class → select one → confirm the right-side detail drawer opens with Edit/Remove actions.
4. **Timetable — Day Filter:** Click any day (e.g., `Mon`) in the overview strip. Confirm all other days remain visible in the strip, the active banner appears, clicking `Mon` again restores the full week, and clicking `All Days` restores the full week without clearing Faculty/Room/Programme filters.
5. **Mobile (`390×844`):** Verify hero tap-to-reveal works smoothly and timetable day switching remains responsive.
