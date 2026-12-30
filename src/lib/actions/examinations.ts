"use server";

import {
  ExamRepository,
  CreateExamSessionDTO,
  CreateAssessmentComponentDTO,
  MarkEntryDTO,
} from "@/lib/dal/examRepository";
import {
  DEFAULT_CBCS_GRADE_SCALE,
  ResultCompilationService,
  ResultCompilationPolicy,
  SessionCompilationReadinessDTO,
  CompilationResultDTO,
} from "@/lib/services/resultCompilationService";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { PolicyRepository } from "@/lib/dal/policyRepository";
import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";
import { getProgrammeScope, requireScopedComponent, requireScopedExamSession, requireScopedSemester, requireScopedStudent, scopeDenied } from "@/lib/auth/programmeScope";

export interface ExamSessionActionItem {
  id: string;
  [key: string]: unknown;
}

export interface AssessmentComponentActionItem {
  id: string;
  [key: string]: unknown;
}

export interface ExamRosterActionItem {
  studentId: string;
  enrolmentId: string;
  rollNumber: string | null;
  prn: string;
  fullName: string;
  divisionName?: string | null;
  marksObtained: number | null;
  moderatedMarks: number | null;
  entryStatus: string;
  remarks: string | null;
  entryId: string | null;
  [key: string]: unknown;
}

export interface ExamRosterActionResult {
  component?: { id: string; maxMarks: number; [key: string]: unknown };
  roster: ExamRosterActionItem[];
}

export interface SessionCalculationActionResult {
  studentsCalculated: number;
  summaries: unknown[];
}

export async function getExamSessionsAction(academicYearId?: string): Promise<Result<ExamSessionActionItem[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "STUDENT_VIEWER") return scopeDenied();

  const res = (await ExamRepository.getExamSessions(academicYearId)) as Result<ExamSessionActionItem[]>;
  if (!res.success || !res.data) return res;

  if (user.role === "SYSTEM_ADMIN") return res;

  if (user.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(user);
    if (!scope.success) return scopeDenied();
    if (!scope.data) return res;
    const allowedProgIds = scope.data.programmeIds;
    const sessions = await prisma.examSession.findMany({
      where: { id: { in: res.data.map((s) => s.id) } },
      select: {
        id: true,
        assessmentComponents: {
          select: { subject: { select: { semester: { select: { programmeId: true } } } } },
        },
        examResultSummaries: {
          select: { semester: { select: { programmeId: true } } },
        },
      },
    });
    const allowedIds = new Set(
      sessions
        .filter(
          (s) =>
            s.assessmentComponents.length > 0 &&
            s.assessmentComponents.every((c) => allowedProgIds.includes(c.subject.semester.programmeId)) &&
            s.examResultSummaries.every((r) => allowedProgIds.includes(r.semester.programmeId))
        )
        .map((s) => s.id)
    );
    return { success: true, data: res.data.filter((s) => allowedIds.has(s.id)) };
  }

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) return { success: true, data: [] };
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      select: { academicYearId: true, subjectId: true },
    });
    if (assignments.length === 0) return { success: true, data: [] };
    const sessions = await prisma.examSession.findMany({
      where: { id: { in: res.data.map((s) => s.id) } },
      select: {
        id: true,
        academicYearId: true,
        assessmentComponents: { select: { subjectId: true } },
      },
    });
    const allowedIds = new Set(
      sessions
        .filter((s) =>
          s.assessmentComponents.some((c) =>
            assignments.some(
              (a) =>
                a.subjectId === c.subjectId &&
                (!a.academicYearId || a.academicYearId === s.academicYearId)
            )
          )
        )
        .map((s) => s.id)
    );
    return { success: true, data: res.data.filter((s) => allowedIds.has(s.id)) };
  }

  return scopeDenied();
}

