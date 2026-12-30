import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

const PROVISIONAL_GRADE_SCALE = [
  { minPercentage: 0, maxPercentage: 40, letterGrade: "F", gradePoint: 0 },
  { minPercentage: 40, maxPercentage: 45, letterGrade: "P", gradePoint: 4 },
  { minPercentage: 45, maxPercentage: 50, letterGrade: "C", gradePoint: 5 },
  { minPercentage: 50, maxPercentage: 55, letterGrade: "B", gradePoint: 6 },
  { minPercentage: 55, maxPercentage: 60, letterGrade: "B+", gradePoint: 7 },
  { minPercentage: 60, maxPercentage: 70, letterGrade: "A", gradePoint: 8 },
  { minPercentage: 70, maxPercentage: 80, letterGrade: "A+", gradePoint: 9 },
  { minPercentage: 80, maxPercentage: 100, letterGrade: "O", gradePoint: 10 },
];

async function main() {
  const dbInfo = await createTempMigratedDb("j3");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbInfo.dbPath));

  const uid = (p: string) => `wf3_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "wf3.admin@example.invalid";
  const hodEmail = "wf3.hod@example.invalid";
  const facEmail = "wf3.fac@example.invalid";
  const stu1Email = "wf3.stu1@example.invalid";
  const stu2Email = "wf3.stu2@example.invalid";
  const pass = "WorkflowTest!123";

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divId = uid("div");
  const subId = uid("sub");
  const staffId = uid("staff");
  const stu1Id = uid("stu1");
  const stu2Id = uid("stu2");
  const adminId = uid("adm");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "WF3-IT", name: "WF3 Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divId, semesterId: semId, name: "A", maxCapacity: 30 } });
  await prisma.subject.create({ data: { id: subId, semesterId: semId, code: "WF3-101", title: "Culinary Science" } });
  await prisma.staff.create({
    data: { id: staffId, employeeId: "WF3-F1", fullName: "Prof. Journey Three", email: facEmail, phone: "9800000031", designation: "Lecturer", category: "TEACHING", departmentId: deptId, dateOfJoining: new Date("2025-01-01Z") },
  });
  await prisma.teachingAssignment.create({
    data: { id: uid("ta"), academicYearId: ayId, staffId, subjectId: subId, divisionId: divId, weeklyHours: 4 },
  });
  await prisma.student.createMany({
    data: [
      { id: stu1Id, rollNumber: "WF3-R1", prn: "PRN-WF3-01", fullName: "Journey Three Student 1", email: stu1Email, phone: "9800000032", dob: new Date("2005-04-01Z") },
      { id: stu2Id, rollNumber: "WF3-R2", prn: "PRN-WF3-02", fullName: "Journey Three Student 2", email: stu2Email, phone: "9800000033", dob: new Date("2005-04-02Z") },
    ],
  });
  await prisma.enrolment.createMany({
    data: [
      { id: uid("enr1"), studentId: stu1Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
      { id: uid("enr2"), studentId: stu2Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
    ],
  });

  const h = hashPassword(pass);
  await prisma.userAccount.createMany({
    data: [
      { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "WF3 Principal", role: "SYSTEM_ADMIN" },
      { id: uid("hod"), email: hodEmail, passwordHash: h.hash, salt: h.salt, fullName: "WF3 HOD", role: "ACADEMIC_ADMIN" },
      { id: uid("fac"), email: facEmail, passwordHash: h.hash, salt: h.salt, fullName: "Prof. Journey Three", role: "FACULTY_MEMBER", staffId },
      { id: uid("stu1"), email: stu1Email, passwordHash: h.hash, salt: h.salt, fullName: "Journey Three Student 1", role: "STUDENT_VIEWER", studentId: stu1Id },
    ],
  });

  const sessionId = uid("exsess");
  await prisma.examSession.create({
    data: {
      id: sessionId,
      academicYearId: ayId,
      name: "WF3 Mid-Term 2026",
      sessionCode: "WF3-MT-2026",
      sessionType: "REGULAR",
      startDate: new Date("2026-10-01Z"),
      endDate: new Date("2026-10-15Z"),
      status: "ACTIVE",
    },
  });
  await prisma.assessmentComponent.createMany({
    data: [
      { id: uid("cmp_ia"), examSessionId: sessionId, subjectId: subId, name: "WF3-101 Internal", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16 },
      { id: uid("cmp_ee"), examSessionId: sessionId, subjectId: subId, name: "WF3-101 External", componentType: "THEORY_SEE", maxMarks: 60, minPassingMarks: 24 },
    ],
  });

  // PROVISIONAL grading policy seeded only for this temporary test DB
  await prisma.academicPolicy.create({
    data: {
      id: uid("pol"),
      code: "EXAM-COMP-PROVISIONAL-TEST",
      category: "EXAMINATION_COMPILATION",
      academicYearId: ayId,
      title: "Provisional Grading Rules (Test Only)",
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
        policyVersion: "PROVISIONAL-TEST-V1",
        gradeScale: PROVISIONAL_GRADE_SCALE,
      }),
      proposedById: adminId,
      ratifiedById: adminId,
      ratifiedAt: new Date(),
    },
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // 1. Faculty enters Internal (40) + External (60) marks in /portal/faculty?tab=grading and submits both
    await harness.login(facEmail, pass);
    for (const [compName, s1Score, s2Score] of [
      ["WF3-101 Internal", "34", "18"],
      ["WF3-101 External", "48", "24"],
    ] as const) {
      await harness.navigate("/portal/faculty?tab=grading");
      await harness.waitFor(`document.body.innerText.includes(${JSON.stringify(compName)})`, `Grading card ${compName}`);
      await harness.evaluate(`(() => {
        const card = Array.from(document.querySelectorAll("div.cursor-pointer")).find((el) => el.innerText.includes(${JSON.stringify(compName)}));
        if (!card) throw new Error("Grading card not found: " + ${JSON.stringify(compName)});
        card.click();
      })()`);
      await harness.waitFor(`document.body.innerText.includes("Journey Three Student 1") && document.body.innerText.includes("Journey Three Student 2")`, "Grading roster");
      await harness.evaluate(`(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const rows = Array.from(document.querySelectorAll("tr"));
        for (const [name, score] of [["Journey Three Student 1", ${JSON.stringify(s1Score)}], ["Journey Three Student 2", ${JSON.stringify(s2Score)}]]) {
          const row = rows.find((r) => r.innerText.includes(name));
          const input = row?.querySelector('input[type="number"]');
          if (!input) throw new Error("Marks input missing for " + name);
          set.call(input, score);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      })()`);
      await harness.clickButtonByText("Save Draft");
      await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Submit")); return !!b && !b.disabled; })()`, "Submit enabled");
      await harness.clickButtonByText("Submit");
      await harness.waitFor(`document.body.innerText.includes("Confirm") || document.body.innerText.includes("SUBMITTED")`, "Submit confirmation");
      const hasModal = await harness.evaluate(`!!Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Yes, Submit|Confirm/i.test(b.innerText))`);
      if (hasModal) {
        await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Yes, Submit|Confirm/i.test(b.innerText))?.click()`);
      }
      await harness.waitFor(`document.body.innerText.includes("SUBMITTED")`, `Submitted ${compName}`);
    }

    // 2. HOD moderates & approves both division batches, compiles officially, and approves semester results (cannot publish)
    await harness.login(hodEmail, pass);
    for (const compName of ["WF3-101 Internal", "WF3-101 External"]) {
      await harness.navigate("/modules/examinations");
      await harness.waitFor(`document.body.innerText.includes("WF3 Mid-Term 2026")`, "Exam session loaded");
      await harness.clickButtonByText("Division Submissions");
      await harness.waitFor(`document.body.innerText.includes(${JSON.stringify(compName)})`, `Submission row ${compName}`);
      await harness.evaluate(`(() => {
        const rows = Array.from(document.querySelectorAll("tr"));
        const row = rows.find((r) => r.innerText.includes(${JSON.stringify(compName)}));
        const btn = row && Array.from(row.querySelectorAll("button")).find((b) => b.innerText.includes("Moderate"));
        if (!btn) throw new Error("Moderate button not found for " + ${JSON.stringify(compName)});
        btn.click();
      })()`);
      await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Save Moderation")); return !!b && !b.disabled; })()`, "Save Moderation enabled");
      await harness.clickButtonByText("Save Moderation");
      await harness.waitFor(`!!document.querySelector("div.fixed textarea")`, "Moderation modal");
      await harness.evaluate(`(() => {
        const ta = document.querySelector("div.fixed textarea");
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
        set.call(ta, "Verified rubric alignment.");
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        ta.dispatchEvent(new Event("change", { bubbles: true }));
      })()`);
      await harness.clickButtonByText("Save & Set MODERATED");
      await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Approve Division Batch")); return !!b && !b.disabled; })()`, "Approve Division Batch enabled");
      await harness.clickButtonByText("Approve Division Batch");
      await harness.waitFor(`document.body.innerText.includes("Approve Division Assessment Batch")`, "Approve confirm modal");
      await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Approve|Confirm/i.test(b.innerText) && !b.innerText.includes("Cancel")).click()`);
      await harness.waitFor(`document.body.innerText.includes("APPROVED")`, `Approved ${compName}`);
    }

    await harness.clickButtonByText("Grade Cards & Publication");
    await harness.waitFor(`document.body.innerText.includes("Run Official Compilation")`, "Official compilation button enabled");
    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      for (const sel of document.querySelectorAll("select")) {
        const semOpt = Array.from(sel.options).find((o) => o.text.includes("Semester 1"));
        if (semOpt) {
          setSel.call(sel, semOpt.value);
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    })()`);
    await sleep(400);
    await harness.clickButtonByText("Run Official Compilation");
    await harness.waitFor(`/TOTAL EVALUATED/i.test(document.body.innerText) && document.body.innerText.includes("Journey Three Student 1")`, "Compiled official dossiers");

    // Verify HOD can approve results, and Publish is disabled for HOD
    await harness.waitFor(`(() => { const b = document.querySelector("#exam-approve-results-btn"); return !!b && !b.disabled; })()`, "Approve Semester Results enabled");
    const hodPublishDisabled = await harness.evaluate(`!!document.querySelector("#exam-publish-results-btn")?.disabled`);
    assert.equal(hodPublishDisabled, true, "Publish must be disabled for HOD when policy restricts publication to SYSTEM_ADMIN");

    await harness.evaluate(`document.querySelector("#exam-approve-results-btn").click()`);
    await harness.waitFor(`document.body.innerText.includes("Approve Compiled Semester Results")`, "Approve results modal");
    await harness.clickButtonByText("Confirm & Approve Results");
    await harness.waitFor(`!document.body.innerText.includes("Approve Compiled Semester Results")`, "Approve results modal closed");
    await sleep(400);

    // 3. Principal logs in and publishes approved results
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/examinations");
    await harness.waitFor(`document.body.innerText.includes("WF3 Mid-Term 2026")`, "Exam session loaded for Principal");
    await harness.clickButtonByText("Grade Cards & Publication");
    await harness.waitFor(`(() => { const b = document.querySelector("#exam-publish-results-btn"); return !!b && !b.disabled; })()`, "Publish button enabled for Principal");
    await harness.evaluate(`document.querySelector("#exam-publish-results-btn").click()`);
    await harness.waitFor(`document.body.innerText.includes("Confirm & Publish Results")`, "Publish confirm modal");
    await harness.clickButtonByText("Confirm & Publish Results");
    await harness.waitFor(`!document.body.innerText.includes("Confirm & Publish Results")`, "Publish modal closed");
    await sleep(500);

    // DB checks for published results & grades
    const [dbRes1, dbRes2] = await Promise.all([
      prisma.examResultSummary.findFirst({ where: { studentId: stu1Id, examSessionId: sessionId } }),
      prisma.examResultSummary.findFirst({ where: { studentId: stu2Id, examSessionId: sessionId } }),
    ]);
    assert.ok(dbRes1?.publishedAt, "Student 1 result must have publishedAt in DB");
    assert.equal(dbRes1?.approvalStatus, "PUBLISHED", "Student 1 result must be PUBLISHED in DB");
    assert.equal(dbRes1?.letterGrade, "O", "Student 1 (82%) must have grade O in DB");
    assert.ok(dbRes2?.publishedAt, "Student 2 result must have publishedAt in DB");
    assert.equal(dbRes2?.letterGrade, "P", "Student 2 (42%) must have provisional grade P in DB");

    // 4. Student 1 logs in and sees their OWN published result (82 / O), not Student 2 (42 / P)
    await harness.login(stu1Email, pass);
    await harness.navigate("/portal/student?tab=examinations");
    await harness.waitFor(`document.body.innerText.includes("WF3-101") && document.body.innerText.includes("82")`, "Student 1 sees own published result");
    const stu1Text = String(await harness.evaluate(`document.body.innerText`));
    assert.ok(!stu1Text.includes("Journey Three Student 2"), "Student 1 must not see Student 2");
    assert.ok(!stu1Text.includes("42"), "Student 1 must not see Student 2's score");

    // Negative check: Student 1 cannot access /modules/examinations directly
    await harness.navigate("/modules/examinations");
    await harness.waitFor(`location.pathname === "/forbidden" || location.pathname.startsWith("/portal/student") || document.body.innerText.includes("ROUTE UNRESOLVED")`, "Student blocked from /modules/examinations");
    assert.equal(await harness.evaluate(`document.body.innerText.includes("Examination Administration")`), false, "Student must not see Examinations admin module");

    await sleep(300);
    console.log("JOURNEY_3_BROWSER=PASS (grading-rules=PROVISIONAL)");
  } finally {
    await prisma.$disconnect();
    await harness.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
