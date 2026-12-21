process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import { PrismaClient } from "@prisma/client";
import { StudentRepository } from "../src/lib/dal/studentRepository";
import { AcademicRepository } from "../src/lib/dal/academicRepository";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function main() {
  console.log("=== COMPREHENSIVE MODAL CANDIDATE RESOLUTION AUDIT ===");

  // 1. What does AcademicRepository.getCurrentAcademicYear() return in isolated_test.db?
  const curAyRes = await AcademicRepository.getCurrentAcademicYear();
  console.log("1. Academic Year loaded by CohortProgressionModal (getCurrentAcademicYearAction):");
  console.log(`   ID: ${curAyRes.data?.id}`);
  console.log(`   Code: ${curAyRes.data?.code}`);
  console.log(`   Name: ${curAyRes.data?.name}`);

  // 2. What is the first programme in the dropdown?
  const progsRes = await AcademicRepository.getProgrammes();
  const prog0 = progsRes.data?.[0];
  console.log("\n2. Default Selected Programme in Dropdown (programmes[0]):");
  console.log(`   ID: ${prog0?.id}`);
  console.log(`   Code: ${prog0?.code}`);
  console.log(`   Name: ${prog0?.name}`);

  // 3. Why does selecting Semester 1 show "Final Curriculum Semester reached"?
  // Let's inspect a programme with only 1 semester:
  const progWith1Sem = progsRes.data?.find((p) => p.code === "BCA-1795515725176");
  if (progWith1Sem && curAyRes.data) {
    const sems = await prisma.semester.findMany({ where: { programmeId: progWith1Sem.id } });
    console.log(`\n3. Programme '${progWith1Sem.code}' has ${sems.length} semesters in DB:`);
    for (const s of sems) {
      console.log(`   Semester ${s.semesterNumber} (ID: ${s.id})`);
    }
    const preview1Sem = await StudentRepository.previewCohortProgression({
      programmeId: progWith1Sem.id,
      semesterId: sems[0].id,
      academicYearId: curAyRes.data.id,
    });
    console.log(`   previewCohortProgression result for Semester 1 of '${progWith1Sem.code}':`);
    console.log(`   - destinationSemester: ${preview1Sem.data?.destinationSemester?.semesterNumber || "NULL"}`);
    console.log(`   - isFinalSemester: ${preview1Sem.data?.isFinalSemester} (Triggers: 'Final Curriculum Semester reached')`);
  }

  // 4. Now inspect Synthetic Programme Alpha 1795583289853
  const synthProg = progsRes.data?.find((p) => p.code === "SYN-PRG-A-1795583289853");
  console.log("\n4. Synthetic Programme Alpha (SYN-PRG-A-1795583289853):");
  console.log(`   ID: ${synthProg?.id}`);
  console.log(`   Code: ${synthProg?.code}`);
  console.log(`   Name: ${synthProg?.name}`);

  const synthSems = await prisma.semester.findMany({
    where: { programmeId: synthProg?.id },
    orderBy: { semesterNumber: "asc" },
  });
  console.log(`   Semesters in DB (${synthSems.length}):`);
  for (const s of synthSems) {
    console.log(`   - Semester ${s.semesterNumber} (ID: ${s.id})`);
  }

  // 5. Fresh Student Enrolment Parameters
  const student = await prisma.student.findUnique({
    where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" },
    include: {
      enrolments: {
        include: {
          academicYear: true,
          semester: true,
          division: true,
        },
      },
    },
  });
  const enr = student?.enrolments[0];
  console.log("\n5. Fresh Student Enrolment Parameters:");
  console.log(`   Student ID: ${student?.id}`);
  console.log(`   Name: ${student?.fullName}`);
  console.log(`   Roll Number: ${student?.rollNumber}`);
  console.log(`   Enrolment Programme ID: ${enr?.programmeId} (Matches synthProg: ${enr?.programmeId === synthProg?.id})`);
  console.log(`   Enrolment Semester ID:  ${enr?.semesterId} (Matches Semester 1: ${enr?.semesterId === synthSems[0]?.id})`);
  console.log(`   Enrolment Division ID:  ${enr?.divisionId} (${enr?.division?.name})`);
  console.log(`   Enrolment AY ID:        ${enr?.academicYearId} (${enr?.academicYear.code})`);

  // 6. Inspect what happens when modal executes preview with its loaded AY vs student's actual AY
  console.log("\n6. Modal Query Simulation:");

  // Case A: Query with Modal's Default AY (curAyRes.data.id)
  if (synthProg && synthSems[0] && curAyRes.data) {
    const previewModalAy = await StudentRepository.previewCohortProgression({
      programmeId: synthProg.id,
      semesterId: synthSems[0].id,
      academicYearId: curAyRes.data.id,
    });
    console.log(`   Case A: With Modal's loaded AY (${curAyRes.data.code} / ${curAyRes.data.id}):`);
    console.log(`   - isFinalSemester: ${previewModalAy.data?.isFinalSemester}`);
    console.log(`   - Destination Semester: Semester ${previewModalAy.data?.destinationSemester?.semesterNumber}`);
    console.log(`   - Total Candidates Returned: ${previewModalAy.data?.candidates.length}`);
    console.log(`   - Why 0 candidates? Because the modal queried academicYearId = '${curAyRes.data.id}', but student enrolments are in academicYearId = '${enr?.academicYearId}'!`);
  }

  // Case B: Query with Student's Actual Enrolment AY (enr.academicYearId)
  if (synthProg && synthSems[0] && enr) {
    const previewStudentAy = await StudentRepository.previewCohortProgression({
      programmeId: synthProg.id,
      semesterId: synthSems[0].id,
      academicYearId: enr.academicYearId,
    });
    console.log(`\n   Case B: With Student's Enrolment AY (${enr.academicYear.code} / ${enr.academicYearId}):`);
    console.log(`   - isFinalSemester: ${previewStudentAy.data?.isFinalSemester}`);
    console.log(`   - Destination Semester: Semester ${previewStudentAy.data?.destinationSemester?.semesterNumber}`);
    console.log(`   - Total Candidates Returned: ${previewStudentAy.data?.candidates.length}`);
    const foundCandidate = previewStudentAy.data?.candidates.find((c) => c.id === student?.id);
    console.log(`   - Fresh Student Candidate Found: ${Boolean(foundCandidate)}`);
    console.log(`     * Name: ${foundCandidate?.fullName}`);
    console.log(`     * Roll: ${foundCandidate?.rollNumber}`);
    console.log(`     * isEligible: ${foundCandidate?.isEligible}`);
    console.log(`     * statusLabel: ${foundCandidate?.statusLabel}`);
    console.log(`     * ineligibilityReason: ${foundCandidate?.ineligibilityReason || "NONE"}`);
  }
}

main().finally(() => prisma.$disconnect());