export async function getExamSessionByIdAction(id: string): Promise<Result<ExamSessionActionItem | null>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (!(await requireScopedExamSession(guard.data, id)).success) return scopeDenied();
  if (guard.data.role === "FACULTY_MEMBER") {
    if (!guard.data.staffId) return scopeDenied();
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: guard.data.staffId },
      select: { academicYearId: true, subjectId: true },
    });
    const session = await prisma.examSession.findUnique({
      where: { id },
      select: { academicYearId: true, assessmentComponents: { select: { subjectId: true } } },
    });
    const hasAssigned = Boolean(
      session?.assessmentComponents.some((c) =>
        assignments.some(
          (a) =>
            a.subjectId === c.subjectId &&
            (!a.academicYearId || a.academicYearId === session.academicYearId)
        )
      )
    );
    if (!hasAssigned) return scopeDenied();
  }
  return ExamRepository.getExamSessionById(id) as Promise<Result<ExamSessionActionItem | null>>;
}

export async function createExamSessionAction(dto: CreateExamSessionDTO): Promise<Result<ExamSessionActionItem>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success) return guard as Result<never>;
  return ExamRepository.createExamSession(dto) as Promise<Result<ExamSessionActionItem>>;
}

export async function updateExamSessionStatusAction(id: string, status: string): Promise<Result<ExamSessionActionItem>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedExamSession(guard.data, id)).success) return scopeDenied();
  return ExamRepository.updateExamSessionStatus(id, status, guard.data.id) as Promise<Result<ExamSessionActionItem>>;
}

export async function createAssessmentComponentAction(dto: CreateAssessmentComponentDTO): Promise<Result<AssessmentComponentActionItem>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(guard.data);
    const subject = await prisma.subject.findUnique({ where: { id: dto.subjectId }, select: { semester: { select: { programmeId: true } } } });
    if (!scope.success || !scope.data || !subject || !scope.data.programmeIds.includes(subject.semester.programmeId)) return scopeDenied();
  }
  return ExamRepository.createAssessmentComponent(dto) as Promise<Result<AssessmentComponentActionItem>>;
}

export async function getComponentsForSessionAction(examSessionId: string, subjectId?: string): Promise<Result<AssessmentComponentActionItem[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (!(await requireScopedExamSession(guard.data, examSessionId)).success) return scopeDenied();
  const res = (await ExamRepository.getComponentsForSession(examSessionId, subjectId)) as Result<AssessmentComponentActionItem[]>;
  if (guard.data.role === "FACULTY_MEMBER" && res.success && res.data) {
    if (!guard.data.staffId) return { success: true, data: [] };
    const session = await prisma.examSession.findUnique({
      where: { id: examSessionId },
      select: { academicYearId: true },
    });
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: guard.data.staffId },
      select: { subjectId: true, academicYearId: true },
    });
    const allowedSubjectIds = new Set(
      assignments
        .filter((a) => !a.academicYearId || a.academicYearId === session?.academicYearId)
        .map((a) => a.subjectId)
    );
    return {
      success: true,
      data: res.data.filter((c) => allowedSubjectIds.has(String(c.subjectId))),
    };
  }
  return res;
}

export async function getExamRosterForComponentAction(componentId: string): Promise<Result<ExamRosterActionResult>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "STUDENT_VIEWER") return scopeDenied();
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) return scopeDenied();
    const component = await prisma.assessmentComponent.findUnique({
      where: { id: componentId },
      select: {
        subject: { select: { teachingAssignments: { select: { staffId: true, academicYearId: true } } } },
        examSession: { select: { academicYearId: true } },
      },
    });
    const assigned = component?.subject.teachingAssignments.some(
      (ta) =>
        ta.staffId === user.staffId &&
        (ta.academicYearId === null || ta.academicYearId === component.examSession.academicYearId)
    );
    if (!assigned) return scopeDenied();
  }
  if (!(await requireScopedComponent(user, componentId)).success) return scopeDenied();
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  return ExamRepository.getExamRosterForComponent(componentId, scope.data) as Promise<Result<ExamRosterActionResult>>;
}

