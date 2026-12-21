import { PrismaClient } from "@prisma/client";

async function main() {
  console.log("=== VERIFYING SYNTHETIC STUDENT UUID PRESENCE ===");
  const targetUuid = "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6";

  // 1. Check prisma/isolated_test.db
  const testPrisma = new PrismaClient({
    datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
  });

  try {
    const studentInTest = await testPrisma.student.findUnique({
      where: { id: targetUuid },
      include: {
        enrolments: {
          include: {
            semester: true,
            division: true,
          },
        },
        examResultSummaries: {
          include: {
            examSession: true,
          },
        },
      },
    });

    console.log("\n1. Result from prisma/isolated_test.db:");
    if (studentInTest) {
      console.log(`   FOUND: true`);
      console.log(`   UUID: ${studentInTest.id}`);
      console.log(`   Full Name: ${studentInTest.fullName}`);
      console.log(`   Roll Number: ${studentInTest.rollNumber}`);
      console.log(`   PRN: ${studentInTest.prn}`);
      console.log(`   Current Semester: ${studentInTest.currentSemester}`);
      console.log(`   Enrolments: ${studentInTest.enrolments.length} (Status: ${studentInTest.enrolments[0]?.status})`);
      console.log(`   Result Status: ${studentInTest.examResultSummaries[0]?.resultStatus} [${studentInTest.examResultSummaries[0]?.approvalStatus}]`);
    } else {
      console.log(`   FOUND: false`);
    }
  } finally {
    await testPrisma.$disconnect();
  }

  // 2. Check prisma/dev.db
  const devPrisma = new PrismaClient({
    datasources: { db: { url: "file:G:/rpihm-campusos/prisma/dev.db" } },
  });

  try {
    const studentInDevById = await devPrisma.student.findUnique({
      where: { id: targetUuid },
    });
    const studentInDevByRoll = await devPrisma.student.findUnique({
      where: { rollNumber: "SYN_MANUAL_ROLL_PASS" },
    });

    console.log("\n2. Result from prisma/dev.db (Operational Database):");
    console.log(`   Query by UUID (${targetUuid}): ${studentInDevById === null ? "NOT FOUND (null)" : "FOUND"}`);
    console.log(`   Query by Roll Number (SYN_MANUAL_ROLL_PASS): ${studentInDevByRoll === null ? "NOT FOUND (null)" : "FOUND"}`);
  } finally {
    await devPrisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
