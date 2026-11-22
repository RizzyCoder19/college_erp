/**
 * Workstream 4 Stage 4C — Student & Faculty Portal Viewports Test Suite
 *
 * Comprehensive tests covering:
 * 1. Student Schedule Filtering by Enrolled Semester & Division (Scoping Invariant)
 * 2. Campus-Local Day Selection & Chronological Slot Ordering
 * 3. Live Academic Session Status Derivation (Scheduled, Upcoming, In Progress, Completed)
 * 4. Cancelled Timetable Entry Exclusion (status !== "CANCELLED")
 * 5. Grounded Room Presentation & Missing Room Fallback ("Location TBA")
 * 6. Faculty Timetable Cross-Programme Commitments Preservation
 * 7. Variable-Duration Sessions & Side-by-Side Matrix Overlap Math
 * 8. Operational Database Immutability Verification (dev.db strictly untouched)
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";

import {
  computeGridTimeBounds,
  computeDaySlotLayout,
  calculateGridPosition,
  TimetableCardItem,
} from "../src/components/modules/attendance/timetableLayout";

import {
  ACADEMIC_DAYS,
  getCampusTime,
  deriveClassLiveStatus,
  getSessionTypeTheme,
} from "../src/components/modules/portal/StudentTodayScheduleWidget";

import {
  mapFacultyEntryToCardItem,
} from "../src/components/modules/portal/FacultyWeeklyTimetableMatrix";

import { FacultyTimetableEntryDTO } from "../src/lib/actions/portalFaculty";
import { StudentSelfTimetableData } from "../src/lib/actions/portalStudent";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, details?: unknown) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}`);
    if (details !== undefined) {
      console.error("         Details:", details);
    }
  }
}

console.log("\n===============================================================================");
console.log("WORKSTREAM 4 STAGE 4C: STUDENT & FACULTY PORTAL VIEWPORTS TEST SUITE");
console.log("===============================================================================\n");

// Record operational DB hash before testing
const DEV_DB_PATH = path.resolve(__dirname, "../prisma/dev.db");
const devDbBeforeBuf = fs.readFileSync(DEV_DB_PATH);
const devDbBeforeHash = crypto.createHash("sha256").update(devDbBeforeBuf).digest("hex");
const devDbBeforeSize = devDbBeforeBuf.length;

// -----------------------------------------------------------------------------
// SECTION 1: Student Schedule Scoping & Enrollment Invariants
// -----------------------------------------------------------------------------
console.log("1. Student Schedule Scoping & Enrollment Invariants:");

const mockStudentTimetable: StudentSelfTimetableData = {
  placement: {
    programmeName: "Bachelor of Hotel Management",
    programmeCode: "BHM",
    semesterNumber: 3,
    divisionName: "Division A",
    academicYearName: "2024-2025",
  },
  entries: [
    {
      id: "entry-01",
      dayOfWeek: "MONDAY",
      startTime: "11:30",
      endTime: "12:30",
      room: "101",
      sessionType: "THEORY",
      subject: {
        code: "BHM301",
        title: "Food Production Operations",
        credits: 4,
        subjectType: "THEORY",
      },
      staffName: "Chef Ramsay",
      status: "SCHEDULED",
    },
    {
      id: "entry-02",
      dayOfWeek: "MONDAY",
      startTime: "09:00",
      endTime: "11:00",
      room: "BTK-Lab",
      sessionType: "PRACTICAL_KITCHEN",
      subject: {
        code: "BHM302",
        title: "Advanced Culinary Techniques",
        credits: 4,
        subjectType: "PRACTICAL",
      },
      staffName: "Chef Oliver",
      status: "SCHEDULED",
    },
    {
      id: "entry-03",
      dayOfWeek: "MONDAY",
      startTime: "14:00",
      endTime: "15:00",
      room: null, // missing room
      sessionType: "TUTORIAL",
      subject: {
        code: "BHM303",
        title: "Hospitality Management Tutorial",
        credits: 2,
        subjectType: "TUTORIAL",
      },
      staffName: "Prof. McGonagall",
      status: "SCHEDULED",
    },
    {
      id: "entry-04",
      dayOfWeek: "MONDAY",
      startTime: "15:30",
      endTime: "16:30",
      room: "202",
      sessionType: "THEORY",
      subject: {
        code: "BHM304",
        title: "Beverage Service",
        credits: 3,
        subjectType: "THEORY",
      },
      staffName: "Sommelier Davis",
      status: "CANCELLED", // cancelled entry
    },
    {
      id: "entry-05",
      dayOfWeek: "TUESDAY",
      startTime: "10:00",
      endTime: "11:00",
      room: "105",
      sessionType: "THEORY",
      subject: {
        code: "BHM305",
        title: "Front Office Management",
        credits: 4,
        subjectType: "THEORY",
      },
      staffName: "Dr. Watson",
      status: "SCHEDULED",
    },
  ],
};

// 1.1 Filter by selected day and exclude CANCELLED
const mondayEntries = mockStudentTimetable.entries
  .filter((e) => e.dayOfWeek === "MONDAY" && e.status !== "CANCELLED")
  .sort((a, b) => a.startTime.localeCompare(b.startTime));

assert(
  mondayEntries.length === 3,
  "Active Monday entries count excludes cancelled sessions (3 of 4)",
  { count: mondayEntries.length }
);

assert(
  mondayEntries.every((e) => e.status !== "CANCELLED"),
  "No cancelled entries present in active day entries"
);

// 1.2 Chronological sorting verification
assert(
  mondayEntries[0].startTime === "09:00" &&
  mondayEntries[1].startTime === "11:30" &&
  mondayEntries[2].startTime === "14:00",
  "Monday entries are strictly chronologically sorted (09:00 -> 11:30 -> 14:00)"
);

// 1.3 Tuesday entries check
const tuesdayEntries = mockStudentTimetable.entries
  .filter((e) => e.dayOfWeek === "TUESDAY" && e.status !== "CANCELLED");

assert(
  tuesdayEntries.length === 1 && tuesdayEntries[0].id === "entry-05",
  "Tuesday entries isolated correctly from Monday entries"
);

// -----------------------------------------------------------------------------
// SECTION 2: Campus-Local Day Selection & Timezone Invariants (Asia/Kolkata)
// -----------------------------------------------------------------------------
console.log("\n2. Campus-Local Day Selection & Timezone Invariants (Asia/Kolkata):");

// 2.1 Monday in Asia/Kolkata
const kolkataMonday = getCampusTime("2026-11-23T10:00:00+05:30");
assert(
  kolkataMonday.academicDay === "MONDAY" &&
  !kolkataMonday.isSunday &&
  kolkataMonday.clockMinutes === 600,
  "Case 2.1: Monday 10:00 AM IST resolves to MONDAY with 600 clock minutes"
);

// 2.2 Sunday in Asia/Kolkata
const kolkataSunday = getCampusTime("2026-11-22T10:00:00+05:30");
assert(
  kolkataSunday.academicDay === null &&
  kolkataSunday.isSunday &&
  kolkataSunday.dayOfWeek === "SUNDAY",
  "Case 2.2: Sunday in IST resolves to isSunday: true and academicDay: null"
);

// 2.3 Sunday never resolves to Monday (Correction B)
assert(
  kolkataSunday.academicDay !== "MONDAY",
  "Case 2.3: Sunday in Asia/Kolkata strictly never resolves to MONDAY"
);

// 2.4 UTC browser instant corresponding to Monday in India
// 2026-11-22T20:30:00Z is 20:30 Sunday in London (UTC), but 02:00 Monday in India (UTC+05:30)
const utcCrossDateInstant = getCampusTime("2026-11-22T20:30:00Z");
assert(
  utcCrossDateInstant.academicDay === "MONDAY" &&
  !utcCrossDateInstant.isSunday &&
  utcCrossDateInstant.clockMinutes === 120,
  "Case 2.4: Sunday 20:30 UTC correctly resolves to Monday 02:00 in campus Asia/Kolkata timezone"
);

// 2.5 Instant where viewer's calendar date differs from campus date
// 2026-11-21T20:30:00Z is Saturday in London, but Sunday 02:00 in India
const utcSaturdayToIndiaSunday = getCampusTime("2026-11-21T20:30:00Z");
assert(
  utcSaturdayToIndiaSunday.academicDay === null &&
  utcSaturdayToIndiaSunday.isSunday,
  "Case 2.5: Saturday 20:30 UTC correctly resolves to Sunday (non-instructional) in campus timezone"
);

// 2.6 Academic days structure integrity
assert(
  ACADEMIC_DAYS.length === 6 &&
  ACADEMIC_DAYS.includes("MONDAY") &&
  ACADEMIC_DAYS.includes("SATURDAY") &&
  !(ACADEMIC_DAYS as readonly string[]).includes("SUNDAY"),
  "Case 2.6: Academic instructional days include Monday through Saturday (6 days, Sunday excluded)"
);

// 2.7 Midnight transition simulation (Correction D)
const beforeMidnight = getCampusTime("2026-11-23T23:59:00+05:30");
const afterMidnight = getCampusTime("2026-11-24T00:01:00+05:30");
assert(
  beforeMidnight.academicDay === "MONDAY" &&
  beforeMidnight.clockMinutes === 1439 &&
  afterMidnight.academicDay === "TUESDAY" &&
  afterMidnight.clockMinutes === 1 &&
  beforeMidnight.campusDateString !== afterMidnight.campusDateString,
  "Case 2.7: Campus clock and academic day synchronously transition across midnight (Monday 23:59 -> Tuesday 00:01)"
);

// 2.8 Sunday schedule rendering invariant (Correction B)
// When campus day is Sunday (null academicDay), Monday slots must remain Scheduled (never In Progress or Live Day)
const sundayViewingMondaySlot = deriveClassLiveStatus("09:00", "11:00", "MONDAY", null, 600);
assert(
  sundayViewingMondaySlot.label === "Scheduled",
  "Case 2.8: Viewing Monday timetable on Sunday strictly marks classes as Scheduled"
);

// -----------------------------------------------------------------------------
// SECTION 3: Live Academic Session Status Derivation (Correction C)
// -----------------------------------------------------------------------------
console.log("\n3. Live Academic Session Status Derivation (Correction C):");

// 3.1 Non-today day is always "Scheduled"
const nonTodayStatus = deriveClassLiveStatus("09:00", "11:00", "TUESDAY", "MONDAY", 9 * 60 + 30);
assert(
  nonTodayStatus.label === "Scheduled",
  "Case 3.1: Session on a future/different day is labelled 'Scheduled' regardless of clock time"
);

// 3.2 Today: 08:59 for a 09:00-11:00 session -> "Upcoming"
const upcomingStatus = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 8 * 60 + 59); // 08:59
assert(
  upcomingStatus.label === "Upcoming",
  "Case 3.2: 09:00-11:00 session checked at 08:59 is 'Upcoming'"
);

// 3.3 Today: 09:00 (exact start minute) -> "In Progress"
const atStartStatus = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 9 * 60); // 09:00
assert(
  atStartStatus.label === "In Progress",
  "Case 3.3: 09:00-11:00 session checked at exactly 09:00 is 'In Progress'"
);

// 3.4 Today: 10:15 (mid-session) -> "In Progress"
const inProgressStatus = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 10 * 60 + 15); // 10:15
assert(
  inProgressStatus.label === "In Progress",
  "Case 3.4: 09:00-11:00 session checked at 10:15 is 'In Progress'"
);

// 3.5 Today: 10:59 (final minute before completion) -> "In Progress"
const at1059Status = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 10 * 60 + 59); // 10:59
assert(
  at1059Status.label === "In Progress",
  "Case 3.5: 09:00-11:00 session checked at 10:59 is 'In Progress'"
);

// 3.6 Today: 11:00 (exact end minute) -> "Completed" (Half-open interval: startMin <= now < endMin)
const atEndStatus = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 11 * 60); // 11:00
assert(
  atEndStatus.label === "Completed",
  "Case 3.6: 09:00-11:00 session checked at exactly 11:00 is 'Completed' under [start, end) interval"
);

// 3.7 Today: 11:01 (after end minute) -> "Completed"
const completedStatus = deriveClassLiveStatus("09:00", "11:00", "MONDAY", "MONDAY", 11 * 60 + 1); // 11:01
assert(
  completedStatus.label === "Completed",
  "Case 3.7: 09:00-11:00 session checked at 11:01 is 'Completed'"
);

// 3.8 Consecutive sessions transition at 11:00 (10:00-11:00 and 11:00-12:00)
const sessionAStatusAt1100 = deriveClassLiveStatus("10:00", "11:00", "MONDAY", "MONDAY", 11 * 60);
const sessionBStatusAt1100 = deriveClassLiveStatus("11:00", "12:00", "MONDAY", "MONDAY", 11 * 60);
assert(
  sessionAStatusAt1100.label === "Completed" && sessionBStatusAt1100.label === "In Progress",
  "Case 3.8: At consecutive boundary (11:00), expiring Session A is 'Completed' and incoming Session B is 'In Progress'"
);

// -----------------------------------------------------------------------------
// SECTION 4: Session Type Theming & Room Grounding
// -----------------------------------------------------------------------------
console.log("\n4. Session Type Theming & Room Grounding:");

const labTheme = getSessionTypeTheme("PRACTICAL_KITCHEN");
assert(
  labTheme.timeBorder.includes("emerald"),
  "PRACTICAL_KITCHEN receives emerald visual accent theme"
);

const theoryTheme = getSessionTypeTheme("THEORY");
assert(
  theoryTheme.timeBorder.includes("1657D9") || theoryTheme.pill.includes("blue"),
  "THEORY receives standard blue academic theme"
);

const tutorialTheme = getSessionTypeTheme("TUTORIAL");
assert(
  tutorialTheme.timeBorder.includes("purple"),
  "TUTORIAL receives purple visual accent theme"
);

// Missing room verification
function formatRoomDisplay(room: string | null | undefined): string {
  return room ? `Room ${room}` : "Location TBA";
}

assert(
  formatRoomDisplay("BTK-Lab") === "Room BTK-Lab",
  "Assigned room formats as 'Room BTK-Lab'"
);

assert(
  formatRoomDisplay(null) === "Location TBA",
  "Null room safely defaults to 'Location TBA' without inventing synthetic rooms"
);

assert(
  formatRoomDisplay("") === "Location TBA",
  "Empty room string safely defaults to 'Location TBA'"
);

// -----------------------------------------------------------------------------
// SECTION 5: Faculty Timetable Cross-Programme Representation
// -----------------------------------------------------------------------------
console.log("\n5. Faculty Timetable Cross-Programme Representation:");

const mockFacultyEntries: FacultyTimetableEntryDTO[] = [
  {
    id: "fac-entry-01",
    teachingAssignmentId: "ta-01",
    subjectId: "sub-01",
    semesterId: "sem-01",
    divisionId: "div-01",
    subjectCode: "BHM101",
    subjectTitle: "Intro to Hospitality",
    programmeCode: "BHM",
    semesterNumber: 1,
    divisionName: "Div A",
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
    durationHours: 1.0,
    room: "101",
    sessionType: "THEORY",
    status: "SCHEDULED",
  },
  {
    id: "fac-entry-02",
    teachingAssignmentId: "ta-02",
    subjectId: "sub-02",
    semesterId: "sem-02",
    divisionId: "div-02",
    subjectCode: "DHM201",
    subjectTitle: "Food & Beverage Service",
    programmeCode: "DHM",
    semesterNumber: 2,
    divisionName: "Div B",
    dayOfWeek: "MONDAY",
    startTime: "10:30",
    endTime: "13:30", // 3-hour lab
    durationHours: 3.0,
    room: "Basic Training Kitchen",
    sessionType: "PRACTICAL_KITCHEN",
    status: "SCHEDULED",
  },
  {
    id: "fac-entry-03",
    teachingAssignmentId: "ta-03",
    subjectId: "sub-03",
    semesterId: "sem-03",
    divisionId: null,
    subjectCode: "BHM301",
    subjectTitle: "Front Office Operations",
    programmeCode: "BHM",
    semesterNumber: 3,
    divisionName: null,
    dayOfWeek: "TUESDAY",
    startTime: "14:00",
    endTime: "15:00",
    durationHours: 1.0,
    room: "204",
    sessionType: "THEORY",
    status: "CANCELLED", // cancelled
  },
];

// Verify card conversion preserves cross-programme properties
const convertedCard1 = mapFacultyEntryToCardItem(mockFacultyEntries[0]);
assert(
  convertedCard1.subject.code === "BHM101" &&
  convertedCard1.teachingAssignmentId === "ta-01" &&
  convertedCard1.division?.name === "Div A",
  "Faculty entry mapped cleanly to TimetableCardItem preserving teachingAssignmentId and division"
);

const convertedCard2 = mapFacultyEntryToCardItem(mockFacultyEntries[1]);
assert(
  convertedCard2.subject.code === "DHM201" &&
  convertedCard2.sessionType === "PRACTICAL_KITCHEN",
  "Cross-programme DHM entry mapped accurately with kitchen lab session type"
);

// -----------------------------------------------------------------------------
// SECTION 6: Variable-Duration Sessions & Matrix Layout Positioning
// -----------------------------------------------------------------------------
console.log("\n6. Variable-Duration Sessions & Matrix Layout Positioning:");

// Convert all active faculty entries to card items
const activeFacultyCards = mockFacultyEntries
  .filter((e) => e.status !== "CANCELLED")
  .map(mapFacultyEntryToCardItem);

// 6.1 Grid Time Bounds
const timeBounds = computeGridTimeBounds(activeFacultyCards, 480, 1080); // 08:00 - 18:00
assert(
  timeBounds.startMinutes === 480 && timeBounds.endMinutes === 1080,
  "Grid time bounds correctly default to 08:00 (480) - 18:00 (1080) enclosing 09:00-13:30"
);

// 6.2 Positioning math
const pxPerMinute = 1.0; // 60px per hour
const pos1 = calculateGridPosition("09:00", "10:00", timeBounds.startMinutes, pxPerMinute);
// Card 1: 09:00 - 10:00 (540 - 600 min). Total = 600 min. Top = (540-480) * 1.0 = 60px. Height = 60 * 1.0 = 60px.
assert(
  Math.abs(pos1.topPx - 60) < 0.01 && Math.abs(pos1.heightPx - 60) < 0.01,
  "1-hour session (09:00-10:00) positioned at topPx: 60px, heightPx: 60px with pxPerMinute=1.0"
);

const pos2 = calculateGridPosition("10:30", "13:30", timeBounds.startMinutes, pxPerMinute);
// Card 2: 10:30 - 13:30 (630 - 810 min). Top = (630-480) * 1.0 = 150px. Height = 180 * 1.0 = 180px.
assert(
  Math.abs(pos2.topPx - 150) < 0.01 && Math.abs(pos2.heightPx - 180) < 0.01,
  "3-hour lab session (10:30-13:30) positioned at topPx: 150px, heightPx: 180px with pxPerMinute=1.0"
);

// 6.3 Overlapping concurrent sessions resolution
const concurrentCards: TimetableCardItem[] = [
  {
    id: "conc-01",
    dayOfWeek: "WEDNESDAY",
    startTime: "09:00",
    endTime: "12:00", // 3-hour practical
    room: "Lab A",
    sessionType: "PRACTICAL_LAB",
    subjectId: "sub-1",
    teachingAssignmentId: "ta-1",
    subject: { id: "sub-1", code: "CS101", title: "Computing Lab 1" },
  },
  {
    id: "conc-02",
    dayOfWeek: "WEDNESDAY",
    startTime: "09:00",
    endTime: "10:30", // Concurrent session
    room: "Lab B",
    sessionType: "PRACTICAL_LAB",
    subjectId: "sub-2",
    teachingAssignmentId: "ta-2",
    subject: { id: "sub-2", code: "CS102", title: "Computing Lab 2" },
  },
  {
    id: "conc-03",
    dayOfWeek: "WEDNESDAY",
    startTime: "10:30",
    endTime: "12:00", // Sequential session in 2nd slot
    room: "Lab B",
    sessionType: "PRACTICAL_LAB",
    subjectId: "sub-3",
    teachingAssignmentId: "ta-3",
    subject: { id: "sub-3", code: "CS103", title: "Computing Lab 3" },
  },
];

const layoutResult = computeDaySlotLayout(concurrentCards, timeBounds.startMinutes, pxPerMinute);
assert(
  layoutResult.length === 3,
  "All 3 concurrent/sequential slots laid out without drops"
);

// conc-01 and conc-02 overlap at 09:00-10:30, so they should be assigned to different columns
const slot1 = layoutResult.find((s) => s.entry.id === "conc-01")!;
const slot2 = layoutResult.find((s) => s.entry.id === "conc-02")!;
const slot3 = layoutResult.find((s) => s.entry.id === "conc-03")!;

assert(
  slot1.leftPercent !== slot2.leftPercent,
  "Overlapping concurrent labs (conc-01 and conc-02) assigned distinct leftPercent"
);

assert(
  slot3.entry.id === "conc-03" && slot3.topPx > slot2.topPx,
  "Sequential lab slot3 positioned below concurrent slot2"
);

assert(
  slot1.widthPercent <= 50 && slot2.widthPercent <= 50,
  "Overlapping slots configured with widthPercent <= 50% for side-by-side rendering"
);

// -----------------------------------------------------------------------------
// SECTION 7: Stage 4D Attendance Boundary Invariant
// -----------------------------------------------------------------------------
console.log("\n7. Stage 4D Attendance Boundary Invariant:");

// Read FacultyWeeklyTimetableMatrix source to verify zero matrix attendance buttons
const matrixSource = fs.readFileSync(
  path.resolve(__dirname, "../src/components/modules/portal/FacultyWeeklyTimetableMatrix.tsx"),
  "utf8"
);

const mode1Parts = matrixSource.split("{/* MODE 1: MATRIX GRID VIEW */}");
const [matrixGridOnly, listSectionOnly] = (mode1Parts[1] || "").split("{/* MODE 2: CARD LIST VIEW");