export async function recordStudentMarksAction(dto: {
  componentId: string;
  entries: MarkEntryDTO[];
}): Promise<Result<{ count: number }>> {
  const guard = await requirePermission("ENTER_MARKS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (!(await requireScopedComponent(user, dto.componentId)).success) return scopeDenied();
  if (user.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(user);
    if (!scope.success || !scope.data || dto.entries.some(e => !scope.data!.studentIds.includes(e.studentId))) return scopeDenied();
    const component = await prisma.assessmentComponent.findUnique({ where: { id: dto.componentId },
      select: { subject: { select: { semesterId: true } }, examSession: { select: { academicYearId: true } } } });
    if (!component) return scopeDenied();
    const enrolments = await prisma.enrolment.findMany({ where: {
      id: { in: dto.entries.map(e => e.enrolmentId) }, semesterId: component.subject.semesterId,
      academicYearId: component.examSession.academicYearId, status: "ENROLLED",
    }, select: { id: true, studentId: true } });
    if (dto.entries.some(e => !enrolments.some(n => n.id === e.enrolmentId && n.studentId === e.studentId))) return scopeDenied();
  }

  const isFacultyScoped = user.role === "FACULTY_MEMBER";
  return ExamRepository.recordStudentMarks({
    componentId: dto.componentId,
    entries: dto.entries,
    enteredById: user.id,
    isFacultyScoped,
    facultyStaffId: user.staffId ?? undefined,
  }) as Promise<Result<{ count: number }>>;
}

export async function moderateStudentMarksAction(dto: {
  entryId: string;
  moderatedMarks: number;
  reason: string;
}): Promise<Result<unknown>> {
  const guard = await requirePermission("MODERATE_MARKS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const entry = await prisma.studentAssessmentEntry.findUnique({ where: { id: dto.entryId }, select: { componentId: true, studentId: true } });
    if (!entry || !(await requireScopedComponent(guard.data, entry.componentId)).success ||
      !(await requireScopedStudent(guard.data, entry.studentId)).success) return scopeDenied();
  }
  return ExamRepository.moderateStudentMarks({
    entryId: dto.entryId,
    moderatedMarks: dto.moderatedMarks,
    moderatedById: guard.data.id,
    reason: dto.reason,
  });
}

export async function validateSessionCompilationReadinessAction(
  examSessionId: string,
  semesterId: string
): Promise<Result<SessionCompilationReadinessDTO>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (!(await requireScopedSemester(guard.data, semesterId)).success) return scopeDenied();
  return ResultCompilationService.validateSessionCompilationReadiness(examSessionId, semesterId);
}

export async function calculateSessionResultsAction(
  examSessionId: string,
  semesterId: string,
  policy?: ResultCompilationPolicy,
  allowProvisionalUnapproved?: boolean
): Promise<Result<SessionCalculationActionResult>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedSemester(guard.data, semesterId)).success) return scopeDenied();

  let effectivePolicy = policy;
  if (!allowProvisionalUnapproved) {
    const sessionRow = await prisma.examSession.findUnique({
      where: { id: examSessionId },
      select: { academicYearId: true },
    });
    const ratified = await PolicyRepository.getActiveOfficialPolicy(
      "EXAMINATION_COMPILATION",
      sessionRow?.academicYearId
    );
    if (!ratified) {
      return {
        success: false,
        error:
          "POLICY_UNCONFIGURED: Institutional examination and grading policy has not been ratified by the Academic Council. Arbitrary client-supplied policies cannot authorize official result compilation. Official compilation is blocked pending statutory policy ratification.",
        code: "POLICY_UNCONFIGURED",
      };
    }
    effectivePolicy = ratified.config;
  } else if (!effectivePolicy) {
    return {
      success: false,
      error: "POLICY_UNCONFIGURED: Institutional calculation policy is missing or unconfigured. An explicit institutional policy configuration must be provided.",
      code: "POLICY_UNCONFIGURED",
    };
  }

  return ExamRepository.calculateSessionResults(
    examSessionId,
    semesterId,
    effectivePolicy,
    guard.data.id,
    allowProvisionalUnapproved
  ) as Promise<Result<SessionCalculationActionResult>>;
}

