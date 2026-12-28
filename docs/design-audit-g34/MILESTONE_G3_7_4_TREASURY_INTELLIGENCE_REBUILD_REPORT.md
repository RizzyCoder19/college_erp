# Milestone G.3.7.4 — Treasury Intelligence Rebuild & Executive Dashboard Precision Polish Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Status:** Data Discrepancy Root Cause CONFIRMED | Unified Single-SVG Treasury Rebuild COMPLETE | TypeScript & ESLint PASS | Screenshot Capture BLOCKED (Chrome remote debugging unavailable & PID `30480` locks port `3000`/`dev.db`)

---

## 1. Root Cause of the Treasury Data Discrepancy (100% Confirmed)

Direct read-only Prisma queries against both databases confirmed that **no dates, receipts, or invoices are being dropped or truncated** by `src/app/page.tsx` or `TreasuryIntelligenceChart.tsx`. The screenshot and the earlier reconciliation were simply reading **two different databases**:

| Metric (AY `2026-27`) | `prisma/dev.db` (Read-Only Check) | `prisma/isolated_dev.db` (Read-Only Check) |
| --- | ---: | ---: |
| Non-cancelled Invoices | `2` | `7` |
| Active Demand | `₹1,00,000` | `₹3,75,000` |
| Verified Receipts | `3` | `9` |
| Total Collected | `₹80,000` | `₹2,95,000` |
| Outstanding | `₹20,000` | `₹80,000` |
| Collection Dates | **2 dates** (`30 Oct: ₹50,000 [1]`, `2 Nov: ₹30,000 [2]`) | **4 dates** (`30 Oct: ₹50,000 [1]`, `2 Nov: ₹30,000 [2]`, `26 Nov: ₹1,71,000 [4]`, `20 Dec: ₹44,000 [2]`) |

- The user's screenshot matched `prisma/dev.db` **exactly**, served by PID `30480` (`http://localhost:3000`) because `.env` sets `DATABASE_URL="file:./dev.db"`.
- In `prisma/isolated_dev.db`, AY `2025-26` and `2027-28` have `0` invoices and `0` receipts.
- **No financial values or dates were hardcoded or fabricated.** The chart renders exactly what the active database returns.

---

## 2. Structural Rebuild of `src/components/viz/TreasuryIntelligenceChart.tsx`

Replaced the two disconnected stacked `<svg>` elements with **one unified, coordinated `<svg>` instrument** (`viewBox="0 0 880 292"`):

1. **Single Shared D3 X-Scale (`scalePoint`):**
   - `margin = { left: 76, right: 32 }`, `plotW = 772`.
   - Dynamic padding based on real point count (`0.5` for 1 date, `0.34` for 2 dates, `0.2` for 3–4 dates, `0.12` for 5+ dates) so sparse datasets look balanced instead of stretched across empty space.
   - Every cumulative dot, vertical connector guide, daily bar, direct value label, centered date label, and interactive hit column shares the **exact same `cx` coordinate**.
2. **Upper Track — Cumulative Collection (`y = 30..162`):**
   - Clearly labelled `CUMULATIVE` with nice dynamic currency ticks (`formatCompactINR`: `₹0`, `₹50k`, `₹1L`, etc.).
   - Smooth `curveMonotoneX` line (`#38BDF8` → `#34D399`), restrained area tint, dashed `Demand Target` reference line (`#FB7185`), and emerald latest collection point with halo ring.
   - Vertical dashed guide lines drop straight down from every cumulative dot to its matching daily receipt bar beneath.
3. **Lower Track — Daily Receipts Bar Track (`y = 200..256`):**
   - Separated by a subtle hairline divider (`y = 180`), labelled `DAILY` with its own explicit ceiling (`maxDaily`) and `₹0` baseline.
   - Crisp rounded vertical bars aligned 1:1 beneath their cumulative nodes with `+₹k` direct labels (`points.length <= 8`).
4. **Full-Height Interactive Hit Columns & Enhanced Readout:**
   - Hover, click/tap toggle (`selectedIdx`), and keyboard `Tab` + `Enter`/`Space` (`role="button"`, `tabIndex={0}`, `aria-pressed`, `aria-label`).
   - `aria-live="polite"` readout strip displays: **Date**, **Cumulative**, **Daily (+ amount & receipt count)**, and **Remaining demand after that date**.
5. **Reconciled Payment Channels Bar:**
   - Preserved compact segmented bar beneath the SVG (`UPI` + `NEFT_RTGS` = exact verified collected total).

---

## 3. TypeScript & ESLint Verification

- `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors)
- `npx eslint src/components/viz/TreasuryIntelligenceChart.tsx src/components/dashboard/ExecutiveOverview.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings)

---

## 4. Visual Screenshot Verification & Limitations (Honestly Reported)

- **NOT RUN:** Fresh settled screenshots (`1440×900` full dashboard, Treasury close-up, interactive date selection, Programme Intelligence, `390×844` mobile, HOD desktop) could **not** be captured because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment.
- Per safety rules:
  - User's normal Chrome profile was **not** modified.
  - PID `30480` on port `3000` was **not** killed or interfered with.
  - No sessions or writes were performed against `prisma/dev.db`.
- You can inspect the rebuilt single-SVG Treasury chart live right now at **`http://localhost:3000`** (Hot Reload picks up the updated component immediately).

---

## 5. Git & Database Safety

- Branch `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` — no commits, pushes, resets, stashes, cleans, reverts, migrations, or new dependencies.
- `prisma/dev.db`: **Read-only query only** (never written to, migrated, replaced, or repaired; still owned/locked by PID `30480`).
- `prisma/dev.db.pre_notices_migration.bak`: **Untouched** (`749,568` bytes).
- `prisma/isolated_dev.db`: **Read-only query only**.
