import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("j1");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbInfo.dbPath));

  const uid = (p: string) => `wf1_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "wf1.admin@example.invalid";
  const adminPass = "WorkflowTest!123";
  const stuPortalEmail = "wf1.portal.stu@example.invalid";
  const stuPortalPass = "WorkflowStu!123";

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divId = uid("div");

  await prisma.academicYear.create({
    data: {
      id: ayId,
      code: "2026-27",
      name: "Academic Year 2026-27",
      startDate: new Date("2026-06-01Z"),
      endDate: new Date("2027-05-31Z"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });
  await prisma.department.create({ data: { id: deptId, code: "WF1-IT", name: "WF1 IT Dept" } });
  await prisma.programme.create({
    data: { id: progId, code: "BSCIT", name: "BSc Information Technology", degreeLevel: "UNDERGRADUATE", departmentId: deptId },
  });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divId, semesterId: semId, name: "A", maxCapacity: 30 } });

  const adminHash = hashPassword(adminPass);
  await prisma.userAccount.create({
    data: {
      id: uid("adm"),
      email: adminEmail,
      passwordHash: adminHash.hash,
      salt: adminHash.salt,
      fullName: "WF1 System Admin",
      role: "SYSTEM_ADMIN",
    },
  });

  // Seed a separate student with login to verify portal identity display (since no UI exists to provision a student login)
  const portalStu = await prisma.student.create({
    data: {
      id: uid("pstu"),
      rollNumber: "WF1-PORTAL-01",
      prn: "PRN-WF1-PORTAL-01",
      fullName: "Portal Identity Student",
      email: stuPortalEmail,
      phone: "9800000099",
      dob: new Date("2005-03-10Z"),
    },
  });
  await prisma.enrolment.create({
    data: {
      id: uid("penr"),
      studentId: portalStu.id,
      academicYearId: ayId,
      programmeId: progId,
      semesterId: semId,
      divisionId: divId,
      status: "ENROLLED",
    },
  });
  const stuHash = hashPassword(stuPortalPass);
  await prisma.userAccount.create({
    data: {
      id: uid("ustu"),
      email: stuPortalEmail,
      passwordHash: stuHash.hash,
      salt: stuHash.salt,
      fullName: "Portal Identity Student",
      role: "STUDENT_VIEWER",
      studentId: portalStu.id,
    },
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // Step 1: Admin logs in and creates + enrolls a student via /modules/students UI
    await harness.login(adminEmail, adminPass);
    await harness.navigate("/modules/students");
    await harness.waitFor(`document.body.innerText.includes("Enroll New Student")`, "Enroll New Student button");
    await harness.clickButtonByText("Enroll New Student");
    await harness.waitFor(`!!document.querySelector('input[placeholder*="2026DS045"]')`, "StudentFormModal");

    await harness.fillBySelector('input[placeholder*="2026DS045"]', "WF1-CREATED-01");
    await harness.fillBySelector('input[placeholder*="Aarav Sharma"]', "Journey Created Student");
    await harness.fillBySelector('input[placeholder*="student.name.26"]', "journey.created@example.invalid");
    await harness.fillBySelector('input[placeholder*="+91 98000"]', "9812345678");
    await harness.waitFor(`document.querySelector("#student-form")?.innerText.includes("Cap:")`, "Divisions loaded in StudentFormModal");
    await harness.clickButtonByText("Enroll Student");

    await harness.waitFor(`document.body.innerText.includes("Journey Created Student")`, "Created student in directory");
    const dbCreated = await prisma.student.findUnique({
      where: { prn: "WF1-CREATED-01" },
      include: { enrolments: true },
    });
    assert.ok(dbCreated, "Student must be persisted via UI");
    assert.equal(dbCreated.enrolments.length, 1, "Enrolment must be persisted via UI");
    assert.equal(dbCreated.enrolments[0].status, "ENROLLED");

    // Step 2: Open created student's profile (/modules/students/[id]) and create student login
    await harness.navigate(`/modules/students/${dbCreated.id}`);
    await harness.waitFor(`!!document.querySelector("#student-login-create-btn")`, "Create Student Login button");
    await harness.evaluate(`document.querySelector("#student-login-create-btn").click()`);
    await harness.waitFor(`!!document.querySelector("#student-temp-password-value")`, "Temporary password displayed once");
    const tempPass1 = String(await harness.evaluate(`document.querySelector("#student-temp-password-value").innerText.trim()`));
    assert.ok(tempPass1.length >= 12, "Temporary password generated");

    const acct = await prisma.userAccount.findUnique({ where: { studentId: dbCreated.id } });
    assert.ok(acct, "UserAccount created for student");
    assert.equal(acct.role, "STUDENT_VIEWER");
    assert.notEqual(acct.passwordHash, tempPass1, "Password must be stored only as a hash");
    assert.ok(acct.salt && acct.salt.length >= 16, "Salt must be stored");

    // Step 3: Created student logs in with temporary password and sees their own portal
    await harness.login("journey.created@example.invalid", tempPass1);
    await harness.waitFor(`document.body.innerText.includes("Journey Created Student")`, "Student Portal name");
    const portalText = String(await harness.evaluate(`document.body.innerText`));
    assert.ok(portalText.includes("WF1-CREATED-01"), "Portal must show newly created student PRN");
    assert.ok(!portalText.includes("Portal Identity Student"), "Portal must not show another student");

    // Negative check: Student cannot access /modules/students directly
    await harness.navigate("/modules/students");
    await harness.waitFor(`location.pathname === "/forbidden" || location.pathname.startsWith("/portal/student") || document.body.innerText.includes("ROUTE UNRESOLVED")`, "Student blocked from /modules/students");
    assert.equal(await harness.evaluate(`document.body.innerText.includes("Enroll New Student")`), false, "Student must not see admin directory");

    // Step 4: Admin resets password and deactivates login, verifying old password & deactivated account fail
    await harness.login(adminEmail, adminPass);
    await harness.navigate(`/modules/students/${dbCreated.id}`);
    await harness.waitFor(`!!document.querySelector("#student-login-reset-btn")`, "Reset Password button");
    await harness.evaluate(`document.querySelector("#student-login-reset-btn").click()`);
    await harness.waitFor(`!!document.querySelector("#student-temp-password-value")`, "Reset temporary password displayed");
    const tempPass2 = String(await harness.evaluate(`document.querySelector("#student-temp-password-value").innerText.trim()`));
    assert.notEqual(tempPass2, tempPass1, "Reset must issue a new temporary password");

    await harness.evaluate(`document.querySelector("#student-login-toggle-btn").click()`);
    await harness.waitFor(`/DEACTIVATED/i.test(document.body.innerText)`, "Deactivated status badge");

    const deactivatedAcct = await prisma.userAccount.findUnique({ where: { studentId: dbCreated.id } });
    assert.equal(deactivatedAcct?.isActive, false, "Deactivated UserAccount must have isActive=false in DB");
    const activeSessions = await prisma.session.count({ where: { userId: deactivatedAcct!.id, revokedAt: null } });
    assert.equal(activeSessions, 0, "Deactivation must revoke active sessions in DB");

    // Verify deactivated login cannot sign in
    await harness.navigate("/login");
    await harness.waitFor(`!!document.querySelector('input[type="email"]')`, "Login page");
    await harness.fillBySelector('input[type="email"]', "journey.created@example.invalid");
    await harness.fillBySelector('input[type="password"]', tempPass2);
    await harness.evaluate(`document.querySelector('button[type="submit"]').click()`);
    await harness.waitFor(`document.body.innerText.includes("Invalid email address or password")`, "Deactivated login rejected");

    await sleep(300);
    console.log("JOURNEY_1_BROWSER=PASS");
  } finally {
    await prisma.$disconnect();
    await harness.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
