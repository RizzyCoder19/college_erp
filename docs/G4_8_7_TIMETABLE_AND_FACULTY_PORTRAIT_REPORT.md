# G.4.8.7 Timetable and faculty portraits

## Implementation

The weekly grid retains its shared time axis, sticky headers and internal scrolling. Its bounds follow the selected schedule. A compact day overview counts entries and measures the union of occupied intervals, so simultaneous classes do not double-count clock hours. Selecting a day focuses the schedule. Simultaneous classes retain the existing chooser and detail panel.

## Portraits

The shared IdentityPhoto component supports an extra-small schedule size alongside its existing profile sizes. It reserves space while loading, uses lazy image loading and falls back to initials on errors or missing verified photos. The timetable repository checks the assigned staff member's linked verified photo and returns the existing authorized faculty photo endpoint. The detail panel uses a larger portrait. Each simultaneous class can be inspected individually. The current assignment model identifies one staff member per assignment.

The runtime contains 36 staff records and one linked verified photo. Read-only checks found zero linked-photo ownership mismatches and zero timetable entries with a verified linked photo. No photograph was added or inferred. The visible timetable therefore uses initials. Actual photo delivery for a scheduled faculty member remains unverified.

## Browser evidence

Settled isolated-runtime screenshots at 1440×900, 1360×960, 1024×768, 768×1024 and 390×844 are in [evidence](evidence/g4_8_7/). All sizes loaded the timetable. Desktop and tablet headers aligned. The mobile view retains day navigation. The desktop screenshot was inspected. The final compact title adjustment followed capture. Full filter and photo-error interaction tests were not run.

## Files changed

- src/components/common/IdentityPhoto.tsx
- src/components/modules/attendance/timetableLayout.ts
- src/components/modules/timetable/TimetableView.tsx
- src/lib/dal/timetableRepository.ts
- This report and the evidence screenshots

## Validation

TypeScript and focused ESLint passed. Screenshots used the isolated runtime on port 3018. Image loading is lazy and reserves dimensions. No comparative performance benchmark was collected. No database records, schema or environment files were changed.

Protected SHA-256 values matched before and after:

- dev.db: ba4fb896d4a624df683a8afb6127968e398130685590bf80496eaeee638ff443
- isolated_dev.db: cd094b4c51fed89d0e60549d1dcec0b8aa7d163b2f1f907b900647dfe49a3658
- isolated_test.db: c2ec49f59af7c9b850c811642ba700ca011877370417219e34e88b4ded098833
- g4_1_academic_disposable.db: 7c8fe2165a22c1c5d6d24f376863d4fc46deec4e011f7a4e3829c3c4353cbccb
# G.5.1 follow-up

The shared portrait mapping now also supports labelled demonstration images in the faculty and student directories, dossiers and timetable. See [G.5.1 report](G5_1_IDENTITY_AND_PORTRAIT_EXPERIENCE_REPORT.md) for coverage and limitations.

