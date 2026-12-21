/**
 * ============================================================================
 * CAMPUSOS ERP — MILESTONE 2D MANUAL ACCEPTANCE FINDINGS & FILTERING VERIFICATION
 * ============================================================================
 *
 * Verifies resolution of manual acceptance findings:
 * 1. Progression Rejection Classification & User Guidance:
 *    - Accurate distinction between legitimate academic restrictions and database conflicts.
 *    - 7 Controlled Synthetic Test Scenarios (all prefixed with SYN_TEST_):
 *      a) SYN_TEST_ELIGIBLE_PASS: Published PASSED result -> ELIGIBLE, progresses cleanly.
 *      b) SYN_TEST_UNPUBLISHED: DRAFT result -> RESULTS_PENDING, guidance on publication.
 *      c) SYN_TEST_POLICY_ATKT: Published ATKT result -> POLICY_BLOCKED, unratified policy.
 *      d) SYN_TEST_WITHHELD: Published WITHHELD result -> RESULT_WITHHELD, disciplinary clearance.
 *      e) SYN_TEST_NO_RESULT: No exam result record -> NO_RESULT_RECORD, no assessment record.
 *      f) SYN_TEST_DIVISION_FULL: Target division at max capacity -> DIVISION_CAPACITY_EXCEEDED.
 *      g) SYN_TEST_ALREADY_ENROLLED: Existing destination enrolment -> ALREADY_ENROLLED.
 *
 * 2. Examinations & Results Multi-Dimensional Filtering:
 *    - Querying summaries by examSessionId.
 *    - Multi-tier filtering by programmeId (cohort).
 *    - Multi-tier filtering by semesterId.
 *    - Multi-tier filtering by subjectId (course).
 *    - Clean handling of empty results.
 *
 * 3. Database Invariance & Safety:
 *    - Target database: prisma/isolated_test.db ONLY.
 *    - Operational database (prisma/dev.db) and backup remain byte-for-byte invariant.
 */

process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

import crypto from "crypto";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { StudentRepository } from "../src/lib/dal/studentRepository";
import { ExamRepository } from "../src/lib/dal/examRepository";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

let testAcademicYearId: string | null = null;

