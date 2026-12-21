import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { hashPassword } from "../src/lib/auth/password";
import {
  validateStudentImportBatch,
  validateFacultyImportBatch,
} from "../src/lib/utils/dataProvenance";

const ROOT = "G:/rpihm-campusos";
const ISOLATED_DEV_DB_PATH = path.join(ROOT, "prisma/isolated_dev.db");
const DEV_DB_PATH = path.join(ROOT, "prisma/dev.db");
const BAK_DB_PATH = path.join(ROOT, "prisma/dev.db.pre_notices_migration.bak");

const prisma = new PrismaClient({
  datasources: { db: { url: `file:${ISOLATED_DEV_DB_PATH}` } },
});

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function main() {
  console.log("=================================================================");
  console.log("CAMPUSOS — ISOLATED_DEV.DB SYNTHETIC DATASET EXPANSION BATCH");
  console.log("=================================================================\n");

  const preDevHash = sha256(DEV_DB_PATH);
  const preBakHash = sha256(BAK_DB_PATH);

  const ay25 = await prisma.academicYear.findUniqueOrThrow({ where: { code: "2025-26" } });
  const ay26 = await prisma.academicYear.findUniqueOrThrow({ where: { code: "2026-27" } });
  const termOdd = await prisma.academicTerm.findUniqueOrThrow({ where: { id: "demo-term-2026-odd" } });
  const deptCul = await prisma.department.findUniqueOrThrow({ where: { code: "CUL" } });
  const deptTc = await prisma.department.findUniqueOrThrow({ where: { code: "TC" } });

  const principalUser = await prisma.userAccount.findUniqueOrThrow({ where: { email: "principal.demo@demo.rpihm.ac.in" } });
  const hodUser = await prisma.userAccount.findUniqueOrThrow({ where: { email: "hod.demo@demo.rpihm.ac.in" } });
  const facultyUser = await prisma.userAccount.findUniqueOrThrow({ where: { email: "faculty.demo@demo.rpihm.ac.in" } });
  const chefUser = await prisma.userAccount.findUniqueOrThrow({ where: { email: "chef.demo@demo.rpihm.ac.in" } });

  // 1. Additional Faculty
  const extraFaculty = [
    { employeeId: "DEMO-FAC-007", fullName: "Prof. Vikramaditya Rao", email: "v.rao@demo.rpihm.ac.in", phone: "+91 98201 70007", deptId: deptTc.id, designation: "Associate Professor (Cloud & Networks)", category: "TEACHING" },
    { employeeId: "DEMO-FAC-008", fullName: "Chef Anjali Deshmukh", email: "a.deshmukh@demo.rpihm.ac.in", phone: "+91 98201 70008", deptId: deptCul.id, designation: "Senior Culinary Instructor", category: "TEACHING" },
    { employeeId: "DEMO-FAC-009", fullName: "Prof. Harish Nair", email: "h.nair@demo.rpihm.ac.in", phone: "+91 98201 70009", deptId: deptTc.id, designation: "Assistant Professor (Mathematics)", category: "TEACHING" },
    { employeeId: "DEMO-FAC-010", fullName: "Prof. Rohini Kulkarni", email: "r.kulkarni.hosp@demo.rpihm.ac.in", phone: "+91 98201 70010", deptId: deptCul.id, designation: "Lecturer (Front Office & Housekeeping)", category: "TEACHING" },
  ];

  const facVal = validateFacultyImportBatch(extraFaculty, "PROTOTYPE_SYNTHETIC");
  if (!facVal.valid) throw new Error(facVal.errors.join("; "));

  const staffMap = new Map<string, { id: string; fullName: string }>();
  for (const f of extraFaculty) {
    const s = await prisma.staff.upsert({
      where: { employeeId: f.employeeId },
      update: {},
      create: {
        employeeId: f.employeeId,
        fullName: f.fullName,
        email: f.email,
        phone: f.phone,
        departmentId: f.deptId,
        designation: f.designation,
        category: f.category,
        dateOfJoining: new Date("2023-07-01"),
        status: "ACTIVE",
      },
    });
    staffMap.set(f.employeeId, s);
  }

  // 2. Ensure Div B & Semesters across all 7 programmes
  const allProgs = await prisma.programme.findMany();
  const progByCode = new Map(allProgs.map((p) => [p.code, p]));
  const divCache = new Map<string, { id: string; semesterId: string }>();

  for (const prog of allProgs) {
    for (const semNum of [1, 2]) {
      const sem = await prisma.semester.upsert({
        where: { programmeId_semesterNumber: { programmeId: prog.id, semesterNumber: semNum } },
        update: {},
        create: { programmeId: prog.id, semesterNumber: semNum, termType: semNum % 2 === 1 ? "ODD" : "EVEN" },
      });
      for (const divName of ["Div A", "Div B"]) {
        const div = await prisma.division.upsert({
          where: { semesterId_name: { semesterId: sem.id, name: divName } },
          update: {},
          create: { semesterId: sem.id, name: divName, maxCapacity: 60 },
        });
        divCache.set(`${prog.code}-S${semNum}-${divName}`, { id: div.id, semesterId: sem.id });
      }
    }
  }

  // 3. Additional Subjects for Div B / Sem 2 / Diploma
  const extraSubjects = [
    { code: "DEMO-CS101", title: "Computer Architecture & OS", credits: 4, subjectType: "THEORY", progCode: "BSCCS", semNum: 1 },
    { code: "DEMO-FP101", title: "Indian & Continental Cookery", credits: 4, subjectType: "PRACTICAL_KITCHEN", progCode: "DIP-FP", semNum: 1 },
    { code: "DEMO-BC101", title: "Artisan Breads & Viennoiserie", credits: 4, subjectType: "PRACTICAL_KITCHEN", progCode: "DIP-BC", semNum: 1 },
  ];

  const subjMap = new Map<string, { id: string; semesterId: string }>();
  for (const s of extraSubjects) {
    const divInfo = divCache.get(`${s.progCode}-S${s.semNum}-Div A`)!;
    const subj = await prisma.subject.upsert({
      where: { code: s.code },
      update: {},
      create: {
        code: s.code,
        title: s.title,
        credits: s.credits,
        subjectType: s.subjectType,
        semesterId: divInfo.semesterId,
      },
    });
    subjMap.set(s.code, subj);
  }
  for (const code of ["DEMO-DS101", "DEMO-DS102", "DEMO-HS101", "DEMO-CA101", "DEMO-IT101"]) {
    const s = await prisma.subject.findUniqueOrThrow({ where: { code } });
    subjMap.set(code, s);
  }

  // 4. Teaching Assignments (Collision-Free across Div B & new programmes)
  const extraAssignments = [
    { empId: "DEMO-FAC-007", subjCode: "DEMO-CS101", divKey: "BSCCS-S1-Div A" },
    { empId: "DEMO-FAC-007", subjCode: "DEMO-IT101", divKey: "BSCIT-S1-Div B" },
    { empId: "DEMO-FAC-008", subjCode: "DEMO-FP101", divKey: "DIP-FP-S1-Div A" },
    { empId: "DEMO-FAC-008", subjCode: "DEMO-BC101", divKey: "DIP-BC-S1-Div A" },
    { empId: "DEMO-FAC-009", subjCode: "DEMO-DS102", divKey: "BSCDS-AI-S1-Div B" },
    { empId: "DEMO-FAC-010", subjCode: "DEMO-HS101", divKey: "BSC-HS-S1-Div B" },
  ];

  const taMap = new Map<string, string>();
  for (const a of extraAssignments) {
    const staff = staffMap.get(a.empId)!;
    const subj = subjMap.get(a.subjCode)!;
    const div = divCache.get(a.divKey)!;
    let ta = await prisma.teachingAssignment.findFirst({
      where: { staffId: staff.id, subjectId: subj.id, divisionId: div.id, academicYearId: null },
    });
    if (!ta) {
      ta = await prisma.teachingAssignment.create({
        data: { staffId: staff.id, subjectId: subj.id, divisionId: div.id, weeklyHours: 4 },
      });
    }
    taMap.set(`${a.empId}|${a.subjCode}|${a.divKey}`, ta.id);
  }

  // 5. Additional Distinct Students (14 new students across Div B & Diploma/CS cohorts)
  const extraStudents = [
    { prn: "DEMO-26DS005", rollNumber: "RPIHM-DEMO-DS05", fullName: "Aarohi Deshpande", email: "aarohi.deshpande@demo.rpihm.ac.in", phone: "+91 98112 10001", gender: "FEMALE", progCode: "BSCDS-AI", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26DS006", rollNumber: "RPIHM-DEMO-DS06", fullName: "Pranav Kulkarni", email: "pranav.kulkarni@demo.rpihm.ac.in", phone: "+91 98112 10002", gender: "MALE", progCode: "BSCDS-AI", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26HS005", rollNumber: "RPIHM-DEMO-HS05", fullName: "Rhea D'Souza", email: "rhea.dsouza@demo.rpihm.ac.in", phone: "+91 98112 10003", gender: "FEMALE", progCode: "BSC-HS", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26HS006", rollNumber: "RPIHM-DEMO-HS06", fullName: "Siddhant Pawar", email: "siddhant.pawar@demo.rpihm.ac.in", phone: "+91 98112 10004", gender: "MALE", progCode: "BSC-HS", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26CA003", rollNumber: "RPIHM-DEMO-CA03", fullName: "Mehek Kapoor", email: "mehek.kapoor@demo.rpihm.ac.in", phone: "+91 98112 10005", gender: "FEMALE", progCode: "BA-CUL", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26IT003", rollNumber: "RPIHM-DEMO-IT03", fullName: "Yashvardhan Singh", email: "yash.singh@demo.rpihm.ac.in", phone: "+91 98112 10006", gender: "MALE", progCode: "BSCIT", semNum: 1, divName: "Div B" },
    { prn: "DEMO-26CS001", rollNumber: "RPIHM-DEMO-CS01", fullName: "Anushka Verma", email: "anushka.verma@demo.rpihm.ac.in", phone: "+91 98112 10007", gender: "FEMALE", progCode: "BSCCS", semNum: 1, divName: "Div A" },
    { prn: "DEMO-26CS002", rollNumber: "RPIHM-DEMO-CS02", fullName: "Devraj Patil", email: "devraj.patil@demo.rpihm.ac.in", phone: "+91 98112 10008", gender: "MALE", progCode: "BSCCS", semNum: 1, divName: "Div A" },
    { prn: "DEMO-26FP001", rollNumber: "RPIHM-DEMO-FP01", fullName: "Neha Chavan", email: "neha.chavan@demo.rpihm.ac.in", phone: "+91 98112 10009", gender: "FEMALE", progCode: "DIP-FP", semNum: 1, divName: "Div A" },
    { prn: "DEMO-26FP002", rollNumber: "RPIHM-DEMO-FP02", fullName: "Ritik Sharma", email: "ritik.sharma@demo.rpihm.ac.in", phone: "+91 98112 10010", gender: "MALE", progCode: "DIP-FP", semNum: 1, divName: "Div A" },
    { prn: "DEMO-26BC001", rollNumber: "RPIHM-DEMO-BC01", fullName: "Simran Gill", email: "simran.gill@demo.rpihm.ac.in", phone: "+91 98112 10011", gender: "FEMALE", progCode: "DIP-BC", semNum: 1, divName: "Div A" },
    { prn: "DEMO-26BC002", rollNumber: "RPIHM-DEMO-BC02", fullName: "Kunal Mhatre", email: "kunal.mhatre@demo.rpihm.ac.in", phone: "+91 98112 10012", gender: "MALE", progCode: "DIP-BC", semNum: 1, divName: "Div A" },
  ];

  const stdVal = validateStudentImportBatch(extraStudents, "PROTOTYPE_SYNTHETIC");
  if (!stdVal.valid) throw new Error(stdVal.errors.join("; "));

  const expandedStdMap = new Map<string, { id: string; enrolmentId: string; fullName: string }>();
  for (const s of extraStudents) {
    const std = await prisma.student.upsert({
      where: { prn: s.prn },
      update: {},
      create: {
        prn: s.prn,
        rollNumber: s.rollNumber,
        fullName: s.fullName,
        email: s.email,
        phone: s.phone,
        dob: new Date("2006-08-20"),
        gender: s.gender,
        guardianName: `Parent of ${s.fullName}`,
        guardianRelationship: "Guardian",
        guardianPhone: "+91 98112 20000",
        currentSemester: s.semNum,
        status: "ACTIVE",
        attendanceRate: 84.0,
      },
    });
    const prog = progByCode.get(s.progCode)!;
    const divInfo = divCache.get(`${s.progCode}-S${s.semNum}-${s.divName}`)!;
    const enr = await prisma.enrolment.upsert({
      where: { studentId_academicYearId_semesterId: { studentId: std.id, academicYearId: ay26.id, semesterId: divInfo.semesterId } },
      update: {},
      create: {
        studentId: std.id,
        academicYearId: ay26.id,
        programmeId: prog.id,
        semesterId: divInfo.semesterId,
        divisionId: divInfo.id,
        status: "ENROLLED",
      },
    });
    expandedStdMap.set(s.prn, { id: std.id, enrolmentId: enr.id, fullName: std.fullName });
  }

  // 6. Expanded Weekly Timetable (Collision-Free Rooms & Slots)
  const extraTimetable = [
    { id: "demo-tt-8", dayOfWeek: "WEDNESDAY", startTime: "11:30", endTime: "12:30", room: "Computer Lab 3", divKey: "BSCCS-S1-Div A", subjCode: "DEMO-CS101", empId: "DEMO-FAC-007" },
    { id: "demo-tt-9", dayOfWeek: "THURSDAY", startTime: "11:30", endTime: "12:30", room: "Lecture Hall 103", divKey: "BSCIT-S1-Div B", subjCode: "DEMO-IT101", empId: "DEMO-FAC-007" },
    { id: "demo-tt-10", dayOfWeek: "FRIDAY", startTime: "09:00", endTime: "11:00", room: "Production Kitchen 2", divKey: "DIP-FP-S1-Div A", subjCode: "DEMO-FP101", empId: "DEMO-FAC-008" },
    { id: "demo-tt-11", dayOfWeek: "FRIDAY", startTime: "11:30", endTime: "13:30", room: "Bakery Studio 101", divKey: "DIP-BC-S1-Div A", subjCode: "DEMO-BC101", empId: "DEMO-FAC-008" },
    { id: "demo-tt-12", dayOfWeek: "SATURDAY", startTime: "09:00", endTime: "10:00", room: "Seminar Room B", divKey: "BSCDS-AI-S1-Div B", subjCode: "DEMO-DS102", empId: "DEMO-FAC-009" },
    { id: "demo-tt-13", dayOfWeek: "SATURDAY", startTime: "10:15", endTime: "12:15", room: "Production Kitchen 2", divKey: "BSC-HS-S1-Div B", subjCode: "DEMO-HS101", empId: "DEMO-FAC-010" },
  ];

  for (const t of extraTimetable) {
    const divInfo = divCache.get(t.divKey)!;
    const subj = subjMap.get(t.subjCode)!;
    const taId = taMap.get(`${t.empId}|${t.subjCode}|${t.divKey}`)!;
    const existing = await prisma.timetableEntry.findUnique({ where: { id: t.id } });
    if (!existing) {
      await prisma.timetableEntry.create({
        data: {
          id: t.id,
          semesterId: divInfo.semesterId,
          divisionId: divInfo.id,
          subjectId: subj.id,
          teachingAssignmentId: taId,
          dayOfWeek: t.dayOfWeek,
          startTime: t.startTime,
          endTime: t.endTime,
          room: t.room,
          sessionType: t.subjCode.includes("FP") || t.subjCode.includes("BC") || t.subjCode.includes("HS") ? "PRACTICAL_LAB" : "THEORY",
          status: "ACTIVE",
        },
      });
    }
  }

  // 7. Linked Attendance Sessions for Expanded Cohorts
  const csSess = await prisma.attendanceSession.upsert({
    where: { id: "demo-att-sess-cs101-1" },
    update: {},
    create: {
      id: "demo-att-sess-cs101-1",
      timetableEntryId: "demo-tt-8",
      semesterId: divCache.get("BSCCS-S1-Div A")!.semesterId,
      divisionId: divCache.get("BSCCS-S1-Div A")!.id,
      subjectId: subjMap.get("DEMO-CS101")!.id,
      facultyId: staffMap.get("DEMO-FAC-007")!.id,
      sessionDate: new Date("2026-09-09"),
      startTime: "11:30",
      endTime: "12:30",
      sessionType: "THEORY",
      status: "FINALIZED",
      topicCovered: "CPU Pipeline & Memory Hierarchy",
      recordedById: principalUser.id,
      finalizedAt: new Date("2026-09-09T12:40:00Z"),
    },
  });
  for (const prn of ["DEMO-26CS001", "DEMO-26CS002"]) {
    const rec = expandedStdMap.get(prn)!;
    await prisma.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId: csSess.id, studentId: rec.id } },
      update: {},
      create: { sessionId: csSess.id, studentId: rec.id, enrolmentId: rec.enrolmentId, status: "PRESENT" },
    });
  }

  // 8. Additional Fee Structure & Invoices for BSCCS
  const feeCs = await prisma.feeStructure.upsert({
    where: { academicYearId_programmeId_semesterNumber: { academicYearId: ay26.id, programmeId: progByCode.get("BSCCS")!.id, semesterNumber: 1 } },
    update: {},
    create: {
      academicYearId: ay26.id,
      programmeId: progByCode.get("BSCCS")!.id,
      semesterNumber: 1,
      name: "B.Sc. Computer Science — Sem 1 (2026-27)",
      totalAmount: 48000,
      isActive: true,
      feeHeads: { create: [{ headName: "Tuition Fee", amount: 40000, isOptional: false }, { headName: "Lab Fee", amount: 8000, isOptional: false }] },
    },
  });

  const cs1 = expandedStdMap.get("DEMO-26CS001")!;
  const csInv = await prisma.studentFeeInvoice.upsert({
    where: { studentId_feeStructureId: { studentId: cs1.id, feeStructureId: feeCs.id } },
    update: {},
    create: {
      invoiceNumber: "DEMO-INV-2026-005",
      studentId: cs1.id,
      enrolmentId: cs1.enrolmentId,
      feeStructureId: feeCs.id,
      totalDemand: 48000,
      dueDate: new Date("2026-09-15"),
      status: "PARTIALLY_PAID",
      generatedById: principalUser.id,
    },
  });
  await prisma.feeReceipt.upsert({
    where: { receiptNumber: "DEMO-REC-2026-004" },
    update: {},
    create: {
      receiptNumber: "DEMO-REC-2026-004",
      invoiceId: csInv.id,
      studentId: cs1.id,
      amountPaid: 24000,
      paymentDate: new Date("2026-08-05"),
      paymentMethod: "NEFT_RTGS",
      transactionReference: "UTR-DEMO-2026004",
      payerName: cs1.fullName,
      collectedById: principalUser.id,
    },
  });

  // 9. Additional Notices & Calendar Events
  await prisma.institutionalNotice.upsert({
    where: { noticeNumber: "RPIHM/DEMO/2026-27/002" },
    update: {},
    create: {
      noticeNumber: "RPIHM/DEMO/2026-27/002",
      academicYearCode: "2026-27",
      title: "Faculty Internal Assessment Submission Window",
      content: "Faculty members are requested to finalize and submit Division IA mark sheets for Odd Semester 2026-27 via the Faculty Grading Portal.",
      category: "EXAMINATION",
      priority: "NORMAL",
      targetAudience: "FACULTY_ONLY",
      status: "PUBLISHED",
      authorUserId: hodUser.id,
      authorNameSnapshot: "Dr. Meera Deshpande",
      publishedAt: new Date("2026-11-05T09:00:00Z"),
      publishedById: principalUser.id,
      publisherNameSnapshot: "Dr. Principal (Demo)",
      requiresAcknowledgement: false,
    },
  });

  await prisma.academicEvent.upsert({
    where: { id: "demo-evt-tech-symposium" },
    update: {},
    create: {
      id: "demo-evt-tech-symposium",
      academicYearId: ay26.id,
      academicTermId: termOdd.id,
      departmentId: deptTc.id,
      targetAudience: "DEPARTMENT_SCOPED",
      eventType: "GUEST_LECTURE",
      title: "Applied AI & Cloud Systems Industry Colloquium",
      description: "Technical colloquium for Data Science, IT, and CS cohorts.",
      location: "Seminar Room B",
      startDate: new Date("2026-10-12T10:00:00Z"),
      endDate: new Date("2026-10-12T13:00:00Z"),
      status: "PUBLISHED",
      createdById: hodUser.id,
    },
  });

  const [students, staff, timetable, attSess, invoices, receipts, notices, events] = await Promise.all([
    prisma.student.count(),
    prisma.staff.count(),
    prisma.timetableEntry.count(),
    prisma.attendanceSession.count(),
    prisma.studentFeeInvoice.count(),
    prisma.feeReceipt.count(),
    prisma.institutionalNotice.count(),
    prisma.academicEvent.count(),
  ]);

  const postDevHash = sha256(DEV_DB_PATH);
  const postBakHash = sha256(BAK_DB_PATH);
  if (postDevHash !== preDevHash || postBakHash !== preBakHash) {
    throw new Error("CRITICAL: dev.db or backup hash changed!");
  }

  console.table({ students, staff, timetable, attSess, invoices, receipts, notices, events });
  console.log("Expansion batch complete (dev.db invariant).");
}

main()
  .catch((e) => {
    console.error("Expansion failed:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
