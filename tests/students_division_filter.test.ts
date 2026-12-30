import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("div-filter");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const uid = (p: string) => `df_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "df.admin@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const sem1Id = uid("sem1");
  const sem2Id = uid("sem2");
  const divAId = uid("divA");
  const divBId = uid("divB");
  const divCId = uid("divC");
  const s1Id = uid("s1");
  const s2Id = uid("s2");
  const s3Id = uid("s3");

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
      { id: divAId, semesterId: sem1Id, name: "A", maxCapacity: 60 },
      { id: divBId, semesterId: sem1Id, name: "B", maxCapacity: 60 },
      { id: divCId, semesterId: sem2Id, name: "C", maxCapacity: 60 },
    ],
  });
  await prisma.student.createMany({
    data: [
      { id: s1Id, rollNumber: "DF-001", prn: "PRN-DF-001", fullName: "Student Alpha", email: "alpha@example.invalid", phone: "9800000061", dob: new Date("2006-01-01Z") },
      { id: s2Id, rollNumber: "DF-002", prn: "PRN-DF-002", fullName: "Student Beta", email: "beta@example.invalid", phone: "9800000062", dob: new Date("2006-01-01Z") },
      { id: s3Id, rollNumber: "DF-003", prn: "PRN-DF-003", fullName: "Student Gamma", email: "gamma@example.invalid", phone: "9800000063", dob: new Date("2005-01-01Z") },
    ],
  });
  await prisma.enrolment.createMany({
    data: [
      { id: uid("e1"), studentId: s1Id, academicYearId: ayId, programmeId: progId, semesterId: sem1Id, divisionId: divAId, status: "ENROLLED" },
      { id: uid("e2"), studentId: s2Id, academicYearId: ayId, programmeId: progId, semesterId: sem1Id, divisionId: divBId, status: "ENROLLED" },
      { id: uid("e3"), studentId: s3Id, academicYearId: ayId, programmeId: progId, semesterId: sem2Id, divisionId: divCId, status: "ENROLLED" },
    ],
  });
  await prisma.userAccount.create({
    data: { id: uid("adm"), email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "DF Admin", role: "SYSTEM_ADMIN" },
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/students");
    await harness.waitFor(
      `document.body.innerText.includes("Student Alpha") && document.body.innerText.includes("Student Beta")`,
      "Students loaded"
    );

    // Select Programme BSCIT and Semester 1
    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const progSel = document.querySelector("#student-programme-filter");
      const optP = Array.from(progSel.options).find((o) => o.value === ${JSON.stringify(progId)});
      if (!optP) throw new Error("Programme option missing");
      setSel.call(progSel, optP.value);
      progSel.dispatchEvent(new Event("change", { bubbles: true }));

      const semSel = document.querySelector("#student-semester-filter");
      setSel.call(semSel, "1");
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await sleep(400);

    const divOptions = await harness.evaluate(`(() => {
      const divSel = document.querySelector("#student-division-filter");
      return Array.from(divSel.options).map((o) => ({ value: o.value, text: o.text }));
    })()`);

    assert.ok(divOptions.some((o: { value: string }) => o.value === divAId), `Division filter must use real division ID ${divAId}, got: ${JSON.stringify(divOptions)}`);
    assert.ok(divOptions.some((o: { value: string }) => o.value === divBId), `Division filter must include divBId ${divBId}`);
    assert.equal(divOptions.some((o: { value: string }) => o.value === "Div A"), false, "Must not have hardcoded Div A option");

    // Select Division A by ID -> only Student Alpha visible
    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const divSel = document.querySelector("#student-division-filter");
      setSel.call(divSel, ${JSON.stringify(divAId)});
      divSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await harness.waitFor(
      `document.body.innerText.includes("Student Alpha") && !document.body.innerText.includes("Student Beta")`,
      "Filtered to Student Alpha only"
    );

    // Switch Semester to 2 -> division filter must reset to "all" and show Student Gamma
    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const semSel = document.querySelector("#student-semester-filter");
      setSel.call(semSel, "2");
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await harness.waitFor(
      `document.querySelector("#student-division-filter").value === "all" && document.body.innerText.includes("Student Gamma")`,
      "Division filter reset on semester change and Student Gamma shown"
    );

    console.log("PASS: students_division_filter.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
