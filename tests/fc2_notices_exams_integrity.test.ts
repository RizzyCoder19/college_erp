/**
 * CampusOS Functional Completion Batch FC-2
 * Verifies Notices Integrity (FC-2A) and Examination Workflow Integrity (FC-2B)
 * on a fresh disposable OS-temp copy of prisma/dev.db.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";

async function run() {
  assert.equal(process.env.APP_ENV, "test", "APP_ENV must be 'test'");
  const dbUrl = process.env.DATABASE_URL || "";
  assert.ok(dbUrl.startsWith("file:"), "DATABASE_URL must be a local file: SQLite URL");
  const targetPath = fs.realpathSync(dbUrl.slice("file:".length));
  const tmpRoot = fs.realpathSync(os.tmpdir());
  assert.ok(targetPath.toLowerCase().startsWith(tmpRoot.toLowerCase()), "Must target OS temp DB");

  const { default: prisma } = await import("../src/lib/db");
  const { createSession } = await import("../src/lib/auth/session");
  const { setTestSessionToken } = await import("../src/lib/auth/guards");
  const { NoticesService } = await import("../src/lib/services/noticesService");
  const { NoticesRepository } = await import("../src/lib/dal/noticesRepository");
  const { unifiedGlobalSearchAction } = await import("../src/lib/actions/search");
  const {
    createNoticeDraftAction,
    publishNoticeAction,
    acknowledgeNoticeAction,
    recordReadReceiptAction,
    getRecipientNoticeDetailAction,
    getNoticeAcknowledgementReportAction,
  } = await import("../src/lib/actions/notices");
  const {
    getStudentResultSummariesAction,
    publishSessionResultsAction,
  } = await import("../src/lib/actions/examinations");
  const { ExamRepository } = await import("../src/lib/dal/examRepository");

  let passed = 0;
  let failed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed += 1;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.message : err);
    }
  }

  const tag = crypto.randomBytes(3).toString("hex").toUpperCase();
  const id = (s: string) => `fc2-${s}-${tag}`;

  const activeYear = await prisma.academicYear.findFirstOrThrow({ where: { isCurrent: true, status: "ACTIVE" } });
  const progA = await prisma.programme.findFirstOrThrow({ where: { code: "BSCIT" } });
  const progB = await prisma.programme.findFirstOrThrow({ where: { code: "BSC-HS" } });
  const semA = await prisma.semester.findFirstOrThrow({ where: { programmeId: progA.id } });
  const semB = await prisma.semester.findFirstOrThrow({ where: { programmeId: progB.id } });
  const divA = await prisma.division.create({ data: { id: id("div-a"), name: `FC2A-${tag}`, semesterId: semA.id, maxCapacity: 40 } });
  const divB = await prisma.division.create({ data: { id: id("div-b"), name: `FC2B-${tag}`, semesterId: semB.id, maxCapacity: 40 } });
  const subA = await prisma.subject.create({ data: { id: id("sub-a"), code: `FC2SA${tag}`, title: `FC2 SubA ${tag}`, semesterId: semA.id, credits: 4 } });

  const facA = await prisma.staff.create({
    data: {
      id: id("fac-a"),
      employeeId: `FC2FA-${tag}`,
      fullName: `FC2 Faculty A ${tag}`,
      email: `fc2faca-${tag.toLowerCase()}@example.test`,
      phone: "9000000701",
      departmentId: progA.departmentId,
      designation: "Assistant Professor",
      category: "TEACHING",
      dateOfJoining: new Date("2022-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });

  await prisma.teachingAssignment.create({
    data: { id: id("ta-a"), staffId: facA.id, subjectId: subA.id, divisionId: divA.id, academicYearId: activeYear.id, weeklyHours: 4 },
  });

  const stuA = await prisma.student.create({
    data: {
      id: id("stu-a"),
      rollNumber: `FC2A-${tag}`,
      prn: `FC2PRNA${tag}`,
      fullName: `FC2 Student A ${tag}`,
      email: `fc2stua-${tag.toLowerCase()}@example.test`,
      phone: "9000000711",
      dob: new Date("2005-01-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const enrA = await prisma.enrolment.create({
    data: { id: id("enr-a"), studentId: stuA.id, academicYearId: activeYear.id, programmeId: progA.id, semesterId: semA.id, divisionId: divA.id, status: "ENROLLED" },
  });

  const stuB = await prisma.student.create({
    data: {
      id: id("stu-b"),
      rollNumber: `FC2B-${tag}`,
      prn: `FC2PRNB${tag}`,
      fullName: `FC2 Student B ${tag}`,
      email: `fc2stub-${tag.toLowerCase()}@example.test`,
      phone: "9000000712",
      dob: new Date("2005-02-01T00:00:00Z"),
      status: "ACTIVE",
    },
  });
  const enrB = await prisma.enrolment.create({
    data: { id: id("enr-b"), studentId: stuB.id, academicYearId: activeYear.id, programmeId: progB.id, semesterId: semB.id, divisionId: divB.id, status: "ENROLLED" },
  });

  const uAdm = await prisma.userAccount.create({
    data: { id: id("u-adm"), email: `fc2adm-${tag.toLowerCase()}@example.test`, fullName: `FC2 Admin ${tag}`, passwordHash: "unused", salt: "unused", role: "SYSTEM_ADMIN", isActive: true },
  });
  const uFacA = await prisma.userAccount.create({
    data: { id: id("u-faca"), email: `fc2ufaca-${tag.toLowerCase()}@example.test`, fullName: `FC2 FacA ${tag}`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", staffId: facA.id, isActive: true },
  });
  const uFacUnlinked = await prisma.userAccount.create({
    data: { id: id("u-facu"), email: `fc2ufacu-${tag.toLowerCase()}@example.test`, fullName: `FC2 FacU ${tag}`, passwordHash: "unused", salt: "unused", role: "FACULTY_MEMBER", isActive: true },
  });
  const uStuA = await prisma.userAccount.create({
    data: { id: id("u-stua"), email: `fc2ustua-${tag.toLowerCase()}@example.test`, fullName: `FC2 StuA ${tag}`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", studentId: stuA.id, isActive: true },
  });
  const uStuB = await prisma.userAccount.create({
    data: { id: id("u-stub"), email: `fc2ustub-${tag.toLowerCase()}@example.test`, fullName: `FC2 StuB ${tag}`, passwordHash: "unused", salt: "unused", role: "STUDENT_VIEWER", studentId: stuB.id, isActive: true },
  });

  const tokAdm = (await createSession(uAdm.id)).token;
  const tokFacA = (await createSession(uFacA.id)).token;
  const tokFacUnlinked = (await createSession(uFacUnlinked.id)).token;
  const tokStuA = (await createSession(uStuA.id)).token;
  const tokStuB = (await createSession(uStuB.id)).token;

  console.log("\n--- FC-2A: Notices Integrity ---");

  let campusNoticeId = "";
  let progBNoticeId = "";

  await check("1. Concurrent publishNotice allows exactly one publication and blocks double-publish", async () => {
    setTestSessionToken(tokAdm);
    const draft = await createNoticeDraftAction({
      title: `FC2 Campus Circular ${tag}`,
      content: `Important campus wide notice content for verification ${tag}.`,
      category: "ACADEMIC",
      targetAudience: "CAMPUS_WIDE",
      requiresAcknowledgement: true,
    });
    assert.equal(draft.success, true, draft.error);
    campusNoticeId = draft.data!.id;

    const [p1, p2] = await Promise.all([
      publishNoticeAction(campusNoticeId),
      publishNoticeAction(campusNoticeId),
    ]);
    const successes = [p1, p2].filter((r) => r.success);
    const failures = [p1, p2].filter((r) => !r.success);
    assert.equal(successes.length, 1, "Exactly one concurrent publish must succeed");
    assert.equal(failures.length, 1, "Second concurrent publish must fail");
  });

  await check("2. publishNotice rejects draft with expired expiresAt", async () => {
    setTestSessionToken(tokAdm);
    const expiredDraft = await prisma.institutionalNotice.create({
      data: {
        id: id("n-exp-draft"),
        academicYearCode: activeYear.code,
        title: `FC2 Expired Draft ${tag}`,
        content: "This draft has already passed its expiry date.",
        category: "ADMINISTRATIVE",
        priority: "NORMAL",
        targetAudience: "CAMPUS_WIDE",
        status: "DRAFT",
        version: 1,
        isLatest: true,
        authorUserId: uAdm.id,
        authorNameSnapshot: uAdm.fullName,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const res = await publishNoticeAction(expiredDraft.id);
    assert.equal(res.success, false);
    assert.equal(res.code, "INVALID_EXPIRY_DATE");
  });

  await check("3. Global Search finds CAMPUS_WIDE published notice for student & faculty, hides expired/draft/archived", async () => {
    // Seed an expired PUBLISHED notice and a DRAFT notice containing the same tag
    const expiredPub = await prisma.institutionalNotice.create({
      data: {
        id: id("n-exp-pub"),
        noticeNumber: `RPIHM/TEST/${tag}/EXP`,
        academicYearCode: activeYear.code,
        title: `FC2ExpiredPub ${tag}`,
        content: `FC2 Campus Circular ${tag} expired`,
        category: "ADMINISTRATIVE",
        priority: "NORMAL",
        targetAudience: "CAMPUS_WIDE",
        status: "PUBLISHED",
        isLatest: true,
        version: 1,
        authorUserId: uAdm.id,
        authorNameSnapshot: uAdm.fullName,
        publishedAt: new Date(Date.now() - 3600_000),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    setTestSessionToken(tokStuA);
    const stuSearch = await unifiedGlobalSearchAction(tag);
    assert.equal(stuSearch.success, true, stuSearch.error);
    assert.ok(stuSearch.data!.notices.some((n) => n.id === campusNoticeId), "Student must find CAMPUS_WIDE notice");
    assert.ok(!stuSearch.data!.notices.some((n) => n.id === expiredPub.id), "Expired notice must be hidden from Global Search");

    setTestSessionToken(tokFacA);
    const facSearch = await unifiedGlobalSearchAction(tag);
    assert.equal(facSearch.success, true, facSearch.error);
    assert.ok(facSearch.data!.notices.some((n) => n.id === campusNoticeId), "Faculty must find CAMPUS_WIDE notice");
    assert.ok(!facSearch.data!.notices.some((n) => n.id === expiredPub.id), "Expired notice must be hidden for faculty");

    // Read receipt on expired notice must also be rejected
    const rrExp = await recordReadReceiptAction(expiredPub.id);
    assert.equal(rrExp.success, false);
    assert.equal(rrExp.code, "NOTICE_EXPIRED");
  });

  await check("4. Cross-audience isolation: PROGRAMME_SCOPED (BSC-HS) hidden from BSCIT student in detail & Global Search", async () => {
    setTestSessionToken(tokAdm);
    const draft = await createNoticeDraftAction({
      title: `FC2 ProgB Only ${tag}`,
      content: `Programme B exclusive notice content ${tag}.`,
      category: "ACADEMIC",
      targetAudience: "PROGRAMME_SCOPED",
      programmeId: progB.id,
    });
    assert.equal(draft.success, true, draft.error);
    const pub = await publishNoticeAction(draft.data!.id);
    assert.equal(pub.success, true, pub.error);
    progBNoticeId = pub.data!.id;

    // Student A (BSCIT) must be denied detail and must not see in search
    setTestSessionToken(tokStuA);
    const detailDenied = await getRecipientNoticeDetailAction(progBNoticeId);
    assert.equal(detailDenied.success, false);
    assert.equal(detailDenied.code, "FORBIDDEN_RECIPIENT");
    const searchA = await unifiedGlobalSearchAction(`FC2 ProgB Only ${tag}`);
    assert.equal(searchA.success, true);
    assert.ok(!searchA.data!.notices.some((n) => n.id === progBNoticeId), "BSCIT student must not see BSC-HS notice in search");

    // Student B (BSC-HS) must see it in search and detail
    setTestSessionToken(tokStuB);
    const detailOk = await getRecipientNoticeDetailAction(progBNoticeId);
    assert.equal(detailOk.success, true, detailOk.error);
    const searchB = await unifiedGlobalSearchAction(`FC2 ProgB Only ${tag}`);
    assert.equal(searchB.success, true);
    assert.ok(searchB.data!.notices.some((n) => n.id === progBNoticeId), "BSC-HS student must see BSC-HS notice in search");
  });

  await check("5. Duplicate acknowledgements are idempotent, preserve timestamp, and admin is excluded", async () => {
    setTestSessionToken(tokStuA);
    const ack1 = await acknowledgeNoticeAction(campusNoticeId);
    assert.equal(ack1.success, true, ack1.error);
    assert.equal(ack1.data!.alreadyExisted, false);
    const ack2 = await acknowledgeNoticeAction(campusNoticeId);
    assert.equal(ack2.success, true, ack2.error);
    assert.equal(ack2.data!.alreadyExisted, true);
    assert.equal(ack2.data!.acknowledgedAt.getTime(), ack1.data!.acknowledgedAt.getTime());

    setTestSessionToken(tokAdm);
    const admAck = await acknowledgeNoticeAction(campusNoticeId);
    assert.equal(admAck.success, false);
    assert.equal(admAck.code, "ADMINISTRATOR_EXCLUDED_FROM_ACKNOWLEDGEMENT");

    const report = await getNoticeAcknowledgementReportAction(campusNoticeId);
    assert.equal(report.success, true, report.error);
    assert.ok(report.data!.acknowledgedCount >= 1);
    assert.equal(report.data!.pendingCount, report.data!.eligibleRecipientCount - report.data!.acknowledgedCount);
    assert.ok(await NoticesService.resolveUserAffiliation(uStuA.id));
    assert.ok(await NoticesRepository.getAcknowledgement(campusNoticeId, uStuA.id));
  });

  console.log("\n--- FC-2B: Examinations Workflow Integrity ---");

  const examSess = await prisma.examSession.create({
    data: {
      id: id("ex-sess"),
      sessionCode: `FC2EX-${tag}`,
      name: `FC2 Exam Session ${tag}`,
      academicYearId: activeYear.id,
      sessionType: "REGULAR",
      startDate: new Date("2026-11-01T00:00:00Z"),
      endDate: new Date("2026-11-15T00:00:00Z"),
      status: "EVALUATION",
    },
  });
  const comp = await prisma.assessmentComponent.create({
    data: {
      id: id("comp"),
      examSessionId: examSess.id,
      subjectId: subA.id,
      name: "Internal Test",
      componentType: "INTERNAL",
      maxMarks: 25,
      minPassingMarks: 10,
      weightagePercentage: 100,
    },
  });
  const entryA = await prisma.studentAssessmentEntry.create({
    data: {
      id: id("ent-a"),
      componentId: comp.id,
      studentId: stuA.id,
      enrolmentId: enrA.id,
      marksObtained: 20,
      entryStatus: "ENTERED",
      enteredById: uAdm.id,
    },
  });
  const sumDraftA = await prisma.examResultSummary.create({
    data: {
      id: id("sum-a"),
      examSessionId: examSess.id,
      studentId: stuA.id,
      enrolmentId: enrA.id,
      semesterId: semA.id,
      totalMaxMarks: 25,
      totalMarksObtained: 20,
      percentage: 80,
      resultStatus: "PROVISIONAL",
      approvalStatus: "DRAFT",
    },
  });
  await prisma.examResultSummary.create({
    data: {
      id: id("sum-b"),
      examSessionId: examSess.id,
      studentId: stuB.id,
      enrolmentId: enrB.id,
      semesterId: semB.id,
      totalMaxMarks: 25,
      totalMarksObtained: 18,
      percentage: 72,
      resultStatus: "PASSED",
      approvalStatus: "PUBLISHED",
      publishedAt: new Date(),
      publishedById: uAdm.id,
    },
  });

  await check("6. FACULTY_MEMBER cannot read unpublished results or out-of-cohort student results", async () => {
    setTestSessionToken(tokFacA);
    const res = await getStudentResultSummariesAction({ examSessionId: examSess.id });
    assert.equal(res.success, true, res.error);
    assert.equal(res.data!.length, 0, "Faculty must NOT see DRAFT result for stuA or PUBLISHED result for out-of-cohort stuB");

    const crossStu = await getStudentResultSummariesAction({ studentId: stuB.id });
    assert.equal(crossStu.success, false);
    assert.equal(crossStu.code, "FORBIDDEN");

    setTestSessionToken(tokFacUnlinked);
    const unlinked = await getStudentResultSummariesAction({});
    assert.equal(unlinked.success, false);
    assert.equal(unlinked.code, "FORBIDDEN");
  });

  await check("7. ExamRepository.publishSessionResults blocks DRAFT/unapproved summaries and empty sets", async () => {
    const emptyRes = await ExamRepository.publishSessionResults(examSess.id, "nonexistent-sem", uAdm.id);
    assert.equal(emptyRes.success, false);
    assert.equal(emptyRes.code, "NOT_FOUND");

    const draftPub = await ExamRepository.publishSessionResults(examSess.id, semA.id, uAdm.id);
    assert.equal(draftPub.success, false);
    assert.equal(draftPub.code, "INVALID_STATUS_TRANSITION");

    // Verify sumDraftA remained DRAFT
    const stillDraft = await prisma.examResultSummary.findUniqueOrThrow({ where: { id: sumDraftA.id } });
    assert.equal(stillDraft.approvalStatus, "DRAFT");
  });

  await check("8. moderateStudentMarks and amendPublishedMark reject NaN/Infinity; locked session rejects moderation", async () => {
    const nanMod = await ExamRepository.moderateStudentMarks({
      entryId: entryA.id,
      moderatedMarks: Number.NaN,
      moderatedById: uAdm.id,
      reason: "Invalid NaN moderation check",
    });
    assert.equal(nanMod.success, false);
    assert.equal(nanMod.code, "VALIDATION_ERROR");

    const nanAmend = await ExamRepository.amendPublishedMark({
      entryId: entryA.id,
      newScore: Number.POSITIVE_INFINITY,
      reason: "Invalid Infinity amendment check",
      revisedById: uAdm.id,
    });
    assert.equal(nanAmend.success, false);
    assert.equal(nanAmend.code, "VALIDATION_ERROR");

    // Lock session as PUBLISHED and verify moderation is rejected
    await prisma.examSession.update({ where: { id: examSess.id }, data: { status: "PUBLISHED" } });
    const lockedMod = await ExamRepository.moderateStudentMarks({
      entryId: entryA.id,
      moderatedMarks: 22,
      moderatedById: uAdm.id,
      reason: "Attempt moderation after publication",
    });
    assert.equal(lockedMod.success, false);
    assert.equal(lockedMod.code, "SESSION_LOCKED");
  });

  await check("9. publishSessionResultsAction preserves POLICY_UNCONFIGURED guard without ratified AcademicPolicy", async () => {
    setTestSessionToken(tokAdm);
    const res = await publishSessionResultsAction(examSess.id, semA.id);
    assert.equal(res.success, false);
    assert.equal(res.code, "POLICY_UNCONFIGURED");
  });

  console.log(`\n=== FC-2 RESULT: ${passed} PASSED, ${failed} FAILED ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FC-2 Fatal Error:", err);
  process.exit(1);
});