export async function compileSessionResultsAction(dto: {
  examSessionId: string;
  semesterId: string;
  policy: ResultCompilationPolicy;
  allowProvisionalUnapproved?: boolean;
  amendmentJustification?: string;
  documentaryReference?: string;
}): Promise<Result<CompilationResultDTO>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedSemester(guard.data, dto.semesterId)).success) return scopeDenied();

  // MILESTONE 2C + 2E.2 SECURITY CLOSURE: Strict Policy Provenance Enforcement
  // Official result compilation NEVER trusts a browser-supplied policy object.
  // It requires an APPROVED, non-prototype policy in the Academic Council Policy Registry.
  let authoritativePolicy = dto.policy;
  if (!dto.allowProvisionalUnapproved) {
    const sessionRow = await prisma.examSession.findUnique({
      where: { id: dto.examSessionId },
      select: { academicYearId: true },
    });
    const ratified = await PolicyRepository.getActiveOfficialPolicy(
      "EXAMINATION_COMPILATION",
      sessionRow?.academicYearId
    );
    if (!ratified) {
      return {
        success: false,
        error:
          "POLICY_UNCONFIGURED: Institutional examination and grading policy has not been ratified by the Academic Council. Arbitrary client-supplied policies cannot authorize official result compilation. Official compilation is blocked pending statutory policy ratification.",
        code: "POLICY_UNCONFIGURED",
      };
    }
    authoritativePolicy = ratified.config;
  }

  return ResultCompilationService.compileSessionResults({
    ...dto,
    policy: authoritativePolicy,
    actorUserId: guard.data.id,
  });
}

export async function approveSessionResultsAction(examSessionId: string, semesterId: string) {
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedSemester(guard.data, semesterId)).success) return scopeDenied();
  const session = await prisma.examSession.findUnique({ where: { id: examSessionId }, select: { academicYearId: true } });
  const policy = session && await PolicyRepository.getActiveOfficialPolicy("EXAMINATION_COMPILATION", session.academicYearId);
  if (!policy) return { success: false, error: "Official examination policy is not configured.", code: "POLICY_UNCONFIGURED" };
  return ResultCompilationService.approveSemesterResults({ examSessionId, semesterId, policy: policy.config });
}

export async function publishSessionResultsAction(
  examSessionId: string,
  semesterId: string,
  policy?: ResultCompilationPolicy
): Promise<Result<{ publishedAt: Date; count?: number }>> {
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedSemester(guard.data, semesterId)).success) return scopeDenied();
  const session = await prisma.examSession.findUnique({ where: { id: examSessionId }, select: { academicYearId: true } });
  const ratified = session && await PolicyRepository.getActiveOfficialPolicy("EXAMINATION_COMPILATION", session.academicYearId);
  if (!ratified) return { success: false, error: "Official examination policy is not configured.", code: "POLICY_UNCONFIGURED" };
  return ResultCompilationService.publishSemesterResults({
    examSessionId,
    semesterId,
    publishedById: guard.data.id,
    userRole: guard.data.role,
    policy: ratified.config,
  });
}

export async function getActiveOfficialExamPolicyAction(examSessionId: string): Promise<
  Result<{
    hasOfficialPolicy: boolean;
    policyTitle?: string;
    policyCode?: string;
    policyVersion?: number;
    publicationAuthorityRole?: string;
    policyConfig?: ResultCompilationPolicy;
    components?: Array<{
      id: string;
      name: string;
      componentType: string;
      maxMarks: number;
      minPassingMarks: number | null;
      subject: { code: string; title: string };
    }>;
  }>
> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const session = await prisma.examSession.findUnique({
    where: { id: examSessionId },
    select: { academicYearId: true },
  });
  if (!session) {
    return { success: false, error: "Exam session not found.", code: "NOT_FOUND" };
  }
  const [ratified, components] = await Promise.all([
    PolicyRepository.getActiveOfficialPolicy(
      "EXAMINATION_COMPILATION",
      session.academicYearId
    ),
    prisma.assessmentComponent.findMany({
      where: { examSessionId },
      select: {
        id: true,
        name: true,
        componentType: true,
        maxMarks: true,
        minPassingMarks: true,
        subject: { select: { code: true, title: true } },
      },
      orderBy: [{ subject: { code: "asc" } }, { componentType: "asc" }],
    }),
  ]);
  if (!ratified) {
    return { success: true, data: { hasOfficialPolicy: false, components } };
  }
  return {
    success: true,
    data: {
      hasOfficialPolicy: true,
      policyTitle: ratified.title,
      policyCode: ratified.code,
      policyVersion: ratified.version,
      publicationAuthorityRole: ratified.config.publicationAuthorityRole,
      policyConfig: {
        ...ratified.config,
        gradeScale:
          ratified.config.gradeScale && ratified.config.gradeScale.length > 0
            ? ratified.config.gradeScale
            : DEFAULT_CBCS_GRADE_SCALE,
      },
      components,
    },
  };
}

