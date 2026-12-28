# G.6.10 — Timetable Runtime Regression Fix & ERP Performance Investigation

**Date:** 2026-12-25  
**Repository:** `G:\rpihm-campusos`  
**Branch:** `main`  
**HEAD:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Preview URL:** `http://127.0.0.1:3037/login` (verified `HTTP 200`, `19,419` bytes)

---

## Executive Status: **PARTIALLY VERIFIED**

The critical Timetable crash (`ReferenceError: slotChoices is not defined`) and two accompanying missing declarations (`IdentityPhoto`, `formatMinutesToTime`) in `TimetableView.tsx` are **fixed** and verified clean under both TypeScript (`exit 0`) and focused ESLint (`exit 0`). Two high-impact, low-risk ERP-wide performance fixes (Gaussian `backdrop-filter` blur-radius tuning and eliminating duplicate auth lookup in `GlobalSearchModal.tsx`) were also applied.

Full authenticated interactive browser verification (clicking single/multi slots, chooser, drawer, day filter, and live frame-rate/LCP profiling) remains **PENDING** manual Brave inspection.

---

## 1. Timetable Crash Root Cause

When inspecting the current `src/components/modules/timetable/TimetableView.tsx`, the top of the file was missing **three declarations** that were referenced lower in the JSX (likely lost from a prior edit/merge conflict):

1. **`slotChoices` / `setSlotChoices` state declaration** — referenced at lines `878`, `1184`, `1185`, `1190`, `1192`, `1198` (caused the reported `Runtime ReferenceError: slotChoices is not defined` at line `1184:8`).
2. **`IdentityPhoto` import** — referenced at lines `923` & `1202` (also caught by ESLint as `react/jsx-no-undef` in G.6.9).
3. **`formatMinutesToTime` import** — referenced at line `883` inside the weekly grid time-range label.

---

## 2. Exact Files Changed

1. **`src/components/modules/timetable/TimetableView.tsx`**
   - Restored `import { IdentityPhoto } from "@/components/common/IdentityPhoto";`
   - Restored `formatMinutesToTime` import from `@/components/modules/attendance/timetableLayout`.
   - Restored `const [slotChoices, setSlotChoices] = useState<TimetableCardItem[] | null>(null);` inside `TimetableView`.
2. **`src/app/globals.css`**
   - Reduced global glass blur variables: `--rpihm-glass-blur-sm: 8px → 6px`, `--rpihm-glass-blur-md: 14px → 10px`, `--rpihm-glass-blur-lg: 22px → 12px`.
   - Reduced `.surface-glass-chrome` (sticky `TopBar` across all routes): `blur(20px) saturate(165%)` → `blur(10px) saturate(140%)`.
3. **`src/components/ui/glass/glass.css`**
   - Reduced `.rpihm-glass-panel` (`blur(22px)` → `blur(10px)`), `.rpihm-glass-panel-navy` (`blur(14px)` → `blur(8px)`), `.rpihm-glass-frame-navy` (`blur(24px)` → `blur(12px)`), and `.rpihm-glass-sidebar` (`blur(24px)` → `blur(12px)`).
4. **`src/components/common/GlobalSearchModal.tsx`**
   - Replaced duplicate `getCurrentUserAction()` call on modal open with shared `useWorkspaceIdentity()` from `WorkspaceIdentityContext`.
5. **`docs/G6_10_RUNTIME_STABILITY_PERFORMANCE_REPORT.md`** (this report).

---

## 3. Runtime Correction & Interaction Status

- `TimetableView.tsx` now has all state, imports, multi-session stacked grid rows, `"Classes at this time"` chooser dialog, right-side session detail drawer, and `All Days` / click-again-to-clear day filter wired coherently.
- **Note:** Authenticated interactive click-through in Brave (single slot, multi slot, chooser, drawer close, Edit/Remove, day toggle) is **NOT TESTED** in an automated browser session and is included in the manual Brave checklist below.

---

## 4. ERP-Wide Performance Baseline & Findings

### Unauthenticated HTTP Timing Check (`http://127.0.0.1:3037`)

| Route | HTTP Status | Wall Time | Bytes |
| --- | :---: | ---: | ---: |
| `/login` | `200` | `1,309 ms` | `19,419 B` |
| `/` | `307` (auth redirect) | `160 ms` | `6 B` |
| `/modules/timetable` | `307` | `19 ms` | `6 B` |
| `/modules/students` | `307` | `50 ms` | `6 B` |
| `/modules/faculty` | `307` | `19 ms` | `6 B` |

*(Authenticated browser timings, hydration, LCP, and main-thread long tasks remain NOT TESTED without a live browser trace.)*

### Major ERP-Wide Bottlenecks Identified in Source

| # | Bottleneck | Exact File(s) | Root Cause | Fix Applied |
| --- | --- | --- | --- | --- |
| 1 | **Heavy stacked GPU `backdrop-filter` blur across every page** | `src/app/globals.css`, `src/components/ui/glass/glass.css` | Persistent `Sidebar` (`24px` blur), sticky `TopBar` (`20px` blur, containing animated search bar), and every `.rpihm-glass-panel` (`22px` blur) forced Chromium/Brave to execute massive overlapping Gaussian blur passes on every scroll/hover/animation frame. Blur area scales with $r^2$, so `20–24px → 8–12px` cuts fragment-shader sampling area by **~4–5.7×** while preserving the same frosted glass aesthetic. | **Applied** |
| 2 | **Duplicate auth lookup on Search open** | `src/components/common/GlobalSearchModal.tsx` | Called `getCurrentUserAction()` every time `Ctrl/Cmd+K` opened even though `WorkspaceIdentityProvider` already holds the session user. | **Applied** |
| 3 | **Dev-server compilation delays** | Port `3037` (`next dev --turbopack`) | Dynamic `next/dynamic` module routes incur one-time `11.1–35.4s` dev compile latency on first visit (not representative of production builds). | Documented (do not revert code splitting) |

