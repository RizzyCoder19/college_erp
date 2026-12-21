import { PrismaClient } from "@prisma/client";

const ISOLATED_DEV_DB_URL = "file:G:/rpihm-campusos/prisma/isolated_dev.db";
const DEV_DB_URL = "file:G:/rpihm-campusos/prisma/dev.db";

const prisma = new PrismaClient({
  datasources: { db: { url: ISOLATED_DEV_DB_URL } },
});

const prodPrisma = new PrismaClient({
  datasources: { db: { url: DEV_DB_URL } },
});

async function seed() {
  console.log("=================================================================");
  console.log("SEEDING ISOLATED DISPOSABLE DATABASE (prisma/isolated_dev.db)");
  console.log("=================================================================\n");

  // 1. Academic Year
  const ay = await prisma.academicYear.upsert({
    where: { code: "2026-27" },
    update: {},
    create: {
      code: "2026-27",
      name: "Academic Year 2026-2027",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-06-30"),
      isCurrent: true,
    },
  });
  console.log("✓ Academic Year provisioned:", ay.code);

  // 2. Terms
  const termOdd = await prisma.academicTerm.upsert({
    where: { id: "term-2026-odd" },
    update: {},
    create: {
      id: "term-2026-odd",
      academicYearId: ay.id,
      termType: "ODD",
      name: "Odd Semester Term (Autumn 2026)",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2026-12-31"),
      isCurrent: true,
    },
  });

  // 3. Departments
  const deptAdm = await prisma.department.upsert({
    where: { code: "ADM" },
    update: {},
    create: {
      code: "ADM",
      name: "Administrative & Student Affairs",
    },
  });

  const deptTc = await prisma.department.upsert({
    where: { code: "TC" },
    update: {},
    create: {
      code: "TC",
      name: "Technology & Computing",
    },
  });

  const deptCul = await prisma.department.upsert({
    where: { code: "CUL" },
    update: {},
    create: {
      code: "CUL",
      name: "Culinary Arts",
    },
  });
  console.log("✓ Departments provisioned: ADM, TC, CUL");

  // 4. Programme
  const progDs = await prisma.programme.upsert({
    where: { code: "BSCDS-AI" },
    update: {},
    create: {
      code: "BSCDS-AI",
      name: "B.Sc. in Data Science & AI",
      degreeLevel: "UNDERGRADUATE",
      durationYears: 3,
      departmentId: deptTc.id,
    },
  });

  // 5. Semesters
  const sem1 = await prisma.semester.upsert({
    where: { programmeId_semesterNumber: { programmeId: progDs.id, semesterNumber: 1 } },
    update: {},
    create: {
      programmeId: progDs.id,
      semesterNumber: 1,
      termType: "ODD",
    },
  });

  const sem3 = await prisma.semester.upsert({
    where: { programmeId_semesterNumber: { programmeId: progDs.id, semesterNumber: 3 } },
    update: {},
    create: {
      programmeId: progDs.id,
      semesterNumber: 3,
      termType: "ODD",
    },
  });

  // 6. Divisions
  const divA = await prisma.division.upsert({
    where: { semesterId_name: { semesterId: sem1.id, name: "Div A" } },
    update: {},
    create: {
      semesterId: sem1.id,
      name: "Div A",
      maxCapacity: 60,
    },
  });

  const divClean = await prisma.division.upsert({
    where: { semesterId_name: { semesterId: sem1.id, name: "Div Clean Test" } },
    update: {},
    create: {
      semesterId: sem1.id,
      name: "Div Clean Test",
      maxCapacity: 30,
    },
  });
  console.log("✓ Divisions provisioned (Div A, Div Clean Test [deletable candidate])");

  // 7. Copy authenticated demo accounts from dev.db securely
  const devAccounts = await prodPrisma.userAccount.findMany({
    include: { staff: true, student: true },
  });

  for (const acc of devAccounts) {
    let linkedStaffId = null;
    let linkedStudentId = null;

    if (acc.staff) {
      const s = await prisma.staff.upsert({
        where: { employeeId: acc.staff.employeeId },
        update: {},
        create: {
          employeeId: acc.staff.employeeId,
          fullName: acc.staff.fullName,
          email: acc.staff.email,
          phone: acc.staff.phone,
          designation: acc.staff.designation,
          category: acc.staff.category,
          departmentId: acc.staff.departmentId === deptAdm.id ? deptAdm.id : (acc.staff.departmentId === deptCul.id ? deptCul.id : deptTc.id),
          dateOfJoining: acc.staff.dateOfJoining,
          status: acc.staff.status,
        },
      });
      linkedStaffId = s.id;
    }

    if (acc.student) {
      const std = await prisma.student.upsert({
        where: { rollNumber: acc.student.rollNumber },
        update: {},
        create: {
          rollNumber: acc.student.rollNumber,
          prn: acc.student.prn,
          fullName: acc.student.fullName,
          email: acc.student.email,
          phone: acc.student.phone,
          dob: acc.student.dob,
          status: acc.student.status,
        },
      });
      linkedStudentId = std.id;
    }

    await prisma.userAccount.upsert({
      where: { email: acc.email },
      update: {},
      create: {
        id: acc.id,
        email: acc.email,
        passwordHash: acc.passwordHash,
        salt: acc.salt,
        fullName: acc.fullName,
        role: acc.role,
        isActive: acc.isActive,
        staffId: linkedStaffId,
        studentId: linkedStudentId,
      },
    });
    console.log(`✓ Synchronized demo user: ${acc.email} (${acc.role})`);
  }

  // 8. Create clean unencumbered staff candidate (eligible for deletion)
  const cleanStaff = await prisma.staff.upsert({
    where: { employeeId: "EMP-TEST-CLEAN-01" },
    update: {},
    create: {
      employeeId: "EMP-TEST-CLEAN-01",
      fullName: "Anand M. Kulkarni (Clean Staff Candidate)",
      email: "anand.kulkarni@sample.rpihm.ac.in",
      phone: "9820098200",
      designation: "Visiting Demonstrator",
      category: "TECHNICAL",
      departmentId: deptTc.id,
      dateOfJoining: new Date("2026-08-01"),
      status: "ACTIVE",
    },
  });

  // 9. Create encumbered staff (has teaching assignment)
  const encStaff = await prisma.staff.upsert({
    where: { employeeId: "EMP-TEST-ENC-01" },
    update: {},
    create: {
      employeeId: "EMP-TEST-ENC-01",
      fullName: "Dr. Sunita Deshmukh (Encumbered Faculty)",
      email: "sunita.deshmukh@sample.rpihm.ac.in",
      phone: "9820098201",
      designation: "Associate Professor",
      category: "TEACHING",
      departmentId: deptTc.id,
      dateOfJoining: new Date("2025-06-01"),
      status: "ACTIVE",
    },
  });

  // Create subject for assignment
  const subProg = await prisma.subject.upsert({
    where: { code: "USDS101" },
    update: {},
    create: {
      code: "USDS101",
      title: "Introduction to Data Science & AI",
      semesterId: sem1.id,
      credits: 4,
    },
  });

  // Add teaching assignment to encumbered staff
  await prisma.teachingAssignment.upsert({
    where: { id: "ta-test-enc-01" },
    update: {},
    create: {
      id: "ta-test-enc-01",
      staffId: encStaff.id,
      subjectId: subProg.id,
      divisionId: divA.id,
      weeklyHours: 4,
    },
  });
  console.log("✓ Provisioned Clean Staff (eligible) & Encumbered Faculty (blocked by teaching assignment)");

  // 10. Create clean unencumbered student (eligible for deletion)
  const cleanStudent = await prisma.student.upsert({
    where: { rollNumber: "RPIHM-2026-CLEAN-01" },
    update: {},
    create: {
      rollNumber: "RPIHM-2026-CLEAN-01",
      prn: "202601640099901",
      fullName: "Rahul S. Verma (Clean Candidate)",
      email: "rahul.verma.clean@sample.rpihm.ac.in",
      phone: "9820099901",
      dob: new Date("2005-04-12"),
      status: "ACTIVE",
    },
  });

  // Enrol clean student in Division A
  await prisma.enrolment.upsert({
    where: { id: "enrol-clean-01" },
    update: {},
    create: {
      id: "enrol-clean-01",
      studentId: cleanStudent.id,
      academicYearId: ay.id,
      programmeId: progDs.id,
      semesterId: sem1.id,
      divisionId: divA.id,
      enrolledAt: new Date("2026-07-15"),
      status: "ENROLLED",
    },
  });

  // 11. Create encumbered student (has fee invoice)
  const encStudent = await prisma.student.upsert({
    where: { rollNumber: "RPIHM-2026-ENC-01" },
    update: {},
    create: {
      rollNumber: "RPIHM-2026-ENC-01",
      prn: "202601640099902",
      fullName: "Pooja K. Sharma (Encumbered Student)",
      email: "pooja.sharma.enc@sample.rpihm.ac.in",
      phone: "9820099902",
      dob: new Date("2005-09-20"),
      status: "ACTIVE",
    },
  });

  const enrolEnc = await prisma.enrolment.upsert({
    where: { id: "enrol-enc-01" },
    update: {},
    create: {
      id: "enrol-enc-01",
      studentId: encStudent.id,
      academicYearId: ay.id,
      programmeId: progDs.id,
      semesterId: sem1.id,
      divisionId: divA.id,
      enrolledAt: new Date("2026-07-15"),
      status: "ENROLLED",
    },
  });

  const feeStructure = await prisma.feeStructure.upsert({
    where: { id: "fs-test-2026" },
    update: {},
    create: {
      id: "fs-test-2026",
      name: "Annual Tuition Fee 2026-27",
      academicYearId: ay.id,
      programmeId: progDs.id,
      semesterNumber: 1,
      totalAmount: 65000,
    },
  });

  await prisma.studentFeeInvoice.upsert({
    where: { studentId_feeStructureId: { studentId: encStudent.id, feeStructureId: feeStructure.id } },
    update: {},
    create: {
      invoiceNumber: "INV-TEST-ENC-001",
      studentId: encStudent.id,
      enrolmentId: enrolEnc.id,
      feeStructureId: feeStructure.id,
      totalDemand: 65000,
      dueDate: new Date("2026-10-31"),
      status: "PENDING",
    },
  });
  console.log("✓ Provisioned Clean Student (eligible) & Encumbered Student (blocked by fee invoice)");

  console.log("\n=================================================================");
  console.log("ISOLATED DATABASE SEED COMPLETE: prisma/isolated_dev.db READY");
  console.log("=================================================================\n");
}

seed()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await prodPrisma.$disconnect();
  });