export async function getStudentResultSummariesAction(filters: {
  examSessionId?: string;
  studentId?: string;
  semesterId?: string;
  programmeId?: string;
  subjectId?: string;
}): Promise<Result<unknown[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  let studentId = filters.studentId;
  const scope = await getProgrammeScope(user);
  if (!scope.success || (scope.data && studentId && !scope.data.studentIds.includes(studentId))) return scopeDenied();
  const isStudentViewer = user.role === "STUDENT_VIEWER";

  if (isStudentViewer) {
    if (!user.studentId) {
      return {
        success: false,
        error: "Your user account is not linked to a student record.",
        code: "UNLINKED_STUDENT",
      };
    }
    studentId = user.studentId;
  }

  let facultyScope: { studentIds: string[]; programmeIds: string[] } | undefined;
  let restrictToPublished = isStudentViewer;

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return scopeDenied();
    }
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      select: {
        divisionId: true,
        academicYearId: true,
        subject: { select: { semesterId: true, semester: { select: { programmeId: true } } } },
      },
    });
    if (assignments.length === 0) {
      return { success: true, data: [] };
    }
    const progIds = Array.from(new Set(assignments.map((a) => a.subject.semester.programmeId)));
    const enrolOr = assignments.map((a) => ({
      semesterId: a.subject.semesterId,
      ...(a.divisionId ? { divisionId: a.divisionId } : {}),
      ...(a.academicYearId ? { academicYearId: a.academicYearId } : {}),
    }));
    const enrolments = await prisma.enrolment.findMany({
      where: { OR: enrolOr },
      select: { studentId: true },
    });
    const assignedStudentIds = Array.from(new Set(enrolments.map((e) => e.studentId)));
    if (studentId && !assignedStudentIds.includes(studentId)) {
      return scopeDenied();
    }
    facultyScope = { studentIds: assignedStudentIds, programmeIds: progIds };
    restrictToPublished = true;
  }

  return ExamRepository.getStudentResultSummaries({
    examSessionId: filters.examSessionId,
    studentId,
    semesterId: filters.semesterId,
    programmeId: filters.programmeId,
    subjectId: filters.subjectId,
    isStudentViewer: restrictToPublished,
  }, facultyScope ?? scope.data ?? undefined) as Promise<Result<unknown[]>>;
}

export async function amendPublishedMarkAction(dto: {
  entryId: string;
  newScore: number;
  reason: string;
}): Promise<Result<unknown>> {
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const entry = await prisma.studentAssessmentEntry.findUnique({ where: { id: dto.entryId }, select: { componentId: true, studentId: true } });
    if (!entry || !(await requireScopedComponent(guard.data, entry.componentId)).success ||
      !(await requireScopedStudent(guard.data, entry.studentId)).success) return scopeDenied();
  }
  return ExamRepository.amendPublishedMark({
    entryId: dto.entryId,
    newScore: dto.newScore,
    reason: dto.reason,
    revisedById: guard.data.id,
  });
}

// ============================================================================
// MILESTONE 2C: DIVISION-LEVEL ASSESSMENT & LIFECYCLE ACTIONS
// ============================================================================

import {
  AssessmentDivisionService,
  MarkEntryPayload,
  MarkAdjustmentPayload,
} from "@/lib/services/assessmentDivisionService";
import {
  AssessmentDivisionRepository,
  FacultyAssessmentCardDTO,
} from "@/lib/dal/assessmentDivisionRepository";
import { hasPermission } from "@/lib/auth/roles";

export async function getFacultyAssessmentAssignmentsAction(): Promise<Result<FacultyAssessmentCardDTO[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  let staffId = user.staffId;
  if (!staffId) {
    if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN") {
      const firstStaff = await prisma.staff.findFirst({ select: { id: true } });
      if (firstStaff) staffId = firstStaff.id;
    }
  }

  if (!staffId) {
    return {
      success: false,
      error: "User account is not linked to an academic staff record",
      code: "UNLINKED_STAFF",
    };
  }

  return AssessmentDivisionRepository.getFacultyAssessmentCards(staffId);
}

