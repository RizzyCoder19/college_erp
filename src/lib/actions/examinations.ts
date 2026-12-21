"use server";

import {
  ExamRepository,
  CreateExamSessionDTO,
  CreateAssessmentComponentDTO,
  MarkEntryDTO,
} from "@/lib/dal/examRepository";
import {
  ResultCompilationService,
  ResultCompilationPolicy,
  SessionCompilationReadinessDTO,
  CompilationResultDTO,
} from "@/lib/services/resultCompilationService";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { PolicyRepository } from "@/lib/dal/policyRepository";
import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";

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
  if (!guard.success) return guard as Result<never>;
  return ExamRepository.getExamSessions(academicYearId) as Promise<Result<ExamSessionActionItem[]>>;
}

export async function getExamSessionByIdAction(id: string): Promise<Result<ExamSessionActionItem | null>> {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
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
  return ExamRepository.updateExamSessionStatus(id, status, guard.data.id) as Promise<Result<ExamSessionActionItem>>;
}

export async function createAssessmentComponentAction(dto: CreateAssessmentComponentDTO): Promise<Result<AssessmentComponentActionItem>> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success) return guard as Result<never>;
  return ExamRepository.createAssessmentComponent(dto) as Promise<Result<AssessmentComponentActionItem>>;
}

export async function getComponentsForSessionAction(examSessionId: string, subjectId?: string): Promise<Result<AssessmentComponentActionItem[]>> {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
  return ExamRepository.getComponentsForSession(examSessionId, subjectId) as Promise<Result<AssessmentComponentActionItem[]>>;
}

export async function getExamRosterForComponentAction(componentId: string): Promise<Result<ExamRosterActionResult>> {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
  return ExamRepository.getExamRosterForComponent(componentId) as Promise<Result<ExamRosterActionResult>>;
}

export async function recordStudentMarksAction(dto: {
  componentId: string;
  entries: MarkEntryDTO[];
}): Promise<Result<{ count: number }>> {
  const guard = await requirePermission("ENTER_MARKS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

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

export async function publishSessionResultsAction(
  examSessionId: string,
  semesterId: string,
  policy?: ResultCompilationPolicy
): Promise<Result<{ publishedAt: Date; count?: number }>> {
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return ResultCompilationService.publishSemesterResults({
    examSessionId,
    semesterId,
    publishedById: guard.data.id,
    userRole: guard.data.role,
    policy,
  });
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

  return ExamRepository.getStudentResultSummaries({
    examSessionId: filters.examSessionId,
    studentId,
    semesterId: filters.semesterId,
    programmeId: filters.programmeId,
    subjectId: filters.subjectId,
    isStudentViewer,
  }) as Promise<Result<unknown[]>>;
}

export async function amendPublishedMarkAction(dto: {
  entryId: string;
  newScore: number;
  reason: string;
}): Promise<Result<unknown>> {
  const guard = await requirePermission("PUBLISH_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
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
  return AssessmentDivisionService.reopenDivisionBatch({
    ...dto,
    user: guard.data,
  });
}

export async function getDivisionSubmissionsForSessionAction(examSessionId: string, divisionId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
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
  return AssessmentDivisionRepository.getAdministrativeSubmissionsOverview(filters);
}

