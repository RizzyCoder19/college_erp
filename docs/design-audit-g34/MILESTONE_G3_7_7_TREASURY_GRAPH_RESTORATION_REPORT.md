# Milestone G.3.7.7 — Treasury Intelligence Graph Restoration & Visual Excellence Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/dev.db` (served on `http://localhost:3000`)  
**Status:** Dual-Axis Combination Chart COMPLETE | Zero-Day Calendar Math VERIFIED | TypeScript & ESLint PASS | Screenshot QA NOT RUN (Chrome remote debugging unavailable)

---

## 1. File Changed

- `src/components/viz/TreasuryIntelligenceChart.tsx`

No changes were made to `src/app/page.tsx`, `ExecutiveOverview.tsx`, RBAC guards, financial calculations, Prisma schema, database records, or dependencies.

---

## 2. Restored Dual-Axis Combination Chart Architecture

Built on the light CampusOS institutional workspace inside `.rpihm-glass-panel` with a crisp white plotting surface (`viewBox="0 0 920 310"`):

- **Daily Collection — Royal-Blue Vertical Bars (`Left Y-Axis: Daily (₹)`):**
  - Rounded vertical bars (`#1D63ED` → `#0D3B8E`, active teal `#0D9488` → `#0F766E`) plotted against an independent daily INR scale (`scaleLinear().nice(4)`).
  - Exact daily INR amounts and receipt counts shown in the live readout strip on hover/focus/click.
  - Zero-collection calendar days render cleanly with zero-height bars (`bh = 0`) so no fake transactions are ever drawn.
- **Cumulative Collection — Continuous Teal/Emerald Line (`Right Y-Axis: Cumulative (₹)`):**
  - Smooth monotonic curve (`d3-shape` `curveMonotoneX`, `#0D9488`, `strokeWidth="2.8"`) plotted against an independent cumulative INR scale (`scaleLinear().nice(4)`).
  - Subtle vertical teal gradient area fill beneath the curve (`0.24 → 0.08 → 0.0`).
  - Clear circular point markers on every date (smaller subtle markers on zero-collection days) and highlighted emerald halo ring on the latest receipt date.
  - Optional dashed crimson `Demand Target` reference line mapped on the right cumulative scale.
- **Shared Chronological X-Axis:**
  - Single D3 `scaleBand` positions both every daily bar and its matching cumulative line point at the exact same `cx` coordinate (`bandX + bandwidth / 2`).
- **Clear Legend & Controls:**
  - Inline legend distinguishing `Daily Collection (left axis)`, `Cumulative Total (right axis)`, and `Demand ₹...`.
  - Clean interval toggle (`All Days` / `30d` when > 30 days / `Receipt Days`) so users can switch between the full zero-filled calendar timeline and receipt-only days.
  - Compact integrated **Payment Channels** + **Reconciled ✓** footer strip (no repeated KPI cards).

---

## 3. Zero-Collection Calendar Interval Model (Verified)

Added `fillZeroCollectionDays()` using IST (`Asia/Kolkata`) calendar dates. Dates between the first and last verified receipt date with no receipts receive `dailyAmount = 0`, `receiptCount = 0`, and carried-forward `cumulativeAmount`.

### `prisma/dev.db` Verified Shape (AY `2026-27`)
| Date (IST) | Daily Collection | Receipt Count | Cumulative Collection | Zero-Day Interval |
| --- | ---: | ---: | ---: | --- |
| `30 Oct` | `₹50,000` | `1` | `₹50,000` | No |
| `31 Oct` | `₹0` | `0` | `₹50,000` | Yes |
| `1 Nov` | `₹0` | `0` | `₹50,000` | Yes |
| `2 Nov` | `₹30,000` | `2` | `₹80,000` | No |

- **Sum of Daily:** `₹80,000` | **Final Cumulative:** `₹80,000` | **Total Days:** `4`

### `prisma/isolated_dev.db` Verified Shape (AY `2026-27`)
- **Total Calendar Days:** `52` (`4` active receipt days, `48` zero-collection calendar intervals)
- **Sum of Daily:** `₹2,95,000` | **Final Cumulative:** `₹2,95,000`

*(For extreme spans > 90 calendar days, the chart preserves actual receipt dates to keep bars legible.)*

---

## 4. Interaction, Accessibility & Motion

- Full-column hit zones support mouse hover, click/tap pinning (`Unpin ×`), and keyboard navigation (`Tab`, `Enter`/`Space`, `role="button"`, `aria-pressed`, `aria-label`).
- Cross-highlights both the daily bar (blue → teal), column wash (`#E0F2FE`), and cumulative marker simultaneously.
- `aria-live="polite"` readout displays **Date (IST)**, **Daily amount**, **Receipt count**, **Cumulative total**, and **Remaining demand**.
- Entrance animations (`rpihm-grow-y`, `rpihm-draw-path`, `rpihm-tile-pop`) use `useInViewGrow` and respect `prefers-reduced-motion: reduce`.

---

## 5. Verification Results

- **Calendar Fill & Reconciliation Math:** PASS (`DEV_SUM_DAILY=80000`, `FINAL_CUM=80000`; `ISO_SUM_DAILY=295000`, `ISO_FINAL_CUM=295000`).
- **TypeScript:** `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors).
- **ESLint:** `npx eslint src/components/viz/TreasuryIntelligenceChart.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings).
- **Visual Screenshot QA:** **NOT RUN** — Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment. You can visually inspect the restored dual-axis combination chart live at **`http://localhost:3000`**.

---

## 6. Safety Confirmation

- Zero new dependencies, zero synthetic transactions, zero database resets/migrations, zero writes to protected databases, and zero Git commits/pushes/deployments.
