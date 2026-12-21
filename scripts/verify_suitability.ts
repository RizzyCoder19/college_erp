import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient({
    datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
  });

  const students = await db.student.findMany({
    where: {
      OR: [
        { rollNumber: { startsWith: "SYN_TEST_ROLL_" } },
        { rollNumber: "SYN_MANUAL_ROLL_PASS" },
      ],
    },
    include: {
      enrolments: {
        include: { semester: true, division: true, programme: true },
        orderBy: { enrolledAt: "asc" },
      },
      examResultSummaries: {
        include: { examSession: true },
      },
    },
    orderBy: { rollNumber: "asc" },
  });

  console.log("=== INVENTORY OF ALL SYNTHETIC FIXTURES IN prisma/isolated_test.db ===");
  console.log("Total Count:", students.length);

  for (const s of students) {
    const activeEnr = s.enrolments.find(e => e.status === "ENROLLED");
    const completedEnr = s.enrolments.find(e => e.status === "COMPLETED");
    const withdrawnEnr = s.enrolments.find(e => e.status === "WITHDRAWN");
    const ex = s.examResultSummaries[0];

    let suitability = "";
    if (s.rollNumber === "SYN_MANUAL_ROLL_PASS") {
      suitability = "READY_FOR_MANUAL_PROGRESSION (Fresh eligible candidate, Sem 1 ENROLLED, Passed & Published result)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_1_")) {
      suitability = "ALREADY_PROGRESSED (Sem 1 COMPLETED, Sem 2 ENROLLED by automated tests; verify historical view)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_2_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: unpublished DRAFT exam -> RESULTS_PENDING)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_3_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: backlogged ATKT -> POLICY_BLOCKED)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_4_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: WITHHELD -> RESULT_WITHHELD)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_5_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: No exam record -> NO_RESULT_RECORD)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_6_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: Target division capacity exhausted -> DIVISION_CAPACITY_EXCEEDED)";
    } else if (s.rollNumber.startsWith("SYN_TEST_ROLL_7_")) {
      suitability = "READY_FOR_MANUAL_ACCEPTANCE (Tests rejection: Pre-existing destination enrolment -> ALREADY_ENROLLED)";
    }

    console.log(`[${s.rollNumber}] ${s.fullName}`);
    console.log(`  UUID: ${s.id}`);
    console.log(`  Current Semester: ${s.currentSemester}`);
    console.log(`  Enrolments (${s.enrolments.length}): ${s.enrolments.map(e => `Sem ${e.semester.semesterNumber}: ${e.status} (Div: ${e.division?.name})`).join(", ")}`);
    console.log(`  Exam Result: ${ex ? `${ex.resultStatus} [${ex.approvalStatus}]` : "NONE"}`);
    console.log(`  Acceptance Suitability: ${suitability}\n`);
  }

  await db.$disconnect();
}

main().catch(console.error);
