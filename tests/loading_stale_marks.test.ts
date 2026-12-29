import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("marks-stale");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");
  const { AssessmentDivisionService } = await import("../src/lib/services/assessmentDivisionService");

  const uid = (p: string) => `mk_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const facEmail = "mk.fac@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divAId = uid("divA");
  const divBId = uid("divB");
  const sub1Id = uid("sub1");
  const sub2Id = uid("sub2");
  const staffId = uid("staff");
  const stuAId = uid("stuA");
  const stuBId = uid("stuB");
  const facUserId = uid("facUser");
  const sessionId = uid("sess");
  const comp1Id = uid("comp1");
  const comp2Id = uid("comp2");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "IT", name: "IT Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.createMany({
    data: [
      { id: divAId, semesterId: semId, name: "A", maxCapacity: 60 },
      { id: divBId, semesterId: semId, name: "B", maxCapacity: 60 },
    ],
  });
  await prisma.subject.createMany({
    data: [
      { id: sub1Id, semesterId: semId, code: "IT101", title: "Subject Alpha" },
      { id: sub2Id, semesterId: semId, code: "IT102", title: "Subject Beta" },
    ],
  });
  await prisma.staff.create({
    data: { id: staffId, employeeId: "MK-F1", fullName: "Prof. Marks", email: facEmail, phone: "9800000031", designation: "Lecturer", category: "TEACHING", departmentId: deptId, dateOfJoining: new Date("2025-01-01Z") },
  });
  await prisma.teachingAssignment.createMany({
    data: [
      { id: uid("ta1"), academicYearId: ayId, staffId, subjectId: sub1Id, divisionId: divAId, weeklyHours: 4 },
      { id: uid("ta2"), academicYearId: ayId, staffId, subjectId: sub2Id, divisionId: divBId, weeklyHours: 4 },
    ],
  });
  await prisma.student.createMany({
    data: [
      { id: stuAId, rollNumber: "A-001", prn: "PRN-A-001", fullName: "Student Alpha", email: "a1@example.invalid", phone: "9800000041", dob: new Date("2006-01-01Z") },
      { id: stuBId, rollNumber: "B-001", prn: "PRN-B-001", fullName: "Student Beta", email: "b1@example.invalid", phone: "9800000042", dob: new Date("2006-01-01Z") },
    ],
  });
  await prisma.enrolment.createMany({
    data: [
      { id: uid("enrA"), studentId: stuAId, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divAId, status: "ENROLLED" },
      { id: uid("enrB"), studentId: stuBId, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divBId, status: "ENROLLED" },
    ],
  });
  await prisma.userAccount.create({
    data: { id: facUserId, email: facEmail, passwordHash: h.hash, salt: h.salt, fullName: "Prof. Marks", role: "FACULTY_MEMBER", staffId },
  });
  await prisma.examSession.create({
    data: { id: sessionId, academicYearId: ayId, name: "Sem 1 Exam", sessionCode: "MK-EXAM-1", sessionType: "REGULAR", startDate: new Date("2026-12-01Z"), endDate: new Date("2026-12-20Z"), status: "ACTIVE" },
  });
  await prisma.assessmentComponent.createMany({
    data: [
      { id: comp1Id, examSessionId: sessionId, subjectId: sub1Id, name: "Internal IA", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16 },
      { id: comp2Id, examSessionId: sessionId, subjectId: sub2Id, name: "Internal IA", componentType: "INTERNAL_IA", maxMarks: 40, minPassingMarks: 16 },
    ],
  });

  // Server-side mismatch check: Student Alpha in Div A cannot be submitted for Subject Beta / Div B
  const mismatchRes = await AssessmentDivisionService.saveDraftMarks({
    componentId: comp2Id,
    divisionId: divBId,
    expectedVersion: 1,
    entries: [{ studentId: stuAId, marksObtained: 25, entryStatus: "ENTERED", remarks: "" }],
    user: { id: facUserId, email: facEmail, fullName: "Prof. Marks", role: "FACULTY_MEMBER", staffId, studentId: null },
  });
  assert.equal(mismatchRes.success, false, "Server must reject out-of-division student marks");
  assert.equal(mismatchRes.code, "ROSTER_MISMATCH");

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(facEmail, pass);
    await harness.navigate("/portal/faculty?tab=grading");
    await harness.waitFor(
      `document.body.innerText.includes("Subject Alpha") && document.body.innerText.includes("Subject Beta")`,
      "Faculty assessment cards loaded"
    );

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

    // 1. Open Subject Alpha with 1500ms delay and check buttons are disabled while loading
    await harness.evaluate(`(() => {
      window.__postDelayMs = 1500;
      const h4 = Array.from(document.querySelectorAll("h4")).find((h) => h.innerText.includes("Subject Alpha"));
      const alphaCard = h4 ? h4.closest("div.cursor-pointer") : null;
      if (!alphaCard) throw new Error("Alpha card not found");
      alphaCard.click();
    })()`);

    await sleep(150);

    const duringLoad = await harness.evaluate(`(() => {
      const saveBtn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Save Draft"));
      const submitBtn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Submit Division Marks"));
      return {
        saveDisabled: saveBtn ? saveBtn.disabled : true,
        submitDisabled: submitBtn ? submitBtn.disabled : true,
      };
    })()`);

    assert.equal(duringLoad.saveDisabled, true, "Save Draft button must be disabled while roster is loading");
    assert.equal(duringLoad.submitDisabled, true, "Submit Division Marks button must be disabled while roster is loading");

    await harness.waitFor(`document.body.innerText.includes("Student Alpha")`, "Student Alpha loaded");

    // 2. Late response test: go back, open Alpha with 1200ms delay, go back, open Beta with 0ms delay
    await harness.clickButtonByText("Back");
    await harness.waitFor(`document.body.innerText.includes("Subject Beta")`, "Back to cards");

    await harness.evaluate(`(() => {
      window.__postDelayMs = 1200;
      const h4 = Array.from(document.querySelectorAll("h4")).find((h) => h.innerText.includes("Subject Alpha"));
      h4.closest("div.cursor-pointer").click();
    })()`);
    await sleep(100);
    await harness.clickButtonByText("Back");
    await harness.waitFor(`document.body.innerText.includes("Subject Beta")`, "Back to cards 2");

    await harness.evaluate(`(() => {
      window.__postDelayMs = 0;
      const h4 = Array.from(document.querySelectorAll("h4")).find((h) => h.innerText.includes("Subject Beta"));
      h4.closest("div.cursor-pointer").click();
    })()`);

    await harness.waitFor(`document.body.innerText.includes("Student Beta")`, "Student Beta loaded");
    await sleep(1500);
    const afterLate = await harness.evaluate(`document.body.innerText.includes("Student Beta") && !document.body.innerText.includes("Student Alpha")`);
    assert.equal(afterLate, true, "Late roster response from Alpha must be ignored");

    console.log("PASS: loading_stale_marks.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
