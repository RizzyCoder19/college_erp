process.env.DATABASE_URL = "file:G:/rpihm-campusos/prisma/isolated_dev.db";

import assert from "assert";

async function main() {
  const { default: prisma } = await import("../src/lib/db");
  const { verifyPassword } = await import("../src/lib/auth/password");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");

  const { getStudentsAction } = await import("../src/lib/actions/students");
  const { getStaffAction } = await import("../src/lib/actions/faculty");
  const { getProgrammesAction, getAcademicYearsAction } = await import("../src/lib/actions/academics");
  const { getTimetableAction } = await import("../src/lib/actions/timetable");
  const { getAttendanceSessionsAction } = await import("../src/lib/actions/attendance");
  const {
    getAttendanceSummaryReportAction,
    getStudentAttendanceRegisterAction,
    getExamResultsReportAction,
    getFinanceCollectionReportAction,
  } = await import("../src/lib/actions/reports");
  const { getExamSessionsAction, getDivisionSubmissionsForSessionAction, getFacultyAssessmentAssignmentsAction } = await import("../src/lib/actions/examinations");
  const { getFinanceOverviewAction, getFeeStructuresAction } = await import("../src/lib/actions/fees");
  const { getCalendarEventsAction } = await import("../src/lib/actions/calendar");
  const { listAdministrativeNoticesAction, getRecipientNoticesAction } = await import("../src/lib/actions/notices");
  const { listDeletionRequestsAction } = await import("../src/lib/actions/deletionRequests");
  const { getSystemHealthAndBackupsAction } = await import("../src/lib/actions/settings");
  const { getFacultyWorkloadReportAction } = await import("../src/lib/actions/workloadActions");
  const {
    getFacultySelfProfile,
    getFacultySelfTeachingAssignments,
    getFacultySelfTimetable,
    getFacultyAttendanceSessions,
  } = await import("../src/lib/actions/portalFaculty");
  const {
    getStudentSelfProfile,
    getStudentSelfTimetable,
    getStudentSelfAttendance,
    getStudentSelfExamResults,
    getStudentSelfFeeLedger,
    getStudentSelfProgressionAction,
  } = await import("../src/lib/actions/portalStudent");

  console.log("=================================================================");
  console.log("CAMPUSOS — 4-ROLE POPULATED UX VALIDATION (isolated_dev.db + :3003)");
  console.log("=================================================================\n");

  const createdSessionIds: string[] = [];

  try {
    // Verify HTTP runtime on port 3003
    const loginPageRes = await fetch("http://localhost:3003/login");
    assert(loginPageRes.status === 200, `Port 3003 /login returned ${loginPageRes.status}`);

    const users = await Promise.all([
      prisma.userAccount.findUniqueOrThrow({ where: { email: "principal.demo@demo.rpihm.ac.in" } }),
      prisma.userAccount.findUniqueOrThrow({ where: { email: "hod.demo@demo.rpihm.ac.in" } }),
      prisma.userAccount.findUniqueOrThrow({ where: { email: "faculty.demo@demo.rpihm.ac.in" } }),
      prisma.userAccount.findUniqueOrThrow({ where: { email: "reyansh.iyer@demo.rpihm.ac.in" } }),
      prisma.userAccount.findUniqueOrThrow({ where: { email: "advait.joshi@demo.rpihm.ac.in" } }),
    ]);

    for (const u of users) {
      assert(verifyPassword("CampusOS2026!", u.passwordHash, u.salt), `Password verified for ${u.email}`);
    }

    const sessions = await Promise.all(users.map((u) => createSession(u.id)));
    sessions.forEach((s) => createdSessionIds.push(s.session.id));
    const [prinSess, hodSess, facSess, stdReyanshSess, stdAdvaitSess] = sessions;

    // Helper for authenticated HTTP route check on port 3003
    async function checkRoute(token: string, route: string, expectedStatus: number) {
      const res = await fetch(`http://localhost:3003${route}`, {
        headers: { Cookie: `rpihm_session_token=${token}` },
        redirect: "manual",
      });
      assert(
        res.status === expectedStatus,
        `GET ${route} -> HTTP ${res.status} (expected ${expectedStatus})`
      );
    }

    // -----------------------------------------------------------------------
    // 1. PRINCIPAL (SYSTEM_ADMIN)
    // -----------------------------------------------------------------------
    console.log("1. PRINCIPAL (SYSTEM_ADMIN)");
    setTestSessionToken(prinSess.token);
    for (const r of ["/", "/modules/students", "/modules/faculty", "/modules/academics", "/modules/timetable", "/modules/attendance", "/modules/reports", "/modules/examinations", "/modules/finance", "/modules/settings"]) {
      await checkRoute(prinSess.token, r, 200);
    }
    const prinStudents = await getStudentsAction({ pageSize: 50 });
    const prinFaculty = await getStaffAction({ pageSize: 50 });
    const prinProgs = await getProgrammesAction();
    const prinAys = await getAcademicYearsAction();
    const prinTt = await getTimetableAction({});
    const prinAtt = await getAttendanceSessionsAction({});
    const prinRepSum = await getAttendanceSummaryReportAction({});
    const prinRepFin = await getFinanceCollectionReportAction({});
    const prinExamSess = await getExamSessionsAction();
    const prinFinOv = await getFinanceOverviewAction();
    const prinHealth = await getSystemHealthAndBackupsAction();

    assert(prinStudents.success && (prinStudents.data?.total ?? 0) >= 27, `Principal sees >= 27 students (${prinStudents.data?.total})`);
    assert(prinFaculty.success && (prinFaculty.data?.total ?? 0) >= 21, `Principal sees >= 21 staff (${prinFaculty.data?.total})`);
    assert(prinProgs.success && (prinProgs.data?.length ?? 0) === 7, `Principal sees 7 programmes`);
    assert(prinAys.success && (prinAys.data?.length ?? 0) >= 3, `Principal sees >= 3 academic years`);
    assert(prinTt.success && (prinTt.data?.length ?? 0) >= 7, `Principal sees >= 7 timetable entries (${prinTt.data?.length})`);
    assert(prinAtt.success && (prinAtt.data?.length ?? 0) >= 2, `Principal sees >= 2 attendance sessions (${prinAtt.data?.length})`);
    assert(prinRepSum.success && (prinRepSum.data?.length ?? 0) >= 2, `Principal sees attendance summary report`);
    assert(prinRepFin.success && (prinRepFin.data?.items.length ?? 0) >= 4, `Principal sees finance collection report`);
    assert(prinExamSess.success && (prinExamSess.data?.length ?? 0) >= 2, `Principal sees exam sessions (${prinExamSess.data?.length})`);
    assert(prinFinOv.success, `Principal sees finance overview`);
    assert(prinHealth.success, `Principal sees system health & backups`);

    // -----------------------------------------------------------------------
    // 2. HOD (ACADEMIC_ADMIN)
    // -----------------------------------------------------------------------
    console.log("\n2. HOD (ACADEMIC_ADMIN)");
    setTestSessionToken(hodSess.token);
    for (const r of ["/modules/students", "/modules/faculty", "/modules/academics", "/modules/attendance", "/modules/examinations", "/modules/notices", "/modules/calendar", "/modules/settings"]) {
      await checkRoute(hodSess.token, r, 200);
    }
    const dsProg = prinProgs.data!.find((p) => p.code === "BSCDS-AI")!;
    const dsSem1 = await prisma.semester.findUniqueOrThrow({
      where: { programmeId_semesterNumber: { programmeId: dsProg.id, semesterNumber: 1 } },
    });
    const hodStudents = await getStudentsAction({ pageSize: 50 });
    const hodWorkload = await getFacultyWorkloadReportAction({ semesterId: dsSem1.id });
    const activeSess = prinExamSess.data!.find((s) => s.sessionCode === "DEMO-SEE-2026-ODD")!;
    const hodModOverview = await getDivisionSubmissionsForSessionAction(activeSess.id);
    const hodNotices = await listAdministrativeNoticesAction({});
    const hodEvents = await getCalendarEventsAction({
      academicYearId: prinAys.data!.find((a) => a.isCurrent)!.id,
      windowStart: "2026-07-01T00:00:00Z",
      windowEnd: "2027-06-30T23:59:59Z",
    });
    const hodDelReqs = await listDeletionRequestsAction();

    assert(hodStudents.success && (hodStudents.data?.total ?? 0) >= 27, `HOD sees institution-wide students`);
    assert(hodWorkload.success && Boolean(hodWorkload.data), `HOD sees faculty workload report (${JSON.stringify(Object.keys(hodWorkload.data || {}))})`);
    assert(hodModOverview.success && (hodModOverview.data?.length ?? 0) >= 2, `HOD sees assessment division moderation batches (${hodModOverview.data?.length})`);
    assert(hodNotices.success && (hodNotices.data?.length ?? 0) >= 1, `HOD sees institutional notices (${hodNotices.data?.length})`);
    assert(hodEvents.success && (hodEvents.data?.length ?? 0) >= 2, `HOD sees academic calendar events (${hodEvents.data?.length})`);
    assert(hodDelReqs.success, `HOD sees deletion request workflow`);

    // -----------------------------------------------------------------------
    // 3. FACULTY (FACULTY_MEMBER)
    // -----------------------------------------------------------------------
    console.log("\n3. FACULTY (FACULTY_MEMBER)");
    setTestSessionToken(facSess.token);
    await checkRoute(facSess.token, "/portal/faculty", 200);
    await checkRoute(facSess.token, "/modules/students", 404);
    const facOverview = await getFacultySelfProfile();
    const facRosters = await getFacultySelfTeachingAssignments();
    const facTt = await getFacultySelfTimetable();
    const facAttHist = await getFacultyAttendanceSessions();
    const facRepReg = await getStudentAttendanceRegisterAction({});
    const facCards = await getFacultyAssessmentAssignmentsAction();

    assert(facOverview.success && Boolean(facOverview.data), `Faculty profile loaded`);
    assert(facRosters.success && (facRosters.data?.length ?? 0) === 2, `Faculty sees exactly 2 assigned subjects/divisions`);
    assert(facTt.success && (facTt.data?.length ?? 0) === 2, `Faculty sees 2 assigned timetable slots`);
    assert(facAttHist.success && (facAttHist.data?.length ?? 0) >= 1, `Faculty sees attendance history`);
    assert(
      facRepReg.success &&
        (facRepReg.data?.length ?? 0) >= 6 &&
        facRepReg.data!.every((r) => r.programmeCode === "BSCDS-AI"),
      `Faculty scoped report register returns only assigned BSCDS-AI cohorts (${facRepReg.data?.length} students)`
    );
    assert(facCards.success && (facCards.data?.length ?? 0) >= 2, `Faculty sees assessment mark-entry cards (${facCards.data?.length})`);

    // -----------------------------------------------------------------------
    // 4. STUDENT (STUDENT_VIEWER)
    // -----------------------------------------------------------------------
    console.log("\n4. STUDENT (STUDENT_VIEWER — Reyansh Sem 2 & Advait Sem 1)");
    setTestSessionToken(stdReyanshSess.token);
    await checkRoute(stdReyanshSess.token, "/portal/student", 200);
    await checkRoute(stdReyanshSess.token, "/modules/examinations", 404);
    const reyProfile = await getStudentSelfProfile();
    const reyTt = await getStudentSelfTimetable();
    const reyExams = await getStudentSelfExamResults();
    const reyProg = await getStudentSelfProgressionAction();

    assert(reyProfile.success && reyProfile.data?.student.prn === "DEMO-25DS011", `Reyansh profile loaded (Sem ${reyProfile.data?.student.currentSemester})`);
    assert(reyTt.success && (reyTt.data?.entries.length ?? 0) >= 1, `Reyansh sees Sem 2 timetable (${reyTt.data?.entries.length} entries)`);
    assert(reyExams.success && (reyExams.data?.results.length ?? 0) === 1 && reyExams.data?.results[0].approvalStatus === "PUBLISHED", `Reyansh sees published Sem 1 result`);
    assert(reyProg.success && reyProg.data?.enrolmentTimeline.length === 2, `Reyansh sees 2-semester progression timeline (COMPLETED + ENROLLED)`);

    setTestSessionToken(stdAdvaitSess.token);
    const advTt = await getStudentSelfTimetable();
    const advAtt = await getStudentSelfAttendance();
    const advFees = await getStudentSelfFeeLedger();
    const advExams = await getStudentSelfExamResults();
    const advRepExam = await getExamResultsReportAction({});
    const advNotices = await getRecipientNoticesAction();

    assert(advTt.success && (advTt.data?.entries.length ?? 0) >= 2, `Advait sees Sem 1 timetable (${advTt.data?.entries.length} entries)`);
    assert(advAtt.success && (advAtt.data?.records.length ?? 0) >= 1, `Advait sees attendance history`);
    assert(advFees.success && (advFees.data?.invoices.length ?? 0) === 1 && (advFees.data?.invoices[0].receipts.length ?? 0) === 1, `Advait sees PAID fee invoice & receipt`);
    assert(advExams.success && (advExams.data?.results.length ?? 0) === 0, `Advait sees 0 unpublished exam results`);
    assert(advRepExam.success && (advRepExam.data?.length ?? 0) === 0, `Advait scoped exam report leaks 0 unpublished results`);
    assert(advNotices.success && (advNotices.data?.length ?? 0) >= 1, `Advait sees published student notices (${advNotices.data?.length})`);

    console.log("\nALL 4 ROLE UX CHECKS PASSED SUCCESSFULLY.");
  } finally {
    if (createdSessionIds.length > 0) {
      await prisma.session.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("UX validation failed:", e);
  process.exitCode = 1;
});
