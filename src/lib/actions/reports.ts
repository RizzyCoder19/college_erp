"use server";

import prisma from "@/lib/db";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import type { AuthenticatedUser } from "@/lib/auth/session";
import { getProgrammeScope, scopeDenied } from "@/lib/auth/programmeScope";
import {
  ReportsRepository,
  ReportFilterOptions,
  ReportFilterParams,
  ReportAccessScope,
  AttendanceSummaryItem,
  StudentAttendanceRegisterItem,
  ExamResultReportItem,
  FinanceCollectionReportData,
  DefaulterReportItem,
  ProgrammeEnrolmentReportItem,
  FacultyWorkloadReportData,
  PlacementSummaryReportData,
} from "@/lib/dal/reportsRepository";
import { Result } from "@/lib/dal/types";

const ALLOWED_FILTER_KEYS = new Set([
  "academicYearId",
  "programmeId",
  "semesterId",
  "divisionId",
  "examSessionId",
]);

function sanitizeReportFilters(
  raw: unknown
): Result<{ filters: ReportFilterParams; requestedStudentId?: string }> {
  if (raw === undefined || raw === null) {
    return { success: true, data: { filters: {} } };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return {
      success: false,
      error: "Invalid report filter payload.",
      code: "VALIDATION_ERROR",
    };
  }

  const record = raw as Record<string, unknown>;
  const filters: ReportFilterParams = {};
  let requestedStudentId: string | undefined;

  if (record.studentId !== undefined && record.studentId !== null && record.studentId !== "") {
    if (typeof record.studentId !== "string") {
      return { success: false, error: "Invalid studentId filter.", code: "VALIDATION_ERROR" };
    }
    requestedStudentId = record.studentId.trim();
  }

  for (const key of ALLOWED_FILTER_KEYS) {
    const val = record[key];
    if (val === undefined || val === null) continue;
    if (typeof val !== "string") {
      return {
        success: false,
        error: `Invalid filter value for '${key}'.`,
        code: "VALIDATION_ERROR",
      };
    }
    const trimmed = val.trim();
    if (trimmed.length > 0) {
      filters[key as keyof ReportFilterParams] = trimmed;
    }
  }

  return { success: true, data: { filters, requestedStudentId } };
}