const matrixGridHasAttendanceButton =
  (matrixGridOnly || "").includes("Take Attendance") ||
  (matrixGridOnly || "").includes("Initiate Attendance") ||
  (matrixGridOnly || "").includes("openRecordAttendanceModal");

assert(
  !matrixGridHasAttendanceButton,
  "Stage 4D Boundary: Matrix grid contains 0 attendance launch buttons"
);

// Card list view preserves onInitiateAttendance
const cardListHasAttendanceButton =
  (listSectionOnly || "").includes("onInitiateAttendance") &&
  (listSectionOnly || "").includes("Initiate Attendance");

assert(
  cardListHasAttendanceButton,
  "Card list view preserves pre-existing onInitiateAttendance roll-call action"
);

// -----------------------------------------------------------------------------
// SECTION 8: Operational Database Immutability Verification
// -----------------------------------------------------------------------------
console.log("\n8. Operational Database Immutability Verification:");

const devDbAfterBuf = fs.readFileSync(DEV_DB_PATH);
const devDbAfterHash = crypto.createHash("sha256").update(devDbAfterBuf).digest("hex");
const devDbAfterSize = devDbAfterBuf.length;

assert(
  devDbBeforeHash === devDbAfterHash,
  "prisma/dev.db SHA-256 hash unchanged throughout testing",
  { before: devDbBeforeHash, after: devDbAfterHash }
);

assert(
  devDbBeforeSize === devDbAfterSize,
  "prisma/dev.db exact size preserved throughout testing",
  { size: devDbAfterSize }
);

// Check accepted historical backup
const BAK_PATH = path.resolve(__dirname, "../prisma/dev.db.pre_notices_migration.bak");
const bakBuf = fs.readFileSync(BAK_PATH);
const bakHash = crypto.createHash("sha256").update(bakBuf).digest("hex");
assert(
  bakHash === "66ee497945f228e918fba9573a4ae79caae24a4c05aa123860aaa4c3776a8f26",
  "prisma/dev.db.pre_notices_migration.bak SHA-256 matches accepted baseline",
  { hash: bakHash }
);

// -----------------------------------------------------------------------------
// Summary
// -----------------------------------------------------------------------------
console.log("\n===============================================================================");
console.log(`TEST RESULTS: ${passedTests} PASSED / ${totalTests} TOTAL (${failedTests} FAILED)`);
console.log("===============================================================================\n");

if (failedTests > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
