import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("fin-stale");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");
  const { FeeRepository } = await import("../src/lib/dal/feeRepository");

  const uid = (p: string) => `fin_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "fin.admin@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divId = uid("div");
  const stu1Id = uid("stu1");
  const stu2Id = uid("stu2");
  const enr1Id = uid("enr1");
  const enr2Id = uid("enr2");
  const adminId = uid("adm");
  const fsId = uid("fs");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "IT", name: "IT Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divId, semesterId: semId, name: "A", maxCapacity: 60 } });
  await prisma.student.createMany({
    data: [
      { id: stu1Id, rollNumber: "F-001", prn: "PRN-FIN-001", fullName: "Finance Student One", email: "f1@example.invalid", phone: "9800000051", dob: new Date("2006-01-01Z") },
      { id: stu2Id, rollNumber: "F-002", prn: "PRN-FIN-002", fullName: "Finance Student Two", email: "f2@example.invalid", phone: "9800000052", dob: new Date("2006-01-01Z") },
    ],
  });
  await prisma.enrolment.createMany({
    data: [
      { id: enr1Id, studentId: stu1Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
      { id: enr2Id, studentId: stu2Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
    ],
  });
  await prisma.userAccount.create({
    data: { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "Fin Admin", role: "SYSTEM_ADMIN" },
  });
  await prisma.feeStructure.create({
    data: {
      id: fsId,
      academicYearId: ayId,
      programmeId: progId,
      semesterNumber: 1,
      name: "Sem 1 Tuition",
      totalAmount: 10000,
      feeHeads: { create: [{ headName: "Tuition", amount: 10000 }] },
    },
  });

  // Server-side mismatch check: Student 1 cannot be invoiced against Student 2's enrolment
  const mismatchRes = await FeeRepository.generateStudentInvoice({
    studentId: stu1Id,
    enrolmentId: enr2Id,
    feeStructureId: fsId,
    dueDate: new Date("2026-12-31Z"),
    generatedById: adminId,
  });
  assert.equal(mismatchRes.success, false, "Server must reject invoice with mismatched student/enrolment");

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/finance?tab=ledgers");
    await harness.waitFor(`!!document.querySelector('input[aria-label="Find student account"]')`, "Finance search input loaded");

    await harness.waitFor(`!!Array.from(document.querySelectorAll("button")).find((b) => !b.disabled && b.innerText.includes("Retrieve Financial Ledger"))`, "Retrieve Financial Ledger button enabled");

    // Load Student One first
    await harness.fillBySelector('input[aria-label="Find student account"]', "PRN-FIN-001");
    await harness.clickButtonByText("Retrieve Financial Ledger");
    await harness.waitFor(`document.body.innerText.includes("Finance Student One") && document.body.innerText.includes("PRN-FIN-001")`, "Student One ledger loaded");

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

    // 1. Search Student Two with 1500ms delay
    await harness.fillBySelector('input[aria-label="Find student account"]', "PRN-FIN-002");
    await harness.evaluate(`window.__postDelayMs = 1500;`);
    await harness.clickButtonByText("Retrieve Financial Ledger");

    await sleep(150);
    const duringLoad = await harness.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Searching...") || b.innerText.includes("Retrieve Financial Ledger"));
      return {
        hasOldLedger: document.body.innerText.includes("Finance Student One"),
        searchDisabled: btn ? btn.disabled : null,
      };
    })()`);

    assert.equal(duringLoad.hasOldLedger, false, "Stale Student One ledger must be cleared while Student Two is loading");
    assert.equal(duringLoad.searchDisabled, true, "Search button must be disabled while ledger is loading");

    await harness.waitFor(`document.body.innerText.includes("Finance Student Two")`, "Student Two ledger loaded");

    // 2. Late response test: search Student One with 1200ms delay, then immediately search Student Two with 0ms delay
    await harness.fillBySelector('input[aria-label="Find student account"]', "PRN-FIN-001");
    await harness.evaluate(`window.__postDelayMs = 1200;`);
    await harness.clickButtonByText("Retrieve Financial Ledger");
    await sleep(100);

    await harness.fillBySelector('input[aria-label="Find student account"]', "PRN-FIN-002");
    await harness.evaluate(`window.__postDelayMs = 0;`);
    await harness.evaluate(`(() => {
      const form = document.querySelector('input[aria-label="Find student account"]').closest("form");
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    })()`);

    await harness.waitFor(`document.body.innerText.includes("Finance Student Two")`, "Student Two ledger reloaded");
    await sleep(1500);
    const afterLate = await harness.evaluate(`document.body.innerText.includes("Finance Student Two") && !document.body.innerText.includes("Finance Student One")`);
    assert.equal(afterLate, true, "Late ledger response for Student One must be ignored");

    console.log("PASS: loading_stale_finance.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
