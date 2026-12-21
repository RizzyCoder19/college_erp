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

if (!fs.existsSync(ISOLATED_DEV_DB_PATH)) {
  throw new Error(`Isolated dev database not found at ${ISOLATED_DEV_DB_PATH}`);
}

const prisma = new PrismaClient({
  datasources: { db: { url: `file:${ISOLATED_DEV_DB_PATH}` } },
});

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function main() {
  console.log("=================================================================");
  console.log("CAMPUSOS — COMPREHENSIVE DETERMINISTIC ISOLATED SEEDER");
  console.log(`Target Database: ${ISOLATED_DEV_DB_PATH}`);
  console.log("=================================================================\n");

  const preDevHash = sha256(DEV_DB_PATH);
  const preBakHash = sha256(BAK_DB_PATH);

  // -------------------------------------------------------------------------
  // 1. Academic Years & Terms
  // -------------------------------------------------------------------------
  const ay25 = await prisma.academicYear.upsert({
    where: { code: "2025-26" },
    update: { isCurrent: false },
    create: {
      code: "2025-26",
      name: "Academic Year 2025-2026",
      startDate: new Date("2025-07-01"),
      endDate: new Date("2026-06-30"),
      isCurrent: false,
    },
  });

  const ay26 = await prisma.academicYear.upsert({
    where: { code: "2026-27" },
    update: { isCurrent: true },
    create: {
      code: "2026-27",
      name: "Academic Year 2026-2027",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2027-06-30"),
      isCurrent: true,
    },
  });

  const ay27 = await prisma.academicYear.upsert({
    where: { code: "2027-28" },
    update: { isCurrent: false },
    create: {
      code: "2027-28",
      name: "Academic Year 2027-2028",
      startDate: new Date("2027-07-01"),
      endDate: new Date("2028-06-30"),
      isCurrent: false,
    },
  });

  const termOdd = await prisma.academicTerm.upsert({
    where: { id: "demo-term-2026-odd" },
    update: { isCurrent: true },
    create: {
      id: "demo-term-2026-odd",
      academicYearId: ay26.id,
      termType: "ODD",
      name: "Odd Semester Term (Jul–Dec 2026)",
      startDate: new Date("2026-07-01"),
      endDate: new Date("2026-12-31"),
      isCurrent: true,
    },
  });

  const termEven = await prisma.academicTerm.upsert({
    where: { id: "demo-term-2026-even" },
    update: { isCurrent: false },
    create: {
      id: "demo-term-2026-even",
      academicYearId: ay26.id,
      termType: "EVEN",
      name: "Even Semester Term (Jan–Jun 2027)",
      startDate: new Date("2027-01-01"),
      endDate: new Date("2027-06-30"),
      isCurrent: false,
    },
  });

  // -------------------------------------------------------------------------
  // 2. Departments & Programmes
  // -------------------------------------------------------------------------
  const deptCul = await prisma.department.upsert({
    where: { code: "CUL" },
    update: {},
    create: { code: "CUL", name: "Hospitality & Culinary Arts" },
  });
  const deptTc = await prisma.department.upsert({
    where: { code: "TC" },
    update: {},
    create: { code: "TC", name: "Technology & Computing" },
  });
  const deptAdm = await prisma.department.upsert({
    where: { code: "ADM" },
    update: {},
    create: { code: "ADM", name: "Administrative & Student Affairs" },
  });

  const progSpecs = [
    { code: "BSC-HS", name: "B.Sc. in Hospitality Studies", degreeLevel: "UNDERGRADUATE", departmentId: deptCul.id, durationYears: 3 },
    { code: "BA-CUL", name: "B.A. in Culinary Arts", degreeLevel: "UNDERGRADUATE", departmentId: deptCul.id, durationYears: 3 },
    { code: "BSCDS-AI", name: "B.Sc. in Data Science with AI", degreeLevel: "UNDERGRADUATE", departmentId: deptTc.id, durationYears: 3 },
    { code: "BSCIT", name: "B.Sc. in Information Technology", degreeLevel: "UNDERGRADUATE", departmentId: deptTc.id, durationYears: 3 },
  ];

  const programmes = new Map<string, { id: string; code: string; name: string; departmentId: string }>();
  for (const p of progSpecs) {
    const prog = await prisma.programme.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    });
    programmes.set(p.code, prog);
  }

  // Semesters (1, 2, 3) & Divisions (Div A, Div B)
  const semesters = new Map<string, { id: string; programmeId: string; semesterNumber: number }>();
  const divisions = new Map<string, { id: string; name: string; semesterId: string }>();

  for (const [pCode, prog] of programmes.entries()) {
    for (const semNum of [1, 2, 3]) {
      const sem = await prisma.semester.upsert({
        where: { programmeId_semesterNumber: { programmeId: prog.id, semesterNumber: semNum } },
        update: {},
        create: {
          programmeId: prog.id,
          semesterNumber: semNum,
          termType: semNum % 2 === 1 ? "ODD" : "EVEN",
        },
      });
      semesters.set(`${pCode}-S${semNum}`, sem);

      for (const divName of ["Div A", "Div B"]) {
        const div = await prisma.division.upsert({
          where: { semesterId_name: { semesterId: sem.id, name: divName } },
          update: {},
          create: {
            semesterId: sem.id,
            name: divName,
            maxCapacity: 60,
          },
        });
        divisions.set(`${pCode}-S${semNum}-${divName}`, div);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. Subjects
  // -------------------------------------------------------------------------
  const subjectSpecs = [
    { code: "DEMO-HS101", title: "Food Production Foundation I", credits: 4, subjectType: "PRACTICAL_KITCHEN", semKey: "BSC-HS-S1" },
    { code: "DEMO-HS102", title: "Front Office Operations I", credits: 4, subjectType: "THEORY", semKey: "BSC-HS-S1" },
    { code: "DEMO-HS201", title: "Food & Beverage Service II", credits: 4, subjectType: "THEORY", semKey: "BSC-HS-S2" },
    { code: "DEMO-CA101", title: "Classical Culinary Techniques", credits: 4, subjectType: "PRACTICAL_KITCHEN", semKey: "BA-CUL-S1" },
    { code: "DEMO-CA201", title: "Patisserie & Artisan Baking", credits: 4, subjectType: "PRACTICAL_KITCHEN", semKey: "BA-CUL-S2" },
    { code: "DEMO-DS101", title: "Python Programming for Data Science", credits: 4, subjectType: "THEORY", semKey: "BSCDS-AI-S1" },
    { code: "DEMO-DS102", title: "Discrete Mathematics & Statistics", credits: 4, subjectType: "THEORY", semKey: "BSCDS-AI-S1" },
    { code: "DEMO-DS201", title: "Database Management Systems", credits: 4, subjectType: "THEORY", semKey: "BSCDS-AI-S2" },
    { code: "DEMO-DS301", title: "Applied Machine Learning", credits: 4, subjectType: "THEORY", semKey: "BSCDS-AI-S3" },
    { code: "DEMO-IT101", title: "Web Technologies & Cloud Basics", credits: 4, subjectType: "THEORY", semKey: "BSCIT-S1" },
  ];

  const subjects = new Map<string, { id: string; code: string; title: string; semesterId: string }>();
  for (const s of subjectSpecs) {
    const sem = semesters.get(s.semKey)!;
    const subj = await prisma.subject.upsert({
      where: { code: s.code },
      update: {},
      create: {
        code: s.code,
        title: s.title,
        credits: s.credits,
        subjectType: s.subjectType,
        semesterId: sem.id,
      },
    });
    subjects.set(s.code, subj);
  }

  // -------------------------------------------------------------------------
  // 4. Faculty & Staff Profiles + Provenance Gate + UserAccounts
  // -------------------------------------------------------------------------
  const facultySpecs = [
    { employeeId: "DEMO-FAC-001", fullName: "Dr. Meera Deshpande", email: "m.deshpande@demo.rpihm.ac.in", phone: "+91 98201 70001", deptId: deptTc.id, deptCode: "TC", designation: "Professor & Academic Lead", category: "TEACHING" },
    { employeeId: "DEMO-FAC-002", fullName: "Chef Raghavendra Kulkarni", email: "r.kulkarni@demo.rpihm.ac.in", phone: "+91 98201 70002", deptId: deptCul.id, deptCode: "CUL", designation: "Executive Chef Instructor", category: "TEACHING" },
    { employeeId: "DEMO-FAC-003", fullName: "Prof. Aparna Gokhale", email: "a.gokhale@demo.rpihm.ac.in", phone: "+91 98201 70003", deptId: deptTc.id, deptCode: "TC", designation: "Assistant Professor (AI & Data)", category: "TEACHING" },
    { employeeId: "DEMO-FAC-004", fullName: "Prof. Siddharth Menon", email: "s.menon@demo.rpihm.ac.in", phone: "+91 98201 70004", deptId: deptCul.id, deptCode: "CUL", designation: "Associate Professor (F&B)", category: "TEACHING" },
    { employeeId: "DEMO-FAC-005", fullName: "Prof. Kavita Phadke", email: "k.phadke@demo.rpihm.ac.in", phone: "+91 98201 70005", deptId: deptTc.id, deptCode: "TC", designation: "Assistant Professor (Systems)", category: "TEACHING" },
    { employeeId: "DEMO-FAC-006", fullName: "Chef Nandita Banerjee", email: "n.banerjee@demo.rpihm.ac.in", phone: "+91 98201 70006", deptId: deptCul.id, deptCode: "CUL", designation: "Bakery & Confectionery Instructor", category: "TEACHING" },
    { employeeId: "DEMO-ADM-001", fullName: "Mr. Arvind Patwardhan", email: "a.patwardhan@demo.rpihm.ac.in", phone: "+91 98201 70007", deptId: deptAdm.id, deptCode: "ADM", designation: "Controller of Examinations", category: "ADMIN" },
  ];

  const facValidation = validateFacultyImportBatch(facultySpecs, "PROTOTYPE_SYNTHETIC");
  if (!facValidation.valid) {
    throw new Error(`Faculty provenance check failed: ${facValidation.errors.join("; ")}`);
  }

  const staffMap = new Map<string, { id: string; fullName: string; email: string }>();
  for (const f of facultySpecs) {
    const staff = await prisma.staff.upsert({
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
        dateOfJoining: new Date("2022-07-01"),
        status: "ACTIVE",
      },
    });
    staffMap.set(f.employeeId, staff);
  }

  // Ensure demo login UserAccounts exist for all 4 roles
  const demoPassword = hashPassword("CampusOS2026!");
  const userAccounts = new Map<string, { id: string; email: string; role: string }>();

  const accountSpecs = [
    { email: "principal.demo@demo.rpihm.ac.in", fullName: "Dr. Principal (Demo)", role: "SYSTEM_ADMIN", staffId: null as string | null, studentId: null as string | null },
    { email: "hod.demo@demo.rpihm.ac.in", fullName: "Dr. Meera Deshpande", role: "ACADEMIC_ADMIN", staffId: staffMap.get("DEMO-FAC-001")!.id, studentId: null as string | null },
    { email: "faculty.demo@demo.rpihm.ac.in", fullName: "Prof. Aparna Gokhale", role: "FACULTY_MEMBER", staffId: staffMap.get("DEMO-FAC-003")!.id, studentId: null as string | null },
    { email: "chef.demo@demo.rpihm.ac.in", fullName: "Chef Raghavendra Kulkarni", role: "FACULTY_MEMBER", staffId: staffMap.get("DEMO-FAC-002")!.id, studentId: null as string | null },
  ];

  for (const u of accountSpecs) {
    const acc = await prisma.userAccount.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        fullName: u.fullName,
        passwordHash: demoPassword.hash,
        salt: demoPassword.salt,
        role: u.role,
        staffId: u.staffId,
        studentId: u.studentId,
        isActive: true,
      },
    });
    userAccounts.set(u.email, acc);
  }

  const principalUser = userAccounts.get("principal.demo@demo.rpihm.ac.in")!;
  const hodUser = userAccounts.get("hod.demo@demo.rpihm.ac.in")!;
  const facultyUser = userAccounts.get("faculty.demo@demo.rpihm.ac.in")!;
  const chefUser = userAccounts.get("chef.demo@demo.rpihm.ac.in")!;

  // -------------------------------------------------------------------------
  // 5. Teaching Assignments (Collision-Free)
  // -------------------------------------------------------------------------
  const assignmentSpecs = [
    { empId: "DEMO-FAC-003", subjCode: "DEMO-DS101", divKey: "BSCDS-AI-S1-Div A" },
    { empId: "DEMO-FAC-003", subjCode: "DEMO-DS201", divKey: "BSCDS-AI-S2-Div A" },
    { empId: "DEMO-FAC-005", subjCode: "DEMO-DS102", divKey: "BSCDS-AI-S1-Div A" },
    { empId: "DEMO-FAC-005", subjCode: "DEMO-IT101", divKey: "BSCIT-S1-Div A" },
    { empId: "DEMO-FAC-002", subjCode: "DEMO-HS101", divKey: "BSC-HS-S1-Div A" },
    { empId: "DEMO-FAC-004", subjCode: "DEMO-HS102", divKey: "BSC-HS-S1-Div A" },
    { empId: "DEMO-FAC-006", subjCode: "DEMO-CA101", divKey: "BA-CUL-S1-Div A" },
  ];

  const assignmentMap = new Map<string, { id: string }>();
  for (const a of assignmentSpecs) {
    const staff = staffMap.get(a.empId)!;
    const subj = subjects.get(a.subjCode)!;
    const div = divisions.get(a.divKey)!;
    let ta = await prisma.teachingAssignment.findFirst({
      where: {
        staffId: staff.id,
        subjectId: subj.id,
        divisionId: div.id,
        academicYearId: ay26.id,
      },
    });
    if (!ta) {
      ta = await prisma.teachingAssignment.create({
        data: {
          academicYearId: ay26.id,
          staffId: staff.id,
          subjectId: subj.id,
          divisionId: div.id,
          weeklyHours: 4,
        },
      });
    }
    assignmentMap.set(`${a.empId}|${a.subjCode}|${a.divKey}`, ta);
  }

  // -------------------------------------------------------------------------
  // 6. Students, Guardians & Enrolments (with Historical Sem 1 -> Sem 2)
  // -------------------------------------------------------------------------
  const studentSpecs = [
    // BSCDS-AI Sem 1 Div A (4 students)
    { prn: "DEMO-26DS001", rollNumber: "RPIHM-DEMO-DS01", fullName: "Advait Joshi", email: "advait.joshi@demo.rpihm.ac.in", phone: "+91 98111 10001", gender: "MALE", bloodGroup: "O+", guardianName: "Prakash Joshi", guardianRel: "Father", guardianPhone: "+91 98111 20001", progCode: "BSCDS-AI", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26DS002", rollNumber: "RPIHM-DEMO-DS02", fullName: "Diya Sawant", email: "diya.sawant@demo.rpihm.ac.in", phone: "+91 98111 10002", gender: "FEMALE", bloodGroup: "A+", guardianName: "Suresh Sawant", guardianRel: "Father", guardianPhone: "+91 98111 20002", progCode: "BSCDS-AI", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26DS003", rollNumber: "RPIHM-DEMO-DS03", fullName: "Kabir Malhotra", email: "kabir.malhotra@demo.rpihm.ac.in", phone: "+91 98111 10003", gender: "MALE", bloodGroup: "B+", guardianName: "Neeraj Malhotra", guardianRel: "Father", guardianPhone: "+91 98111 20003", progCode: "BSCDS-AI", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26DS004", rollNumber: "RPIHM-DEMO-DS04", fullName: "Sana Sheikh", email: "sana.sheikh@demo.rpihm.ac.in", phone: "+91 98111 10004", gender: "FEMALE", bloodGroup: "AB+", guardianName: "Imran Sheikh", guardianRel: "Father", guardianPhone: "+91 98111 20004", progCode: "BSCDS-AI", currentSem: 1, divName: "Div A", progressedFromS1: false },
    // BSCDS-AI Sem 2 Div A (2 students with historical Sem 1 COMPLETED)
    { prn: "DEMO-25DS011", rollNumber: "RPIHM-DEMO-DS11", fullName: "Reyansh Iyer", email: "reyansh.iyer@demo.rpihm.ac.in", phone: "+91 98111 10005", gender: "MALE", bloodGroup: "O+", guardianName: "Subramanian Iyer", guardianRel: "Father", guardianPhone: "+91 98111 20005", progCode: "BSCDS-AI", currentSem: 2, divName: "Div A", progressedFromS1: true },
    { prn: "DEMO-25DS012", rollNumber: "RPIHM-DEMO-DS12", fullName: "Ira Deshmukh", email: "ira.deshmukh@demo.rpihm.ac.in", phone: "+91 98111 10006", gender: "FEMALE", bloodGroup: "A+", guardianName: "Milind Deshmukh", guardianRel: "Father", guardianPhone: "+91 98111 20006", progCode: "BSCDS-AI", currentSem: 2, divName: "Div A", progressedFromS1: true },
    // BSC-HS Sem 1 Div A (4 students)
    { prn: "DEMO-26HS001", rollNumber: "RPIHM-DEMO-HS01", fullName: "Vihaan Kamble", email: "vihaan.kamble@demo.rpihm.ac.in", phone: "+91 98111 10007", gender: "MALE", bloodGroup: "B+", guardianName: "Rajendra Kamble", guardianRel: "Father", guardianPhone: "+91 98111 20007", progCode: "BSC-HS", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26HS002", rollNumber: "RPIHM-DEMO-HS02", fullName: "Myra Fernandes", email: "myra.fernandes@demo.rpihm.ac.in", phone: "+91 98111 10008", gender: "FEMALE", bloodGroup: "O-", guardianName: "Anthony Fernandes", guardianRel: "Father", guardianPhone: "+91 98111 20008", progCode: "BSC-HS", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26HS003", rollNumber: "RPIHM-DEMO-HS03", fullName: "Aryan Bhosale", email: "aryan.bhosale@demo.rpihm.ac.in", phone: "+91 98111 10009", gender: "MALE", bloodGroup: "A+", guardianName: "Vikram Bhosale", guardianRel: "Father", guardianPhone: "+91 98111 20009", progCode: "BSC-HS", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26HS004", rollNumber: "RPIHM-DEMO-HS04", fullName: "Nisha Tamhane", email: "nisha.tamhane@demo.rpihm.ac.in", phone: "+91 98111 10010", gender: "FEMALE", bloodGroup: "B-", guardianName: "Ashok Tamhane", guardianRel: "Father", guardianPhone: "+91 98111 20010", progCode: "BSC-HS", currentSem: 1, divName: "Div A", progressedFromS1: false },
    // BA-CUL Sem 1 Div A (2 students)
    { prn: "DEMO-26CA001", rollNumber: "RPIHM-DEMO-CA01", fullName: "Kian Chatterjee", email: "kian.chatterjee@demo.rpihm.ac.in", phone: "+91 98111 10011", gender: "MALE", bloodGroup: "O+", guardianName: "Subhajit Chatterjee", guardianRel: "Father", guardianPhone: "+91 98111 20011", progCode: "BA-CUL", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26CA002", rollNumber: "RPIHM-DEMO-CA02", fullName: "Tara Nambiar", email: "tara.nambiar@demo.rpihm.ac.in", phone: "+91 98111 10012", gender: "FEMALE", bloodGroup: "A+", guardianName: "Gopal Nambiar", guardianRel: "Father", guardianPhone: "+91 98111 20012", progCode: "BA-CUL", currentSem: 1, divName: "Div A", progressedFromS1: false },
    // BSCIT Sem 1 Div A (2 students)
    { prn: "DEMO-26IT001", rollNumber: "RPIHM-DEMO-IT01", fullName: "Omkar Shinde", email: "omkar.shinde@demo.rpihm.ac.in", phone: "+91 98111 10013", gender: "MALE", bloodGroup: "B+", guardianName: "Dilip Shinde", guardianRel: "Father", guardianPhone: "+91 98111 20013", progCode: "BSCIT", currentSem: 1, divName: "Div A", progressedFromS1: false },
    { prn: "DEMO-26IT002", rollNumber: "RPIHM-DEMO-IT02", fullName: "Zara Qureshi", email: "zara.qureshi@demo.rpihm.ac.in", phone: "+91 98111 10014", gender: "FEMALE", bloodGroup: "AB+", guardianName: "Tariq Qureshi", guardianRel: "Father", guardianPhone: "+91 98111 20014", progCode: "BSCIT", currentSem: 1, divName: "Div A", progressedFromS1: false },
  ];

  const stdValidation = validateStudentImportBatch(studentSpecs, "PROTOTYPE_SYNTHETIC");
  if (!stdValidation.valid) {
    throw new Error(`Student provenance check failed: ${stdValidation.errors.join("; ")}`);
  }

  const studentRecords = new Map<string, { id: string; prn: string; fullName: string; activeEnrolmentId: string }>();
  for (const s of studentSpecs) {
    const std = await prisma.student.upsert({
      where: { prn: s.prn },
      update: {},
      create: {
        prn: s.prn,
        rollNumber: s.rollNumber,
        fullName: s.fullName,
        email: s.email,
        phone: s.phone,
        dob: new Date("2006-05-15"),
        gender: s.gender,
        bloodGroup: s.bloodGroup,
        guardianName: s.guardianName,
        guardianRelationship: s.guardianRel,
        guardianPhone: s.guardianPhone,
        currentSemester: s.currentSem,
        status: "ACTIVE",
        attendanceRate: 88.5,
      },
    });

    const prog = programmes.get(s.progCode)!;
    if (s.progressedFromS1) {
      const sem1 = semesters.get(`${s.progCode}-S1`)!;
      const div1 = divisions.get(`${s.progCode}-S1-${s.divName}`)!;
      await prisma.enrolment.upsert({
        where: {
          studentId_academicYearId_semesterId: {
            studentId: std.id,
            academicYearId: ay25.id,
            semesterId: sem1.id,
          },
        },
        update: {},
        create: {
          studentId: std.id,
          academicYearId: ay25.id,
          programmeId: prog.id,
          semesterId: sem1.id,
          divisionId: div1.id,
          status: "COMPLETED",
        },
      });
    }

    const activeSem = semesters.get(`${s.progCode}-S${s.currentSem}`)!;
    const activeDiv = divisions.get(`${s.progCode}-S${s.currentSem}-${s.divName}`)!;
    const activeEnr = await prisma.enrolment.upsert({
      where: {
        studentId_academicYearId_semesterId: {
          studentId: std.id,
          academicYearId: ay26.id,
          semesterId: activeSem.id,
        },
      },
      update: {},
      create: {
        studentId: std.id,
        academicYearId: ay26.id,
        programmeId: prog.id,
        semesterId: activeSem.id,
        divisionId: activeDiv.id,
        status: "ENROLLED",
      },
    });

    studentRecords.set(s.prn, {
      id: std.id,
      prn: std.prn,
      fullName: std.fullName,
      activeEnrolmentId: activeEnr.id,
    });
  }

  // Provision Student Portal accounts for key demo students
  for (const prn of ["DEMO-26DS001", "DEMO-25DS011", "DEMO-26HS001"]) {
    const s = studentSpecs.find((x) => x.prn === prn)!;
    const rec = studentRecords.get(prn)!;
    await prisma.userAccount.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        fullName: s.fullName,
        passwordHash: demoPassword.hash,
        salt: demoPassword.salt,
        role: "STUDENT_VIEWER",
        studentId: rec.id,
        isActive: true,
      },
    });
  }

  // -------------------------------------------------------------------------
  // 7. Timetable Entries (Collision-Free Rooms, Faculty, Divisions)
  // -------------------------------------------------------------------------
  const timetableSpecs = [
    { id: "demo-tt-1", dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", room: "Data Lab 302", semKey: "BSCDS-AI-S1", divKey: "BSCDS-AI-S1-Div A", subjCode: "DEMO-DS101", empId: "DEMO-FAC-003" },
    { id: "demo-tt-2", dayOfWeek: "MONDAY", startTime: "10:15", endTime: "11:15", room: "Lecture Hall 101", semKey: "BSCDS-AI-S1", divKey: "BSCDS-AI-S1-Div A", subjCode: "DEMO-DS102", empId: "DEMO-FAC-005" },
    { id: "demo-tt-3", dayOfWeek: "TUESDAY", startTime: "09:00", endTime: "10:00", room: "Data Lab 302", semKey: "BSCDS-AI-S2", divKey: "BSCDS-AI-S2-Div A", subjCode: "DEMO-DS201", empId: "DEMO-FAC-003" },
    { id: "demo-tt-4", dayOfWeek: "MONDAY", startTime: "09:00", endTime: "11:00", room: "Production Kitchen 1", semKey: "BSC-HS-S1", divKey: "BSC-HS-S1-Div A", subjCode: "DEMO-HS101", empId: "DEMO-FAC-002" },
    { id: "demo-tt-5", dayOfWeek: "TUESDAY", startTime: "11:30", endTime: "12:30", room: "Hospitality Hall 201", semKey: "BSC-HS-S1", divKey: "BSC-HS-S1-Div A", subjCode: "DEMO-HS102", empId: "DEMO-FAC-004" },
    { id: "demo-tt-6", dayOfWeek: "WEDNESDAY", startTime: "09:00", endTime: "11:00", room: "Bakery Studio 101", semKey: "BA-CUL-S1", divKey: "BA-CUL-S1-Div A", subjCode: "DEMO-CA101", empId: "DEMO-FAC-006" },
    { id: "demo-tt-7", dayOfWeek: "THURSDAY", startTime: "10:15", endTime: "11:15", room: "Computing Lab 204", semKey: "BSCIT-S1", divKey: "BSCIT-S1-Div A", subjCode: "DEMO-IT101", empId: "DEMO-FAC-005" },
  ];

  const ttMap = new Map<string, { id: string }>();
  for (const t of timetableSpecs) {
    const sem = semesters.get(t.semKey)!;
    const div = divisions.get(t.divKey)!;
    const subj = subjects.get(t.subjCode)!;
    const ta = assignmentMap.get(`${t.empId}|${t.subjCode}|${t.divKey}`)!;
    const existing = await prisma.timetableEntry.findUnique({ where: { id: t.id } });
    const entry = existing
      ? existing
      : await prisma.timetableEntry.create({
          data: {
            id: t.id,
            semesterId: sem.id,
            divisionId: div.id,
            subjectId: subj.id,
            teachingAssignmentId: ta.id,
            dayOfWeek: t.dayOfWeek,
            startTime: t.startTime,
            endTime: t.endTime,
            room: t.room,
            sessionType: subj.code.includes("HS101") || subj.code.includes("CA101") ? "PRACTICAL_LAB" : "THEORY",
            status: "ACTIVE",
          },
        });
    ttMap.set(t.id, entry);
  }

  // -------------------------------------------------------------------------
  // 8. Attendance Sessions & Records (Linked to Timetable + Enrolled Students)
  // -------------------------------------------------------------------------
  const attSession1 = await prisma.attendanceSession.upsert({
    where: { id: "demo-att-sess-ds101-1" },
    update: {},
    create: {
      id: "demo-att-sess-ds101-1",
      timetableEntryId: ttMap.get("demo-tt-1")!.id,
      semesterId: semesters.get("BSCDS-AI-S1")!.id,
      divisionId: divisions.get("BSCDS-AI-S1-Div A")!.id,
      subjectId: subjects.get("DEMO-DS101")!.id,
      facultyId: staffMap.get("DEMO-FAC-003")!.id,
      sessionDate: new Date("2026-09-07"),
      startTime: "09:00",
      endTime: "10:00",
      sessionType: "THEORY",
      status: "FINALIZED",
      topicCovered: "NumPy Arrays & Vectorized Operations",
      recordedById: facultyUser.id,
      finalizedAt: new Date("2026-09-07T10:15:00Z"),
    },
  });

  const dsS1Students = ["DEMO-26DS001", "DEMO-26DS002", "DEMO-26DS003", "DEMO-26DS004"];
  for (const [idx, prn] of dsS1Students.entries()) {
    const rec = studentRecords.get(prn)!;
    await prisma.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId: attSession1.id, studentId: rec.id } },
      update: {},
      create: {
        sessionId: attSession1.id,
        studentId: rec.id,
        enrolmentId: rec.activeEnrolmentId,
        status: idx === 3 ? "ABSENT" : idx === 2 ? "LATE" : "PRESENT",
      },
    });
  }

  const attSession2 = await prisma.attendanceSession.upsert({
    where: { id: "demo-att-sess-hs101-1" },
    update: {},
    create: {
      id: "demo-att-sess-hs101-1",
      timetableEntryId: ttMap.get("demo-tt-4")!.id,
      semesterId: semesters.get("BSC-HS-S1")!.id,
      divisionId: divisions.get("BSC-HS-S1-Div A")!.id,
      subjectId: subjects.get("DEMO-HS101")!.id,
      facultyId: staffMap.get("DEMO-FAC-002")!.id,
      sessionDate: new Date("2026-09-07"),
      startTime: "09:00",
      endTime: "11:00",
      sessionType: "PRACTICAL_LAB",
      status: "FINALIZED",
      topicCovered: "Knife Skills & Mother Sauces Lab",
      recordedById: chefUser.id,
      finalizedAt: new Date("2026-09-07T11:10:00Z"),
    },
  });

  for (const [idx, prn] of ["DEMO-26HS001", "DEMO-26HS002", "DEMO-26HS003", "DEMO-26HS004"].entries()) {
    const rec = studentRecords.get(prn)!;
    await prisma.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId: attSession2.id, studentId: rec.id } },
      update: {},
      create: {
        sessionId: attSession2.id,
        studentId: rec.id,
        enrolmentId: rec.activeEnrolmentId,
        status: idx === 2 ? "EXCUSED" : "PRESENT",
      },
    });
  }

  // -------------------------------------------------------------------------
  // 9. Exam Sessions, Assessment Components, Submissions & Historical Results
  // -------------------------------------------------------------------------
  // Active current session (marks entered & moderated; official compilation remains policy-gated)
  const activeExamSess = await prisma.examSession.upsert({
    where: { sessionCode: "DEMO-SEE-2026-ODD" },
    update: {},
    create: {
      academicYearId: ay26.id,
      name: "Odd Semester Examination Nov 2026 (Demo)",
      sessionCode: "DEMO-SEE-2026-ODD",
      sessionType: "REGULAR",
      startDate: new Date("2026-11-15"),
      endDate: new Date("2026-11-30"),
      status: "ACTIVE",
    },
  });

  const compIa = await prisma.assessmentComponent.upsert({
    where: {
      examSessionId_subjectId_componentType: {
        examSessionId: activeExamSess.id,
        subjectId: subjects.get("DEMO-DS101")!.id,
        componentType: "INTERNAL_IA",
      },
    },
    update: {},
    create: {
      examSessionId: activeExamSess.id,
      subjectId: subjects.get("DEMO-DS101")!.id,
      name: "Internal Assessment (IA)",
      componentType: "INTERNAL_IA",
      maxMarks: 40,
      minPassingMarks: 16,
      weightagePercentage: 40,
    },
  });

  const compSee = await prisma.assessmentComponent.upsert({
    where: {
      examSessionId_subjectId_componentType: {
        examSessionId: activeExamSess.id,
        subjectId: subjects.get("DEMO-DS101")!.id,
        componentType: "THEORY_SEE",
      },
    },
    update: {},
    create: {
      examSessionId: activeExamSess.id,
      subjectId: subjects.get("DEMO-DS101")!.id,
      name: "Semester End Examination (SEE)",
      componentType: "THEORY_SEE",
      maxMarks: 60,
      minPassingMarks: 24,
      weightagePercentage: 60,
    },
  });

  const dsDivA = divisions.get("BSCDS-AI-S1-Div A")!;
  await prisma.assessmentDivisionSubmission.upsert({
    where: { componentId_divisionId: { componentId: compIa.id, divisionId: dsDivA.id } },
    update: {},
    create: {
      componentId: compIa.id,
      divisionId: dsDivA.id,
      status: "APPROVED",
      version: 3,
      submittedById: facultyUser.id,
      submittedAt: new Date("2026-11-10T10:00:00Z"),
      moderatedById: hodUser.id,
      moderatedAt: new Date("2026-11-11T11:00:00Z"),
      approvedById: hodUser.id,
      approvedAt: new Date("2026-11-11T12:00:00Z"),
    },
  });

  await prisma.assessmentDivisionSubmission.upsert({
    where: { componentId_divisionId: { componentId: compSee.id, divisionId: dsDivA.id } },
    update: {},
    create: {
      componentId: compSee.id,
      divisionId: dsDivA.id,
      status: "SUBMITTED",
      version: 2,
      submittedById: facultyUser.id,
      submittedAt: new Date("2026-11-20T14:00:00Z"),
    },
  });

  for (const [idx, prn] of dsS1Students.entries()) {
    const rec = studentRecords.get(prn)!;
    await prisma.studentAssessmentEntry.upsert({
      where: { componentId_studentId: { componentId: compIa.id, studentId: rec.id } },
      update: {},
      create: {
        componentId: compIa.id,
        studentId: rec.id,
        enrolmentId: rec.activeEnrolmentId,
        marksObtained: 32 - idx * 2,
        moderatedMarks: 34 - idx * 2,
        entryStatus: "ENTERED",
        isPassed: true,
        enteredById: facultyUser.id,
        moderatedById: hodUser.id,
        moderatedAt: new Date("2026-11-11T11:00:00Z"),
      },
    });
  }

  // Historical Published Exam Session for Sem 2 students (AY 2025-26 Sem 1)
  const histExamSess = await prisma.examSession.upsert({
    where: { sessionCode: "DEMO-SEE-2026-HIST-S1" },
    update: {},
    create: {
      academicYearId: ay25.id,
      name: "Historical Sem 1 Examination (AY 2025-26)",
      sessionCode: "DEMO-SEE-2026-HIST-S1",
      sessionType: "REGULAR",
      startDate: new Date("2025-11-15"),
      endDate: new Date("2025-11-30"),
      status: "PUBLISHED",
      publishedAt: new Date("2025-12-15T10:00:00Z"),
      publishedById: principalUser.id,
    },
  });

  for (const prn of ["DEMO-25DS011", "DEMO-25DS012"]) {
    const std = studentRecords.get(prn)!;
    const histEnr = await prisma.enrolment.findUniqueOrThrow({
      where: {
        studentId_academicYearId_semesterId: {
          studentId: std.id,
          academicYearId: ay25.id,
          semesterId: semesters.get("BSCDS-AI-S1")!.id,
        },
      },
    });
    const existingSummary = await prisma.examResultSummary.findFirst({
      where: { examSessionId: histExamSess.id, studentId: std.id },
    });
    if (!existingSummary) {
      await prisma.examResultSummary.create({
        data: {
          examSessionId: histExamSess.id,
          studentId: std.id,
          enrolmentId: histEnr.id,
          semesterId: semesters.get("BSCDS-AI-S1")!.id,
          totalMaxMarks: 200,
          totalMarksObtained: prn === "DEMO-25DS011" ? 174 : 162,
          percentage: prn === "DEMO-25DS011" ? 87.0 : 81.0,
          sgpa: prn === "DEMO-25DS011" ? 9.2 : 8.4,
          letterGrade: "A+",
          resultStatus: "PASSED",
          approvalStatus: "PUBLISHED",
          publishedAt: new Date("2025-12-15T10:00:00Z"),
          publishedById: principalUser.id,
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // 10. Fee Structures, Invoices & Receipts
  // -------------------------------------------------------------------------
  const feeDs = await prisma.feeStructure.upsert({
    where: {
      academicYearId_programmeId_semesterNumber: {
        academicYearId: ay26.id,
        programmeId: programmes.get("BSCDS-AI")!.id,
        semesterNumber: 1,
      },
    },
    update: {},
    create: {
      academicYearId: ay26.id,
      programmeId: programmes.get("BSCDS-AI")!.id,
      semesterNumber: 1,
      name: "B.Sc. Data Science & AI — Sem 1 (2026-27)",
      totalAmount: 55000,
      isActive: true,
      feeHeads: {
        create: [
          { headName: "Tuition Fee", amount: 42000, isOptional: false },
          { headName: "Computing & Cloud Lab Fee", amount: 8500, isOptional: false },
          { headName: "Examination & Registration Fee", amount: 4500, isOptional: false },
        ],
      },
    },
  });

  const feeHs = await prisma.feeStructure.upsert({
    where: {
      academicYearId_programmeId_semesterNumber: {
        academicYearId: ay26.id,
        programmeId: programmes.get("BSC-HS")!.id,
        semesterNumber: 1,
      },
    },
    update: {},
    create: {
      academicYearId: ay26.id,
      programmeId: programmes.get("BSC-HS")!.id,
      semesterNumber: 1,
      name: "B.Sc. Hospitality Studies — Sem 1 (2026-27)",
      totalAmount: 62000,
      isActive: true,
      feeHeads: {
        create: [
          { headName: "Tuition Fee", amount: 44000, isOptional: false },
          { headName: "Kitchen Lab & Consumables Fee", amount: 13500, isOptional: false },
          { headName: "Uniform & Knife-Kit Fee", amount: 4500, isOptional: false },
        ],
      },
    },
  });

  const invoiceSpecs = [
    { prn: "DEMO-26DS001", feeStructId: feeDs.id, invNo: "DEMO-INV-2026-001", demand: 55000, paid: 55000, status: "PAID", recNo: "DEMO-REC-2026-001", utr: "UTR-DEMO-2026001" },
    { prn: "DEMO-26DS002", feeStructId: feeDs.id, invNo: "DEMO-INV-2026-002", demand: 55000, paid: 30000, status: "PARTIALLY_PAID", recNo: "DEMO-REC-2026-002", utr: "UTR-DEMO-2026002" },
    { prn: "DEMO-26DS003", feeStructId: feeDs.id, invNo: "DEMO-INV-2026-003", demand: 55000, paid: 0, status: "PENDING", recNo: null, utr: null },
    { prn: "DEMO-26HS001", feeStructId: feeHs.id, invNo: "DEMO-INV-2026-004", demand: 62000, paid: 62000, status: "PAID", recNo: "DEMO-REC-2026-003", utr: "UTR-DEMO-2026003" },
  ];

  for (const inv of invoiceSpecs) {
    const rec = studentRecords.get(inv.prn)!;
    const invoice = await prisma.studentFeeInvoice.upsert({
      where: { studentId_feeStructureId: { studentId: rec.id, feeStructureId: inv.feeStructId } },
      update: {},
      create: {
        invoiceNumber: inv.invNo,
        studentId: rec.id,
        enrolmentId: rec.activeEnrolmentId,
        feeStructureId: inv.feeStructId,
        totalDemand: inv.demand,
        dueDate: new Date("2026-08-31"),
        status: inv.status,
        generatedById: principalUser.id,
      },
    });
    if (inv.recNo && inv.utr && inv.paid > 0) {
      await prisma.feeReceipt.upsert({
        where: { receiptNumber: inv.recNo },
        update: {},
        create: {
          receiptNumber: inv.recNo,
          invoiceId: invoice.id,
          studentId: rec.id,
          amountPaid: inv.paid,
          paymentDate: new Date("2026-07-20"),
          paymentMethod: "UPI",
          transactionReference: inv.utr,
          payerName: rec.fullName,
          collectedById: principalUser.id,
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // 11. Institutional Notices & Academic Calendar Events
  // -------------------------------------------------------------------------
  const notice1 = await prisma.institutionalNotice.upsert({
    where: { noticeNumber: "RPIHM/DEMO/2026-27/001" },
    update: {},
    create: {
      noticeNumber: "RPIHM/DEMO/2026-27/001",
      academicYearCode: "2026-27",
      title: "Odd Semester 2026-27 Academic Commencement & Attendance Benchmark",
      content: "All undergraduate cohorts are notified that regular practical and lecture schedules commence per the published timetable. Please maintain minimum 75% attendance across theory and practical labs.",
      category: "ACADEMIC",
      priority: "HIGH",
      targetAudience: "CAMPUS_WIDE",
      status: "PUBLISHED",
      authorUserId: hodUser.id,
      authorStaffId: staffMap.get("DEMO-FAC-001")!.id,
      authorNameSnapshot: "Dr. Meera Deshpande",
      authorTitleSnapshot: "Professor & Academic Lead",
      publishedAt: new Date("2026-07-02T09:00:00Z"),
      publishedById: principalUser.id,
      publisherNameSnapshot: "Dr. Principal (Demo)",
      requiresAcknowledgement: true,
    },
  });

  await prisma.noticeReadReceipt.upsert({
    where: { noticeId_userId: { noticeId: notice1.id, userId: facultyUser.id } },
    update: {},
    create: { noticeId: notice1.id, userId: facultyUser.id, readVersion: 1 },
  });

  await prisma.academicEvent.upsert({
    where: { id: "demo-evt-odd-term-start" },
    update: {},
    create: {
      id: "demo-evt-odd-term-start",
      academicYearId: ay26.id,
      academicTermId: termOdd.id,
      targetAudience: "CAMPUS_WIDE",
      eventType: "ACADEMIC_TERM",
      title: "Odd Semester Term 2026-27 Orientation & Induction",
      description: "Institutional induction for newly admitted Hospitality and Technology cohorts.",
      location: "Main Auditorium",
      startDate: new Date("2026-07-01T09:00:00Z"),
      endDate: new Date("2026-07-01T13:00:00Z"),
      status: "PUBLISHED",
      createdById: principalUser.id,
    },
  });

  await prisma.academicEvent.upsert({
    where: { id: "demo-evt-culinary-workshop" },
    update: {},
    create: {
      id: "demo-evt-culinary-workshop",
      academicYearId: ay26.id,
      academicTermId: termOdd.id,
      departmentId: deptCul.id,
      targetAudience: "DEPARTMENT_SCOPED",
      eventType: "CULINARY_WORKSHOP",
      title: "Artisan Garde-Manger & Pastry Showcase",
      description: "Departmental culinary masterclass for Hospitality & Culinary Arts students.",
      location: "Production Kitchen 1",
      startDate: new Date("2026-09-18T10:00:00Z"),
      endDate: new Date("2026-09-18T16:00:00Z"),
      status: "PUBLISHED",
      createdById: hodUser.id,
    },
  });

  // -------------------------------------------------------------------------
  // 12. Manifest & Integrity Verification
  // -------------------------------------------------------------------------
  const [
    ayCount,
    termCount,
    deptCount,
    progCount,
    semCount,
    divCount,
    subjCount,
    staffCount,
    userCount,
    assignCount,
    studentCount,
    enrolCount,
    ttCount,
    attSessCount,
    attRecCount,
    examSessCount,
    compCount,
    submCount,
    entryCount,
    sumCount,
    feeStructCount,
    invCount,
    recCount,
    noticeCount,
    eventCount,
  ] = await Promise.all([
    prisma.academicYear.count(),
    prisma.academicTerm.count(),
    prisma.department.count(),
    prisma.programme.count(),
    prisma.semester.count(),
    prisma.division.count(),
    prisma.subject.count(),
    prisma.staff.count(),
    prisma.userAccount.count(),
    prisma.teachingAssignment.count(),
    prisma.student.count(),
    prisma.enrolment.count(),
    prisma.timetableEntry.count(),
    prisma.attendanceSession.count(),
    prisma.attendanceRecord.count(),
    prisma.examSession.count(),
    prisma.assessmentComponent.count(),
    prisma.assessmentDivisionSubmission.count(),
    prisma.studentAssessmentEntry.count(),
    prisma.examResultSummary.count(),
    prisma.feeStructure.count(),
    prisma.studentFeeInvoice.count(),
    prisma.feeReceipt.count(),
    prisma.institutionalNotice.count(),
    prisma.academicEvent.count(),
  ]);

  const postDevHash = sha256(DEV_DB_PATH);
  const postBakHash = sha256(BAK_DB_PATH);
  if (postDevHash !== preDevHash || postBakHash !== preBakHash) {
    throw new Error("CRITICAL: dev.db or backup hash changed during isolated seed!");
  }

  console.log("\n=== IMPORT MANIFEST (prisma/isolated_dev.db) ===");
  console.table({
    AcademicYears: ayCount,
    AcademicTerms: termCount,
    Departments: deptCount,
    Programmes: progCount,
    Semesters: semCount,
    Divisions: divCount,
    Subjects: subjCount,
    Staff: staffCount,
    UserAccounts: userCount,
    TeachingAssignments: assignCount,
    Students: studentCount,
    Enrolments: enrolCount,
    TimetableEntries: ttCount,
    AttendanceSessions: attSessCount,
    AttendanceRecords: attRecCount,
    ExamSessions: examSessCount,
    AssessmentComponents: compCount,
    DivisionSubmissions: submCount,
    AssessmentEntries: entryCount,
    ExamResultSummaries: sumCount,
    FeeStructures: feeStructCount,
    StudentFeeInvoices: invCount,
    FeeReceipts: recCount,
    InstitutionalNotices: noticeCount,
    AcademicEvents: eventCount,
  });
  console.log(`\nOperational prisma/dev.db SHA-256: ${postDevHash} (INVARIANT)`);
  console.log(`Backup SHA-256:                    ${postBakHash} (INVARIANT)`);
  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error("Comprehensive seed failed:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
