"use server";

import {
  AttendanceRepository,
  RecordAttendanceSessionDTO,
  AttendanceFilter,
} from "@/lib/dal/attendanceRepository";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import prisma from "@/lib/db";
import { getProgrammeScope, requireScopedSemester, requireScopedSession, requireScopedStudent, scopeDenied } from "@/lib/auth/programmeScope";
import { resolveViewingAcademicYear } from "@/lib/auth/academicYearContext";

export async function getCohortForSessionAction(
  semesterId: string,
  divisionId?: string | null,
  academicYearId?: string | null
): Promise<Result<unknown[]>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success || !(await requireScopedSemester(guard.data, semesterId)).success) return scopeDenied();
  if (guard.data.role === "FACULTY_MEMBER") {
    if (!guard.data.staffId || !(await prisma.teachingAssignment.findFirst({ where: {
      staffId: guard.data.staffId, subject: { semesterId },
      OR: [{ divisionId: null }, { divisionId: divisionId ?? null }],
      ...(academicYearId ? { AND: [{ OR: [{ academicYearId: null }, { academicYearId }] }] } : {}),
    }, select: { id: true } }))) return scopeDenied();
  }

  const resolvedYear = await resolveViewingAcademicYear(academicYearId);
  if (academicYearId && !resolvedYear) {
    return { success: false, error: "Referenced academic year does not exist.", code: "INVALID_ACADEMIC_YEAR" };
  }
  return AttendanceRepository.getCohortForSession(semesterId, divisionId, scope.data ?? undefined, resolvedYear?.id ?? null);
}

export async function recordAttendanceSessionAction(dto: Omit<RecordAttendanceSessionDTO, "recordedById">): Promise<Result<unknown>> {
  const guard = await requirePermission("RECORD_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "ACADEMIC_ADMIN") {
    if (!(await requireScopedSemester(user, dto.semesterId)).success) return scopeDenied();
    const scope = await getProgrammeScope(user);
    const subject = await prisma.subject.findUnique({ where: { id: dto.subjectId }, select: { semesterId: true } });
    const division = dto.divisionId ? await prisma.division.findUnique({ where: { id: dto.divisionId }, select: { semesterId: true } }) : null;
    if (!scope.success || !scope.data || subject?.semesterId !== dto.semesterId ||
      (dto.divisionId && division?.semesterId !== dto.semesterId) ||
      dto.records.some(r => !scope.data!.studentIds.includes(r.studentId))) return scopeDenied();
  }

  // Row-level authorization: Faculty can ONLY record attendance for classes they are assigned to
  // (never trust client-supplied dto.facultyId as proof of authority).
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return {
        success: false,
        error: "Access denied. Your faculty account is not linked to an institutional staff profile.",
        code: "UNLINKED_STAFF_ACCOUNT",
      };
    }

    const [subject, division] = await Promise.all([
      prisma.subject.findUnique({ where: { id: dto.subjectId }, select: { semesterId: true } }),
      dto.divisionId
        ? prisma.division.findUnique({ where: { id: dto.divisionId }, select: { semesterId: true } })
        : Promise.resolve(null),
    ]);
    if (!subject || subject.semesterId !== dto.semesterId) return scopeDenied();
    if (dto.divisionId && (!division || division.semesterId !== dto.semesterId)) return scopeDenied();

    const assignment = await prisma.teachingAssignment.findFirst({
      where: {
        staffId: user.staffId,
        subjectId: dto.subjectId,
        AND: [
          { OR: [{ divisionId: null }, { divisionId: dto.divisionId || null }] },
          ...(dto.academicYearId
            ? [{ OR: [{ academicYearId: null }, { academicYearId: dto.academicYearId }] }]
            : []),
        ],
      },
    });

    if (!assignment) {
      return {
        success: false,
        error: "Access denied: Faculty members cannot record attendance for unassigned classes without explicit administrative authorization.",
        code: "UNASSIGNED_CLASS_ACCESS_DENIED",
      };
    }
  }

  const payload: RecordAttendanceSessionDTO = {
    ...dto,
    // Derive authoritative facultyId from session when caller is FACULTY_MEMBER
    facultyId: user.role === "FACULTY_MEMBER" && user.staffId ? user.staffId : dto.facultyId,
    recordedById: user.id,
  };

  return AttendanceRepository.recordAttendanceSession(payload);
}

