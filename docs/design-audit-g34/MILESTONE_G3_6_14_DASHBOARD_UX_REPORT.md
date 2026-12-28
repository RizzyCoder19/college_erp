# RPIHM CampusOS — Milestone G.3.6.14: Dashboard & Institutional Command Centre

**Date:** 2026-12-22  
**Branch:** `main`  
**Base Checkpoint:** `52719a471e58fb7945824fbb3d9688e2d727708d`  
**Runtime Database:** `prisma/isolated_dev.db` (`http://localhost:3001/?ay=2026-27`)  
**Verdict:** **PASS**

---

## 1. What Was Implemented

Transformed [`src/components/dashboard/ExecutiveOverview.tsx`](file:///G:/rpihm-campusos/src/components/dashboard/ExecutiveOverview.tsx) and extended [`src/app/page.tsx`](file:///G:/rpihm-campusos/src/app/page.tsx) into the **Institutional Command Centre**, completing the G.3.6 module-refinement sequence:

- **Institutional Welcome Hero:** Authentic RPIHM campus signage backdrop (`/images/campus-illuminated-sign.png`) with dark-navy/white scrim, real user greeting (`displayName` & `roleLabel`), `AY {code}` badge, live IST date, compact `GlassSurface` status strip (`Notices | Pending`), motto, and quick module pills (`Students`, `Academics`, `Faculty`, `Exams`, `Facilities`).
- **4-Card KPI Row:** Real database-backed metrics using `.rpihm-tabular`:
  - `Registered Students`: `39` (`7 programmes • 38 divisions`)
  - `Faculty & Staff`: `25`
  - `Fee Collected`: `₹2,95,000` (`79% of ₹3,75,000 demand`)
  - `Exam Sessions`: `2` (`0 published • 1 in review`)
- **3-Column Interactive Pure-SVG Donut Analytics Row (Zero Chart Dependencies):**
  - **Fee Collection Overview:** `79% Collected` center readout, `Collected: ₹2,95,000 (79%)`, `Outstanding: ₹80,000 (21%)`, hover readout, link to `/modules/finance`.
  - **Attendance Overview:** Evaluates `PRESENT`, `LATE`, `ABSENT`, and `EXCUSED` only (excludes unevaluated sessions); displays an honest dashed empty state when `0` evaluated records exist in the active academic year.
  - **Examination Overview:** `5 Submissions` center readout (`Approved: 1 / 20%`, `Moderated: 0 / 0%`, `Submitted: 1 / 20%`, `Draft: 3 / 60%`), link to `/modules/examinations`.
- **Activity, Published Results & Quick Actions Row:**
  - **Recent Activity:** Live merged chronological feed of the latest **4 Fee Receipts** and **2 Published Notices** linking directly to `/modules/finance` and `/modules/notices`.
  - **Published Results:** Official released summaries table only (`approvalStatus: "PUBLISHED"`), honestly displaying an empty state when `0` official results have been published for AY `2026-27`.
  - **Quick Actions:** Clean 2×3 tactile grid (`Students`, `Attendance`, `Finance & Fees`, `Examinations`, `Calendar`, `Reports`).
- **Academic Integrity & Governance Monitor:** Preserved enrolment placement diagnostic, policy ratification badge (`Unratified-Prototype`), and Principal link to `/modules/settings`.

---

## 2. Files Changed

- **Modified:** [`src/app/page.tsx`](file:///G:/rpihm-campusos/src/app/page.tsx) — added parallel server-side aggregations (`examSession.count`, `attendanceRecord.groupBy`, `examResultSummary.findMany` for published only, `institutionalNotice.findMany`, `feeReceipt.findMany`).
- **Modified:** [`src/components/dashboard/ExecutiveOverview.tsx`](file:///G:/rpihm-campusos/src/components/dashboard/ExecutiveOverview.tsx) — implemented the full Institutional Command Centre layout and reusable pure-SVG `CommandDonut`.
- **Created:** [`docs/design-audit-g34/MILESTONE_G3_6_14_DASHBOARD_UX_REPORT.md`](file:///G:/rpihm-campusos/docs/design-audit-g34/MILESTONE_G3_6_14_DASHBOARD_UX_REPORT.md)

Zero schema migrations, zero new dependencies, and zero changes to RBAC rules or portal redirects.

---

## 3. Visual QA Polish Caught & Resolved

During screenshot inspection of the initial render, the `Fee Collection Overview` donut legend briefly truncated `"Collected"` / `"Outstanding"` to `"Col..."` / `"Outs..."` inside the 1/3-width card. Updated `CommandDonut` to stack the legend cleanly beneath the centered donut (`flex-col`), eliminating truncation completely across all charts. Also tightened the mobile hero contrast scrim.

---

## 4. Role-Based Scope & Verification

- **`SYSTEM_ADMIN` (Principal):** Renders full Institutional Command Centre (`/`), including Settings link in the governance monitor.
- **`ACADEMIC_ADMIN` (HOD):** Renders Institutional Command Centre (`/`), with Principal-only Settings link hidden.
- **`FACULTY_MEMBER`:** Streamed Server Component redirects to `/portal/faculty` (per existing `src/app/page.tsx` rule).
- **`STUDENT_VIEWER`:** Streamed Server Component redirects to `/portal/student` (per existing `src/app/page.tsx` rule).

*(Note: Faculty and Student portal views were previously verified in G.3.6.7 and G.3.6.8; they were not re-captured inside this milestone.)*

---

## 5. Validation Matrix

| Check | Status | Result |
|-------|--------|--------|
| `npx tsc --noEmit` | **PASS** | Exit `0` |
| `npx eslint src/app/page.tsx src/components/dashboard/ExecutiveOverview.tsx` | **PASS** | Exit `0` (`0` errors, `0` warnings) |
| Principal Dashboard Settled Render (`1440×900`) | **PASS** | Hero, KPIs, 3 donut slots, Activity, Results & Quick Actions verified |
| Fee Collection Donut Accuracy | **PASS** | `₹2,95,000` collected + `₹80,000` outstanding = `₹3,75,000` demand (`79%`) |
| Examination Overview Donut Accuracy | **PASS** | `Approved: 1`, `Moderated: 0`, `Submitted: 1`, `Draft: 3` (`5` total) |
| Attendance & Published Results Honest Empty States | **PASS** | Both show explicit empty states when `0` evaluated/published records exist |
| HOD Dashboard Settled Render (`1440×900`) | **PASS** | Verified with `Khushali Sharma • Head of the Department` header |
| Responsive Overflow Sweep (`1440`, `1024`, `768`, `430`, `390`, `360`) | **PASS** | All 6 viewports `overflow: false` |
| Browser Console Errors | **PASS** | `0` errors |
| Temporary Session Cleanup | **PASS** | `DELETED_TEMP_SESSIONS: 4` |
| Protected Databases Unchanged | **PASS** | Exact SHA-256 and byte-size match (below) |

### Screenshots
- Principal Dashboard Desktop (`1440×900`): [`g3614_dashboard_principal_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3614_dashboard_principal_desktop.png)
- Analytics, Activity, Published Results & Quick Actions: [`g3614_dashboard_analytics_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3614_dashboard_analytics_desktop.png)
- HOD Dashboard Desktop (`1440×900`): [`g3614_dashboard_hod_desktop.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3614_dashboard_hod_desktop.png)
- Mobile Dashboard (`390×844`): [`g3614_dashboard_mobile.png`](file:///G:/rpihm-campusos/docs/design-audit-g34/screenshots/g3614_dashboard_mobile.png)

---

## 6. Git State & Protected Database Fingerprints

- **Git:** `main` @ `52719a471e58fb7945824fbb3d9688e2d727708d` (no commits, pushes, resets, or migrations performed)
- **`prisma/dev.db`:** `909,312` bytes — SHA-256 `1025E5BE5875C28FF4D61938C8118E136AF7C6E5209148F283DDBF2AD690B7DE` (unchanged)
- **`prisma/dev.db.pre_notices_migration.bak`:** `749,568` bytes — SHA-256 `66EE497945F228E918FBA9573A4AE79CAAE24A4C05AA123860AAA4C3776A8F26` (unchanged)

---

## 7. Known Limitations

- **Attendance evaluated records & officially published exam results** are currently `0` in `prisma/isolated_dev.db` for AY `2026-27`; both widgets render honest empty states until real records are evaluated/published.
- **Pre-existing out-of-scope note:** `npm run build` static prerender error on `/modules/help` remains untouched (from G.3.6.2).

**G.3.6 module-refinement sequence complete. Stopped after G.3.6.14 (Dashboard).**