async function resolveReportAccessScope(
  user: AuthenticatedUser,
  filters: ReportFilterParams,
  requestedStudentId?: string
): Promise<Result<ReportAccessScope>> {
  if (user.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(user);
    if (!scope.success || !scope.data) return scopeDenied();
    if ((filters.programmeId && filters.programmeId !== "all" && !scope.data.programmeIds.includes(filters.programmeId)) ||
      (requestedStudentId && !scope.data.studentIds.includes(requestedStudentId))) return scopeDenied();
    return { success: true, data: { mode: "PROGRAMME_SCOPED", programmeScope: scope.data } };
  }
  if (user.role === "SYSTEM_ADMIN") {
    return { success: true, data: { mode: "INSTITUTION_WIDE" } };
  }

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return {
        success: false,
        error: "Access denied. Faculty profile is not linked to an institutional staff record.",
        code: "FORBIDDEN",
      };
    }

    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      include: {
        subject: {
          select: {
            id: true,
            semesterId: true,
            semester: { select: { programmeId: true } },
          },
        },
      },
    });

    const assignedPairs = assignments.map((a) => ({
      subjectId: a.subjectId,
      divisionId: a.divisionId,
      semesterId: a.subject.semesterId,
      programmeId: a.subject.semester.programmeId,
    }));

    const assignedDivisionIds = Array.from(
      new Set(assignments.map((a) => a.divisionId).filter((id): id is string => Boolean(id)))
    );
    const assignedSemesterIds = Array.from(
      new Set(assignments.map((a) => a.subject.semesterId))
    );
    const assignedProgrammeIds = Array.from(
      new Set(assignments.map((a) => a.subject.semester.programmeId))
    );
    const assignedSubjectIds = Array.from(new Set(assignments.map((a) => a.subjectId)));

    if (
      filters.divisionId &&
      filters.divisionId !== "all" &&
      !assignedDivisionIds.includes(filters.divisionId)
    ) {
      return {
        success: false,
        error: "Access denied. You are not assigned to the requested division.",
        code: "FORBIDDEN",
      };
    }

    if (
      filters.semesterId &&
      filters.semesterId !== "all" &&
      !assignedSemesterIds.includes(filters.semesterId)
    ) {
      return {
        success: false,
        error: "Access denied. You are not assigned to the requested semester.",
        code: "FORBIDDEN",
      };
    }

    if (
      filters.programmeId &&
      filters.programmeId !== "all" &&
      !assignedProgrammeIds.includes(filters.programmeId)
    ) {
      return {
        success: false,
        error: "Access denied. You are not assigned to the requested programme.",
        code: "FORBIDDEN",
      };
    }

    if (requestedStudentId) {
      const enrolledInAssignedDiv = await prisma.enrolment.findFirst({
        where: {
          studentId: requestedStudentId,
          divisionId: { in: assignedDivisionIds },
        },
        select: { id: true },
      });
      if (!enrolledInAssignedDiv) {
        return {
          success: false,
          error: "Access denied. Requested student is not in your assigned divisions.",
          code: "FORBIDDEN",
        };
      }
    }

    return {
      success: true,
      data: {
        mode: "FACULTY_SCOPED",
        staffId: user.staffId,
        assignedPairs,
        assignedDivisionIds,
        assignedSemesterIds,
        assignedProgrammeIds,
        assignedSubjectIds,
      },
    };
  }

  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) {
      return {
        success: false,
        error: "Access denied. Student account is not linked to an institutional student record.",
        code: "FORBIDDEN",
      };
    }

    if (requestedStudentId && requestedStudentId !== user.studentId) {
      return {
        success: false,
        error: "Access denied. You may only access your own academic records.",
        code: "FORBIDDEN",
      };
    }

    const enrolments = await prisma.enrolment.findMany({
      where: { studentId: user.studentId },
      select: { programmeId: true, semesterId: true, divisionId: true },
    });

    const studentDivisionIds = new Set(enrolments.map((e) => e.divisionId));
    const studentSemesterIds = new Set(enrolments.map((e) => e.semesterId));
    const studentProgrammeIds = new Set(enrolments.map((e) => e.programmeId));

    if (
      filters.divisionId &&
      filters.divisionId !== "all" &&
      !studentDivisionIds.has(filters.divisionId)
    ) {
      return {
        success: false,
        error: "Access denied. You may not query another division's records.",
        code: "FORBIDDEN",
      };
    }

    if (
      filters.semesterId &&
      filters.semesterId !== "all" &&
      !studentSemesterIds.has(filters.semesterId)
    ) {
      return {
        success: false,
        error: "Access denied. You may not query unrelated semester records.",
        code: "FORBIDDEN",
      };
    }

    if (
      filters.programmeId &&
      filters.programmeId !== "all" &&
      !studentProgrammeIds.has(filters.programmeId)
    ) {
      return {
        success: false,
        error: "Access denied. You may not query unrelated programme records.",
        code: "FORBIDDEN",
      };
    }

    return {
      success: true,
      data: {
        mode: "STUDENT_SELF",
        studentId: user.studentId,
        assignedDivisionIds: Array.from(studentDivisionIds),
        assignedSemesterIds: Array.from(studentSemesterIds),
        assignedProgrammeIds: Array.from(studentProgrammeIds),
      },
    };
  }

  return {
    success: false,
    error: "Access denied. Unrecognized role for report access.",
    code: "FORBIDDEN",
  };
}

/**
 * Retrieves filter options for reports module.
 */
export async function getReportFilterOptionsAction(): Promise<Result<ReportFilterOptions>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getFilterOptions(scope.data ?? undefined);
}

/**
 * Attendance summary by cohort, subject, and division.
 * Enforces institution-wide access for admins, teaching-assignment scope for faculty, and self-scope for students.
 */
