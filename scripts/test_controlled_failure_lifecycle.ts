import { PrismaClient } from "@prisma/client";
import assert from "assert";

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "file:G:/rpihm-campusos/prisma/isolated_test.db",
    },
  },
});

let testAcademicYearId: string | null = null;

async function runControlledFailureTest() {
  const timestamp = Date.now();
  const year = await prisma.academicYear.create({
    data: {
      code: `FAIL-TEST-AY-${timestamp}`,
      name: `Failure Path Test AY ${timestamp}`,
      startDate: new Date("2026-06-01"),
      endDate: new Date("2027-05-31"),
      isCurrent: true,
    },
  });
  testAcademicYearId = year.id;

  console.log(`Created test AcademicYear: ${testAcademicYearId} (isCurrent: true)`);

  // Simulate an unhandled assertion failure mid-test
  assert(false, "Simulated intentional failure in test execution");
}

runControlledFailureTest()
  .catch((err) => {
    console.log("Caught expected test failure:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (testAcademicYearId) {
        console.log(`Executing outer finally cleanup for: ${testAcademicYearId}`);
        await prisma.academicYear.update({
          where: { id: testAcademicYearId },
          data: { isCurrent: false },
        });
        console.log("Outer finally cleanup completed successfully.");
      }
    } catch (cleanupError) {
      console.error("AcademicYear fixture cleanup failed:", cleanupError);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
  });
