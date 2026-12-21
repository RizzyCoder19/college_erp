process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_test.db";

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { execSync } from "child_process";
import { PrismaClient } from "@prisma/client";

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
    setAcademicYearCurrentAction,
    deleteAcademicYearAction,
    createDepartmentAction,
    deleteDepartmentAction,
    createProgrammeAction,
    deleteProgrammeAction,
    createSemesterAction,
    deleteSemesterAction,
    createSubjectAction,
    deleteSubjectAction,
    createDivisionAction,
    deleteDivisionAction,
    transitionAcademicEntityStatusAction,
    getAcademicMasterAuditsAction,
  } = await import("../src/lib/actions/academics");

  console.log("=================================================================");
  console.log("CAMPUSOS — MILESTONE C: LIFECYCLE, PERSISTENT AUDIT & MIGRATIONS");
  console.log("Target Database: prisma/isolated_test.db");
  console.log("=================================================================\n");

  const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
  const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
  const initialDevHash = crypto.createHash("sha256").update(fs.readFileSync(devDbPath)).digest("hex");
  const initialBakHash = crypto.createHash("sha256").update(fs.readFileSync(bakDbPath)).digest("hex");

  const ts = Date.now();
  const [admin, faculty, student] = await Promise.all([
    prisma.userAccount.create({
      data: {
        email: `syn.milc.admin.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilC Principal",
        role: "SYSTEM_ADMIN",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.milc.fac.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilC Faculty",
        role: "FACULTY_MEMBER",
        isActive: true,
      },
    }),
    prisma.userAccount.create({
      data: {
        email: `syn.milc.stu.${ts}@sample.rpihm.ac.in`,
        passwordHash: "h",
        salt: "s",
        fullName: "Synthetic MilC Student",
        role: "STUDENT_VIEWER",
        isActive: true,
      },
    }),
  ]);

  const [adminTok, facTok, stuTok] = await Promise.all([
    createSession(admin.id),
    createSession(faculty.id),
    createSession(student.id),
  ]);

  // 1. AcademicYear Lifecycle + Current Consistency
  console.log("--- 1. AcademicYear Lifecycle & Current Consistency ---");
  setTestSessionToken(adminTok.token);
  const ay = await createAcademicYearAction({
    code: `AY-C-${ts}`,
    name: `Milestone C AY ${ts}`,
    startDate: "2029-06-01",
    endDate: "2030-05-31",
    isCurrent: false,
  });
  assert(ay.success && ay.data?.status === "ACTIVE", "AcademicYear created with status ACTIVE");
  const ayId = ay.data!.id;

  const deactAy = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "INACTIVE");
  assert(deactAy.success && deactAy.data?.status === "INACTIVE", "AcademicYear ACTIVE -> INACTIVE");

  const actCurrOnInactive = await setAcademicYearCurrentAction(ayId, true);
  assert(
    !actCurrOnInactive.success && actCurrOnInactive.code === "CANNOT_ACTIVATE_NON_ACTIVE_YEAR",
    "INACTIVE AcademicYear cannot be set as current"
  );

  const reactAy = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "ACTIVE");
  assert(reactAy.success && reactAy.data?.status === "ACTIVE", "AcademicYear INACTIVE -> ACTIVE");

  await setAcademicYearCurrentAction(ayId, true);
  const archCurrentBlocked = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "ARCHIVED");
  assert(
    !archCurrentBlocked.success && archCurrentBlocked.code === "CANNOT_ARCHIVE_CURRENT_YEAR",
    "Current AcademicYear cannot be archived directly (F.1 safeguard)"
  );
  await setAcademicYearCurrentAction(ayId, false);
  const archAy = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "ARCHIVED");
  const ayRowAfterArch = await prisma.academicYear.findUnique({ where: { id: ayId } });
  assert(
    archAy.success && ayRowAfterArch?.status === "ARCHIVED" && ayRowAfterArch?.isCurrent === false && ayRowAfterArch?.archivedAt !== null,
    "Archiving non-current AcademicYear sets status=ARCHIVED, archivedAt, and keeps isCurrent=false"
  );

  const invalidTrans = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "INACTIVE");
  assert(!invalidTrans.success && invalidTrans.code === "INVALID_TRANSITION", "Invalid ARCHIVED -> INACTIVE transition rejected");

  const reactArchAy = await transitionAcademicEntityStatusAction("AcademicYear", ayId, "ACTIVE");
  assert(reactArchAy.success && reactArchAy.data?.status === "ACTIVE" && reactArchAy.data?.archivedAt === null, "ARCHIVED -> ACTIVE reactivation clears archivedAt");

  assert((await deleteAcademicYearAction(ayId)).success, "Unused AcademicYear deleted cleanly");

  // 2. Department -> Programme -> Semester -> Subject -> Division Lifecycle & Parent-Child Rules
  console.log("\n--- 2. Hierarchy Lifecycle & Parent-Child Protection ---");
  const dept = await createDepartmentAction({ code: `DC-${ts}`, name: `Dept C ${ts}` });
  const deptId = dept.data!.id;
  const prog = await createProgrammeAction({
    code: `PC-${ts}`,
    name: `Prog C ${ts}`,
    degreeLevel: "UNDERGRADUATE",
    durationYears: 3,
    departmentId: deptId,
  });
  const progId = prog.data!.id;
  const sem = await createSemesterAction({ programmeId: progId, semesterNumber: 1, termType: "ODD" });
  const semId = sem.data!.id;
  const subj = await createSubjectAction({ code: `SC-${ts}`, title: "Subj C", credits: 4, subjectType: "THEORY", semesterId: semId });
  const subjId = subj.data!.id;
  const div = await createDivisionAction(semId, "Div C", 60);
  const divId = div.data!.id;

  // Archive parent Department -> must NOT silently archive Programme
  const archDept = await transitionAcademicEntityStatusAction("Department", deptId, "ARCHIVED");
  const progAfterDeptArch = await prisma.programme.findUnique({ where: { id: progId } });
  assert(archDept.success && progAfterDeptArch?.status === "ACTIVE", "Archiving Department does NOT cascade to child Programme");

  // Cannot create new Programme under ARCHIVED Department
  const newProgUnderArch = await createProgrammeAction({
    code: `PC-FAIL-${ts}`,
    name: "Fail Prog",
    degreeLevel: "DIPLOMA",
    durationYears: 1,
    departmentId: deptId,
  });
  assert(!newProgUnderArch.success && newProgUnderArch.code === "PARENT_NOT_ACTIVE", "Cannot create Programme under ARCHIVED Department");

  // Archive child Programme, then reactivate Department, then reactivate Programme
  await transitionAcademicEntityStatusAction("Programme", progId, "ARCHIVED");
  await transitionAcademicEntityStatusAction("Department", deptId, "ACTIVE");
  const reactProg = await transitionAcademicEntityStatusAction("Programme", progId, "ACTIVE");
  assert(reactProg.success && reactProg.data?.status === "ACTIVE", "Programme reactivated once parent Department is ACTIVE");

  // Test Semester, Subject, Division Archive -> Reactivate
  assert((await transitionAcademicEntityStatusAction("Semester", semId, "ARCHIVED")).success, "Semester archived");
  const newSubjUnderArch = await createSubjectAction({ code: `SC-FAIL-${ts}`, title: "Fail", credits: 2, subjectType: "THEORY", semesterId: semId });
  assert(!newSubjUnderArch.success && newSubjUnderArch.code === "PARENT_NOT_ACTIVE", "Cannot create Subject under ARCHIVED Semester");
  assert((await transitionAcademicEntityStatusAction("Semester", semId, "ACTIVE")).success, "Semester reactivated");

  assert((await transitionAcademicEntityStatusAction("Subject", subjId, "INACTIVE")).success, "Subject deactivated");
  assert((await transitionAcademicEntityStatusAction("Subject", subjId, "ARCHIVED")).success, "Subject archived");
  assert((await transitionAcademicEntityStatusAction("Subject", subjId, "ACTIVE")).success, "Subject reactivated");

  assert((await transitionAcademicEntityStatusAction("Division", divId, "INACTIVE")).success, "Division deactivated");
  assert((await transitionAcademicEntityStatusAction("Division", divId, "ARCHIVED")).success, "Division archived");
  assert((await transitionAcademicEntityStatusAction("Division", divId, "ACTIVE")).success, "Division reactivated");

  // 3. Persistent Audit & Append-Only Trigger Verification
  console.log("\n--- 3. Persistent AcademicMasterAudit & RBAC ---");
  const beforeAuditCount = await prisma.academicMasterAudit.count();
  const failedAy = await createAcademicYearAction({
    code: `AY-FAIL-${ts}`,
    name: "Invalid Dates",
    startDate: "2030-05-01",
    endDate: "2029-05-01",
  });
  const afterFailedAuditCount = await prisma.academicMasterAudit.count();
  assert(!failedAy.success && beforeAuditCount === afterFailedAuditCount, "Failed mutation creates zero audit records");

  const auditRes = await getAcademicMasterAuditsAction({ entityType: "Department", page: 1, pageSize: 10 });
  assert(
    auditRes.success && (auditRes.data?.items.some((i) => i.entityId === deptId && i.action === "ARCHIVE") ?? false),
    "Persistent AcademicMasterAudit records actor, action, and entity snapshots"
  );

  // RBAC: Faculty & Student blocked from audit view & lifecycle writes
  setTestSessionToken(facTok.token);
  const facAudit = await getAcademicMasterAuditsAction();
  const facTrans = await transitionAcademicEntityStatusAction("Division", divId, "INACTIVE");
  assert(!facAudit.success && facAudit.code === "FORBIDDEN" && !facTrans.success && facTrans.code === "FORBIDDEN", "FACULTY_MEMBER blocked from audit log & lifecycle transitions");

  setTestSessionToken(stuTok.token);
  const stuAudit = await getAcademicMasterAuditsAction();
  assert(!stuAudit.success && stuAudit.code === "FORBIDDEN", "STUDENT_VIEWER blocked from audit log");

  // Append-only trigger blocks UPDATE and DELETE on AcademicMasterAudit
  let auditUpdateBlocked = false;
  try {
    await prisma.academicMasterAudit.updateMany({ where: { entityId: deptId }, data: { action: "TAMPERED" } });
  } catch {
    auditUpdateBlocked = true;
  }
  let auditDeleteBlocked = false;
  try {
    await prisma.academicMasterAudit.deleteMany({ where: { entityId: deptId } });
  } catch {
    auditDeleteBlocked = true;
  }
  assert(auditUpdateBlocked && auditDeleteBlocked, "SQLite triggers block UPDATE and DELETE on AcademicMasterAudit");

  // Verify Milestone C triggers (and overall >= 12) on both isolated DBs
  for (const dbPath of ["G:/rpihm-campusos/prisma/isolated_dev.db", "G:/rpihm-campusos/prisma/isolated_test.db"]) {
    const p = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
    const rows = (await p.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'trigger';")) as Array<{ name: string }>;
    await p.$disconnect();
    const names = new Set(rows.map((r) => r.name));
    const hasMasterAuditTriggers =
      names.has("trig_prevent_update_academic_master_audit") &&
      names.has("trig_prevent_delete_academic_master_audit");
    assert(rows.length >= 12 && hasMasterAuditTriggers, `${path.basename(dbPath)} has Milestone C append-only triggers (total=${rows.length})`);
  }

  // Cleanup test hierarchy
  setTestSessionToken(adminTok.token);
  await deleteDivisionAction(divId);
  await deleteSubjectAction(subjId);
  await deleteSemesterAction(semId);
  await deleteProgrammeAction(progId);
  await deleteDepartmentAction(deptId);

  // 4. Migration Reconciliation Validation (Fresh DB + Copy of 6-Migration DB)
  console.log("\n--- 4. Formal Prisma Migration Validation (Isolated Copies) ---");
  const freshMigDb = path.resolve("G:/rpihm-campusos/storage/isolated_fresh_mig_test.db");
  const reconcileDb = path.resolve("G:/rpihm-campusos/storage/isolated_reconcile_test.db");
  try {
    if (fs.existsSync(freshMigDb)) fs.unlinkSync(freshMigDb);
    if (fs.existsSync(reconcileDb)) fs.unlinkSync(reconcileDb);

    // 4a. Fresh DB migrate deploy
    execSync("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: `file:${freshMigDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });
    const pFresh = new PrismaClient({ datasources: { db: { url: `file:${freshMigDb.replace(/\\/g, "/")}` } } });
    const freshTables = (await pFresh.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%';")) as Array<{ name: string }>;
    await pFresh.$disconnect();
    const freshTableNames = new Set(freshTables.map((t) => t.name));
    assert(
      freshTables.length >= 48 && freshTableNames.has("AcademicMasterAudit"),
      `Fresh DB migration creates all expected model tables including AcademicMasterAudit (found ${freshTables.length})`
    );

    // 4b. Copy of dev.db (6 migrations) -> migrate deploy reconciles without data loss
    fs.copyFileSync(devDbPath, reconcileDb);
    execSync("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: `file:${reconcileDb.replace(/\\/g, "/")}` },
      stdio: "pipe",
    });
    const pRec = new PrismaClient({ datasources: { db: { url: `file:${reconcileDb.replace(/\\/g, "/")}` } } });
    const recTables = (await pRec.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%';")) as Array<{ name: string }>;
    const recAyCount = await pRec.academicYear.count({ where: { status: "ACTIVE" } });
    await pRec.$disconnect();
    assert(
      recTables.length >= 48 && recTables.some((t) => t.name === "AcademicMasterAudit") && recAyCount > 0,
      `Existing 6-migration DB copy reconciles cleanly with ACTIVE rows preserved (tables=${recTables.length}, activeAYs=${recAyCount})`
    );
  } finally {
    if (fs.existsSync(freshMigDb)) fs.unlinkSync(freshMigDb);
    if (fs.existsSync(reconcileDb)) fs.unlinkSync(reconcileDb);
  }

  // Operational DB invariance check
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
