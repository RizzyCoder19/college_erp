import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import prisma from "../src/lib/db";
import { StudentRepository } from "../src/lib/dal/studentRepository";
import { AcademicProgressionService } from "../src/lib/services/academicProgressionService";
import { AdmissionsRepository } from "../src/lib/dal/admissionsRepository";

async function main() {
  const dbPath = process.env.ALL_ROUTES_CAPACITY_TEST_DB;
  assert.ok(dbPath && process.env.APP_ENV === "test");
  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbPath));

  const uid = (prefix: string) => `arc_${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;

  const adminId = uid("admin");
  await prisma.userAccount.create({
    data: {
      id: adminId,
      email: `${adminId}@example.test`,
      passwordHash: "synthetic-unused",
      salt: "synthetic",
      fullName: "Synthetic Admin",
      role: "SYSTEM_ADMIN",
    },
  });

  const ay1 = uid("ay1");
  const ay2 = uid("ay2");
  await prisma.academicYear.create({
    data: {
      id: ay1,
      code: "ARC-2026",
      name: "ARC Year 1",
      startDate: new Date("2026-06-01Z"),
      endDate: new Date("2027-05-31Z"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });
  await prisma.academicYear.create({
    data: {
      id: ay2,
      code: "ARC-2027",
      name: "ARC Year 2",
      startDate: new Date("2027-06-01Z"),
      endDate: new Date("2028-05-31Z"),
      isCurrent: false,
      status: "ACTIVE",
    },
  });

  const deptId = uid("dept");
  const progId = uid("prog");
  const sem1 = uid("sem1");
  const sem2 = uid("sem2");
  await prisma.department.create({ data: { id: deptId, code: "ARC-IT", name: "ARC Dept" } });
  await prisma.programme.create({
    data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId },
  });
  await prisma.semester.create({ data: { id: sem1, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.semester.create({ data: { id: sem2, programmeId: progId, semesterNumber: 2, termType: "EVEN" } });

  const divManual = uid("divMan");
  const divOverfull = uid("divOver");
  const divEditTarget = uid("divEditTgt");
  const divTransferFrom = uid("divTrFrom");
  const divTransferTo = uid("divTrTo");
  const divProgDest1 = uid("divProg1");
  const divProgDest2 = uid("divProg2");
  const divAdm = uid("divAdm");

  await prisma.division.create({ data: { id: divManual, semesterId: sem1, name: "MAN", maxCapacity: 2 } });
  await prisma.division.create({ data: { id: divOverfull, semesterId: sem1, name: "OVER", maxCapacity: 1 } });
  await prisma.division.create({ data: { id: divEditTarget, semesterId: sem1, name: "EDTGT", maxCapacity: 2 } });
  await prisma.division.create({ data: { id: divTransferFrom, semesterId: sem1, name: "TRFR", maxCapacity: 10 } });
  await prisma.division.create({ data: { id: divTransferTo, semesterId: sem1, name: "TRTO", maxCapacity: 1 } });
  await prisma.division.create({ data: { id: divProgDest1, semesterId: sem2, name: "PRG1", maxCapacity: 1 } });
  await prisma.division.create({ data: { id: divProgDest2, semesterId: sem2, name: "PRG2", maxCapacity: 1 } });
  await prisma.division.create({ data: { id: divAdm, semesterId: sem1, name: "ADM", maxCapacity: 2 } });

  async function seedStudent(tag: string, divisionId: string, academicYearId = ay1, semesterId = sem1, status = "ENROLLED") {
    const stu = await prisma.student.create({
      data: {
        id: uid("stu"),
        rollNumber: `R-${tag}`,
        prn: `P-${tag}`,
        fullName: `Student ${tag}`,
        email: `${tag.toLowerCase()}@example.test`,
        phone: "9800000000",
        dob: new Date("2005-01-01Z"),
      },
    });
    const enr = await prisma.enrolment.create({
      data: {
        id: uid("enr"),
        studentId: stu.id,
        academicYearId,
        programmeId: progId,
        semesterId,
        divisionId,
        status,
      },
    });
    return { stu, enr };
  }

  // 1. Manual create: capacity check + concurrent race for last seat
  await seedStudent("M0", divManual);
  const [m1, m2] = await Promise.all([
    StudentRepository.createStudentWithEnrolment({
      rollNumber: "R-M1",
      prn: "P-M1",
      fullName: "Manual One",
      email: "m1@example.test",
      phone: "9800000001",
      dob: new Date("2005-01-01Z"),
      programmeId: progId,
      semesterId: sem1,
      divisionId: divManual,
      academicYearId: ay1,
    }),
    StudentRepository.createStudentWithEnrolment({
      rollNumber: "R-M2",
      prn: "P-M2",
      fullName: "Manual Two",
      email: "m2@example.test",
      phone: "9800000002",
      dob: new Date("2005-01-01Z"),
      programmeId: progId,
      semesterId: sem1,
      divisionId: divManual,
      academicYearId: ay1,
    }),
  ]);
  assert.equal([m1, m2].filter((r) => r.success).length, 1, "Manual create race: exactly 1 must succeed");
  assert.equal([m1, m2].filter((r) => !r.success).length, 1, "Manual create race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divManual, academicYearId: ay1, status: "ENROLLED" } }), 2);

  // 2. Edit without changing placement in an OVER-FULL division must succeed; changing division to full fails; race for last seat
  const { stu: overStu1 } = await seedStudent("OV1", divOverfull);
  await seedStudent("OV2", divOverfull); // divOverfull now has 2 enrolled with maxCapacity=1
  const editNoPlacementChange = await StudentRepository.updateStudent(overStu1.id, { phone: "9999999999" });
  assert.equal(editNoPlacementChange.success, true, "Editing identity without changing placement in over-full division must succeed");

  await seedStudent("ET0", divEditTarget); // 1 of 2 seats used
  const { stu: moveStu1 } = await seedStudent("MV1", divTransferFrom);
  const { stu: moveStu2 } = await seedStudent("MV2", divTransferFrom);
  const [ed1, ed2] = await Promise.all([
    StudentRepository.updateStudent(moveStu1.id, { programmeId: progId, semesterId: sem1, divisionId: divEditTarget, academicYearId: ay1 }),
    StudentRepository.updateStudent(moveStu2.id, { programmeId: progId, semesterId: sem1, divisionId: divEditTarget, academicYearId: ay1 }),
  ]);
  assert.equal([ed1, ed2].filter((r) => r.success).length, 1, "Edit division race: exactly 1 must succeed");
  assert.equal([ed1, ed2].filter((r) => !r.success).length, 1, "Edit division race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divEditTarget, academicYearId: ay1, status: "ENROLLED" } }), 2);

  // 3. Transfer: COMPLETED/other-year enrolments do NOT block; concurrent race for last seat
  await seedStudent("TR-OTHER-AY", divTransferTo, ay2, sem1, "ENROLLED");
  await seedStudent("TR-COMP", divTransferTo, ay1, sem1, "COMPLETED");
  const { enr: trEnr1 } = await seedStudent("TR1", divTransferFrom, ay1, sem1, "ENROLLED");
  const { enr: trEnr2 } = await seedStudent("TR2", divTransferFrom, ay1, sem1, "ENROLLED");
  const [tr1, tr2] = await Promise.all([
    AcademicProgressionService.transferStudentDivision({ enrolmentId: trEnr1.id, targetDivisionId: divTransferTo, actorUserId: adminId, actorRole: "SYSTEM_ADMIN", reason: "Race 1" }),
    AcademicProgressionService.transferStudentDivision({ enrolmentId: trEnr2.id, targetDivisionId: divTransferTo, actorUserId: adminId, actorRole: "SYSTEM_ADMIN", reason: "Race 2" }),
  ]);
  assert.equal([tr1, tr2].filter((r) => r.success).length, 1, "Transfer race: exactly 1 must succeed (ignoring other AY & COMPLETED)");
  assert.equal([tr1, tr2].filter((r) => !r.success).length, 1, "Transfer race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divTransferTo, academicYearId: ay1, status: "ENROLLED" } }), 1);

  // 4a. Progression Path 1 (StudentRepository.executeCohortProgression) concurrent race
  const examSessId = uid("es");
  await prisma.examSession.create({
    data: {
      id: examSessId,
      academicYearId: ay1,
      name: "ARC Exam Session",
      sessionCode: "ARC-ES-2026",
      startDate: new Date("2026-11-01Z"),
      endDate: new Date("2026-11-10Z"),
      status: "COMPLETED",
    },
  });
  async function seedPublishedPass(studentId: string, enrolmentId: string) {
    await prisma.examResultSummary.create({
      data: {
        id: uid("ers"),
        examSessionId: examSessId,
        studentId,
        enrolmentId,
        semesterId: sem1,
        totalMaxMarks: 100,
        totalMarksObtained: 80,
        percentage: 80,
        resultStatus: "PASSED",
        approvalStatus: "PUBLISHED",
      },
    });
  }

  const { stu: p1StuA, enr: p1EnrA } = await seedStudent("PR1A", divTransferFrom, ay1, sem1, "ENROLLED");
  const { stu: p1StuB, enr: p1EnrB } = await seedStudent("PR1B", divTransferFrom, ay1, sem1, "ENROLLED");
  await seedPublishedPass(p1StuA.id, p1EnrA.id);
  await seedPublishedPass(p1StuB.id, p1EnrB.id);
  const [p1r1, p1r2] = await Promise.all([
    StudentRepository.executeCohortProgression({
      studentIds: [p1StuA.id],
      sourceSemesterId: sem1,
      sourceAcademicYearId: ay1,
      destinationAcademicYearId: ay2,
      destinationSemesterId: sem2,
      destinationDivisionId: divProgDest1,
    }),
    StudentRepository.executeCohortProgression({
      studentIds: [p1StuB.id],
      sourceSemesterId: sem1,
      sourceAcademicYearId: ay1,
      destinationAcademicYearId: ay2,
      destinationSemesterId: sem2,
      destinationDivisionId: divProgDest1,
    }),
  ]);
  assert.equal([p1r1, p1r2].filter((r) => r.success && r.data?.successfulIds.length === 1).length, 1, "Progression path 1 race: exactly 1 must succeed");
  assert.equal([p1r1, p1r2].filter((r) => !r.success).length, 1, "Progression path 1 race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divProgDest1, academicYearId: ay2, status: "ENROLLED" } }), 1);

  // 4b. Progression Path 2 (AcademicProgressionService.executeCohortProgression) concurrent race
  const { stu: p2StuA, enr: p2EnrA } = await seedStudent("PR2A", divTransferFrom, ay1, sem1, "ENROLLED");
  const { stu: p2StuB, enr: p2EnrB } = await seedStudent("PR2B", divTransferFrom, ay1, sem1, "ENROLLED");
  await seedPublishedPass(p2StuA.id, p2EnrA.id);
  await seedPublishedPass(p2StuB.id, p2EnrB.id);
  const [p2r1, p2r2] = await Promise.all([
    AcademicProgressionService.executeCohortProgression({
      studentIds: [p2StuA.id],
      sourceSemesterId: sem1,
      destinationAcademicYearId: ay2,
      destinationSemesterId: sem2,
      destinationDivisionId: divProgDest2,
      actorUserId: adminId,
      actorRole: "SYSTEM_ADMIN",
    }),
    AcademicProgressionService.executeCohortProgression({
      studentIds: [p2StuB.id],
      sourceSemesterId: sem1,
      destinationAcademicYearId: ay2,
      destinationSemesterId: sem2,
      destinationDivisionId: divProgDest2,
      actorUserId: adminId,
      actorRole: "SYSTEM_ADMIN",
    }),
  ]);
  assert.equal([p2r1, p2r2].filter((r) => r.success && r.data?.successfulCount === 1).length, 1, "Progression path 2 race: exactly 1 must succeed");
  assert.equal([p2r1, p2r2].filter((r) => !r.success).length, 1, "Progression path 2 race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divProgDest2, academicYearId: ay2, status: "ENROLLED" } }), 1);

  // 5. Admission conversion concurrent race for last seat
  await seedStudent("ADM0", divAdm); // 1 of 2 seats used
  async function seedOfferedApp(tag: string) {
    const applicant = await prisma.admissionApplicant.create({
      data: {
        id: uid("app"),
        fullName: `Applicant ${tag}`,
        normalizedEmail: `${tag.toLowerCase()}@example.test`,
        normalizedPhone: "9811111111",
      },
    });
    const app = await prisma.admissionApplication.create({
      data: {
        id: uid("admapp"),
        applicationNumber: `APP-${tag}`,
        applicantId: applicant.id,
        academicYearId: ay1,
        programmeId: progId,
        stage: "OFFERED",
        documentsVerified: true,
      },
    });
    return app.id;
  }
  const appId1 = await seedOfferedApp("A1");
  const appId2 = await seedOfferedApp("A2");
  const actor = { id: adminId, role: "SYSTEM_ADMIN" as const, name: "Synthetic Admin" };
  const [c1, c2] = await Promise.all([
    AdmissionsRepository.convertToStudentAndEnrolment(actor, appId1, { semesterId: sem1, divisionId: divAdm, dobIso: "2005-01-01" }),
    AdmissionsRepository.convertToStudentAndEnrolment(actor, appId2, { semesterId: sem1, divisionId: divAdm, dobIso: "2005-01-01" }),
  ]);
  assert.equal([c1, c2].filter((r) => r.success).length, 1, "Admission conversion race: exactly 1 must succeed");
  assert.equal([c1, c2].filter((r) => !r.success).length, 1, "Admission conversion race: exactly 1 must fail");
  assert.equal(await prisma.enrolment.count({ where: { divisionId: divAdm, academicYearId: ay1, status: "ENROLLED" } }), 2);

  console.log("ALL_ROUTES_DIVISION_CAPACITY_TESTS=PASS");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
