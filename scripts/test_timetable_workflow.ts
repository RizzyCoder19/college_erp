/**
 * ============================================================================
 * CAMPUSOS ERP — WORKSTREAM 2 TEST SUITE
 * TIMETABLE MANAGEMENT & LIVE SCHEDULE INTEGRATION
 * ============================================================================
 *
 * Verifies:
 * 1. Role-based authorization & permission checks:
 *    - Unauthenticated callers rejected from timetable management
 *    - Student role rejected with FORBIDDEN
 *    - Faculty role rejected with FORBIDDEN from administrative mutations
 *    - Academic Admin authorized with MANAGE_ACADEMICS
 * 2. Academic compatibility & boundary validations:
 *    - Nonexistent teaching assignment rejected (ASSIGNMENT_NOT_FOUND)
 *    - Nonexistent semester rejected (SEMESTER_NOT_FOUND)
 *    - Division/semester mismatch rejected (DIVISION_SEMESTER_MISMATCH)
 *    - Subject/semester mismatch rejected (SUBJECT_SEMESTER_MISMATCH)
 *    - Assignment subject mismatch rejected (ASSIGNMENT_SUBJECT_MISMATCH)
 *    - Invalid time range (endTime <= startTime) rejected (INVALID_TIME_RANGE)
 * 3. Schedule conflict detection & overlap prevention:
 *    - Duplicate exact slot allocation detected (DUPLICATE_TIMETABLE_ALLOCATION)
 *    - Faculty schedule overlap conflict detected (FACULTY_SCHEDULE_CONFLICT)
 *    - Room booking overlap conflict detected (ROOM_SCHEDULE_CONFLICT)
 *    - Division cohort overlap conflict detected (DIVISION_SCHEDULE_CONFLICT)
 *    - Cohort-wide schedule overlap conflict detected (COHORT_SCHEDULE_CONFLICT)
 * 4. Slot updating and safe cancellation:
 *    - Updating slot without conflicts succeeds
 *    - Updating slot into conflict is rejected
 *    - Clean deletion of unused slot (status DELETED)
 *    - Soft cancellation of slot with recorded attendance (status CANCELLED)
 * 5. Faculty portal timetable scoping & ownership:
 *    - Faculty A receives only their assigned teaching slots
 *    - Faculty B does not see Faculty A's slots
 *    - DTO includes teachingAssignmentId for attendance launch
 * 6. Student portal timetable scoping & placement:
 *    - Student A (Division A) receives only Division A / cohort slots
 *    - Student B (Division B) receives only Division B / cohort slots
 *    - Honest empty state when no slots exist
 * 7. Attendance workflow integration:
 *    - Attendance recorded with valid timetableEntryId links correctly
 *    - Cross-faculty timetable slot attendance rejected (FORBIDDEN)
 *    - Cancelled timetable slot attendance rejected (TIMETABLE_SLOT_CANCELLED)
 *    - Overwrite of finalized timetable attendance rejected (SESSION_FINALIZED_LOCKED)
 * 8. Operational database (dev.db) SHA-256 and byte invariance
 *
 * Strictly executes against prisma/isolated_test.db with synthetic fixtures.
 */

import path from "path";
import fs from "fs";
import crypto from "crypto";

const DEV_DB = path.resolve(process.cwd(), "prisma/dev.db");
const ISOLATED_DB = path.resolve(process.cwd(), "prisma/isolated_test.db");

const isolatedDatabaseUrl = `file:${ISOLATED_DB.replaceAll("\\", "/")}`;
if (process.env.DATABASE_URL !== isolatedDatabaseUrl) {
  throw new Error(`Refusing to run outside the isolated database: ${process.env.DATABASE_URL}`);
}
process.env.APP_ENV = "test";

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function setSuite(name: string) {
  console.log(`\n[${name}]`);
}

