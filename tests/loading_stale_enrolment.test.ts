import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("enrol-stale");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");
  const { StudentRepository } = await import("../src/lib/dal/studentRepository");

  const uid = (p: string) => `enr_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "enr.admin@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const sem1Id = uid("sem1");
  const sem2Id = uid("sem2");
  const div1Id = uid("div1");
  const div2Id = uid("div2");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "IT", name: "IT Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.createMany({
    data: [
      { id: sem1Id, programmeId: progId, semesterNumber: 1, termType: "ODD" },
      { id: sem2Id, programmeId: progId, semesterNumber: 2, termType: "EVEN" },
    ],
  });
  await prisma.division.createMany({
    data: [
      { id: div1Id, semesterId: sem1Id, name: "Div Alpha", maxCapacity: 30 },
      { id: div2Id, semesterId: sem2Id, name: "Div Beta", maxCapacity: 40 },
    ],
  });
  await prisma.userAccount.create({
    data: { id: uid("adm"), email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "Enr Admin", role: "SYSTEM_ADMIN" },
  });

  // Server-side mismatch check: division from Sem 1 cannot be used with Sem 2
  const mismatchRes = await StudentRepository.createStudentWithEnrolment({
    rollNumber: "ENR-BAD-001",
    prn: "PRN-ENR-BAD-001",
    fullName: "Mismatch Student",
    email: "mismatch@example.invalid",
    phone: "9800000099",
    dob: new Date("2006-01-01Z"),
    programmeId: progId,
    semesterId: sem2Id,
    divisionId: div1Id, // belongs to sem1Id!
    academicYearId: ayId,
    status: "ACTIVE",
  });
  assert.equal(mismatchRes.success, false, "Server must reject enrolment with mismatched semester/division");

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/students");
    await harness.waitFor(`document.body.innerText.includes("Enroll New Student")`, "Enroll New Student button");
    await harness.clickButtonByText("Enroll New Student");
    await harness.waitFor(`document.body.innerText.includes("Div Alpha")`, "Initial Sem 1 division loaded");

    // Install fetch delay hook
    await harness.evaluate(`(() => {
      window.__postDelayMs = 0;
      const origFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const method = (init && init.method) || "GET";
        const delay = window.__postDelayMs || 0;
        const res = await origFetch(input, init);
        if (method.toUpperCase() === "POST" && delay > 0) {
          await new Promise((r) => setTimeout(r, delay));
        }
        return res;
      };
    })()`);

    // 1. Switch Semester to Semester 2 with 1500ms delay
    await harness.evaluate(`(() => {
      window.__postDelayMs = 1500;
      const modal = document.querySelector("#student-form");
      const sels = Array.from(modal.querySelectorAll("select"));
      const semSel = sels.find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 2")));
      if (!semSel) throw new Error("Semester select not found in modal");
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, "2");
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await sleep(150);

    const duringLoad = await harness.evaluate(`(() => {
      const modal = document.querySelector("#student-form");
      const submitBtn = Array.from(document.querySelectorAll("button")).find((b) => b.getAttribute("form") === "student-form" || b.innerText === "Enroll Student");
      const divSel = Array.from(modal.querySelectorAll("select")).find((s) => Array.from(s.options).some((o) => o.text.includes("Cap:") || o.text.includes("Loading") || o.text.includes("No divisions")));
      return {
        hasOldDivision: modal.innerText.includes("Div Alpha"),
        divDisabled: divSel ? divSel.disabled : null,
        submitDisabled: submitBtn ? submitBtn.disabled : null,
      };
    })()`);

    assert.equal(duringLoad.hasOldDivision, false, "Stale Semester 1 division must be cleared while Semester 2 divisions load");
    assert.equal(duringLoad.submitDisabled, true, "Enroll Student submit button must be disabled while divisions are loading");

    await harness.waitFor(`document.querySelector("#student-form")?.innerText.includes("Div Beta")`, "Semester 2 Div Beta loaded");

    // 2. Late response test: switch to Sem 1 with 1200ms delay, then immediately switch back to Sem 2 with 0ms delay
    await harness.evaluate(`(() => {
      window.__postDelayMs = 1200;
      const modal = document.querySelector("#student-form");
      const semSel = Array.from(modal.querySelectorAll("select")).find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 1")));
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, "1");
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await sleep(100);
    await harness.evaluate(`(() => {
      window.__postDelayMs = 0;
      const modal = document.querySelector("#student-form");
      const semSel = Array.from(modal.querySelectorAll("select")).find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 2")));
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, "2");
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await harness.waitFor(`document.querySelector("#student-form")?.innerText.includes("Div Beta")`, "Div Beta reloaded");
    await sleep(1500);
    const afterLate = await harness.evaluate(`(() => {
      const txt = document.querySelector("#student-form")?.innerText || "";
      return txt.includes("Div Beta") && !txt.includes("Div Alpha");
    })()`);
    assert.equal(afterLate, true, "Late division response from Semester 1 must be ignored");

    console.log("PASS: loading_stale_enrolment.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
