# Milestone G.3.7.5 — Treasury Intelligence Visual Redesign Report

**Date:** 2026-12-22  
**Repository:** `G:\rpihm-campusos`  
**Branch / HEAD:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Status:** Redesign COMPLETE | TypeScript & ESLint PASS | Financial Reconciliation Verified | Automated Screenshot QA BLOCKED (Chrome remote debugging unavailable)

---

## 1. Files Changed

- `src/components/viz/TreasuryIntelligenceChart.tsx` — complete visual redesign replacing the stacked dual-track layout with a spacious PayFlow-inspired composition.

No changes were made to `src/app/page.tsx`, RBAC guards, Prisma schemas, database records, or dependencies.

---

## 2. New Visual Architecture

### Primary Visual — Cumulative Collection Trajectory (`#081528` solid plotting stage)
- Prominent single continuous D3 `curveMonotoneX` line (`#38BDF8` → `#34D399`) with soft vertical area wash.
- **Zero squeezed daily bars** and **zero vertical connectors joining unrelated scales**.
- Prominent headline verified collection figure + realisation percentage pill.
- Large crisp node markers with halo ring on active/latest date.
- Direct INR labels above points for sparse datasets (`points.length <= 8`), automatically suppressed on dense datasets (`12+`) to prevent collisions.
- X-axis tick thinning (`showEveryNthXTick = 2`) when `points.length > 10`.
- Restrained dashed crimson `Demand Target` reference line with toggle control.
- Interactive `aria-live="polite"` readout strip showing **Date**, **Cumulative**, **Daily (+ amount & receipt count)**, and **Remaining demand after that date**.
- Clean 3-column summary strip underneath: **Active Demand**, **Total Collected**, **Outstanding**.

### Secondary Row — Clean 2-Column Split
1. **Daily Receipt Activity (`lg:col-span-7`):** Separate **horizontal bar visual** with meaningful bar widths scaled to `maxDaily`, exact daily INR amounts, receipt counts, and scrollable container (`max-h-[260px]`) for dense future imports. Clicking/hovering/focusing any horizontal bar highlights the exact same date on the cumulative curve above.
2. **Payment Channels (`lg:col-span-5`):** Compact segmented horizontal bar + individual channel rows (`UPI`, `NEFT/RTGS`) with amounts, percentages, and explicit ledger reconciliation status indicator (`Exact match with ledger` vs `Check ledger variance`).

---

## 3. Sparse & Dense Date Scenarios Checked

| Scenario | Count | X-Scale Padding | Direct Point Labels | X-Tick Step |
| --- | ---: | ---: | --- | ---: |
| Empty (0 dates) | 0 | — (honest empty state) | — | — |
| Single date | 1 | `0.50` | On | Every 1 |
| 2 dates (`prisma/dev.db`) | 2 | `0.28` | On | Every 1 |
| 4 dates (`prisma/isolated_dev.db`) | 4 | `0.16` | On | Every 1 |
| 12+ dates (future bulk import) | 12 | `0.08` | Off (collision-free) | Every 2 |

---

## 4. Data Reconciliation (Read-Only Verified in G.3.7.4)

- `prisma/dev.db` (served by PID `30480` on `http://localhost:3000`, AY `2026-27`):
  - Active Demand: `₹1,00,000` (`2` invoices) | Collected: `₹80,000` (`3` receipts across `2` dates: `30 Oct: ₹50,000`, `2 Nov: ₹30,000`) | Outstanding: `₹20,000`.
- `prisma/isolated_dev.db` (AY `2026-27`):
  - Active Demand: `₹3,75,000` (`7` invoices) | Collected: `₹2,95,000` (`9` receipts across `4` dates: `30 Oct: ₹50,000`, `2 Nov: ₹30,000`, `26 Nov: ₹1,71,000`, `20 Dec: ₹44,000`) | Outstanding: `₹80,000` | Channels: `UPI ₹2,41,002` + `NEFT/RTGS ₹53,998` = **`₹2,95,000`** (`reconciled: true`).

Zero isolated demonstration records were copied into `prisma/dev.db`.

---

## 5. Interaction, Accessibility & Verification

- **Keyboard & Touch:** Every curve date hit zone and every horizontal daily bar supports mouse hover, click/tap toggle, and keyboard `Tab` + `Enter`/`Space` (`aria-pressed`, `aria-label`, `aria-live="polite"`).
- **Motion:** Uses `useInViewGrow` + `.rpihm-draw-path`, `.rpihm-tile-pop`, and `.rpihm-grow-x` with full `prefers-reduced-motion: reduce` overrides.
- **TypeScript:** `npx tsc --noEmit` → **`TSC_EXIT=0`** (0 errors).
- **ESLint:** `npx eslint src/components/viz/TreasuryIntelligenceChart.tsx src/components/dashboard/ExecutiveOverview.tsx` → **`ESLINT_EXIT=0`** (0 errors, 0 warnings).

---

## 6. Visual Screenshot QA Blocker (Honestly Reported)

- Automated screenshots (`1440×900`, `390×844`, Treasury close-up) were **NOT RUN** because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this environment, and the user's normal Chrome profile was not modified.
- PID `30480` on port `3000` was not killed, and no writes were performed against `prisma/dev.db`.
- The redesigned Treasury section is live for visual review right now at **`http://localhost:3000`**.
