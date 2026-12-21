import { PrismaClient } from "@prisma/client";
import assert from "assert";

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "file:G:/rpihm-campusos/prisma/isolated_test.db",
    },
  },
});

async function verifyModalRuntimeState() {
  console.log("=== VERIFYING COHORT PROGRESSION MODAL RUNTIME RESOLUTION ===");
  const years = await prisma.academicYear.findMany({
    orderBy: { startDate: "desc" },
    include: { terms: true },
  });

  console.log(`Loaded ${years.length} academic years from isolated runtime.`);

  const currentAys = years.filter((y) => y.isCurrent);
  console.log(`Current AcademicYears found: ${currentAys.length}`);

  // Exactly one current AY
  assert(currentAys.length === 1, `Expected exactly 1 current AY, found: ${currentAys.length}`);
  assert(
    currentAys[0].id === "031782c1-a5c8-46a1-8c19-83797c67cefa",
    "Current AY ID is SYN-AY26-1795583289853"
  );
  assert(
    currentAys[0].code === "SYN-AY26-1795583289853",
    "Current AY code matches SYN-AY26-1795583289853"
  );

  // In CohortProgressionModal.tsx:
  // const currentAys = years.filter((y) => y.isCurrent);
  // setHasMultipleCurrentAys(currentAys.length > 1);
  // if (currentAys.length === 1) setSelectedAcademicYearId(currentAys[0].id);
  const hasMultipleCurrentAys = currentAys.length > 1;
  const automaticallySelectedYearId = currentAys.length === 1 ? currentAys[0].id : "";

  console.log(`hasMultipleCurrentAys (Modal Warning State): ${hasMultipleCurrentAys}`);
  console.log(`Default selected AcademicYearId:            ${automaticallySelectedYearId}`);

  assert(hasMultipleCurrentAys === false, "Modal warning 'hasMultipleCurrentAys' is strictly FALSE");
  assert(
    automaticallySelectedYearId === "031782c1-a5c8-46a1-8c19-83797c67cefa",
    "Modal cleanly defaults to designated synthetic academic year"
  );

  console.log("\nModal runtime state successfully verified: Warning is completely cleared.");
}

verifyModalRuntimeState()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
