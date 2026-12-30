import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { hashPassword } from "../src/lib/auth/password";
import { createTempMigratedDb, sleep, startProductionBrowserHarness } from "./helpers/browserHarness.mjs";

function nextMondayIso(): { iso: string; dayEnum: string } {
  const d = new Date();
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? 1 : day === 1 ? 0 : 8 - day;
  d.setDate(d.getDate() + diff);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { iso, dayEnum: "MONDAY" };
}

async function main() {
  const dbInfo = await createTempMigratedDb("j2");
  process.env.DATABASE_URL = dbInfo.dbUrl;
  const { default: prisma } = await import("../src/lib/db");

  const actual = (await prisma.$queryRaw<Array<{ file: string }>>`PRAGMA database_list`).find((x) => x.file)?.file;
  assert.equal(path.resolve(actual ?? ""), path.resolve(dbInfo.dbPath));

  const uid = (p: string) => `wf2_${p}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const adminEmail = "wf2.admin@example.invalid";
  const facEmail = "wf2.fac@example.invalid";
  const stuEmail = "wf2.stu@example.invalid";
  const pass = "WorkflowTest!123";

  const ayId = uid("ay");
  const deptId = uid("dept");
  const progId = uid("prog");
  const semId = uid("sem");
  const divId = uid("div");
  const subId = uid("sub");
  const staffId = uid("staff");
  const stuId = uid("stu");

  await prisma.academicYear.create({
    data: { id: ayId, code: "2026-27", name: "AY 2026-27", startDate: new Date("2026-06-01Z"), endDate: new Date("2027-05-31Z"), isCurrent: true, status: "ACTIVE" },
  });
  await prisma.department.create({ data: { id: deptId, code: "WF2-IT", name: "WF2 Dept" } });
  await prisma.programme.create({ data: { id: progId, code: "BSCIT", name: "BSc IT", degreeLevel: "UNDERGRADUATE", departmentId: deptId } });
  await prisma.semester.create({ data: { id: semId, programmeId: progId, semesterNumber: 1, termType: "ODD" } });
  await prisma.division.create({ data: { id: divId, semesterId: semId, name: "A", maxCapacity: 30 } });
  await prisma.subject.create({ data: { id: subId, semesterId: semId, code: "WF2-101", title: "Hospitality Operations" } });
  await prisma.staff.create({
    data: { id: staffId, employeeId: "WF2-F1", fullName: "Prof. Journey Two", email: facEmail, phone: "9800000021", designation: "Lecturer", category: "TEACHING", departmentId: deptId, dateOfJoining: new Date("2025-01-01Z") },
  });
  await prisma.teachingAssignment.create({
    data: { id: uid("ta"), academicYearId: ayId, staffId, subjectId: subId, divisionId: divId, weeklyHours: 4 },
  });
  await prisma.student.create({
    data: { id: stuId, rollNumber: "WF2-R1", prn: "PRN-WF2-01", fullName: "Journey Two Student", email: stuEmail, phone: "9800000022", dob: new Date("2005-04-01Z") },
  });
  await prisma.enrolment.create({
    data: { id: uid("enr"), studentId: stuId, academicYearId: ayId, programmeId: progId, semesterId: semId, divisionId: divId, status: "ENROLLED" },
  });

  const h = hashPassword(pass);
  await prisma.userAccount.createMany({
    data: [
      { id: uid("adm"), email: adminEmail, passwordHash: h.hash, salt: h.salt, fullName: "WF2 Admin", role: "SYSTEM_ADMIN" },
      { id: uid("fac"), email: facEmail, passwordHash: h.hash, salt: h.salt, fullName: "Prof. Journey Two", role: "FACULTY_MEMBER", staffId },
      { id: uid("stu"), email: stuEmail, passwordHash: h.hash, salt: h.salt, fullName: "Journey Two Student", role: "STUDENT_VIEWER", studentId: stuId },
    ],
  });

  const { iso: mondayIso, dayEnum } = nextMondayIso();
  const harness = await startProductionBrowserHarness(dbInfo);
  try {
    // 1. Admin creates timetable slot via /modules/timetable
    await harness.login(adminEmail, pass);
    await harness.navigate("/modules/timetable");
    await harness.waitFor(`!!document.querySelector("#tt-add-slot-btn") && (document.querySelector("#tt-division-select")?.options?.length || 0) > 1`, "Provision Slot button & divisions");
    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const divSel = document.querySelector("#tt-division-select");
      const divA = Array.from(divSel.options).find((o) => o.value !== "ALL");
      setSel.call(divSel, divA.value);
      divSel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await sleep(400);
    await harness.evaluate(`document.querySelector("#tt-add-slot-btn").click()`);
    await harness.waitFor(`document.body.innerText.includes("Provision Timetable Slot")`, "Timetable modal");

    await harness.evaluate(`(() => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      const selects = Array.from(document.querySelectorAll("div.fixed select"));
      const daySel = selects.find((s) => Array.from(s.options).some((o) => o.value === "MONDAY"));
      if (daySel) {
        setSel.call(daySel, ${JSON.stringify(dayEnum)});
        daySel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      const taSel = selects.find((s) => Array.from(s.options).some((o) => o.text.includes("Prof. Journey Two")));
      if (taSel) {
        const opt = Array.from(taSel.options).find((o) => o.text.includes("Prof. Journey Two"));
        setSel.call(taSel, opt.value);
        taSel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    })()`);
    await harness.fillBySelector('div.fixed input[placeholder*="Basic Training Kitchen"]', "WF2 Lab 101");
    await harness.clickButtonByText("Save Slot");
    await harness.waitFor(`!document.body.innerText.includes("Provision Timetable Slot") && document.body.innerText.includes("WF2-101")`, "Timetable slot created");
    assert.equal(await prisma.timetableEntry.count(), 1, "TimetableEntry must be created via UI");

    // 2. Faculty logs in and marks + finalizes attendance via /portal/faculty
    await harness.login(facEmail, pass);
    await harness.navigate("/portal/faculty?tab=attendance");
    await harness.waitFor(`document.body.innerText.includes("Record Attendance")`, "Record Attendance button");
    await harness.clickButtonByText("Record Attendance");
    await harness.waitFor(`document.body.innerText.includes("Finalize & Submit Session") && document.body.innerText.includes("Journey Two Student")`, "Record Attendance modal & roster");

    await harness.evaluate(`(() => {
      window.confirm = () => true;
      const dateInput = document.querySelector('div.fixed input[type="date"]');
      if (dateInput) {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        set.call(dateInput, ${JSON.stringify(mondayIso)});
        dateInput.dispatchEvent(new Event("input", { bubbles: true }));
        dateInput.dispatchEvent(new Event("change", { bubbles: true }));
      }
    })()`);
    await harness.clickButtonByText("Finalize & Submit Session");
    await harness.waitFor(`!document.body.innerText.includes("Finalize & Submit Session") && document.body.innerText.includes("1 / 1 Present")`, "Finalized session in faculty ledger");
    assert.equal(await prisma.attendanceSession.count({ where: { status: "FINALIZED" } }), 1);
    const attRecord = await prisma.attendanceRecord.findFirst({ where: { studentId: stuId } });
    assert.equal(attRecord?.status, "PRESENT", "AttendanceRecord must be persisted as PRESENT in DB");

    // 3. Student logs in and sees the finalized attendance in /portal/student?tab=attendance
    await harness.login(stuEmail, pass);
    await harness.navigate("/portal/student?tab=attendance");
    await harness.waitFor(`document.body.innerText.includes("WF2-101") && document.body.innerText.includes("PRESENT")`, "Student attendance ledger shows WF2-101 PRESENT");

    // Negative check: Student cannot access /modules/timetable or /portal/faculty
    await harness.navigate("/modules/timetable");
    await harness.waitFor(`location.pathname === "/forbidden" || location.pathname.startsWith("/portal/student") || document.body.innerText.includes("ROUTE UNRESOLVED")`, "Student blocked from /modules/timetable");
    await harness.navigate("/portal/faculty");
    await harness.waitFor(`location.pathname === "/forbidden" || location.pathname.startsWith("/portal/student") || document.body.innerText.includes("ROUTE UNRESOLVED")`, "Student blocked from /portal/faculty");

    await sleep(300);
    console.log("JOURNEY_2_BROWSER=PASS");
  } finally {
    await prisma.$disconnect();
    await harness.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
