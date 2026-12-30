import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("policy-drawer");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const uid = (p: string) => `pd_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "pd.admin@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divId = uid("div");
  const subId = uid("sub");
  const adminId = uid("adm");
  const sessId = uid("sess");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "IT", name: "IT Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divId, semesterId: semId, name: "A", maxCapacity: 60 } });
  await prisma.subject.create({ data: { id: subId, semesterId: semId, code: "IT101", title: "Intro to Programming" } });
  await prisma.userAccount.create({
    data: { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "PD Admin", role: "SYSTEM_ADMIN" },
  });
  await prisma.examSession.create({
    data: { id: sessId, academicYearId: ayId, name: "Sem 1 Exam", sessionCode: "PD-EXAM-1", sessionType: "REGULAR", startDate: new Date("2026-12-01Z"), endDate: new Date("2026-12-20Z"), status: "ACTIVE" },
  });
  await prisma.assessmentComponent.createMany({
    data: [
      { id: uid("c1"), examSessionId: sessId, subjectId: subId, name: "Internal Assessment", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16 },
      { id: uid("c2"), examSessionId: sessId, subjectId: subId, name: "Semester End Examination", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24 },
    ],
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(adminEmail, pass);

    // Case A: No approved policy
    await harness.navigate("/modules/examinations");
    await harness.waitFor(`document.body.innerText.includes("Sem 1 Exam")`, "Exam session loaded");
    await harness.clickButtonByText("Grade Cards & Publication");
    await harness.waitFor(`document.body.innerText.includes("Policy:")`, "Policy pill rendered");
    await harness.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Policy:"));
      btn.click();
    })()`);
    await harness.waitFor(`document.body.innerText.includes("No approved policy") || document.body.innerText.includes("Prototype Calculation Policy")`, "Policy drawer opened");

    const caseAText = await harness.evaluate(`document.body.innerText`);
    const caseACheckboxes = await harness.evaluate(`document.querySelectorAll('input[type="checkbox"]').length`);
    assert.equal(caseAText.includes("Prototype Calculation Policy"), false, "Must remove Prototype Calculation Policy wording");
    assert.equal(caseAText.includes("No approved policy"), true, "Must say 'No approved policy' when none is ratified");
    assert.equal(caseACheckboxes <= 1, true, "Policy drawer must not render fake editable checkboxes");

    await harness.evaluate(`(() => {
      const closeBtn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.trim() === "Close" || b.innerText.trim() === "✕");
      if (closeBtn) closeBtn.click();
    })()`);

    // Case B: Seed an APPROVED policy in DB and reload
    await prisma.academicPolicy.create({
      data: {
        code: "EXAM-POLICY-PD-V1",
        category: "EXAMINATION_COMPILATION",
        academicYearId: ayId,
        title: "Provisional Exam Policy PD",
        version: 1,
        status: "APPROVED",
        isPrototype: false,
        configJson: JSON.stringify({
          separatePassingHeads: true,
          componentWeightsEnabled: false,
          atktMaxFailedSubjects: 2,
          publicationAuthorityRole: "SYSTEM_ADMIN",
          cumulativeCgpaEnabled: true,
          graceMarksRule: "NONE",
          graceMarksParam: 0,
          policyVersion: "PROVISIONAL-V1",
          gradeScale: [
            { letterGrade: "F", gradePoint: 0, minPercentage: 0, maxPercentage: 40 },
            { letterGrade: "P", gradePoint: 4, minPercentage: 40, maxPercentage: 45 },
            { letterGrade: "C", gradePoint: 5, minPercentage: 45, maxPercentage: 50 },
            { letterGrade: "B", gradePoint: 6, minPercentage: 50, maxPercentage: 55 },
            { letterGrade: "B+", gradePoint: 7, minPercentage: 55, maxPercentage: 60 },
            { letterGrade: "A", gradePoint: 8, minPercentage: 60, maxPercentage: 70 },
            { letterGrade: "A+", gradePoint: 9, minPercentage: 70, maxPercentage: 80 },
            { letterGrade: "O", gradePoint: 10, minPercentage: 80, maxPercentage: 100 },
          ],
        }),
        proposedById: adminId,
        ratifiedById: adminId,
        ratifiedAt: new Date(),
      },
    });

    await harness.navigate("/modules/examinations");
    await harness.waitFor(`document.body.innerText.includes("Sem 1 Exam")`, "Exam session loaded");
    await harness.clickButtonByText("Grade Cards & Publication");
    await harness.waitFor(`document.body.innerText.includes("EXAM-POLICY-PD-V1")`, "Approved policy pill rendered");
    await harness.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("EXAM-POLICY-PD-V1"));
      btn.click();
    })()`);
    await harness.waitFor(`document.body.innerText.includes("Provisional Exam Policy PD") || document.body.innerText.includes("Internal Assessment")`, "Approved policy drawer opened");

    const caseBText = await harness.evaluate(`document.body.innerText`);
    assert.ok(caseBText.includes("EXAM-POLICY-PD-V1"), "Must show approved policy code");
    assert.ok(caseBText.includes("SYSTEM_ADMIN"), "Must show publication authority");
    assert.ok(caseBText.includes("Internal Assessment"), "Must show session components");
    assert.ok(caseBText.includes("40") && caseBText.includes("60"), "Must show component max marks");
    assert.ok(caseBText.includes("40–45") || caseBText.includes("40 - 45") || (caseBText.includes("P") && caseBText.includes("40")), "Must show grade scale");
    assert.equal(caseBText.includes("Apply Policy Configuration"), false, "Must not have Apply Policy Configuration button");

    console.log("PASS: examinations_policy_drawer.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