---

## 5. Slowest Routes & Previously Addressed Bottlenecks

- **Dashboard (`/`):** G.6.9 removed full-dashboard React re-renders on hero hover, disabled full-width SVG displacement `refraction` on the hero card, switched to GPU-only `opacity`/`transform` hover animation, fixed hero image `sizes`/`quality`, and memoized `WorkforceDonutCard`. G.6.10 additionally cuts `.rpihm-glass-panel` blur radius from `22px → 10px`.
- **Students (`/modules/students`):** G.6.8 added progressive page-1 loading (`100` records immediately, remaining pages stream in background), reused `useWorkspaceIdentity()`, and eliminated simultaneous desktop+mobile DOM trees.
- **Faculty (`/modules/faculty`):** G.6.8 parallelized staff + department fetches via `Promise.all`, reused `useWorkspaceIdentity()`, and eliminated simultaneous desktop+mobile DOM trees.
- **Timetable (`/modules/timetable`):** Crash resolved in G.6.10; G.6.9 improved multi-session readability and kept all days visible in the overview strip.
- **Other Modules** (Academics, Attendance, Exams, Finance, Notices, Facilities, Placements): Benefit immediately from the lighter global `Sidebar`/`TopBar`/`glass.css` blur radii; no module-level rewrites performed.

---

## 6. Before / After Summary

| Item | Before | After | Live Browser Measurement |
| --- | --- | --- | --- |
| Timetable `/modules/timetable` | Crashes with `ReferenceError: slotChoices is not defined` (+ missing `IdentityPhoto`, `formatMinutesToTime`) | All declarations restored; `tsc` & ESLint exit `0` | Pending Brave check |
| Global glass blur radii | `20–24px` (`Sidebar`, `TopBar`, `.rpihm-glass-panel`) | `8–12px` (~4–5.7× smaller Gaussian sampling area) | Pending Brave frame-rate check |
| `GlobalSearchModal` auth lookup | Extra `getCurrentUserAction()` on every modal open | `0` extra lookups (uses `useWorkspaceIdentity()`) | Pending Brave network check |

---

## 7. TypeScript, ESLint & Test Results

| Check | Result | Exit Code / Notes |
| --- | --- | --- |
| `.\node_modules\.bin\tsc.cmd --noEmit --incremental false` | **PASS** | `0` |
| `.\node_modules\.bin\eslint.cmd src/components/modules/timetable/TimetableView.tsx --quiet` | **PASS** | `0` (`0` errors, `0` warnings — previous G.6.9 `IdentityPhoto` errors resolved) |
| Protected DB SHA-256 verification | **PASS** | All 5 match baseline byte-for-byte |
| Authenticated browser tests / console / LCP | **NOT TESTED** | Pending manual Brave inspection |
| Database-writing suites | **NOT RUN** | `scripts/run_isolated_regression_suite.mjs` hard-codes protected `prisma/isolated_test.db` |

---

## 8. Protected Database Hash Verification

All five protected databases remained **byte-for-byte unchanged** (zero writes):

| Protected Database | Size (Bytes) | SHA-256 (Unchanged) |
| --- | ---: | --- |
| `prisma/dev.db` | `1,486,848` | `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443` |
| `prisma/isolated_dev.db` | `1,564,672` | `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658` |
| `prisma/isolated_test.db` | `4,100,096` | `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833` |
| `prisma/g4_1_academic_disposable.db` | `4,128,768` | `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb` |
| `prisma/g4_8_integration_runtime.db` | `4,128,768` | `bc6d5ed5cf3216c771189e65fac91756586dc4accb0679896c5a35abd5d2554a` |

---

## 9. Remaining Issues & Unverified Areas

1. **Manual Brave verification required** for:
   - `/modules/timetable`: confirm no `ReferenceError`, test single slot, multi-class slot, `"Classes at this time"` chooser, right-side detail drawer, Edit/Remove actions, day toggle, `All Days`, and DevTools Console cleanliness.
   - `/` Dashboard & scroll responsiveness across modules after reducing `backdrop-filter` blur radii.
   - `Ctrl/Cmd+K` search modal opens cleanly with no extra auth request.
2. **Campus greeting photo source resolution:** `public/images/campus-illuminated-sign.png` remains `810 × 594` px; supplying a `>= 1600px` wide campus image is still recommended for crisp Retina display.
3. **Production-build profiling:** Real performance benchmarks should eventually be measured on `next build && next start` against an isolated preview DB rather than `next dev --turbopack` to separate compilation time from runtime speed.
4. **No schema, migration, `.env`, dependency, auth, commit, push, or deployment changes** were made.

---

## 10. Running Preview URL

- **`http://127.0.0.1:3037/login`** (verified `HTTP 200`, `19,419` bytes).