async function runManualFindingsTests() {
  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE 2D MANUAL ACCEPTANCE & FILTERING TEST SUITE");
  console.log("Target Database: prisma/isolated_test.db ONLY");
  console.log("=================================================================\n");

  const devDbPath = "prisma/dev.db";
  const bakDbPath = "prisma/dev.db.pre_notices_migration.bak";
  const initialDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  console.log("1. SEEDING CONTROLLED SYNTHETIC TEST FIXTURES (SYN_TEST_)...");
  const timestamp = Date.now();

  // Create Academic Years
  const aySource = await prisma.academicYear.create({
    data: {
      code: `SYN-AY26-${timestamp}`,
      name: `Synthetic AY 2026-${timestamp}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = aySource.id;

  const ayDest = await prisma.academicYear.create({
    data: {
      code: `SYN-AY27-${timestamp}`,
      name: `Synthetic AY 2027-${timestamp}`,
      startDate: new Date("2027-06-01"),
      endDate: new Date("2028-05-31"),
      isCurrent: false,
    },
  });

  // Create Department & Programme
  const dept = await prisma.department.create({
    data: {
      code: `SYN-DEP-${timestamp}`,
      name: `Synthetic Dept ${timestamp}`,
    },
  });

  const progA = await prisma.programme.create({
    data: {
      code: `SYN-PRG-A-${timestamp}`,
      name: `Synthetic Programme Alpha ${timestamp}`,
      degreeLevel: "UNDERGRADUATE",
      departmentId: dept.id,
      durationYears: 3,
    },
  });

  const progB = await prisma.programme.create({
    data: {
      code: `SYN-PRG-B-${timestamp}`,
      name: `Synthetic Programme Beta ${timestamp}`,
      degreeLevel: "UNDERGRADUATE",
      departmentId: dept.id,
      durationYears: 3,
    },
  });

  // Create Semesters for Programme A
  const sem1 = await prisma.semester.create({
    data: {
      programmeId: progA.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  const sem2 = await prisma.semester.create({
    data: {
      programmeId: progA.id,
      semesterNumber: 2,
      termType: "EVEN",
    },
  });

  // Create Semester for Programme B (for cross-programme filtering verification)
  const semB1 = await prisma.semester.create({
    data: {
      programmeId: progB.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  // Create Divisions
  const div1A = await prisma.division.create({
    data: {
      name: "Division A",
      semesterId: sem1.id,
      maxCapacity: 60,
    },
  });

  const div2A = await prisma.division.create({
    data: {
      name: "Division A",
      semesterId: sem2.id,
      maxCapacity: 60,
    },
  });

  // Division with capacity 1 to test DIVISION_CAPACITY_EXCEEDED
  const div2Full = await prisma.division.create({
    data: {
      name: "Division Full",
      semesterId: sem2.id,
      maxCapacity: 1,
    },
  });

  // Subjects
  const subjTheory1 = await prisma.subject.create({
    data: {
      code: `SYN-SUB-101-${timestamp}`,
      title: "Synthetic Algorithmic Theory",
      credits: 4,
      semesterId: sem1.id,
    },
  });

  const subjTheory2 = await prisma.subject.create({
    data: {
      code: `SYN-SUB-102-${timestamp}`,
      title: "Synthetic Database Foundations",
      credits: 4,
      semesterId: sem1.id,
    },
  });

  const subjProgB = await prisma.subject.create({
    data: {
      code: `SYN-SUB-B101-${timestamp}`,
      title: "Synthetic Hospitality Principles",
      credits: 4,
      semesterId: semB1.id,
    },
  });

  // Exam Session
  const examSession = await prisma.examSession.create({
    data: {
      academicYearId: aySource.id,
      name: `Synthetic SEE Nov ${timestamp}`,
      sessionCode: `SYN-SEE-${timestamp}`,
      sessionType: "REGULAR",
      status: "ACTIVE",
      startDate: new Date("2026-11-15"),
      endDate: new Date("2026-11-30"),
    },
  });

  // Create 7 Synthetic Students
  const students = await Promise.all([
    // 1. SYN_TEST_ELIGIBLE_PASS
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_1_${timestamp}`,
        prn: `SYN_TEST_PRN_1_${timestamp}`,
        fullName: "SYN_TEST_ELIGIBLE_PASS Student",
        email: `syn_pass_${timestamp}@campusos.internal`,
        phone: "9876543401",
        dob: new Date("2004-01-01"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 2. SYN_TEST_UNPUBLISHED
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_2_${timestamp}`,
        prn: `SYN_TEST_PRN_2_${timestamp}`,
        fullName: "SYN_TEST_UNPUBLISHED Student",
        email: `syn_unpub_${timestamp}@campusos.internal`,
        phone: "9876543402",
        dob: new Date("2004-01-02"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 3. SYN_TEST_POLICY_ATKT
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_3_${timestamp}`,
        prn: `SYN_TEST_PRN_3_${timestamp}`,
        fullName: "SYN_TEST_POLICY_ATKT Student",
        email: `syn_atkt_${timestamp}@campusos.internal`,
        phone: "9876543403",
        dob: new Date("2004-01-03"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 4. SYN_TEST_WITHHELD
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_4_${timestamp}`,
        prn: `SYN_TEST_PRN_4_${timestamp}`,
        fullName: "SYN_TEST_WITHHELD Student",
        email: `syn_withheld_${timestamp}@campusos.internal`,
        phone: "9876543404",
        dob: new Date("2004-01-04"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 5. SYN_TEST_NO_RESULT
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_5_${timestamp}`,
        prn: `SYN_TEST_PRN_5_${timestamp}`,
        fullName: "SYN_TEST_NO_RESULT Student",
        email: `syn_noresult_${timestamp}@campusos.internal`,
        phone: "9876543405",
        dob: new Date("2004-01-05"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 6. SYN_TEST_DIVISION_FULL
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_6_${timestamp}`,
        prn: `SYN_TEST_PRN_6_${timestamp}`,
        fullName: "SYN_TEST_DIVISION_FULL Student",
        email: `syn_divfull_${timestamp}@campusos.internal`,
        phone: "9876543406",
        dob: new Date("2004-01-06"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
    // 7. SYN_TEST_ALREADY_ENROLLED
    prisma.student.create({
      data: {
        rollNumber: `SYN_TEST_ROLL_7_${timestamp}`,
        prn: `SYN_TEST_PRN_7_${timestamp}`,
        fullName: "SYN_TEST_ALREADY_ENROLLED Student",
        email: `syn_already_${timestamp}@campusos.internal`,
        phone: "9876543407",
        dob: new Date("2004-01-07"),
        currentSemester: 1,
        status: "ACTIVE",
      },
    }),
  ]);

  const [stdPass, stdUnpub, stdAtkt, stdWithheld, stdNoRes, stdDivFull, stdAlready] = students;

  // Enrol all 7 students in Semester 1, Division 1A
  const enrolments = await Promise.all(
    students.map((std) =>
      prisma.enrolment.create({
        data: {
          studentId: std.id,
          academicYearId: aySource.id,
          programmeId: progA.id,
          semesterId: sem1.id,
          divisionId: div1A.id,
          status: "ENROLLED",
        },
      })
    )
  );

  // For stdDivFull, put an existing student in div2Full so its capacity (1) is completely exhausted
  const existingDivFullStudent = await prisma.student.create({
    data: {
      rollNumber: `SYN_EXISTING_OCCUPANT_${timestamp}`,
      prn: `SYN_EXISTING_PRN_${timestamp}`,
      fullName: "Existing Occupant of Division Full",
      email: `syn_occupant_${timestamp}@campusos.internal`,
      phone: "9876543408",
      dob: new Date("2003-01-01"),
      currentSemester: 2,
      status: "ACTIVE",
    },
  });
  await prisma.enrolment.create({
    data: {
      studentId: existingDivFullStudent.id,
      academicYearId: ayDest.id,
      programmeId: progA.id,
      semesterId: sem2.id,
      divisionId: div2Full.id,
      status: "ENROLLED",
    },
  });

  // For stdAlready, create a pre-existing COMPLETED/WITHDRAWN enrolment in Semester 2 to test duplicate protection
  await prisma.enrolment.create({
    data: {
      studentId: stdAlready.id,
      academicYearId: ayDest.id,
      programmeId: progA.id,
      semesterId: sem2.id,
      divisionId: div2A.id,
      status: "WITHDRAWN",
    },
  });

  // Create Exam Result Summaries for the relevant students:
  // 1. stdPass: PUBLISHED + PASSED
  const sumPass = await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdPass.id,
      enrolmentId: enrolments[0].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 165,
      percentage: 82.5,
      sgpa: 8.6,
      letterGrade: "A+",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });
  await prisma.subjectResultEntry.create({
    data: {
      resultSummaryId: sumPass.id,
      subjectId: subjTheory1.id,
      totalMaxMarks: 100,
      totalMarksObtained: 85,
      credits: 4,
      gradePoint: 9.0,
      letterGrade: "A+",
      status: "PASS",
    },
  });
  await prisma.subjectResultEntry.create({
    data: {
      resultSummaryId: sumPass.id,
      subjectId: subjTheory2.id,
      totalMaxMarks: 100,
      totalMarksObtained: 80,
      credits: 4,
      gradePoint: 8.0,
      letterGrade: "A",
      status: "PASS",
    },
  });

  // 2. stdUnpub: DRAFT (Unpublished)
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdUnpub.id,
      enrolmentId: enrolments[1].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 150,
      percentage: 75.0,
      sgpa: 7.8,
      letterGrade: "A",
      resultStatus: "PASSED",
      approvalStatus: "DRAFT",
    },
  });

  // 3. stdAtkt: PUBLISHED + ATKT (Backlogs)
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdAtkt.id,
      enrolmentId: enrolments[2].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 80,
      percentage: 40.0,
      sgpa: 4.2,
      letterGrade: "F",
      resultStatus: "ATKT",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // 4. stdWithheld: PUBLISHED + WITHHELD
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdWithheld.id,
      enrolmentId: enrolments[3].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 0,
      percentage: 0,
      resultStatus: "WITHHELD",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // 5. stdNoRes: No examResultSummary created!

  // 6. stdDivFull: PUBLISHED + PASSED (ready to progress, but target division is full)
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdDivFull.id,
      enrolmentId: enrolments[5].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 170,
      percentage: 85.0,
      sgpa: 8.8,
      letterGrade: "A+",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  // 7. stdAlready: PUBLISHED + PASSED
  await prisma.examResultSummary.create({
    data: {
      examSessionId: examSession.id,
      studentId: stdAlready.id,
      enrolmentId: enrolments[6].id,
      semesterId: sem1.id,
      totalMaxMarks: 200,
      totalMarksObtained: 155,
      percentage: 77.5,
      sgpa: 8.0,
      letterGrade: "A",
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  console.log("Synthetic fixtures seeded successfully.\n");

  // =========================================================================
  // TEST SUITE 1: PROGRESSION REJECTION CLASSIFICATION & GUIDANCE
  // =========================================================================
  console.log("TEST SUITE 1: Progression Rejection Classification & User Guidance");

  // Scenario 1: SYN_TEST_ELIGIBLE_PASS
  const resPass = await StudentRepository.executeCohortProgression({
    studentIds: [stdPass.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resPass.success === true, "Scenario 1: SYN_TEST_ELIGIBLE_PASS succeeds");
  assert(resPass.data?.successfulIds.includes(stdPass.id) === true, "stdPass studentId in successfulIds");
  assert(resPass.data?.failedRecords.length === 0, "stdPass has 0 failedRecords");

  // Verify DB state for stdPass
  const passEnrolments = await prisma.enrolment.findMany({
    where: { studentId: stdPass.id },
    orderBy: { enrolledAt: "asc" },
  });
  assert(passEnrolments.length === 2, "stdPass has preserved historical Sem 1 and active Sem 2 enrolments");
  assert(passEnrolments[0].status === "COMPLETED", "Sem 1 enrolment archived as COMPLETED");
  assert(passEnrolments[1].status === "ENROLLED", "Sem 2 enrolment created as active ENROLLED");
  assert(passEnrolments[1].divisionId === div2A.id, "Allocated to Division 2A");

  // Scenario 2: SYN_TEST_UNPUBLISHED
  const resUnpub = await StudentRepository.executeCohortProgression({
    studentIds: [stdUnpub.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resUnpub.success === true, "Scenario 2: SYN_TEST_UNPUBLISHED execution completes (transaction safe)");
  assert(resUnpub.data?.successfulIds.length === 0, "stdUnpub was NOT progressed");
  assert(resUnpub.data?.failedRecords.length === 1, "stdUnpub recorded in failedRecords");
  assert(resUnpub.data?.failedRecords[0].code === "RESULTS_PENDING", "Reason code is RESULTS_PENDING");
  assert(
    resUnpub.data?.failedRecords[0].guidance?.includes("publish official results") === true,
    "Guidance instructs Examination Committee publication"
  );
  assert(
    !resUnpub.data?.failedRecords[0].reason.includes("database conflict"),
    "Does not misclassify as generic database conflict"
  );

  // Scenario 3: SYN_TEST_POLICY_ATKT
  const resAtkt = await StudentRepository.executeCohortProgression({
    studentIds: [stdAtkt.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resAtkt.success === true, "Scenario 3: SYN_TEST_POLICY_ATKT execution completes");
  assert(resAtkt.data?.successfulIds.length === 0, "stdAtkt was NOT progressed");
  assert(resAtkt.data?.failedRecords.length === 1, "stdAtkt recorded in failedRecords");
  assert(resAtkt.data?.failedRecords[0].code === "POLICY_BLOCKED", "Reason code is POLICY_BLOCKED");
  assert(
    Boolean(resAtkt.data?.failedRecords[0].reason.includes("Academic Council ATKT threshold policy has not been ratified")),
    "Reason explicitly cites unratified statutory ATKT policy"
  );

  // Scenario 4: SYN_TEST_WITHHELD
  const resWithheld = await StudentRepository.executeCohortProgression({
    studentIds: [stdWithheld.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resWithheld.success === true, "Scenario 4: SYN_TEST_WITHHELD execution completes");
  assert(resWithheld.data?.successfulIds.length === 0, "stdWithheld was NOT progressed");
  assert(resWithheld.data?.failedRecords.length === 1, "stdWithheld recorded in failedRecords");
  assert(resWithheld.data?.failedRecords[0].code === "RESULT_WITHHELD", "Reason code is RESULT_WITHHELD");
  assert(
    resWithheld.data?.failedRecords[0].guidance?.includes("disciplinary clearance") === true,
    "Guidance advises clearing disciplinary/administrative holds"
  );

  // Scenario 5: SYN_TEST_NO_RESULT
  const resNoRes = await StudentRepository.executeCohortProgression({
    studentIds: [stdNoRes.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resNoRes.success === true, "Scenario 5: SYN_TEST_NO_RESULT execution completes");
  assert(resNoRes.data?.successfulIds.length === 0, "stdNoRes was NOT progressed");
  assert(resNoRes.data?.failedRecords.length === 1, "stdNoRes recorded in failedRecords");
  assert(resNoRes.data?.failedRecords[0].code === "NO_RESULT_RECORD", "Reason code is NO_RESULT_RECORD");
  assert(
    resNoRes.data?.failedRecords[0].reason === "No examination result summary exists for the source semester.",
    "Reason accurately identifies missing result summary"
  );

  // Scenario 6: SYN_TEST_DIVISION_FULL
  const resDivFull = await StudentRepository.executeCohortProgression({
    studentIds: [stdDivFull.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2Full.id,
  });
  assert(resDivFull.success === false, "Scenario 6: SYN_TEST_DIVISION_FULL fails-closed");
  assert(resDivFull.code === "DIVISION_CAPACITY_EXCEEDED", "Error code is DIVISION_CAPACITY_EXCEEDED");
  assert(resDivFull.error?.includes("capacity of 1 would be exceeded") === true, "Error message states capacity limit");

  // Scenario 7: SYN_TEST_ALREADY_ENROLLED
  const resAlready = await StudentRepository.executeCohortProgression({
    studentIds: [stdAlready.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(resAlready.success === true, "Scenario 7: SYN_TEST_ALREADY_ENROLLED execution completes");
  assert(resAlready.data?.successfulIds.length === 0, "stdAlready was NOT progressed");
  assert(resAlready.data?.failedRecords.length === 1, "stdAlready recorded in failedRecords");
  assert(resAlready.data?.failedRecords[0].code === "ALREADY_ENROLLED", "Reason code is ALREADY_ENROLLED");
  assert(
    resAlready.data?.failedRecords[0].guidance?.includes("Division Transfer") === true,
    "Guidance suggests Division Transfer for division reallocation"
  );

  // Multi-candidate Batch Execution containing all scenarios together
  console.log("\nTesting Mixed Batch Progression (1 pass + 4 ineligible):");
  const mixedBatchRes = await StudentRepository.executeCohortProgression({
    studentIds: [stdUnpub.id, stdAtkt.id, stdWithheld.id, stdNoRes.id],
    sourceSemesterId: sem1.id,
    destinationAcademicYearId: ayDest.id,
    destinationSemesterId: sem2.id,
    destinationDivisionId: div2A.id,
  });
  assert(mixedBatchRes.success === true, "Mixed batch execution completes");
  assert(mixedBatchRes.data?.successfulIds.length === 0, "0 students advanced in blocked batch");
  assert(mixedBatchRes.data?.failedRecords.length === 4, "All 4 ineligible candidates recorded in failedRecords");
  assert(
    mixedBatchRes.data?.failedRecords.every((f) => f.fullName && f.rollNumber && f.code && f.reason && f.guidance) === true,
    "Every failed record contains full metadata: fullName, rollNumber, code, reason, and guidance"
  );

  // =========================================================================
  // TEST SUITE 2: EXAMINATIONS & RESULTS MULTI-DIMENSIONAL FILTERING
  // =========================================================================
  console.log("\nTEST SUITE 2: Examinations & Results Multi-Dimensional Filtering");

  // 1. Filter by examSessionId
  const filterBySession = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
  });
  assert(filterBySession.success === true, "Query by examSessionId succeeds");
  assert(filterBySession.data?.length === 6, "Returns exactly 6 summaries in session (stdPass, stdUnpub, stdAtkt, stdWithheld, stdDivFull, stdAlready)");

  // 2. Filter by programmeId
  const filterByProgA = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    programmeId: progA.id,
  });
  assert(filterByProgA.success === true, "Query by programmeId succeeds");
  assert(filterByProgA.data?.length === 6, "Returns 6 summaries for Programme Alpha");

  const filterByProgB = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    programmeId: progB.id,
  });
  assert(filterByProgB.success === true, "Query by Programme Beta succeeds");
  assert(filterByProgB.data?.length === 0, "Returns 0 summaries for Programme Beta (clean empty set)");

  // 3. Filter by semesterId
  const filterBySem1 = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    semesterId: sem1.id,
  });
  assert(filterBySem1.success === true, "Query by semesterId succeeds");
  assert(filterBySem1.data?.length === 6, "Returns 6 summaries for Semester 1");

  const filterBySem2 = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    semesterId: sem2.id,
  });
  assert(filterBySem2.success === true, "Query by Semester 2 succeeds");
  assert(filterBySem2.data?.length === 0, "Returns 0 summaries for Semester 2 (clean empty set)");

  // 4. Filter by subjectId (course)
  const filterBySubj1 = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    subjectId: subjTheory1.id,
  });
  assert(filterBySubj1.success === true, "Query by subjectId succeeds");
  assert(filterBySubj1.data?.length === 1, "Returns exactly 1 summary containing subjTheory1 (stdPass)");
  assert(filterBySubj1.data?.[0].studentId === stdPass.id, "Summary matches stdPass");
  const subjResults = ((filterBySubj1.data?.[0] as unknown) as { subjectResults: Array<{ subjectId: string }> }).subjectResults;
  assert(subjResults.length === 1, "Subject results inside summary strictly filtered to queried subject (unrelated subjects removed)");
  assert(subjResults[0].subjectId === subjTheory1.id, "Returned subject result matches queried subjTheory1 only");

  const filterBySubjB = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    subjectId: subjProgB.id,
  });
  assert(filterBySubjB.success === true, "Query by cross-programme subject succeeds");
  assert(filterBySubjB.data?.length === 0, "Returns 0 summaries for unassigned subject");

  // 5. Combined filter: Programme + Semester + Subject
  const combinedFilter = await ExamRepository.getStudentResultSummaries({
    examSessionId: examSession.id,
    programmeId: progA.id,
    semesterId: sem1.id,
    subjectId: subjTheory1.id,
  });
  assert(combinedFilter.success === true, "Combined multi-dimensional filter succeeds");
  assert(combinedFilter.data?.length === 1, "Returns 1 dossier matching all 4 filter criteria");
  const combinedSubjResults = ((combinedFilter.data?.[0] as unknown) as { subjectResults: Array<{ subjectId: string }> }).subjectResults;
  assert(combinedSubjResults.length === 1, "Combined filter leaves zero unrelated subjects visible");
  assert(combinedSubjResults[0].subjectId === subjTheory1.id, "Only queried subject result visible in combined filter");

  // =========================================================================
  // TEST SUITE 3: OPERATIONAL DATABASE & BACKUP HASH INVARIANCE
  // =========================================================================
  console.log("\nTEST SUITE 3: Operational Database & Backup Hash Invariance");

  const finalDevDbHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakDbHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  const finalDevDbSize = fs.statSync(devDbPath).size;
  const finalBakDbSize = fs.statSync(bakDbPath).size;

  assert(finalDevDbHash === initialDevDbHash, "Operational database (prisma/dev.db) SHA-256 byte-for-byte invariant");
  assert(finalBakDbHash === initialBakDbHash, "Immutable backup (prisma/dev.db.pre_notices_migration.bak) SHA-256 invariant");
  assert(finalDevDbSize === 909312, "Operational database size is exactly 909,312 bytes");
  assert(finalBakDbSize === 749568, "Immutable backup size is exactly 749,568 bytes");

  console.log("\n=================================================================");
  console.log(`MANUAL ACCEPTANCE & FILTERING SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("=================================================================\n");

  if (failedAssertions > 0) {
    process.exitCode = 1;
  }
}

runManualFindingsTests()
  .catch((err) => {
    console.error("Test execution aborted with error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (testAcademicYearId) {
        await prisma.academicYear.update({
          where: { id: testAcademicYearId },
          data: { isCurrent: false },
        });
      }
    } catch (cleanupError) {
      console.error("AcademicYear fixture cleanup failed:", cleanupError);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
  });
