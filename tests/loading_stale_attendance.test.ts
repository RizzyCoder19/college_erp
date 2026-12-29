import assert from "node:assert/strict";
import crypto from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

async function main() {
  const dbInfo = await createTempMigratedDb("att-stale");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");
  const { AttendanceRepository } = await import("../src/lib/dal/attendanceRepository");

  const uid = (p: string) => `att_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "att.admin@example.invalid";
  const pass = "TestPass!123";
  const h = hashPassword(pass);

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const sem1Id = uid("sem1");
  const sem2Id = uid("sem2");
  const div1Id = uid("div1");
  const div2Id = uid("div2");
  const sub1Id = uid("sub1");
  const sub2Id = uid("sub2");
  const staffId = uid("staff");
  const stu1Id = uid("stu1");
  const stu2Id = uid("stu2");
  const adminId = uid("adm");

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
      { id: div1Id, semesterId: sem1Id, name: "A", maxCapacity: 60 },
      { id: div2Id, semesterId: sem2Id, name: "A", maxCapacity: 60 },
    ],
  });
  await prisma.subject.createMany({
    data: [
      { id: sub1Id, semesterId: sem1Id, code: "IT101", title: "Sem 1 Subject" },
      { id: sub2Id, semesterId: sem2Id, code: "IT201", title: "Sem 2 Subject" },
    ],
  });
  await prisma.staff.create({
    data: { id: staffId, employeeId: "ATT-F1", fullName: "Prof. Att", email: "att.fac@example.invalid", phone: "9800000001", designation: "Lecturer", category: "TEACHING", departmentId: deptId, dateOfJoining: new Date("2025-01-01Z") },
  });
  await prisma.teachingAssignment.createMany({
    data: [
      { id: uid("ta1"), academicYearId: ayId, staffId, subjectId: sub1Id, divisionId: div1Id, weeklyHours: 4 },
      { id: uid("ta2"), academicYearId: ayId, staffId, subjectId: sub2Id, divisionId: div2Id, weeklyHours: 4 },
    ],
  });
  await prisma.student.createMany({
    data: [
      { id: stu1Id, rollNumber: "S1-001", prn: "PRN-S1-001", fullName: "Semester One Student", email: "s1@example.invalid", phone: "9800000011", dob: new Date("2006-01-01Z") },
      { id: stu2Id, rollNumber: "S2-001", prn: "PRN-S2-001", fullName: "Semester Two Student", email: "s2@example.invalid", phone: "9800000012", dob: new Date("2005-01-01Z") },
    ],
  });
  const enr1Id = uid("enr1");
  const enr2Id = uid("enr2");
  await prisma.enrolment.createMany({
    data: [
      { id: enr1Id, studentId: stu1Id, academicYearId: ayId, programmeId: progId, semesterId: sem1Id, divisionId: div1Id, status: "ENROLLED" },
      { id: enr2Id, studentId: stu2Id, academicYearId: ayId, programmeId: progId, semesterId: sem2Id, divisionId: div2Id, status: "ENROLLED" },
    ],
  });
  await prisma.userAccount.create({
    data: { id: adminId, email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "Att Admin", role: "SYSTEM_ADMIN" },
  });

  // Server-side mismatch check: mismatched subjectId (Sem 1 subject in Sem 2 session) must be rejected
  const mismatchRes = await AttendanceRepository.recordAttendanceSession({
    academicYearId: ayId,
    semesterId: sem2Id,
    divisionId: div2Id,
    subjectId: sub1Id, // belongs to sem1Id!
    facultyId: staffId,
    recordedById: adminId,
    sessionDate: new Date("2026-12-29T00:00:00Z"),
    startTime: "09:00",
    endTime: "10:00",
    sessionType: "THEORY",
    status: "DRAFT",
    records: [{ studentId: stu2Id, enrolmentId: enr2Id, status: "PRESENT" }],
  });
  assert.equal(mismatchRes.success, false, "Server must reject attendance session with subject from another semester");
  assert.equal(mismatchRes.code, "SUBJECT_SEMESTER_MISMATCH");

  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/attendance");
    await harness.waitFor(
      `document.body.innerText.includes("Semester One Student")`,
      "Initial Semester 1 student loaded"
    );

    // Install fetch delay hook: delay POSTs when window.__postDelayMs > 0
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

    // 1. Switch to Semester 2 with a 1500ms delay
    await harness.evaluate(`(() => {
      window.__postDelayMs = 1500;
      const sels = Array.from(document.querySelectorAll("select"));
      const semSel = sels.find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 2")));
      if (!semSel) throw new Error("Semester select not found");
      const opt2 = Array.from(semSel.options).find((o) => o.text.includes("Semester 2"));
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, opt2.value);
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await sleep(150);

    const duringLoad = await harness.evaluate(`(() => {
      const body = document.body.innerText;
      const finalizeBtn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Finalize Attendance Ledger"));
      const draftBtn = Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Save as Draft"));
      return {
        hasOldStudent: body.includes("Semester One Student"),
        finalizeDisabled: finalizeBtn ? finalizeBtn.disabled : null,
        draftDisabled: draftBtn ? draftBtn.disabled : null,
      };
    })()`);

    assert.equal(duringLoad.hasOldStudent, false, "Stale Semester 1 student must be cleared while Semester 2 is loading");
    assert.equal(duringLoad.finalizeDisabled, true, "Finalize button must be disabled while cohort is loading");
    assert.equal(duringLoad.draftDisabled, true, "Save as Draft button must be disabled while cohort is loading");

    // Wait for Semester 2 to finish loading
    await harness.waitFor(
      `document.body.innerText.includes("Semester Two Student")`,
      "Semester 2 student loaded"
    );

    // 2. Late response test: switch to Sem 1 with 1200ms delay, then immediately switch back to Sem 2 with 0ms delay
    await harness.evaluate(`(() => {
      window.__postDelayMs = 1200;
      const sels = Array.from(document.querySelectorAll("select"));
      const semSel = sels.find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 1")));
      const opt1 = Array.from(semSel.options).find((o) => o.text.includes("Semester 1"));
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, opt1.value);
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await sleep(100);
    await harness.evaluate(`(() => {
      window.__postDelayMs = 0;
      const sels = Array.from(document.querySelectorAll("select"));
      const semSel = sels.find((s) => Array.from(s.options).some((o) => o.text.includes("Semester 2")));
      const opt2 = Array.from(semSel.options).find((o) => o.text.includes("Semester 2"));
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setSel.call(semSel, opt2.value);
      semSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);

    await harness.waitFor(
      `document.body.innerText.includes("Semester Two Student")`,
      "Semester 2 student reloaded"
    );
    // Wait past the 1200ms delayed Sem 1 response
    await sleep(1500);
    const afterLate = await harness.evaluate(`document.body.innerText.includes("Semester Two Student") && !document.body.innerText.includes("Semester One Student")`);
    assert.equal(afterLate, true, "Late response from previous selection must be ignored");

    console.log("PASS: loading_stale_attendance.test.ts");
  } finally {
    await harness.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
