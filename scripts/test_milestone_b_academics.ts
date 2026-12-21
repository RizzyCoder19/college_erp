process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prismaRef: any = null;

async function runTests() {
  const { default: prisma } = await import("../src/lib/db");
  prismaRef = prisma;

  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const {
    createAcademicYearAction,
    updateAcademicYearAction,
    setAcademicYearCurrentAction,
    deleteAcademicYearAction,
    createDepartmentAction,
    updateDepartmentAction,
    deleteDepartmentAction,
    createProgrammeAction,
    updateProgrammeAction,
    deleteProgrammeAction,
    createSemesterAction,
    updateSemesterAction,
    deleteSemesterAction,
    createSubjectAction,
    updateSubjectAction,
    deleteSubjectAction,
    createDivisionAction,
    updateDivisionAction,
    deleteDivisionAction,
  } = await import("../src/lib/actions/academics");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE B: ACADEMICS MASTER-DATA LIFECYCLE TESTS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();
  const [admin, hod, faculty, student] = await Promise.all([
    prisma.userAccount.create({
      data: {
        email: `syn.milb.admin.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilB Principal",
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.milb.hod.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilB HOD",
        role: "ACADEMIC_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.milb.fac.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilB Faculty",
        role: "FACULTY_MEMBER",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.milb.stu.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilB Student",
        role: "STUDENT_VIEWER",
        isActive: true,
      },
    }),
  ]);

  const [adminTok, hodTok, facTok, stuTok] = await Promise.all([
    createSession(admin.id),
    createSession(hod.id),
    createSession(faculty.id),
    createSession(student.id),
  ]);

  // 1. RBAC Enforcement
  console.log("--- 1. RBAC Enforcement ---");
  setTestSessionToken(facTok.token);
  const facWrite = await createDepartmentAction({ code: `FAC-${ts}`, name: "Fac Dept" });
  assert(!facWrite.success && facWrite.code === "FORBIDDEN", "FACULTY_MEMBER blocked from creating department");

  setTestSessionToken(stuTok.token);
  const stuWrite = await createAcademicYearAction({
    code: `STU-${ts}`,
    name: "Stu AY",
    startDate: "2028-06-01",
    endDate: "2029-05-31",
  });
  assert(!stuWrite.success && stuWrite.code === "FORBIDDEN", "STUDENT_VIEWER blocked from creating academic year");

  setTestSessionToken(hodTok.token);
  const hodDel = await deleteDepartmentAction("nonexistent");
  assert(!hodDel.success && hodDel.code === "FORBIDDEN", "ACADEMIC_ADMIN (HOD) blocked from DELETE_ACADEMICS");

  // 2. Academic Years
  console.log("\n--- 2. Academic Years Lifecycle ---");
  setTestSessionToken(adminTok.token);
  const badAy = await createAcademicYearAction({
    code: `AY-BAD-${ts}`,
    name: "Invalid AY",
    startDate: "2028-06-01",
    endDate: "2028-05-01",
  });
  assert(!badAy.success && badAy.code === "INVALID_DATE_RANGE", "AY rejects endDate <= startDate");

  const ayRes = await createAcademicYearAction({
    code: `AY-B-${ts}`,
    name: `Milestone B AY ${ts}`,
    startDate: "2028-06-01",
    endDate: "2029-05-31",
    isCurrent: false,
  });
  assert(ayRes.success && !!ayRes.data, "AY created");
  const ayId = ayRes.data!.id;

  const dupAy = await createAcademicYearAction({
    code: `AY-B-${ts}`,
    name: "Dup AY",
    startDate: "2028-06-01",
    endDate: "2029-05-31",
  });
  assert(!dupAy.success && dupAy.code === "DUPLICATE_ACADEMIC_YEAR", "Duplicate AY code rejected");

  const updAy = await updateAcademicYearAction(ayId, { name: `Updated AY ${ts}` });
  assert(updAy.success && updAy.data?.name === `Updated AY ${ts}`, "AY edited");

  const actAy = await setAcademicYearCurrentAction(ayId, true);
  assert(actAy.success && actAy.data?.isCurrent === true, "AY activated");
  const delActiveAy = await deleteAcademicYearAction(ayId);
  assert(!delActiveAy.success && delActiveAy.code === "ACADEMIC_YEAR_ACTIVE", "Active AY protected from deletion");

  const deactAy = await setAcademicYearCurrentAction(ayId, false);
  assert(deactAy.success && deactAy.data?.isCurrent === false, "AY deactivated");

  // Restore original current AY if any existed before, and delete test AY cleanly
  const delAy = await deleteAcademicYearAction(ayId);
  assert(delAy.success, "Unused inactive AY deleted cleanly");

  // 3. Departments -> Programmes -> Semesters -> Subjects -> Divisions hierarchy
  console.log("\n--- 3. Connected Academic Hierarchy & Dependency Protection ---");
  const deptRes = await createDepartmentAction({ code: `DEPT-${ts}`, name: `Dept ${ts}` });
  assert(deptRes.success && !!deptRes.data, "Department created");
  const deptId = deptRes.data!.id;

  const dupDept = await createDepartmentAction({ code: `DEPT-${ts}`, name: "Dup Dept" });
  assert(!dupDept.success && dupDept.code === "DUPLICATE_DEPARTMENT", "Duplicate department rejected");

  const updDept = await updateDepartmentAction(deptId, { name: `Dept Updated ${ts}` });
  assert(updDept.success, "Department updated");

  const badProg = await createProgrammeAction({
    code: `PRG-BAD-${ts}`,
    name: "Bad Prog",
    degreeLevel: "UNDERGRADUATE",
    durationYears: 3,
    departmentId: "nonexistent-dept",
  });
  assert(!badProg.success && badProg.code === "DEPARTMENT_NOT_FOUND", "Programme with invalid department rejected");

  const progRes = await createProgrammeAction({
    code: `PRG-${ts}`,
    name: `Prog ${ts}`,
    degreeLevel: "UNDERGRADUATE",
    durationYears: 3,
    departmentId: deptId,
  });
  assert(progRes.success && !!progRes.data, "Programme created");
  const progId = progRes.data!.id;

  // Department cannot be deleted while programme exists
  const delBusyDept = await deleteDepartmentAction(deptId);
  assert(!delBusyDept.success && delBusyDept.code === "DEPARTMENT_IN_USE", "Department protected when referenced by programme");

  const updProg = await updateProgrammeAction(progId, { durationYears: 4 });
  assert(updProg.success && updProg.data?.durationYears === 4, "Programme updated");

  const badSem = await createSemesterAction({ programmeId: "missing-prog", semesterNumber: 1, termType: "ODD" });
  assert(!badSem.success && badSem.code === "PROGRAMME_NOT_FOUND", "Semester with invalid programme rejected");

  const semRes = await createSemesterAction({ programmeId: progId, semesterNumber: 1, termType: "ODD" });
  assert(semRes.success && !!semRes.data, "Semester created");
  const semId = semRes.data!.id;

  const dupSem = await createSemesterAction({ programmeId: progId, semesterNumber: 1, termType: "ODD" });
  assert(!dupSem.success && dupSem.code === "DUPLICATE_SEMESTER", "Duplicate semester rejected");

  const updSem = await updateSemesterAction(semId, { termType: "EVEN" });
  assert(updSem.success && updSem.data?.termType === "EVEN", "Semester updated");

  const subjRes = await createSubjectAction({
    code: `SUB-${ts}`,
    title: `Subject ${ts}`,
    credits: 4,
    subjectType: "THEORY",
    semesterId: semId,
  });
  assert(subjRes.success && !!subjRes.data, "Subject created");
  const subjId = subjRes.data!.id;

  const dupSubj = await createSubjectAction({
    code: `SUB-${ts}`,
    title: "Dup Subject",
    credits: 3,
    subjectType: "THEORY",
    semesterId: semId,
  });
  assert(!dupSubj.success && dupSubj.code === "DUPLICATE_SUBJECT", "Duplicate subject code rejected");

  const updSubj = await updateSubjectAction(subjId, { title: `Subject Updated ${ts}` });
  assert(updSubj.success, "Subject updated");

  const divRes = await createDivisionAction(semId, "Div A", 55);
  assert(divRes.success && !!divRes.data, "Division created");
  const divId = divRes.data!.id;

  const dupDiv = await createDivisionAction(semId, "Div A", 60);
  assert(!dupDiv.success && dupDiv.code === "DUPLICATE_DIVISION", "Duplicate division rejected");

  const updDiv = await updateDivisionAction(divId, { name: "Div A1", maxCapacity: 65 });
  assert(updDiv.success && updDiv.data?.name === "Div A1" && updDiv.data?.maxCapacity === 65, "Division updated");

  // Clean bottom-up deletion succeeds when unreferenced
  assert((await deleteDivisionAction(divId)).success, "Unreferenced division deleted");
  assert((await deleteSubjectAction(subjId)).success, "Unreferenced subject deleted");
  assert((await deleteSemesterAction(semId)).success, "Unreferenced semester deleted");
  assert((await deleteProgrammeAction(progId)).success, "Unreferenced programme deleted");
  assert((await deleteDepartmentAction(deptId)).success, "Unreferenced department deleted");

  const finalDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const finalBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");
  assert(initialDevHash === finalDevHash, "Operational prisma/dev.db remains 100% invariant");
  assert(initialBakHash === finalBakHash, "Immutable backup remains 100% invariant");
}

runTests()
  .catch((err) => {
    console.error("Fatal test error:", err);
    failed += 1;
  })
  .finally(async () => {
    if (prismaRef) await prismaRef.$disconnect();
    console.log("\n=================================================================");
    console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
    console.log("=================================================================");
    process.exit(failed > 0 ? 1 : 0);
  });