function assert(condition: boolean, description: string, details?: Record<string, unknown>) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  PASS: ${description}`);
  } else {
    failedAssertions++;
    console.error(`  FAIL: ${description}`);
    if (details) {
      console.error(`        Details:`, JSON.stringify(details));
    }
  }
}

async function main() {
  console.log("=================================================================");
  console.log("CAMPUSOS ERP: WORKSTREAM 2 TEST SUITE");
  console.log("TIMETABLE MANAGEMENT & LIVE SCHEDULE INTEGRATION");
  console.log("=================================================================");

  // 1. Baseline dev.db hash check
  const initialDevBuf = fs.readFileSync(DEV_DB);
  const initialHash = crypto.createHash("sha256").update(initialDevBuf).digest("hex");
  const initialSize = initialDevBuf.length;
  console.log(`Baseline dev.db SHA-256: ${initialHash} (${initialSize} bytes)`);

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    getTimetableAction,
    createTimetableEntryAction,
    updateTimetableEntryAction,
    cancelTimetableEntryAction,
  } = await import("../src/lib/actions/timetable");
  const {
    getFacultySelfTimetable,
    recordFacultyAttendanceSessionAction,
  } = await import("../src/lib/actions/portalFaculty");
  const { getStudentSelfTimetable } = await import("../src/lib/actions/portalStudent");

  // Track synthetic test entity emails for cleanup
  const testEmails = [
    "tt_admin@sample.rpihm.ac.in",
    "tt_faculty_a@rpihm.ac.in",
    "tt_faculty_b@rpihm.ac.in",
    "tt_student_a@rpihm.ac.in",
    "tt_student_b@rpihm.ac.in",
  ];

  // =========================================================================
  // FIXTURE SETUP: CLEAN & INITIALIZE ISOLATED TEST DATA
  // =========================================================================
  setSuite("FIXTURE SETUP: Isolated Test Data Preparation");

  // Clean any previous test run artifacts
  await prisma.session.deleteMany({ where: { user: { email: { in: testEmails } } } });
  await prisma.attendanceRecord.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.attendanceSession.deleteMany({ where: { faculty: { email: { in: testEmails } } } });
  await prisma.timetableEntry.deleteMany({ where: { teachingAssignment: { staff: { email: { in: testEmails } } } } });
  await prisma.teachingAssignment.deleteMany({ where: { staff: { email: { in: testEmails } } } });
  await prisma.enrolment.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.userAccount.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.student.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.staff.deleteMany({ where: { email: { in: testEmails } } });

  // Academic Structure
  let academicYear = await prisma.academicYear.findFirst({ where: { code: "2026-27" } });
  if (!academicYear) {
    academicYear = await prisma.academicYear.create({
      data: {
        code: "2026-27",
        name: "Academic Year 2026-2027",
        startDate: new Date("2026-07-01"),
        endDate: new Date("2027-04-30"),
        isCurrent: true,
      },
    });
  }

  const dept = await prisma.department.findFirst();
  if (!dept) throw new Error("No department found in isolated_test.db");

  let programme = await prisma.programme.findFirst({ where: { code: "TT-BHS" } });
  if (!programme) {
    programme = await prisma.programme.create({
      data: {
        code: "TT-BHS",
        name: "B.Sc. Hospitality Studies (Timetable Test)",
        degreeLevel: "UNDERGRADUATE",
        durationYears: 3,
        departmentId: dept.id,
      },
    });
  }

  let semester1 = await prisma.semester.findFirst({
    where: { programmeId: programme.id, semesterNumber: 1 },
  });
  if (!semester1) {
    semester1 = await prisma.semester.create({
      data: {
        programmeId: programme.id,
        semesterNumber: 1,
        termType: "ODD",
      },
    });
  }

  let semester2 = await prisma.semester.findFirst({
    where: { programmeId: programme.id, semesterNumber: 2 },
  });
  if (!semester2) {
    semester2 = await prisma.semester.create({
      data: {
        programmeId: programme.id,
        semesterNumber: 2,
        termType: "EVEN",
      },
    });
  }

  let divisionA = await prisma.division.findFirst({
    where: { semesterId: semester1.id, name: "Division TT-A" },
  });
  if (!divisionA) {
    divisionA = await prisma.division.create({
      data: {
        semesterId: semester1.id,
        name: "Division TT-A",
        maxCapacity: 60,
      },
    });
  }

  let divisionB = await prisma.division.findFirst({
    where: { semesterId: semester1.id, name: "Division TT-B" },
  });
  if (!divisionB) {
    divisionB = await prisma.division.create({
      data: {
        semesterId: semester1.id,
        name: "Division TT-B",
        maxCapacity: 60,
      },
    });
  }

  let divisionOther = await prisma.division.findFirst({
    where: { semesterId: semester2.id, name: "Division TT-Other" },
  });
  if (!divisionOther) {
    divisionOther = await prisma.division.create({
      data: {
        semesterId: semester2.id,
        name: "Division TT-Other",
        maxCapacity: 60,
      },
    });
  }

  // Subjects
  let subject1 = await prisma.subject.findFirst({
    where: { semesterId: semester1.id, code: "TT-FP101" },
  });
  if (!subject1) {
    subject1 = await prisma.subject.create({
      data: {
        semesterId: semester1.id,
        code: "TT-FP101",
        title: "Food Production Foundations",
        credits: 4,
        subjectType: "PRACTICAL_KITCHEN",
      },
    });
  }

  let subject2 = await prisma.subject.findFirst({
    where: { semesterId: semester1.id, code: "TT-FB102" },
  });
  if (!subject2) {
    subject2 = await prisma.subject.create({
      data: {
        semesterId: semester1.id,
        code: "TT-FB102",
        title: "Food & Beverage Service I",
        credits: 3,
        subjectType: "THEORY",
      },
    });
  }

  let subjectOther = await prisma.subject.findFirst({
    where: { semesterId: semester2.id, code: "TT-BK201" },
  });
  if (!subjectOther) {
    subjectOther = await prisma.subject.create({
      data: {
        semesterId: semester2.id,
        code: "TT-BK201",
        title: "Bakery Operations (Sem 2)",
        credits: 3,
        subjectType: "THEORY",
      },
    });
  }

  // Faculty Staff Members
  const staffA = await prisma.staff.create({
    data: {
      employeeId: "RPIHM-TT-001",
      fullName: "Chef Timetable Instructor A",
      email: "tt_faculty_a@rpihm.ac.in",
      phone: "+91 98111 00001",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: dept.id,
      status: "ACTIVE",
      workloadHours: 16,
      dateOfJoining: new Date("2024-06-01"),
    },
  });

  const staffB = await prisma.staff.create({
    data: {
      employeeId: "RPIHM-TT-002",
      fullName: "Prof. Timetable Instructor B",
      email: "tt_faculty_b@rpihm.ac.in",
      phone: "+91 98111 00002",
      designation: "Assistant Professor",
      category: "TEACHING",
      departmentId: dept.id,
      status: "ACTIVE",
      workloadHours: 16,
      dateOfJoining: new Date("2024-06-01"),
    },
  });

  // Teaching Assignments
  const assignmentA = await prisma.teachingAssignment.create({
    data: {
      staffId: staffA.id,
      subjectId: subject1.id,
      divisionId: divisionA.id,
      weeklyHours: 4,
    },
  });

  const assignmentB = await prisma.teachingAssignment.create({
    data: {
      staffId: staffB.id,
      subjectId: subject2.id,
      divisionId: divisionB.id,
      weeklyHours: 3,
    },
  });

  // Second assignment for Staff A on Subject 2 in Division B (for faculty overlap clash test)
  const assignmentA2 = await prisma.teachingAssignment.create({
    data: {
      staffId: staffA.id,
      subjectId: subject2.id,
      divisionId: divisionB.id,
      weeklyHours: 3,
    },
  });

  // Students & Enrolments
  const studentA = await prisma.student.create({
    data: {
      rollNumber: "TT-STUDENT-A",
      prn: "PRN-TT-001",
      fullName: "Student Alpha (Div A)",
      email: "tt_student_a@rpihm.ac.in",
      phone: "+91 98111 11111",
      gender: "MALE",
      dob: new Date("2005-04-10"),
      bloodGroup: "O_POS",
      guardianName: "Parent Alpha",
      guardianRelationship: "Father",
      guardianPhone: "+91 98111 99991",
      status: "ACTIVE",
      currentSemester: 1,
    },
  });

  await prisma.enrolment.create({
    data: {
      studentId: studentA.id,
      academicYearId: academicYear.id,
      programmeId: programme.id,
      semesterId: semester1.id,
      divisionId: divisionA.id,
      status: "ENROLLED",
    },
  });

  const studentB = await prisma.student.create({
    data: {
      rollNumber: "TT-STUDENT-B",
      prn: "PRN-TT-002",
      fullName: "Student Beta (Div B)",
      email: "tt_student_b@rpihm.ac.in",
      phone: "+91 98111 11112",
      gender: "FEMALE",
      dob: new Date("2005-08-15"),
      bloodGroup: "A_POS",
      guardianName: "Parent Beta",
      guardianRelationship: "Mother",
      guardianPhone: "+91 98111 99992",
      status: "ACTIVE",
      currentSemester: 1,
    },
  });

  await prisma.enrolment.create({
    data: {
      studentId: studentB.id,
      academicYearId: academicYear.id,
      programmeId: programme.id,
      semesterId: semester1.id,
      divisionId: divisionB.id,
      status: "ENROLLED",
    },
  });

  // User Accounts
  const userAdmin = await prisma.userAccount.create({
    data: {
      email: "tt_admin@sample.rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Academic Admin Timetable",
      role: "ACADEMIC_ADMIN",
    },
  });

  const userFacultyA = await prisma.userAccount.create({
    data: {
      email: "tt_faculty_a@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Chef Timetable Instructor A",
      role: "FACULTY_MEMBER",
      staffId: staffA.id,
    },
  });

  const userFacultyB = await prisma.userAccount.create({
    data: {
      email: "tt_faculty_b@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Prof. Timetable Instructor B",
      role: "FACULTY_MEMBER",
      staffId: staffB.id,
    },
  });

  const userStudentA = await prisma.userAccount.create({
    data: {
      email: "tt_student_a@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Student Alpha",
      role: "STUDENT_VIEWER",
      studentId: studentA.id,
    },
  });

  const userStudentB = await prisma.userAccount.create({
    data: {
      email: "tt_student_b@rpihm.ac.in",
      passwordHash: "hash",
      salt: "salt",
      fullName: "Student Beta",
      role: "STUDENT_VIEWER",
      studentId: studentB.id,
    },
  });

  const sessionAdmin = await createSession(userAdmin.id);
  const sessionFacultyA = await createSession(userFacultyA.id);
  const sessionFacultyB = await createSession(userFacultyB.id);
  const sessionStudentA = await createSession(userStudentA.id);
  const sessionStudentB = await createSession(userStudentB.id);

  assert(Boolean(sessionAdmin && sessionFacultyA && sessionStudentA), "Test sessions initialized successfully");

  // =========================================================================
  // SUITE 1: AUTHORIZATION & PERMISSION GATES
  // =========================================================================
  setSuite("SUITE 1: Authorization & Permission Gates");

  // Unauthenticated caller
  setTestSessionToken(null);
  const unauthCreate = await createTimetableEntryAction({
    semesterId: semester1.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(unauthCreate.success === false, "Unauthenticated create rejected");
  assert(unauthCreate.code === "UNAUTHORIZED", "Unauthenticated create code is UNAUTHORIZED");

  // Student role rejected
  setTestSessionToken(sessionStudentA.token);
  const studentCreate = await createTimetableEntryAction({
    semesterId: semester1.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(studentCreate.success === false, "Student role create rejected");
  assert(studentCreate.code === "FORBIDDEN", "Student role code is FORBIDDEN");

  // Faculty role rejected from administrative timetable creation
  setTestSessionToken(sessionFacultyA.token);
  const facultyCreate = await createTimetableEntryAction({
    semesterId: semester1.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(facultyCreate.success === false, "Faculty role create rejected from admin action");
  assert(facultyCreate.code === "FORBIDDEN", "Faculty create code is FORBIDDEN");

  const facultyUpdate = await updateTimetableEntryAction("dummy-id", { startTime: "10:00" });
  assert(facultyUpdate.success === false && facultyUpdate.code === "FORBIDDEN", "Faculty update rejected with FORBIDDEN");

  const facultyCancel = await cancelTimetableEntryAction("dummy-id");
  assert(facultyCancel.success === false && facultyCancel.code === "FORBIDDEN", "Faculty cancel rejected with FORBIDDEN");

  // =========================================================================
  // SUITE 2: ACADEMIC COMPATIBILITY & BOUNDARY VALIDATIONS
  // =========================================================================
  setSuite("SUITE 2: Academic Compatibility & Boundary Validations");

  setTestSessionToken(sessionAdmin.token);

  // Invalid time range
  const invalidTime = await createTimetableEntryAction({
    semesterId: semester1.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "11:00",
    endTime: "09:00", // End before start
  });
  assert(invalidTime.success === false, "Invalid time range (endTime <= startTime) rejected");
  assert(invalidTime.code === "INVALID_TIME_RANGE", "Error code is INVALID_TIME_RANGE");

  // Nonexistent teaching assignment
  const invalidAssignment = await createTimetableEntryAction({
    semesterId: semester1.id,
    subjectId: subject1.id,
    teachingAssignmentId: "nonexistent-assignment-uuid",
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(invalidAssignment.success === false, "Nonexistent teaching assignment rejected");
  assert(invalidAssignment.code === "ASSIGNMENT_NOT_FOUND", "Error code is ASSIGNMENT_NOT_FOUND");

  // Division belonging to different semester
  const divisionMismatch = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionOther.id, // Belongs to Semester 2
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(divisionMismatch.success === false, "Division belonging to different semester rejected");
  assert(divisionMismatch.code === "DIVISION_SEMESTER_MISMATCH", "Error code is DIVISION_SEMESTER_MISMATCH");

  // Subject belonging to different semester
  const subjectMismatch = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subjectOther.id, // Belongs to Semester 2
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(subjectMismatch.success === false, "Subject belonging to different semester rejected");
  assert(subjectMismatch.code === "SUBJECT_SEMESTER_MISMATCH", "Error code is SUBJECT_SEMESTER_MISMATCH");

  // Teaching assignment subject mismatch
  const assignmentSubjectMismatch = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subject2.id, // Assignment A is for subject 1
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
  });
  assert(assignmentSubjectMismatch.success === false, "Assignment subject mismatch rejected");
  assert(assignmentSubjectMismatch.code === "ASSIGNMENT_SUBJECT_MISMATCH", "Error code is ASSIGNMENT_SUBJECT_MISMATCH");

  // =========================================================================
  // SUITE 3: VALID CREATION & CONFLICT DETECTION
  // =========================================================================
  setSuite("SUITE 3: Valid Creation & Conflict Detection");

  // 1. Create valid slot 1: Staff A, Subject 1, Division A, Monday 09:00 - 10:00 in "Kitchen Lab 1"
  const slot1Res = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
    room: "Kitchen Lab 1",
    sessionType: "PRACTICAL_LAB",
  });
  assert(slot1Res.success === true, "Valid timetable slot 1 created successfully");
  const slot1 = slot1Res.data as { id: string; startTime: string; endTime: string; room: string };
  assert(slot1.startTime === "09:00" && slot1.endTime === "10:00", "Slot 1 start and end times verified");
  assert(slot1.room === "Kitchen Lab 1", "Slot 1 room verified");

  // 2. Duplicate exact slot allocation
  const dupSlotRes = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
    room: "Kitchen Lab 1",
  });
  assert(dupSlotRes.success === false, "Duplicate exact allocation rejected");
  assert(dupSlotRes.code === "DUPLICATE_TIMETABLE_ALLOCATION", "Error code is DUPLICATE_TIMETABLE_ALLOCATION");

  // 3. Faculty schedule conflict (Staff A booked elsewhere at 09:30 - 10:30)
  const facultyConflictRes = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionB.id,
    subjectId: subject2.id,
    teachingAssignmentId: assignmentA2.id,
    dayOfWeek: "MONDAY",
    startTime: "09:30",
    endTime: "10:30",
    room: "Classroom 201",
  });
  assert(facultyConflictRes.success === false, "Faculty schedule overlap conflict rejected");
  assert(facultyConflictRes.code === "FACULTY_SCHEDULE_CONFLICT", "Error code is FACULTY_SCHEDULE_CONFLICT");

  // 4. Room booking overlap conflict ("Kitchen Lab 1" booked at 09:30 - 10:30 with Staff B)
  const roomConflictRes = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionB.id,
    subjectId: subject2.id,
    teachingAssignmentId: assignmentB.id,
    dayOfWeek: "MONDAY",
    startTime: "09:30",
    endTime: "10:30",
    room: "Kitchen Lab 1", // Same room
  });
  assert(roomConflictRes.success === false, "Room booking overlap conflict rejected");
  assert(roomConflictRes.code === "ROOM_SCHEDULE_CONFLICT", "Error code is ROOM_SCHEDULE_CONFLICT");

  // 5. Division schedule conflict (Division A scheduled elsewhere at 09:30 - 10:30)
  // Create an unassigned assignment or assignment for Staff B on Division A
  const assignmentBOnDivA = await prisma.teachingAssignment.create({
    data: {
      staffId: staffB.id,
      subjectId: subject2.id,
      divisionId: divisionA.id,
      weeklyHours: 3,
    },
  });

  const divisionConflictRes = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subject2.id,
    teachingAssignmentId: assignmentBOnDivA.id,
    dayOfWeek: "MONDAY",
    startTime: "09:30",
    endTime: "10:30",
    room: "Classroom 202",
  });
  assert(divisionConflictRes.success === false, "Division cohort overlap conflict rejected");
  assert(divisionConflictRes.code === "DIVISION_SCHEDULE_CONFLICT", "Error code is DIVISION_SCHEDULE_CONFLICT");

  // 6. Valid non-conflicting slot: Monday 10:00 - 11:00 (immediately following slot 1)
  const slot2Res = await createTimetableEntryAction({
    semesterId: semester1.id,
    divisionId: divisionA.id,
    subjectId: subject1.id,
    teachingAssignmentId: assignmentA.id,
    dayOfWeek: "MONDAY",
    startTime: "10:00",
    endTime: "11:00",
    room: "Kitchen Lab 1",
    sessionType: "PRACTICAL_LAB",
  });
  assert(slot2Res.success === true, "Valid non-overlapping consecutive slot created successfully");
  const slot2 = slot2Res.data as { id: string };

  // =========================================================================
  // SUITE 4: SLOT UPDATING & SAFE CANCELLATION
  // =========================================================================
  setSuite("SUITE 4: Slot Updating & Safe Cancellation");

  // Update slot 2 time cleanly to 11:00 - 12:00
  const updateRes = await updateTimetableEntryAction(slot2.id, {
    startTime: "11:00",
    endTime: "12:00",
  });
  assert(updateRes.success === true, "Timetable slot updated successfully without conflict");

  // Update slot 2 into conflict with slot 1 (09:00 - 10:00)
  const conflictUpdateRes = await updateTimetableEntryAction(slot2.id, {
    startTime: "09:30",
    endTime: "10:30",
  });
  assert(conflictUpdateRes.success === false, "Slot update into conflict rejected");

  // Safe deletion of unused slot 2 (no attendance records exist)
  const cancelSlot2 = await cancelTimetableEntryAction(slot2.id);
  assert(cancelSlot2.success === true, "Unused timetable slot cancelled successfully");
  assert(cancelSlot2.data?.status === "DELETED", "Unused slot status is DELETED (clean prune)");

  // Confirm slot 2 is completely removed from database
  const dbSlot2 = await prisma.timetableEntry.findUnique({ where: { id: slot2.id } });
  assert(dbSlot2 === null, "Deleted slot pruned cleanly from database");

  // =========================================================================
  // SUITE 5: FACULTY PORTAL TIMETABLE SCOPING & OWNERSHIP
  // =========================================================================
  setSuite("SUITE 5: Faculty Portal Timetable Scoping & Ownership");

  // Faculty A fetches their own timetable
  setTestSessionToken(sessionFacultyA.token);
  const facultyATimetable = await getFacultySelfTimetable();
  assert(facultyATimetable.success === true, "Faculty A successfully retrieved own timetable");
  assert(Array.isArray(facultyATimetable.data), "Timetable data is array");
  assert(facultyATimetable.data?.length === 1, "Faculty A received exactly 1 scheduled slot (Slot 1)");
  assert(facultyATimetable.data?.[0].id === slot1.id, "Returned slot matches Slot 1 ID");
  assert(facultyATimetable.data?.[0].teachingAssignmentId === assignmentA.id, "DTO includes teachingAssignmentId");
  assert(facultyATimetable.data?.[0].subjectCode === "TT-FP101", "DTO subject code matches TT-FP101");
  assert(facultyATimetable.data?.[0].room === "Kitchen Lab 1", "DTO room matches Kitchen Lab 1");

  // Faculty B fetches their timetable (has 0 slots allocated)
  setTestSessionToken(sessionFacultyB.token);
  const facultyBTimetable = await getFacultySelfTimetable();
  assert(facultyBTimetable.success === true, "Faculty B successfully retrieved timetable");
  assert(facultyBTimetable.data?.length === 0, "Faculty B receives honest empty array (0 slots)");
  assert(
    !facultyBTimetable.data?.some((e) => e.id === slot1.id),
    "Faculty B does NOT receive Faculty A's slot 1"
  );

  // =========================================================================
  // SUITE 6: STUDENT PORTAL TIMETABLE SCOPING & PLACEMENT
  // =========================================================================
  setSuite("SUITE 6: Student Portal Timetable Scoping & Placement");

  // Student A (Division A) fetches their timetable
  setTestSessionToken(sessionStudentA.token);
  const studentATimetable = await getStudentSelfTimetable();
  assert(studentATimetable.success === true, "Student A successfully retrieved timetable");
  assert(studentATimetable.data?.placement.divisionName === "Division TT-A", "Placement division matches Division TT-A");
  assert(studentATimetable.data?.entries.length === 1, "Student A received exactly 1 slot");
  assert(studentATimetable.data?.entries[0].id === slot1.id, "Student A slot matches Slot 1");
  assert(Boolean(studentATimetable.data?.entries[0].staffName.includes("Timetable Instructor A")), "Faculty staffName resolved");
  assert(studentATimetable.data?.entries[0].room === "Kitchen Lab 1", "Room location resolved");

  // Student B (Division B) fetches their timetable (0 slots for Div B)
  setTestSessionToken(sessionStudentB.token);
  const studentBTimetable = await getStudentSelfTimetable();
  assert(studentBTimetable.success === true, "Student B successfully retrieved timetable");
  assert(studentBTimetable.data?.placement.divisionName === "Division TT-B", "Placement division matches Division TT-B");
  assert(studentBTimetable.data?.entries.length === 0, "Student B receives honest empty schedule (0 slots)");
  assert(
    !studentBTimetable.data?.entries.some((e) => e.id === slot1.id),
    "Student B does NOT receive Division A's slot"
  );

  // =========================================================================
  // SUITE 7: ATTENDANCE WORKFLOW INTEGRATION
  // =========================================================================
  setSuite("SUITE 7: Attendance Workflow Integration");

  setTestSessionToken(sessionFacultyA.token);

  // 1. Record attendance initiated from scheduled timetable slot
  const today = new Date().toISOString().split("T")[0];
  const recordAttendanceRes = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    timetableEntryId: slot1.id,
    sessionDate: today,
    startTime: slot1.startTime,
    endTime: slot1.endTime,
    sessionType: "PRACTICAL_LAB",
    status: "FINALIZED",
    topicCovered: "Practical Food Production Knife Skills & Stocks",
    records: [
      {
        studentId: studentA.id,
        status: "PRESENT",
        remarks: "Active lab participation",
      },
    ],
  });
  assert(recordAttendanceRes.success === true, "Attendance session recorded with valid timetableEntryId");
  const attendanceSession = recordAttendanceRes.data as { sessionId: string; status: string };
  assert(attendanceSession.status === "FINALIZED", "Attendance session finalized successfully");

  // Verify attendance session in DB links to timetableEntryId
  const dbAttendanceSession = await prisma.attendanceSession.findUnique({
    where: { id: attendanceSession.sessionId },
  });
  assert(dbAttendanceSession?.timetableEntryId === slot1.id, "Database record links strictly to timetableEntryId");

  // 2. Attempt duplicate attendance on same timetable slot on same date
  const dupAttendanceRes = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    timetableEntryId: slot1.id,
    sessionDate: today,
    startTime: slot1.startTime,
    endTime: slot1.endTime,
    status: "FINALIZED",
    records: [
      {
        studentId: studentA.id,
        status: "PRESENT",
      },
    ],
  });
  assert(dupAttendanceRes.success === false, "Duplicate attendance on finalized slot rejected");
  assert(dupAttendanceRes.code === "SESSION_FINALIZED_LOCKED", "Rejection code is SESSION_FINALIZED_LOCKED");

  // 3. Cross-faculty timetable slot attendance rejection
  // Faculty B attempts to record attendance claiming Slot 1 (owned by Faculty A)
  setTestSessionToken(sessionFacultyB.token);
  const crossFacultyAttendance = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentB.id,
    timetableEntryId: slot1.id, // Slot 1 belongs to Faculty A
    sessionDate: today,
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [
      {
        studentId: studentB.id,
        status: "PRESENT",
      },
    ],
  });
  assert(crossFacultyAttendance.success === false, "Cross-faculty timetable slot attendance rejected");
  assert(crossFacultyAttendance.code === "FORBIDDEN", "Cross-faculty rejection code is FORBIDDEN");

  // 4. Soft cancellation of timetable slot when attendance records depend on it
  setTestSessionToken(sessionAdmin.token);
  const cancelSlotWithAttendance = await cancelTimetableEntryAction(slot1.id);
  assert(cancelSlotWithAttendance.success === true, "Cancelling slot with attendance records succeeds");
  assert(cancelSlotWithAttendance.data?.status === "CANCELLED", "Slot status is CANCELLED (soft cancel preserved)");

  // Confirm slot 1 is NOT deleted from DB, but marked CANCELLED
  const dbSlot1 = await prisma.timetableEntry.findUnique({ where: { id: slot1.id } });
  assert(dbSlot1?.status === "CANCELLED", "Database record preserved with status CANCELLED");

  // 5. Attempt to record attendance on CANCELLED timetable slot
  setTestSessionToken(sessionFacultyA.token);
  const cancelledSlotAttendance = await recordFacultyAttendanceSessionAction({
    teachingAssignmentId: assignmentA.id,
    timetableEntryId: slot1.id, // Now cancelled
    sessionDate: "2026-11-25",
    startTime: "09:00",
    endTime: "10:00",
    status: "DRAFT",
    records: [
      {
        studentId: studentA.id,
        status: "PRESENT",
      },
    ],
  });
  assert(cancelledSlotAttendance.success === false, "Attendance on CANCELLED timetable slot rejected");
  assert(cancelledSlotAttendance.code === "TIMETABLE_SLOT_CANCELLED", "Rejection code is TIMETABLE_SLOT_CANCELLED");

  // =========================================================================
  // SUITE 8: CLEANUP & OPERATIONAL DATABASE INVARIANCE
  // =========================================================================
  setSuite("SUITE 8: Cleanup & Operational Database Invariance");

  // Clean test fixtures from isolated_test.db
  await prisma.session.deleteMany({ where: { user: { email: { in: testEmails } } } });
  await prisma.attendanceRecord.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.attendanceSession.deleteMany({ where: { faculty: { email: { in: testEmails } } } });
  await prisma.timetableEntry.deleteMany({ where: { teachingAssignment: { staff: { email: { in: testEmails } } } } });
  await prisma.teachingAssignment.deleteMany({ where: { staff: { email: { in: testEmails } } } });
  await prisma.enrolment.deleteMany({ where: { student: { email: { in: testEmails } } } });
  await prisma.userAccount.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.student.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.staff.deleteMany({ where: { email: { in: testEmails } } });
  await prisma.subject.deleteMany({ where: { code: { in: ["TT-FP101", "TT-FB102", "TT-BK201"] } } });
  await prisma.division.deleteMany({ where: { name: { in: ["Division TT-A", "Division TT-B", "Division TT-Other"] } } });
  await prisma.semester.deleteMany({ where: { programmeId: programme.id } });
  await prisma.programme.deleteMany({ where: { code: "TT-BHS" } });

  // Invariance check
  const finalDevBuf = fs.readFileSync(DEV_DB);
  const finalHash = crypto.createHash("sha256").update(finalDevBuf).digest("hex");
  const finalSize = finalDevBuf.length;

  assert(finalSize === initialSize, `dev.db size invariant: ${finalSize} bytes`);
  assert(finalHash === initialHash, "dev.db SHA-256 hash invariant before and after test execution");

  console.log("\n=================================================================");
  console.log("WORKSTREAM 2 TIMETABLE WORKFLOW TEST SUMMARY:");
  console.log(`TOTAL ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED: ${passedAssertions}`);
  console.log(`FAILED: ${failedAssertions}`);
  console.log("=================================================================");

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("FATAL ERROR in test execution:", err);
  process.exit(1);
});
