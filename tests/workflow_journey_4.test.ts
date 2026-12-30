import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTempMigratedDb, startProductionBrowserHarness, sleep } from "./helpers/browserHarness.mjs";
import { hashPassword } from "../src/lib/auth/password";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString("hex")}`;
}

async function main() {
  const dbInfo = await createTempMigratedDb("j4");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const pass = "WorkflowPass#2026";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptItId = uid("dept_it");
  const deptHsId = uid("dept_hs");
  const progItId = uid("prog_it");
  const progHsId = uid("prog_hs");
  const semItId = uid("sem_it");
  const semHsId = uid("sem_hs");
  const divItId = uid("div_it");
  const divHsId = uid("div_hs");

  const adminEmail = "wf4.admin@example.invalid";
  const stu1Email = "wf4.stu1@example.invalid";
  const stu2Email = "wf4.stu2@example.invalid";
  const noticeTitle = "WF4 BSCIT Exclusive Circular";

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.createMany({
    data: [
      { id: deptItId, code: "WF4-IT", name: "WF4 IT Dept" },
      { id: deptHsId, code: "WF4-HS", name: "WF4 Hospitality Dept" },
    ],
  });
  await prisma.programme.createMany({
    data: [
      { id: progItId, code: "WF4IT", name: "WF4 B.Sc. IT", degreeLevel: "UNDERGRADUATE", departmentId: deptItId },
      { id: progHsId, code: "WF4HS", name: "WF4 B.Sc. Hospitality", degreeLevel: "UNDERGRADUATE", departmentId: deptHsId },
    ],
  });
  await prisma.semester.createMany({
    data: [
      { id: semItId, programmeId: progItId, semesterNumber: 1, termType: "ODD" },
      { id: semHsId, programmeId: progHsId, semesterNumber: 1, termType: "ODD" },
    ],
  });
  await prisma.division.createMany({
    data: [
      { id: divItId, semesterId: semItId, name: "A", maxCapacity: 60 },
      { id: divHsId, semesterId: semHsId, name: "A", maxCapacity: 60 },
    ],
  });

  await prisma.userAccount.create({
    data: { id: uid("adm"), email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "Journey Four Admin", role: "SYSTEM_ADMIN", isActive: true },
  });

  const stu1Id = uid("stu1");
  const stu2Id = uid("stu2");
  await prisma.student.createMany({
    data: [
      {
        id: stu1Id,
        prn: "PRN-WF4-IT",
        rollNumber: "WF4-R1",
        fullName: "Journey Four IT Student",
        email: stu1Email,
        phone: "9800000041",
        dob: new Date("2005-04-01Z"),
      },
      {
        id: stu2Id,
        prn: "PRN-WF4-HS",
        rollNumber: "WF4-R2",
        fullName: "Journey Four HS Student",
        email: stu2Email,
        phone: "9800000042",
        dob: new Date("2005-04-02Z"),
      },
    ],
  });
  await prisma.enrolment.createMany({
    data: [
      { id: uid("enr1"), studentId: stu1Id, programmeId: progItId, semesterId: semItId, divisionId: divItId, academicYearId: ayId, status: "ENROLLED" },
      { id: uid("enr2"), studentId: stu2Id, programmeId: progHsId, semesterId: semHsId, divisionId: divHsId, academicYearId: ayId, status: "ENROLLED" },
    ],
  });
  await prisma.userAccount.createMany({
    data: [
      { id: uid("u_s1"), email: stu1Email, passwordHash: h.hash, salt: h.salt, fullName: "Journey Four IT Student", role: "STUDENT_VIEWER", studentId: stu1Id, isActive: true },
      { id: uid("u_s2"), email: stu2Email, passwordHash: h.hash, salt: h.salt, fullName: "Journey Four HS Student", role: "STUDENT_VIEWER", studentId: stu2Id, isActive: true },
    ],
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // 1. Admin creates and publishes a programme-scoped notice for WF4IT only
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/notices");
    await harness.waitFor(`document.body.innerText.includes("New Notice Draft")`, "Notices module loaded");
    await harness.clickButtonByText("New Notice Draft");
    await harness.waitFor(`!!document.querySelector("#notice-title")`, "Notice draft modal");

    await harness.fillBySelector("#notice-title", noticeTitle);
    await harness.evaluate(`(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const aud = document.querySelector("#notice-audience");
      set.call(aud, "PROGRAMME_SCOPED");
      aud.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await harness.waitFor(`!!document.querySelector("#notice-programme")`, "Programme selector");
    await harness.evaluate(`(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const prog = document.querySelector("#notice-programme");
      const opt = Array.from(prog.options).find((o) => o.text.includes("WF4IT"));
      if (!opt) throw new Error("WF4IT programme option not found");
      set.call(prog, opt.value);
      prog.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await harness.fillBySelector("#notice-content", "Exclusive notice for WF4-IT programme students only.");
    await harness.clickButtonByText("Save Notice Draft");
    await harness.waitFor(`document.body.innerText.includes(${JSON.stringify(noticeTitle)})`, "Saved notice draft in list");

    // Publish the draft from the Drafts tab
    await harness.clickButtonByText("Drafts (");
    await harness.waitFor(`!!Array.from(document.querySelectorAll("button")).find((b) => b.innerText.trim() === "Publish")`, "Publish button on draft");
    await harness.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.trim() === "Publish");
      if (!btn) throw new Error("Exact Publish button not found");
      btn.click();
    })()`);
    await harness.waitFor(`document.body.innerText.includes("Authorize Publication")`, "Publish confirm modal");
    await harness.clickButtonByText("Authorize Publication");
    await harness.waitFor(`document.body.innerText.includes("Circular Published Successfully")`, "Published confirmation");
    await harness.clickButtonByText("Close & View in Register");
    await sleep(400);

    // DB check for published scoped notice
    const dbNotice = await prisma.institutionalNotice.findFirst({ where: { title: noticeTitle } });
    assert.equal(dbNotice?.status, "PUBLISHED", "Notice must be PUBLISHED in DB");
    assert.equal(dbNotice?.programmeId, progItId, "Notice must be scoped to WF4IT programme in DB");

    // 2. Intended recipient (WF4IT student) sees the notice in TopBar bell and notices tab
    await harness.login(stu1Email, pass);
    await harness.navigate("/portal/student");
    await harness.waitFor(`!!document.querySelector('button[aria-label^="Notifications"]')`, "Student 1 bell");
    await harness.evaluate(`document.querySelector('button[aria-label^="Notifications"]').click()`);
    await harness.waitFor(`document.body.innerText.includes(${JSON.stringify(noticeTitle)})`, "Intended student sees notice in bell");

    await harness.navigate("/portal/student?tab=notices");
    await harness.waitFor(`document.body.innerText.includes(${JSON.stringify(noticeTitle)})`, "Intended student sees notice in portal notices tab");

    // 3. Out-of-scope student (WF4HS student) does NOT see the notice
    await harness.login(stu2Email, pass);
    await harness.navigate("/portal/student?tab=notices");
    await harness.waitFor(`document.body.innerText.includes("Journey Four HS Student") || document.body.innerText.includes("Notices")`, "Student 2 portal loaded");
    await sleep(800);
    const stu2PortalText = await harness.evaluate(`document.body.innerText`);
    assert.ok(!stu2PortalText.includes(noticeTitle), "Out-of-scope student must NOT see WF4IT notice in portal");

    await harness.evaluate(`document.querySelector('button[aria-label^="Notifications"]').click()`);
    await sleep(500);
    const stu2BellText = await harness.evaluate(`document.body.innerText`);
    assert.ok(!stu2BellText.includes(noticeTitle), "Out-of-scope student must NOT see WF4IT notice in TopBar bell");

    // Negative check: Student 2 cannot access /modules/notices directly
    await harness.navigate("/modules/notices");
    await harness.waitFor(`location.pathname === "/forbidden" || location.pathname.startsWith("/portal/student") || document.body.innerText.includes("ROUTE UNRESOLVED")`, "Student blocked from /modules/notices");
    assert.equal(await harness.evaluate(`document.body.innerText.includes("New Notice Draft")`), false, "Student must not see Notices admin module");

    console.log("JOURNEY_4_BROWSER=PASS");
  } finally {
    await harness.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
