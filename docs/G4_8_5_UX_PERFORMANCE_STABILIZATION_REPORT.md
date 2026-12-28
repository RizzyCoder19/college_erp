# G.4.8.5 UX and rendering stabilization

### Rendering follow-up

The development log showed Watchpack scanning the drive root. Turbopack now uses the repository root. Content reveals remain visible before hydration, and the search bar retains its pointer lighting with fewer continuously animated surfaces. The sign-in form is visible on arrival while the lamp remains interactive.

The production build and TypeScript checks passed before the final sign-in visibility adjustment. HTTP checks against the isolated production runtime returned 200 for the home, login, timetable, faculty and student routes. Authenticated module rendering and subjective lag still require user-session verification.

## Scope and findings

The dashboard fee card placed its currency and radial indicator in the same narrow flex row. Treasury ticks used a fixed increment that produced excessive labels at larger totals. The desktop timetable used fixed-height, narrow, absolutely positioned cards with truncated titles and conditional faculty details. Its initial programme details were fetched again by the scope effect.

## Changes

- `src/components/dashboard/ExecutiveOverview.tsx` separates the fee label and ring from the amount and demand.
- `src/components/viz/TreasuryIntelligenceChart.tsx` bounds the vertical tick count, increases label space and plot height, and keeps a minimum plotting width with horizontal scrolling.
- `src/components/modules/timetable/TimetableView.tsx` gives weekly day cards natural heights, wraps subject and faculty information, keeps room and session details visible, adjusts filter columns, and shares in-flight reads. Empty days remain compact. Other perspectives and slot detail interactions remain available.
- Screenshots are in `docs/evidence/g4_8_5/`.

## Browser measurements

Headless Chrome, isolated integration runtime, Next development server, one navigation per viewport and route in each run. Readiness was based on visible content markers. Times include development compilation and competing local work. These samples do not establish a reliable speedup. Action duplicates count repeated action identifiers within the navigation, including requests with potentially different arguments. Layout shift is the sum of observed shifts without recent input, not a standardized session-window CLS score.

| Viewport | Route | Ready ms before / after | Action requests before / after | Repeated action IDs before / after | Shift sum before / after | Long tasks before / after |
| --- | --- | --- | --- | --- | --- | --- |
| 1440 | Dashboard | 1659 / 13880 | 2 / 1 | 0 / 0 | 0 / 0 | 6 / 3 |
| 1440 | Timetable | 11623 / 19148 | 17 / 13 | 10 / 6 | 0.077 / 0.510 | 7 / 3 |
| 768 | Dashboard | 3287 / 17076 | 4 / 3 | 1 / 0 | 0 / 0 | 3 / 4 |
| 768 | Timetable | 8191 / 14988 | 17 / 13 | 10 / 7 | 0.163 / 0.029 | 5 / 2 |
| 390 | Dashboard | 2600 / 4803 | 6 / 3 | 3 / 0 | 0.00012 / 0.00007 | 3 / 1 |
| 390 | Timetable | 7771 / 44249 | 16 / 13 | 9 / 7 | 0.139 / 0.138 | 3 / 3 |

No browser exceptions or logged errors were captured in those samples. Desktop timetable shift increased in the sampled run. Requests remain, and navigation times did not improve in these samples. Further warm production-mode profiling is needed before claiming a performance improvement. Subsequent minor visual/loading adjustments followed the measured run.

## Validation and boundaries

TypeScript and focused ESLint completed successfully before the final minor styling/loading adjustments. No database writes, schema changes, migrations, environment changes or new dependencies were made by this milestone. The four protected database SHA-256 values matched their initial fingerprints.

- dev.db: `ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443`
- isolated_dev.db: `cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658`
- isolated_test.db: `c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833`
- g4_1_academic_disposable.db: `7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb`

The runtime database was locked by the running application when a filesystem hash was attempted. No runtime fingerprint was established at that point.

Final TypeScript (`tsc --noEmit --incremental false`) and focused ESLint on the three changed components completed with exit code 0 after the final edits. Settled pages were inspected at 1440, 768 and 390 pixels. Desktop and mobile screenshots reflect the final KPI typography. The mobile timetable screenshot shows the filter area; day cards are below the fold.

### G.4.8.6 weekly timetable correction

The weekly workspace returns to a shared time axis and simultaneous day columns. Simultaneous classes open a chooser leading to the existing slot detail panel. The subject key is collapsible. See [the layout report](G4_8_6_WEEKLY_TIMETABLE_LAYOUT_REPORT.md).