export async function getDivisionRosterAction(componentId: string, divisionId: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (!(await requireScopedComponent(guard.data, componentId, divisionId)).success) return scopeDenied();
  return AssessmentDivisionService.getDivisionRoster(componentId, divisionId, guard.data);
}

export async function saveDivisionDraftMarksAction(dto: {
  componentId: string;
  divisionId: string;
  expectedVersion: number;
  entries: MarkEntryPayload[];
  idempotencyKey?: string;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedComponent(guard.data, dto.componentId, dto.divisionId)).success ||
    !(await scopedMarkEntries(guard.data, dto.entries)).success) return scopeDenied();
  return AssessmentDivisionService.saveDraftMarks({
    ...dto,
    user: guard.data,
  });
}

export async function submitDivisionMarksAction(dto: {
  componentId: string;
  divisionId: string;
  expectedVersion: number;
  entries: MarkEntryPayload[];
  idempotencyKey: string;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedComponent(guard.data, dto.componentId, dto.divisionId)).success ||
    !(await scopedMarkEntries(guard.data, dto.entries)).success) return scopeDenied();
  return AssessmentDivisionService.submitDivisionMarks({
    ...dto,
    user: guard.data,
  });
}

export async function moderateDivisionMarksAction(dto: {
  componentId: string;
  divisionId: string;
  expectedVersion: number;
  adjustments: MarkAdjustmentPayload[];
  reason: string;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedComponent(guard.data, dto.componentId, dto.divisionId)).success) return scopeDenied();
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(guard.data);
    if (!scope.success || !scope.data) return scopeDenied();
    const entries = await prisma.studentAssessmentEntry.findMany({
      where: { id: { in: dto.adjustments.map(a => a.entryId) }, componentId: dto.componentId },
      select: { id: true, studentId: true },
    });
    if (entries.length !== new Set(dto.adjustments.map(a => a.entryId)).size ||
      entries.some(e => !scope.data!.studentIds.includes(e.studentId))) return scopeDenied();
  }
  return AssessmentDivisionService.moderateDivisionMarks({
    ...dto,
    user: guard.data,
  });
}

export async function approveDivisionBatchAction(dto: {
  componentId: string;
  divisionId: string;
  expectedVersion: number;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedComponent(guard.data, dto.componentId, dto.divisionId)).success) return scopeDenied();
  return AssessmentDivisionService.approveDivisionBatch({
    ...dto,
    user: guard.data,
  });
}

export async function reopenDivisionBatchAction(dto: {
  componentId: string;
  divisionId: string;
  expectedVersion: number;
  reason: string;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedComponent(guard.data, dto.componentId, dto.divisionId)).success) return scopeDenied();
  return AssessmentDivisionService.reopenDivisionBatch({
    ...dto,
    user: guard.data,
  });
}

export async function getDivisionSubmissionsForSessionAction(examSessionId: string, divisionId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (!(await requireScopedExamSession(guard.data, examSessionId)).success) return scopeDenied();
  return AssessmentDivisionRepository.getSubmissionsForSession(examSessionId, divisionId);
}

export async function getAdministrativeSubmissionsOverviewAction(filters?: {
  examSessionId?: string;
  programmeId?: string;
  semesterId?: string;
  subjectId?: string;
  divisionId?: string;
  status?: string;
}) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!hasPermission(guard.data.role, "MODERATE_MARKS") && !hasPermission(guard.data.role, "MANAGE_EXAMS")) {
    return {
      success: false,
      error: "Unauthorized: MODERATE_MARKS or MANAGE_EXAMS permission required",
      code: "FORBIDDEN",
    };
  }
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(guard.data);
    if (!scope.success || !scope.data) return scopeDenied();
    return AssessmentDivisionRepository.getAdministrativeSubmissionsOverview(filters, scope.data);
  }
  return AssessmentDivisionRepository.getAdministrativeSubmissionsOverview(filters);
}

async function scopedMarkEntries(user: import("@/lib/auth/session").AuthenticatedUser, entries: Array<{ studentId: string }>) {
  const scope = await getProgrammeScope(user);
  if (!scope.success || (scope.data && entries.some(e => !scope.data!.studentIds.includes(e.studentId)))) return scopeDenied();
  return { success: true };
}

