import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("j3");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbInfo.dbPath));

  const uid = (p: string) => `wf3_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "wf3.admin@example.invalid";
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
      { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "WF3 Admin", role: "SYSTEM_ADMIN" },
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
  await prisma.assessmentComponent.create({
    data: {
      id: uid("comp"),
      examSessionId: sessionId,
      subjectId: subId,
      name: "WF3-101 Theory",
      componentType: "THEORY_SEE",
      maxMarks: 100,
      minPassingMarks: 40,
    },
  });

  // Provisional grading policy seeded only for this temporary test DB (institutional grading rules remain provisional)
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
      configJson: JSON.stringify({ passPercentage: 40, allowGraceMarks: false, maxGraceMarks: 0, maxBacklogsForAtkt: 2 }),
      proposedById: adminId,
      ratifiedById: adminId,
      ratifiedAt: new Date(),
    },
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // 1. Faculty enters marks in /portal/faculty?tab=grading and submits for moderation
    await harness.login(facEmail, pass);
    await harness.navigate("/portal/faculty?tab=grading");
    await harness.waitFor(`document.body.innerText.includes("WF3-101")`, "Faculty grading card");
    await harness.evaluate(`(() => {
      const card = Array.from(document.querySelectorAll("div.cursor-pointer")).find((el) => el.innerText.includes("WF3-101"));
      if (!card) throw new Error("Grading card for WF3-101 not found");
      card.click();
    })()`);
    await harness.waitFor(`document.body.innerText.includes("Journey Three Student 1") && document.body.innerText.includes("Journey Three Student 2")`, "Grading roster");

    await harness.evaluate(`(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const rows = Array.from(document.querySelectorAll("tr"));
      for (const [name, score] of [["Journey Three Student 1", "82"], ["Journey Three Student 2", "64"]]) {
        const row = rows.find((r) => r.innerText.includes(name));
        const input = row?.querySelector('input[type="number"]');
        if (!input) throw new Error("Marks input missing for " + name);
        set.call(input, score);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    })()`);
    await harness.clickButtonByText("Save Draft");
    await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Submit")); return !!b && !b.disabled; })()`, "Submit button enabled");
    await harness.clickButtonByText("Submit");
    await harness.waitFor(`document.body.innerText.includes("Confirm") || document.body.innerText.includes("SUBMITTED")`, "Submit confirmation");
    const hasConfirmModal = await harness.evaluate(`!!Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Yes, Submit|Confirm/i.test(b.innerText))`);
    if (hasConfirmModal) {
      await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Yes, Submit|Confirm/i.test(b.innerText))?.click()`);
    }
    await harness.waitFor(`document.body.innerText.includes("SUBMITTED")`, "Submitted status");

    // 2. Admin moderates/approves division batch in /modules/examinations
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/examinations");
    await harness.waitFor(`document.body.innerText.includes("WF3 Mid-Term 2026")`, "Exam session loaded");

    await harness.clickButtonByText("Division Submissions");
    await harness.waitFor(`document.body.innerText.includes("WF3-101")`, "Submitted batch in division submissions");
    await harness.clickButtonByText("Moderate");
    await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Save Moderation")); return !!b && !b.disabled; })()`, "Save Moderation button enabled");
    await harness.clickButtonByText("Save Moderation");
    await harness.waitFor(`!!document.querySelector("div.fixed textarea")`, "Moderation justification modal");
    await harness.evaluate(`(() => {
      const ta = document.querySelector("div.fixed textarea");
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      set.call(ta, "Verified rubric alignment for WF3-101.");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await harness.clickButtonByText("Save & Set MODERATED");
    await harness.waitFor(`(() => { const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Approve Division Batch")); return !!b && !b.disabled; })()`, "Batch moderated & Approve enabled");
    await harness.clickButtonByText("Approve Division Batch");
    await harness.waitFor(`document.body.innerText.includes("Approve Division Assessment Batch")`, "Approve confirm modal");
    await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Approve|Confirm/i.test(b.innerText) && !b.innerText.includes("Cancel")).click()`);
    await harness.waitFor(`document.body.innerText.includes("APPROVED")`, "Batch approved");

    // 3. Provisional simulation runs in Grade Cards & Publication, but UI blocks official compilation & has no Approve Results screen
    await harness.clickButtonByText("Grade Cards & Publication");
    await harness.waitFor(`document.body.innerText.includes("Authorize & Publish Dossiers")`, "Compilation tab");
    const officialBtnDisabled = await harness.evaluate(`(() => {
      const b = Array.from(document.querySelectorAll("button")).find((el) => el.innerText.includes("Official Compilation Blocked"));
      return !!b && b.disabled;
    })()`);
    assert.equal(officialBtnDisabled, true, "Official compilation button is hardcoded disabled until Allow Provisional Simulation is checked");

    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      for (const sel of document.querySelectorAll("select")) {
        const semOpt = Array.from(sel.options).find((o) => o.text.includes("Semester 1"));
        if (semOpt) {
          setSel.call(sel, semOpt.value);
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
    })()`);
    await sleep(400);
    await harness.clickButtonByText("Run Provisional Simulation (Draft)");
    await harness.waitFor(`/TOTAL EVALUATED/i.test(document.body.innerText)`, "Provisional compilation stats rendered");

    // 4. Student 1 logs in and sees no leaked unpublished/other-student results
    await harness.login(stu1Email, pass);
    await harness.navigate("/portal/student?tab=examinations");
    await harness.waitFor(`document.body.innerText.includes("Published Examination Results")`, "Student examinations tab");
    const stu1Text = String(await harness.evaluate(`document.body.innerText`));
    assert.ok(!stu1Text.includes("Journey Three Student 2"), "Student 1 must not see Student 2");
    assert.ok(!stu1Text.includes("64"), "Student 1 must not see Student 2's score");

    await sleep(300);
    console.log("JOURNEY_3_BROWSER=PASS (grading-rules=PROVISIONAL; official-compile-and-approve-ui=MISSING)");
  } finally {
    await prisma.$disconnect();
    await harness.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
