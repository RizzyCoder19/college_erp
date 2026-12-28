/**
 * G.11 — Isolated 3-Programme HOD Demo Database Seeder
 *
 * Strictly targets ONLY prisma/campusos_hod_demo_g11.db (or an OS temp copy).
 * Refuses to run against prisma/dev.db or any of the 5 protected databases.
 * Preserves ALL genuine existing records, including strict separation of:
 *   - Khan Umar (Student RPIHM-2026DS041)
 *   - Kane Umar (Staff/Dean RPIHM-FAC-041)
 *   - Komal Soni (Student RPIHM-2026DS042)
 *   - Khushali Sharma (HOD RPIHM-FAC-999)
 *   - Prof. Jeicy Sahaya (Faculty RPIHM-FAC-075)
 * Populates ONLY the 3 intended HOD programmes: BSCIT, BSCDS-AI, BSCCS.
 * Every newly created record is unmistakably tagged as synthetic demo data ([DEMO-G11] / @demo-g11.invalid).
 * Does NOT invent official exam results, policies, approvals, or financial transactions.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const PROTECTED_BASENAMES = new Set([
  "dev.db",
  "isolated_dev.db",
  "isolated_test.db",
  "g4_1_academic_disposable.db",
  "g4_8_integration_runtime.db",
]);

function assertSafeTargetDb() {
  const url = process.env.DATABASE_URL || "";
  assert.ok(url.startsWith("file:"), `DATABASE_URL must be a file: SQLite URL. Got: ${url}`);
  const resolved = fs.realpathSync(path.resolve(url.slice("file:".length)));
  const base = path.basename(resolved).toLowerCase();
  assert.ok(!PROTECTED_BASENAMES.has(base), `SAFETY BLOCK: Refusing to seed protected DB '${base}'.`);
  const tmpRoot = fs.realpathSync(os.tmpdir()).toLowerCase();
  const isDemoFile = base === "campusos_hod_demo_g11.db";
  const isTempFile = resolved.toLowerCase().startsWith(tmpRoot);
  assert.ok(
    isDemoFile || isTempFile,
    `SAFETY BLOCK: Target must be campusos_hod_demo_g11.db or an OS temp copy. Got: ${resolved}`
  );
  return resolved;
}

const DEMO_TAG = "G11";
const HOD_PROGRAMMES = ["BSCIT", "BSCDS-AI", "BSCCS"] as const;

async function main() {
  const targetDb = assertSafeTargetDb();
  console.log(`[G.11 SEEDER] Verified safe target DB: ${targetDb}`);

  const { default: prisma } = await import("../src/lib/db");

  // 1. Verify & snapshot genuine identities (never modify/merge!)
  const khanUmar = await prisma.student.findUnique({ where: { prn: "2026DS041" } });
  const kaneUmarStaff = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-041" } });
  const komalSoni = await prisma.student.findUnique({ where: { prn: "2026DS042" } });
  const khushali = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-999" } });
  const jeicy = await prisma.staff.findUnique({ where: { employeeId: "RPIHM-FAC-075" } });

  assert.ok(khanUmar, "Genuine student Khan Umar (PRN 2026DS041) must exist");
  assert.ok(kaneUmarStaff, "Genuine staff Kane Umar (RPIHM-FAC-041) must exist");
  assert.ok(komalSoni, "Genuine student Komal Soni (PRN 2026DS042) must exist");
  assert.ok(khushali, "Genuine HOD Khushali Sharma (RPIHM-FAC-999) must exist");
  assert.ok(jeicy, "Genuine faculty Prof. Jeicy Sahaya (RPIHM-FAC-075) must exist");
  assert.notEqual(khanUmar.id, kaneUmarStaff.id, "Khan Umar and Kane Umar must remain separate records");

  const activeYear = await prisma.academicYear.findFirstOrThrow({
    where: { isCurrent: true, status: "ACTIVE" },
  });
  const tcDept = await prisma.department.findFirstOrThrow({ where: { code: "TC" } });
  const adminUser = await prisma.userAccount.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });

  const programmes = await prisma.programme.findMany({
    where: { code: { in: [...HOD_PROGRAMMES] } },
    include: {
      semesters: {
        orderBy: { semesterNumber: "asc" },
        include: {
          divisions: { orderBy: { name: "asc" } },
          subjects: { orderBy: { code: "asc" } },
        },
      },
    },
    orderBy: { code: "asc" },
  });
  assert.equal(programmes.length, 3, "All 3 HOD programmes (BSCIT, BSCDS-AI, BSCCS) must exist");

  // 2. Provision 9 synthetic demo faculty in TC (idempotent upsert by employeeId)
  const demoFacultyIds: string[] = [];
  for (let i = 1; i <= 9; i++) {
    const empId = `DEMO-G11-FAC-${String(i).padStart(3, "0")}`;
    const staff = await prisma.staff.upsert({
      where: { employeeId: empId },
      create: {
        employeeId: empId,
        fullName: `[DEMO-G11] Faculty Member ${i}`,
        email: `demo-fac-${i}@demo-g11.invalid`,
        phone: `9990001${String(i).padStart(3, "0")}`,
        departmentId: tcDept.id,
        designation: i <= 3 ? "Associate Professor" : "Assistant Professor",
        category: "TEACHING",
        dateOfJoining: new Date("2023-07-01T00:00:00Z"),
        status: "ACTIVE",
      },
      update: {},
    });
    demoFacultyIds.push(staff.id);
  }

  // 3. Provision 72 synthetic demo students (24 per programme in BSCIT, BSCDS-AI, BSCCS)
  let studentCounter = 0;
  const createdStudentsByProg: Record<string, Array<{ studentId: string; enrolmentId: string; divisionId: string; semesterId: string }>> = {};

  for (const prog of programmes) {
    createdStudentsByProg[prog.code] = [];
    // Pick up to 2 active semesters with divisions & subjects
    const usableSems = prog.semesters.filter((s) => s.divisions.length > 0 && s.subjects.length > 0).slice(0, 2);
    assert.ok(usableSems.length > 0, `Programme ${prog.code} must have at least one semester with division & subject`);

    for (let i = 1; i <= 24; i++) {
      studentCounter += 1;
      const sem = usableSems[(i - 1) % usableSems.length];
      const div = sem.divisions[0];
      const prn = `DEMO-${DEMO_TAG}-${prog.code.replace(/[^A-Z0-9]/g, "")}-${String(i).padStart(3, "0")}`;
      const roll = `DEMO-${prog.code}-${String(i).padStart(3, "0")}`;
      const email = `demo-stu-${studentCounter}@demo-g11.invalid`;

      const stu = await prisma.student.upsert({
        where: { prn },
        create: {
          prn,
          rollNumber: roll,
          fullName: `[DEMO-G11] ${prog.code} Learner ${String(i).padStart(2, "0")}`,
          email,
          phone: `988000${String(studentCounter).padStart(4, "0")}`,
          dob: new Date(`2005-${String(((i - 1) % 12) + 1).padStart(2, "0")}-${String(((i - 1) % 27) + 1).padStart(2, "0")}T00:00:00Z`),
          gender: i % 2 === 0 ? "FEMALE" : "MALE",
          status: "ACTIVE",
        },
        update: {},
      });

      const existingEnr = await prisma.enrolment.findFirst({
        where: { studentId: stu.id, academicYearId: activeYear.id },
      });
      const enr = existingEnr
        ? existingEnr
        : await prisma.enrolment.create({
            data: {
              studentId: stu.id,
              academicYearId: activeYear.id,
              programmeId: prog.id,
              semesterId: sem.id,
              divisionId: div.id,
              status: "ENROLLED",
            },
          });

      createdStudentsByProg[prog.code].push({
        studentId: stu.id,
        enrolmentId: enr.id,
        divisionId: div.id,
        semesterId: sem.id,
      });
    }
  }

  // 4. Connected TeachingAssignment -> TimetableEntry -> FINALIZED AttendanceSession -> AttendanceRecord
  const days = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const sessionDates = [
    new Date("2026-10-05T00:00:00Z"),
    new Date("2026-10-12T00:00:00Z"),
  ];
  let taCount = 0;
  let ttCount = 0;
  let attSessCount = 0;
  let attRecCount = 0;
  let facIdx = 0;

  for (const prog of programmes) {
    const usableSems = prog.semesters.filter((s) => s.divisions.length > 0 && s.subjects.length > 0).slice(0, 2);
    for (const sem of usableSems) {
      const div = sem.divisions[0];
      const subjects = sem.subjects.slice(0, 2);
      const divStudents = createdStudentsByProg[prog.code].filter(
        (s) => s.semesterId === sem.id && s.divisionId === div.id
      );

      for (let sIdx = 0; sIdx < subjects.length; sIdx++) {
        const sub = subjects[sIdx];
        const staffId = demoFacultyIds[facIdx % demoFacultyIds.length];
        const slotDay = days[facIdx % days.length];
        const startTime = sIdx % 2 === 0 ? "09:00" : "10:15";
        const endTime = sIdx % 2 === 0 ? "10:00" : "11:15";
        const room = `DEMO-LAB-${(facIdx % 4) + 1}`;
        facIdx += 1;

        const existingTa = await prisma.teachingAssignment.findFirst({
          where: { staffId, subjectId: sub.id, divisionId: div.id, academicYearId: activeYear.id },
        });
        const ta = existingTa
          ? existingTa
          : await prisma.teachingAssignment.create({
              data: { staffId, subjectId: sub.id, divisionId: div.id, academicYearId: activeYear.id, weeklyHours: 4 },
            });
        if (!existingTa) taCount += 1;

        const existingTt = await prisma.timetableEntry.findFirst({
          where: { academicYearId: activeYear.id, divisionId: div.id, subjectId: sub.id, dayOfWeek: slotDay, startTime },
        });
        const tt = existingTt
          ? existingTt
          : await prisma.timetableEntry.create({
              data: {
                academicYearId: activeYear.id,
                semesterId: sem.id,
                divisionId: div.id,
                subjectId: sub.id,
                teachingAssignmentId: ta.id,
                dayOfWeek: slotDay,
                startTime,
                endTime,
                room,
                sessionType: sIdx % 2 === 0 ? "THEORY" : "PRACTICAL_LAB",
                status: "ACTIVE",
              },
            });
        if (!existingTt) ttCount += 1;

        // 2 finalized attendance sessions per subject
        for (let dIdx = 0; dIdx < sessionDates.length; dIdx++) {
          const sDate = sessionDates[dIdx];
          const existingSess = await prisma.attendanceSession.findFirst({
            where: { academicYearId: activeYear.id, divisionId: div.id, subjectId: sub.id, sessionDate: sDate, startTime },
          });
          if (existingSess) continue;

          const attSess = await prisma.attendanceSession.create({
            data: {
              academicYearId: activeYear.id,
              semesterId: sem.id,
              divisionId: div.id,
              subjectId: sub.id,
              facultyId: staffId,
              timetableEntryId: tt.id,
              sessionDate: sDate,
              startTime,
              endTime,
              status: "FINALIZED",
              finalizedAt: sDate,
              recordedById: adminUser.id,
              topicCovered: `[DEMO-G11] ${sub.code} Session ${dIdx + 1}`,
            },
          });
          attSessCount += 1;

          for (let rIdx = 0; rIdx < divStudents.length; rIdx++) {
            const st = divStudents[rIdx];
            const status = rIdx % 11 === 0 ? "EXCUSED" : rIdx % 6 === 0 ? "ABSENT" : rIdx % 5 === 0 ? "LATE" : "PRESENT";
            await prisma.attendanceRecord.create({
              data: {
                sessionId: attSess.id,
                studentId: st.studentId,
                enrolmentId: st.enrolmentId,
                status,
              },
            });
            attRecCount += 1;
          }
        }
      }
    }
  }

  // 5. Campus Resources & Maintenance (Facilities module)
  const resourcesSpec = [
    { code: "DEMO-G11-LAB1", name: "[DEMO-G11] Computing Lab 1", category: "COMPUTER_LAB", capacity: 60, status: "AVAILABLE" },
    { code: "DEMO-G11-LAB2", name: "[DEMO-G11] AI & Data Science Lab", category: "COMPUTER_LAB", capacity: 45, status: "AVAILABLE" },
    { code: "DEMO-G11-LAB3", name: "[DEMO-G11] Networking Lab", category: "COMPUTER_LAB", capacity: 40, status: "MAINTENANCE" },
    { code: "DEMO-G11-CR1", name: "[DEMO-G11] Lecture Room 201", category: "CLASSROOM", capacity: 60, status: "AVAILABLE" },
    { code: "DEMO-G11-CR2", name: "[DEMO-G11] Lecture Room 202", category: "CLASSROOM", capacity: 60, status: "AVAILABLE" },
    { code: "DEMO-G11-SEM1", name: "[DEMO-G11] Technology Seminar Hall", category: "SEMINAR_HALL", capacity: 120, status: "AVAILABLE" },
  ];
  const resourceIds: string[] = [];
  for (const r of resourcesSpec) {
    const res = await prisma.campusResource.upsert({
      where: { code: r.code },
      create: { ...r, location: "Academic Block (Demo)" },
      update: {},
    });
    resourceIds.push(res.id);
  }
  const existingMaint = await prisma.resourceMaintenance.count({ where: { title: { startsWith: "[DEMO-G11]" } } });
  let maintCount = 0;
  if (existingMaint === 0) {
    const maintRows = [
      { resourceId: resourceIds[2], title: "[DEMO-G11] Switch rack UPS replacement", status: "IN_PROGRESS", resolvedAt: null },
      { resourceId: resourceIds[0], title: "[DEMO-G11] Projector lamp calibration", status: "OPEN", resolvedAt: null },
      { resourceId: resourceIds[1], title: "[DEMO-G11] GPU workstation driver update", status: "RESOLVED", resolvedAt: new Date("2026-10-10T10:00:00Z") },
      { resourceId: resourceIds[3], title: "[DEMO-G11] Smartboard audio check", status: "RESOLVED", resolvedAt: new Date("2026-10-08T10:00:00Z") },
    ];
    for (const m of maintRows) {
      await prisma.resourceMaintenance.create({
        data: { ...m, reportedByUserId: adminUser.id, description: "Synthetic demonstration maintenance ticket." },
      });
      maintCount += 1;
    }
  }

  // 6. Employers, Placement Drives & Student Applications (Placements module)
  const employerNames = [
    "[DEMO-G11] Meridian Cloud Systems",
    "[DEMO-G11] Northstar Analytics Pvt Ltd",
    "[DEMO-G11] Cobalt Software Labs",
    "[DEMO-G11] Horizon Data Solutions",
  ];
  const employers: string[] = [];
  for (const name of employerNames) {
    const emp = await prisma.employer.upsert({
      where: { name },
      create: { name, industry: "Information Technology", location: "Mumbai (Demo)", status: "ACTIVE", notes: "Synthetic demonstration employer." },
      update: {},
    });
    employers.push(emp.id);
  }
  const existingDrives = await prisma.placementDrive.count({ where: { title: { startsWith: "[DEMO-G11]" } } });
  let driveCount = 0;
  let appCount = 0;
  if (existingDrives === 0) {
    const dOpen = await prisma.placementDrive.create({
      data: { employerId: employers[0], academicYearId: activeYear.id, title: "[DEMO-G11] Junior Cloud Engineer Drive", roleTitle: "Cloud Trainee", location: "Mumbai", status: "OPEN", description: "Demonstration placement drive (no real offer implied)." },
    });
    const dDraft = await prisma.placementDrive.create({
      data: { employerId: employers[1], academicYearId: activeYear.id, title: "[DEMO-G11] Data Analyst Internship Drive", roleTitle: "Data Intern", location: "Hybrid", status: "DRAFT" },
    });
    const dClosed = await prisma.placementDrive.create({
      data: { employerId: employers[2], academicYearId: activeYear.id, title: "[DEMO-G11] Software Developer Drive", roleTitle: "Associate Engineer", location: "Pune", status: "CLOSED" },
    });
    void dDraft;
    void dClosed;
    driveCount = 3;

    const candidates = [
      ...createdStudentsByProg["BSCIT"].slice(0, 4),
      ...createdStudentsByProg["BSCDS-AI"].slice(0, 4),
      ...createdStudentsByProg["BSCCS"].slice(0, 4),
    ];
    const statuses = ["APPLIED", "SHORTLISTED", "INTERVIEWING", "APPLIED"];
    for (let i = 0; i < candidates.length; i++) {
      await prisma.placementApplication.create({
        data: {
          driveId: dOpen.id,
          studentId: candidates[i].studentId,
          status: statuses[i % statuses.length],
          stageNotes: "[DEMO-G11] Synthetic demonstration application.",
        },
      });
      appCount += 1;
    }
  }

  // 7. Notices & Academic Calendar Events
  const existingDemoNotices = await prisma.institutionalNotice.count({ where: { title: { startsWith: "[DEMO-G11]" } } });
  let noticeCount = 0;
  if (existingDemoNotices === 0) {
    const bscit = programmes.find((p) => p.code === "BSCIT")!;
    const bscds = programmes.find((p) => p.code === "BSCDS-AI")!;
    const bsccs = programmes.find((p) => p.code === "BSCCS")!;
    const notices = [
      { title: "[DEMO-G11] Technology Lab Orientation", aud: "DEPARTMENT_SCOPED", deptId: tcDept.id, progId: null, ack: true, num: "DEMO-G11-N001" },
      { title: "[DEMO-G11] BSCIT Semester Project Briefing", aud: "PROGRAMME_SCOPED", deptId: null, progId: bscit.id, ack: false, num: "DEMO-G11-N002" },
      { title: "[DEMO-G11] BSCDS-AI Ethics Seminar Notice", aud: "PROGRAMME_SCOPED", deptId: null, progId: bscds.id, ack: true, num: "DEMO-G11-N003" },
      { title: "[DEMO-G11] BSCCS Coding Workshop Schedule", aud: "PROGRAMME_SCOPED", deptId: null, progId: bsccs.id, ack: false, num: "DEMO-G11-N004" },
      { title: "[DEMO-G11] Campus Safety Drill Circular", aud: "CAMPUS_WIDE", deptId: null, progId: null, ack: true, num: "DEMO-G11-N005" },
      { title: "[DEMO-G11] Faculty Timetable Review Notice", aud: "FACULTY_ONLY", deptId: null, progId: null, ack: false, num: "DEMO-G11-N006" },
    ];
    for (const n of notices) {
      await prisma.institutionalNotice.create({
        data: {
          noticeNumber: n.num,
          academicYearCode: activeYear.code,
          title: n.title,
          content: "Synthetic demonstration circular created for G.11 HOD showcase.",
          category: "ACADEMIC",
          priority: "NORMAL",
          targetAudience: n.aud,
          departmentId: n.deptId,
          programmeId: n.progId,
          status: "PUBLISHED",
          isLatest: true,
          version: 1,
          authorUserId: adminUser.id,
          authorNameSnapshot: adminUser.fullName,
          publishedAt: new Date("2026-10-01T09:00:00Z"),
          publishedById: adminUser.id,
          publisherNameSnapshot: adminUser.fullName,
          requiresAcknowledgement: n.ack,
        },
      });
      noticeCount += 1;
    }
  }

  const existingDemoEvents = await prisma.academicEvent.count({ where: { title: { startsWith: "[DEMO-G11]" } } });
  let eventCount = 0;
  if (existingDemoEvents === 0) {
    const events = [
      { title: "[DEMO-G11] AI & Data Science Guest Lecture", type: "GUEST_LECTURE", day: "2026-11-05" },
      { title: "[DEMO-G11] Technology Hackathon Kickoff", type: "INSTITUTIONAL_EVENT", day: "2026-11-12" },
      { title: "[DEMO-G11] Mid-Term Review Window", type: "EXAMINATION", day: "2026-11-20" },
      { title: "[DEMO-G11] Winter Break Notice", type: "HOLIDAY", day: "2026-12-25" },
      { title: "[DEMO-G11] Spring Term Orientation", type: "ACADEMIC_TERM", day: "2027-01-06" },
    ];
    for (const ev of events) {
      await prisma.academicEvent.create({
        data: {
          academicYearId: activeYear.id,
          departmentId: tcDept.id,
          targetAudience: "DEPARTMENT_SCOPED",
          eventType: ev.type,
          title: ev.title,
          description: "Synthetic demonstration event created for G.11 HOD showcase.",
          startDate: new Date(`${ev.day}T09:00:00Z`),
          endDate: new Date(`${ev.day}T11:00:00Z`),
          isAllDay: false,
          status: "PUBLISHED",
          createdById: adminUser.id,
        },
      });
      eventCount += 1;
    }
  }

  console.log("[G.11 SEEDER] COMPLETE:", JSON.stringify({
    demoFacultyProvisioned: demoFacultyIds.length,
    demoStudentsProvisioned: studentCounter,
    teachingAssignmentsCreated: taCount,
    timetableEntriesCreated: ttCount,
    attendanceSessionsCreated: attSessCount,
    attendanceRecordsCreated: attRecCount,
    campusResources: resourceIds.length,
    maintenanceCreated: maintCount,
    employers: employers.length,
    drivesCreated: driveCount,
    applicationsCreated: appCount,
    noticesCreated: noticeCount,
    eventsCreated: eventCount,
  }));

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("[G.11 SEEDER FATAL]:", err);
  process.exit(1);
});
