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
  await prisma.student.create({
    data: { id: stu1Id, rollNumber: "WF3-R1", prn: "PRN-WF3-01", fullName: "Journey Three Student 1", email: stu1Email, phone: "9800000032", dob: new Date("2005-05-01Z") },
  });
  await prisma.student.create({
    data: { id: stu2Id, rollNumber: "WF3-R2", prn: "PRN-WF3-02", fullName: "Journey Three Student 2", email: stu2Email, phone: "9800000033", dob: new Date("2005-06-01Z") },
  });
  await prisma.enrolment.create({
    data: { id: uid("enr1"), studentId: stu1Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
  });
  await prisma.enrolment.create({
    data: { id: uid("enr2"), studentId: stu2Id, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
  });

  const h = hashPassword(pass);
  await prisma.userAccount.createMany({
    data: [
      { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "WF3 Admin", role: "SYSTEM_ADMIN" },
      { id: uid("fac"), email: facEmail, passwordHash: h.hash, salt: h.salt, fullName: "Prof. Journey Three", role: "FACULTY_MEMBER", staffId },
      { id: uid("stu1"), email: stu1Email, passwordHash: h.hash, salt: h.salt, fullName: "Journey Three Student 1", role: "STUDENT_VIEWER", studentId: stu1Id },
      { id: uid("stu2"), email: stu2Email, passwordHash: h.hash, salt: h.salt, fullName: "Journey Three Student 2", role: "STUDENT_VIEWER", studentId: stu2Id },
    ],
  });

  const examSess = await prisma.examSession.create({
    data: {
      id: uid("es"),
      academicYearId: ayId,
      name: "WF3 Mid-Term 2026",
      sessionCode: "WF3-MT-2026",
      startDate: new Date("2026-11-01Z"),
      endDate: new Date("2026-11-10Z"),
      status: "ACTIVE",
    },
  });
  await prisma.assessmentComponent.create({
    data: {
      id: uid("ac"),
      examSessionId: examSess.id,
      subjectId: subId,
      name: "WF3-101 Theory",
      componentType: "THEORY",
      maxMarks: 100,
    },
  });

  // Provisional grading policy seeded only for this temporary test DB (institutional grading rules remain provisional)
  await prisma.academicPolicy.create({
    data: {
      id: uid("pol"),
      policyType: "EXAMINATION_COMPILATION",
      academicYearId: ayId,
      title: "Provisional Grading Rules (Test Only)",
      version: "1.0-PROVISIONAL",
      status: "RATIFIED",
      isActive: true,
      configJson: JSON.stringify({ passPercentage: 40, allowGraceMarks: false, maxGraceMarks: 0, maxBacklogsForAtkt: 2 }),
      createdByUserId: adminId,
      ratifiedByUserId: adminId,
      ratifiedAt: new Date(),
    },
  });

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // 1. Faculty enters marks in /portal/faculty?tab=grading and submits for moderation
    await harness.login(facEmail, pass);
    await harness.navigate("/portal/faculty?tab=grading");
    await harness.waitFor(`document.body.innerText.includes("WF3-101")`, "Faculty grading card");
    await harness.clickButtonByText("WF3-101");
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
    await sleep(1000);
    await harness.clickButtonByText("Submit");
    await harness.waitFor(`document.body.innerText.includes("Confirm") || document.body.innerText.includes("SUBMITTED")`, "Submit confirmation");
    const hasConfirmModal = await harness.evaluate(`!!Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Confirm/i.test(b.innerText))`);
    if (hasConfirmModal) {
      await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Confirm/i.test(b.innerText)).click()`);
    }
    await harness.waitFor(`document.body.innerText.includes("SUBMITTED")`, "Submitted status");

    // 2. Admin moderates/approves batch, compiles & publishes in /modules/examinations
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/examinations");
    await harness.waitFor(`document.body.innerText.includes("WF3 Mid-Term 2026")`, "Exam session loaded");

    await harness.clickButtonByText("Moderation");
    await harness.waitFor(`document.body.innerText.includes("WF3-101")`, "Submitted batch in moderation");
    await harness.clickButtonByText("WF3-101");
    await harness.waitFor(`document.body.innerText.includes("Approve Division Batch")`, "Approve Division Batch button");
    await harness.clickButtonByText("Approve Division Batch");
    await harness.waitFor(`document.body.innerText.includes("Approve Division Assessment Batch")`, "Approve confirm modal");
    await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Approve|Confirm/i.test(b.innerText) && !b.innerText.includes("Cancel")).click()`);
    await harness.waitFor(`document.body.innerText.includes("APPROVED")`, "Batch approved");

    await harness.clickButtonByText("Compilation");
    await harness.waitFor(`document.body.innerText.includes("Authorize & Publish Dossiers")`, "Compilation tab");
    const simCheck = await harness.evaluate(`(() => {
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
      return !!cb;
    })()`);
    if (simCheck) {
      await sleep(300);
      await harness.evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Run Provisional Simulation") || b.innerText.includes("Compile"));
        if (btn && !btn.disabled) btn.click();
      })()`);
      await sleep(1000);
    }
    await harness.clickButtonByText("Authorize & Publish Dossiers");
    await harness.waitFor(`!!Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Publish|Confirm|Authorize/i.test(b.innerText) && !b.innerText.includes("Cancel"))`, "Publish confirm modal");
    await harness.evaluate(`Array.from(document.querySelectorAll("div.fixed button")).find((b) => /Publish|Confirm|Authorize/i.test(b.innerText) && !b.innerText.includes("Cancel")).click()`);
    await harness.waitFor(`document.body.innerText.includes("published") || document.body.innerText.includes("PUBLISHED")`, "Results published");

    // 3. Student 1 logs in and sees ONLY their own marks (82, not 64 / Student 2)
    await harness.login(stu1Email, pass);
    await harness.navigate("/portal/student?tab=examinations");
    await harness.waitFor(`document.body.innerText.includes("WF3-101") && document.body.innerText.includes("82")`, "Student 1 sees own marks");
    const stu1Text = String(await harness.evaluate(`document.body.innerText`));
    assert.ok(!stu1Text.includes("Journey Three Student 2"), "Student 1 must not see Student 2");
    assert.ok(!stu1Text.includes("64"), "Student 1 must not see Student 2's score");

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