export async function amendAttendanceRecordAction(
  recordId: string,
  newStatus: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED",
  remarks?: string
): Promise<Result<unknown>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (!remarks || !remarks.trim()) {
    return {
      success: false,
      error: "A mandatory justification or amendment reason must be provided.",
      code: "REASON_REQUIRED",
    };
  }

  const record = await prisma.attendanceRecord.findUnique({
    where: { id: recordId },
    include: { session: true },
  });

  if (!record) {
    return { success: false, error: "Attendance record not found.", code: "NOT_FOUND" };
  }
  if (!(await requireScopedSession(user, record.sessionId)).success ||
    !(await requireScopedStudent(user, record.studentId)).success) return scopeDenied();

  // Finalized records require administrative authorization (SYSTEM_ADMIN or ACADEMIC_ADMIN)
  if (record.session.status === "FINALIZED") {
    const adminCheck = await requirePermission("EDIT_FINALIZED_ATTENDANCE");
    if (!adminCheck.success) {
      return {
        success: false,
        error: "Access denied: Modifying a finalized attendance ledger entry requires administrative authorization.",
        code: "FINALIZED_RECORD_LOCKED",
      };
    }
  } else {
    // Draft session records can be amended by assigned faculty or admin
    const recCheck = await requirePermission("RECORD_ATTENDANCE");
    if (!recCheck.success) return recCheck as Result<never>;

    if (user.role === "FACULTY_MEMBER") {
      if (record.session.facultyId !== user.staffId) {
        return {
          success: false,
          error: "Access denied: You are not authorized to amend attendance for another faculty member's session.",
          code: "UNAUTHORIZED_FACULTY_AMEND",
        };
      }
    }
  }

  return AttendanceRepository.amendAttendanceRecord(recordId, newStatus, remarks, user.id);
}

export async function finalizeAttendanceSessionAction(sessionId: string): Promise<Result<unknown>> {
  const guard = await requirePermission("RECORD_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (!(await requireScopedSession(user, sessionId)).success) return scopeDenied();

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
  });

  if (!session) {
    return { success: false, error: "Attendance session not found.", code: "NOT_FOUND" };
  }

  if (user.role === "FACULTY_MEMBER" && session.facultyId !== user.staffId) {
    return {
      success: false,
      error: "Access denied: You cannot finalize attendance for another faculty member's session.",
      code: "FORBIDDEN",
    };
  }

  return AttendanceRepository.finalizeSession(sessionId, user.id);
}

export async function getAttendanceSessionsAction(filter: AttendanceFilter = {}): Promise<Result<unknown[]>> {
  const guard = await requirePermission("VIEW_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "STUDENT_VIEWER") return scopeDenied();
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) return scopeDenied();
    filter = { ...filter, facultyId: user.staffId };
  }

  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  if (filter.studentId && scope.data && !scope.data.studentIds.includes(filter.studentId)) return scopeDenied();
  return AttendanceRepository.getAttendanceSessions(filter, scope.data ?? undefined);
}

export async function getSessionDetailsAction(sessionId: string): Promise<Result<unknown>> {
  const guard = await requirePermission("VIEW_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;
  // Prevent STUDENT_VIEWER from retrieving full-class attendance sheets and staff emails
  if (guard.data.role === "STUDENT_VIEWER") return scopeDenied();
  if (guard.data.role === "FACULTY_MEMBER") {
    if (!guard.data.staffId || !(await prisma.attendanceSession.findFirst({
      where: { id: sessionId, facultyId: guard.data.staffId }, select: { id: true },
    }))) return scopeDenied();
  }
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success || !(await requireScopedSession(guard.data, sessionId)).success) return scopeDenied();
  return AttendanceRepository.getSessionDetails(sessionId, scope.data ?? undefined);
}

export async function getAttendanceSummaryAction(filter: AttendanceFilter = {}): Promise<Result<unknown>> {
  const guard = await requirePermission("VIEW_ATTENDANCE");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) return scopeDenied();
    filter = { ...filter, facultyId: user.staffId };
  }

  // Row-level scope: if student viewer, restrict to their own studentId
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) {
      return { success: false, error: "Student profile is not linked.", code: "UNLINKED_STUDENT" };
    }
    filter.studentId = user.studentId;
  }

  const scope = await getProgrammeScope(user);
  if (!scope.success || (scope.data && filter.studentId && !scope.data.studentIds.includes(filter.studentId))) return scopeDenied();
  return AttendanceRepository.getAttendanceSummary(filter, scope.data ?? undefined);
}