export async function getAttendanceSummaryReportAction(
  filters: ReportFilterParams = {}
): Promise<Result<AttendanceSummaryItem[]>> {
  const guard = await requirePermission("VIEW_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;

  const sanitized = sanitizeReportFilters(filters);
  if (!sanitized.success || !sanitized.data) return sanitized as Result<never>;

  const scope = await resolveReportAccessScope(
    guard.data,
    sanitized.data.filters,
    sanitized.data.requestedStudentId
  );
  if (!scope.success || !scope.data) return scope as Result<never>;

  return ReportsRepository.getAttendanceSummaryReport(sanitized.data.filters, scope.data);
}

/**
 * Student attendance register with 75% University of Mumbai eligibility status.
 * Enforces institution-wide access for admins, teaching-assignment scope for faculty, and self-scope for students.
 */
export async function getStudentAttendanceRegisterAction(
  filters: ReportFilterParams = {}
): Promise<Result<StudentAttendanceRegisterItem[]>> {
  const guard = await requirePermission("VIEW_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;

  const sanitized = sanitizeReportFilters(filters);
  if (!sanitized.success || !sanitized.data) return sanitized as Result<never>;

  const scope = await resolveReportAccessScope(
    guard.data,
    sanitized.data.filters,
    sanitized.data.requestedStudentId
  );
  if (!scope.success || !scope.data) return scope as Result<never>;

  return ReportsRepository.getStudentAttendanceRegister(sanitized.data.filters, scope.data);
}

/**
 * Examination marks and published results report.
 * Enforces institution-wide access for admins, published cohort scope for faculty, and published self-scope for students.
 */
export async function getExamResultsReportAction(
  filters: ReportFilterParams = {}
): Promise<Result<ExamResultReportItem[]>> {
  const guard = await requirePermission("VIEW_RESULTS");
  if (!guard.success || !guard.data) return guard as Result<never>;

  const sanitized = sanitizeReportFilters(filters);
  if (!sanitized.success || !sanitized.data) return sanitized as Result<never>;

  const scope = await resolveReportAccessScope(
    guard.data,
    sanitized.data.filters,
    sanitized.data.requestedStudentId
  );
  if (!scope.success || !scope.data) return scope as Result<never>;

  return ReportsRepository.getExamResultsReport(sanitized.data.filters, scope.data);
}

/**
 * Fee collections and invoicing summary report with payment method distribution.
 */
export async function getFinanceCollectionReportAction(
  filters: ReportFilterParams = {}
): Promise<Result<FinanceCollectionReportData>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getFinanceCollectionReport(filters, scope.data ?? undefined);
}

/**
 * Outstanding dues and defaulter list.
 */
export async function getDefaultersReportAction(
  filters: ReportFilterParams = {}
): Promise<Result<DefaulterReportItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getDefaultersReport(filters, scope.data ?? undefined);
}

/**
 * Programme and enrolment demographic summary.
 */
export async function getProgrammeEnrolmentReportAction(
  filters: { academicYearId?: string } = {}
): Promise<Result<ProgrammeEnrolmentReportItem[]>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const sanitized = sanitizeReportFilters(filters);
  if (!sanitized.success || !sanitized.data) return sanitized as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getProgrammeEnrolmentReport(scope.data ?? undefined, {
    academicYearId: sanitized.data.filters.academicYearId,
  });
}

/**
 * Batch 3 (B2) / G.7.2: Authoritative TeachingAssignment workload summary report.
 * Renamed from getFacultyWorkloadReportAction to eliminate naming collision with
 * src/lib/actions/workloadActions.ts (which computes semester timetable workload).
 * - STUDENT_VIEWER: denied
 * - FACULTY_MEMBER: own assignments only
 * - ACADEMIC_ADMIN: provisional programme scope
 * - SYSTEM_ADMIN: institution-wide
 */
export async function getFacultyAssignmentWorkloadReportAction(
  filters: { academicYearId?: string } = {}
): Promise<Result<FacultyWorkloadReportData>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role === "STUDENT_VIEWER") {
    return scopeDenied();
  }
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return { success: false, error: "Faculty profile is not linked.", code: "UNLINKED_STAFF" };
    }
    return ReportsRepository.getFacultyWorkloadReport({
      academicYearId: filters.academicYearId,
      staffId: user.staffId,
    });
  }
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getFacultyWorkloadReport(
    { academicYearId: filters.academicYearId },
    scope.data ?? undefined
  );
}

/**
 * Batch 3 (B3): Placement summary report (admin & HOD only; scoped for HOD).
 */
export async function getPlacementSummaryReportAction(): Promise<
  Result<PlacementSummaryReportData>
> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    return scopeDenied();
  }
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  return ReportsRepository.getPlacementSummaryReport(scope.data ?? undefined);
}
