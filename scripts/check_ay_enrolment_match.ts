process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import { PrismaClient } from "@prisma/client";
import { getCurrentAcademicYearAction, getAcademicYearsAction } from "../src/lib/actions/academics";
import { setTestSessionToken } from "../src/lib/auth/guards";

const prisma = new PrismaClient({
  datasources: { db: { url: "file:G:/rpihm-campusos/prisma/isolated_test.db" } },
});

async function main() {
  console.log("=== CHECKING ACADEMIC YEARS & ENROLMENT MATCH ===");

  // 1. All academic years in isolated_test.db
  const ays = await prisma.academicYear.findMany({
    orderBy: { startDate: "desc" },
  });
  console.log(`Total Academic Years: ${ays.length}`);
  for (const ay of ays) {
    console.log(`AY: ${ay.code} (${ay.name}) | isCurrent: ${ay.isCurrent} | ID: ${ay.id}`);
  }

  // 2. Fresh student's enrolment
  const student = await prisma.student.findUnique({
    where: { id: "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6" },
    include: {
      enrolments: {
        include: {
          academicYear: true,
          programme: true,
          semester: true,
          division: true,
        },
      },
    },
  });

  const enr = student?.enrolments[0];
  console.log("\nFresh Student Enrolment:");
  console.log(`Student: ${student?.fullName} (${student?.rollNumber})`);
  console.log(`Enrolment Status: ${enr?.status}`);
  console.log(`Programme: ${enr?.programme.name} (Code: ${enr?.programme.code}, ID: ${enr?.programmeId})`);
  console.log(`Semester: Sem ${enr?.semester.semesterNumber} (ID: ${enr?.semesterId})`);
  console.log(`Division: ${enr?.division?.name} (ID: ${enr?.divisionId})`);
  console.log(`Academic Year: ${enr?.academicYear.code} (${enr?.academicYear.name}) (ID: ${enr?.academicYearId})`);

  // 3. What does getCurrentAcademicYearAction() return?
  const currentAy = ays.find((a) => a.isCurrent);
  console.log("\nDatabase isCurrent Academic Year:");
  console.log(`Code: ${currentAy?.code} | ID: ${currentAy?.id}`);

  console.log(`\nIs student's enrolment academicYearId (${enr?.academicYearId}) === currentAy (${currentAy?.id})?`);
  console.log(`MATCH: ${enr?.academicYearId === currentAy?.id}`);
}

main().finally(() => prisma.$disconnect());
