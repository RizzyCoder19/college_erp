# G.4.8.6 Weekly timetable layout correction

The timetable restores time-positioned day columns and a shared hour axis. The workspace scrolls internally and keeps day headers sticky. The subject key is collapsible. Overlapping classes are grouped into a selectable list that opens the existing detail panel. Individual blocks expose additional information through that panel. Narrow blocks may clamp titles to avoid overlap.

Desktop and tablet show the grid. Mobile retains the selected-day view. Filters, week navigation, provisioning and other perspectives remain in place. No database records or schema were changed.

## Browser evidence

The isolated runtime displayed 14 of 14 slots. Screenshots are in [evidence](evidence/g4_8_6/).

| Viewport | Observed |
| --- | --- |
| 1440 × 900 | All six headers visible together at the same vertical position. Desktop screenshot inspected. |
| 1024 × 768 | Six headers visible after reducing the minimum grid width. Screenshot inspected. |
| 768 × 1024 | Six headers present in the internally scrollable grid. |
| 390 × 844 | Selected-day layout used. Screenshot inspected. |

The screenshot captures preceded the final title-clamping and day-focus adjustments. Full interaction testing of every filter and perspective remains outstanding. The desktop sample contains simultaneous division classes grouped into a single block, with each available through the chooser.

## Static checks

TypeScript and focused ESLint passed before the final title-clamping and day-focus adjustments. No database writes were requested by this change.

Final TypeScript (`tsc --noEmit --incremental false`) and focused ESLint completed with exit code 0 after the final adjustments.

### G.4.8.7 timetable portrait update

The weekly timetable adds an occupied-time overview and uses the shared identity portrait component with verified staff-photo links and initials fallbacks. See [the milestone report](G4_8_7_TIMETABLE_AND_FACULTY_PORTRAIT_REPORT.md) for validation limits.
