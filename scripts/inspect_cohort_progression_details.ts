process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function main() {
  console.log("=== INSPECTING COHORT PROGRESSION & SYNTHETIC PROGRAMME ===");

  // 1. Fresh student
  const student = await prisma.student.findUnique({
    where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" },
    include: {
      enrolments: {
        include: {
          programme: true,
          semester: true,
          division: true,
          academicYear: true,
        },
      },
      examResultSummaries: {
        include: {
          examSession: true,
        },
      },
    },
  });

  console.log("\n1. Fresh Student Details:");
  console.log(`   ID: ${student?.id}`);
  console.log(`   Name: ${student?.fullName}`);
  console.log(`   Roll: ${student?.rollNumber}`);
  console.log(`   Current Sem: ${student?.currentSemester}`);
  const enr = student?.enrolments[0];
  if (enr) {
    console.log(`   Enrolment ID: ${enr.id}`);
    console.log(`   Sem ${enr.semester.semesterNumber} (ID: ${enr.semesterId})`);
    console.log(`   Div: ${enr.division?.name} (ID: ${enr.divisionId})`);
    console.log(`   Status: ${enr.status}`);
    console.log(`   Prog: ${enr.programme.name} (ID: ${enr.programmeId})`);
    console.log(`   AY: ${enr.academicYear.code} (ID: ${enr.academicYearId})`);
  }

  // 2. Test previewCohortProgression using StudentRepository
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");
  if (enr) {
    console.log("\n2. Running previewCohortProgression with Student's Academic Year:");
    console.log(`   programmeId: ${enr.programmeId}`);
    console.log(`   semesterId: ${enr.semesterId}`);
    console.log(`   academicYearId: ${enr.academicYearId}`);

    const preview = await StudentRepository.previewCohortProgression({
      programmeId: enr.programmeId,
      semesterId: enr.semesterId,
      divisionId: undefined, // ALL
      academicYearId: enr.academicYearId,
    });

    console.log("   Preview Success:", preview.success);
    if (preview.success && preview.data) {
      console.log(`   Source Sem: ${preview.data.sourceSemester.semesterNumber}`);
      console.log(`   Dest Sem: ${preview.data.destinationSemester?.semesterNumber || "NULL"}`);
      console.log(`   isFinalSemester: ${preview.data.isFinalSemester}`);
      console.log(`   Total Candidates: ${preview.data.summary.totalCandidates}`);
      console.log(`   Eligible Candidates: ${preview.data.summary.eligibleCount}`);
      console.log(`   Ineligible Candidates: ${preview.data.summary.ineligibleCount}`);
      console.log(`   Dest Divisions: ${preview.data.availableDestinationDivisions.map((d) => d.name).join(", ")}`);
      for (const c of preview.data.candidates) {
        console.log(`     Candidate [${c.rollNumber}] ${c.fullName}: isEligible=${c.isEligible}, statusLabel='${c.statusLabel}', reason='${c.ineligibilityReason || "NONE"}'`);
      }
    } else {
      console.log("   Preview Error:", preview.error);
    }
  }

  // 3. NOW check what happens in the UI!
  const { getProgrammesAction, getCurrentAcademicYearAction } = await import("../src/lib/actions/academics");
  const progsRes = await getProgrammesAction();
  console.log("\n3. getProgrammesAction() count:", progsRes.data?.length);
  const foundSynthProg = progsRes.data?.find((p) => p.name.includes("Synthetic Programme Alpha"));
  console.log(`   Found 'Synthetic Programme Alpha' in getProgrammesAction():`, Boolean(foundSynthProg), foundSynthProg?.id, foundSynthProg?.name);

  // (b) Academic Year in CohortProgressionModal.tsx:
  const currentAyRes = await getCurrentAcademicYearAction();
  console.log(`\n4. getCurrentAcademicYearAction():`, currentAyRes.data?.id, currentAyRes.data?.code, currentAyRes.data?.name);

  // Compare student's enrolment academicYearId with currentAyRes.data.id!
  console.log(`   Student's Enrolment AY ID: ${enr?.academicYearId}`);
  console.log(`   Current Academic Year ID:  ${currentAyRes.data?.id}`);
  console.log(`   DO THEY MATCH? ${enr?.academicYearId === currentAyRes.data?.id}`);

  // What happens if previewCohortProgression is called with currentAyRes.data.id instead of student's academicYearId?
  if (enr && currentAyRes.data) {
    const previewWithCurrentAy = await StudentRepository.previewCohortProgression({
      programmeId: enr.programmeId,
      semesterId: enr.semesterId,
      divisionId: undefined,
      academicYearId: currentAyRes.data.id,
    });
    console.log(`\n5. previewCohortProgression with Current AY (${currentAyRes.data.code}):`);
    console.log(`   Total Candidates found: ${previewWithCurrentAy.data?.summary.totalCandidates}`);
    console.log(`   Preview Error: ${previewWithCurrentAy.error}`);
  }
}

main().finally(() => prisma.$disconnect());
