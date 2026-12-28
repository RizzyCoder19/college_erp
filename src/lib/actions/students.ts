"use server";

import prisma from "@/lib/db";
import {
  StudentRepository,
  CreateStudentDTO,
  UpdateStudentDTO,
  StudentFilterParams,
  StudentWithEnrolment,
  StudentDossier360Data,
  validateEnrolmentPlacement,
  EnrolmentPlacementValidationParams,
  CohortProgressionPreviewData,
  ExecuteCohortProgressionParams,
  CohortProgressionResult,
} from "@/lib/dal/studentRepository";
import { requirePermission } from "@/lib/auth/guards";
import { getProgrammeScope, requireScopedStudent, requireScopedProgramme, scopeDenied } from "@/lib/auth/programmeScope";
import { Result } from "@/lib/dal/types";
import {
  AcademicProgressionService,
  StudentSelfProgressionDTO,
} from "@/lib/services/academicProgressionService";

export async function getStudentsAction(params?: StudentFilterParams) {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "ACADEMIC_ADMIN") {
    const scope = await getProgrammeScope(user);
    if (!scope.success || !scope.data) return scopeDenied();
    // Strip all client-supplied authorization filters.
    const { search, programmeId, status, page, pageSize } = params || {};
    return StudentRepository.getStudents({ search, programmeId, status, page, pageSize,
      scopedStudentIds: scope.data.studentIds, scopedProgrammeIds: scope.data.programmeIds });
  }

  // Record-level authorization enforcement:
  // 1. STUDENT_VIEWER: Can only retrieve their own student record
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) {
      return {
        success: true,
        data: { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 },
      };
    }
    return StudentRepository.getStudents({
      search: params?.search, programmeId: params?.programmeId, status: params?.status,
      page: params?.page, pageSize: params?.pageSize,
      allowedStudentIds: [user.studentId],
    });
  }

  // 2. FACULTY_MEMBER: Can only retrieve students in their assigned teaching cohorts (divisions)
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return {
        success: true,
        data: { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 },
      };
    }
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      select: { divisionId: true },
    });
    const assignedDivisionIds = assignments
      .map((a) => a.divisionId)
      .filter((id): id is string => Boolean(id));

    if (assignedDivisionIds.length === 0) {
      return {
        success: true,
        data: { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 },
      };
    }

    return StudentRepository.getStudents({
      search: params?.search, programmeId: params?.programmeId, status: params?.status,
      page: params?.page, pageSize: params?.pageSize,
      allowedDivisionIds: assignedDivisionIds,
    });
  }

  // 3. ACADEMIC_ADMIN and SYSTEM_ADMIN: Full institutional access
  return StudentRepository.getStudents(params);
}

export async function getStudentByIdAction(id: string) {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "ACADEMIC_ADMIN") {
    const target = await requireScopedStudent(user, id);
    if (!target.success || !target.data) return scopeDenied();
    const scope = await getProgrammeScope(user);
    if (!scope.success || !scope.data) return scopeDenied();
    return StudentRepository.getStudentById(target.data, scope.data.programmeIds);
  }

  // Record-level authorization enforcement:
  // 1. STUDENT_VIEWER: Can ONLY view their own dossier
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId || user.studentId !== id) {
      return {
        success: false,
        error: "Access denied. You may only inspect your own student dossier.",
        code: "FORBIDDEN",
      };
    }
    return StudentRepository.getStudentById(id);
  }

  // 2. FACULTY_MEMBER: Can ONLY view students enrolled in assigned cohorts
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return {
        success: false,
        error: "Access denied. Faculty member profile is unlinked from staff master.",
        code: "FORBIDDEN",
      };
    }
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      select: { divisionId: true },
    });
    const assignedDivisionIds = assignments
      .map((a) => a.divisionId)
      .filter((d): d is string => Boolean(d));

    const studentEnrolment = await prisma.enrolment.findFirst({
      where: {
        studentId: id,
        divisionId: { in: assignedDivisionIds },
      },
    });

    if (!studentEnrolment) {
      return {
        success: false,
        error: "Access denied. Student is not enrolled in your assigned instructional cohorts.",
        code: "FORBIDDEN",
      };
    }
    return StudentRepository.getStudentById(id, undefined, assignedDivisionIds);
  }

  // 3. ACADEMIC_ADMIN and SYSTEM_ADMIN: Full institutional access
  return StudentRepository.getStudentById(id);
}

export async function getStudentDossierAction(
  id: string,
  academicYearCode?: string
): Promise<Result<StudentDossier360Data>> {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role === "ACADEMIC_ADMIN") {
    const target = await requireScopedStudent(user, id);
    const scope = await getProgrammeScope(user);
    if (!target.success || !target.data || !scope.success || !scope.data) return scopeDenied();
    return StudentRepository.getStudentDossier360(target.data, { academicYearCode, programmeScope: scope.data });
  }

  // Resolve target student ID first (handles UUID, PRN, or rollNumber in URL)
  let student = await prisma.student.findUnique({
    where: { id },
    select: { id: true, prn: true, rollNumber: true },
  });
  if (!student) {
    student = await prisma.student.findFirst({
      where: {
        OR: [{ prn: id }, { rollNumber: id }],
      },
      select: { id: true, prn: true, rollNumber: true },
    });
  }

  if (!student) {
    return {
      success: false,
      error: `Student record '${id}' was not found in institutional database.`,
      code: "NOT_FOUND",
    };
  }

  const resolvedId = student.id;

  // Record-level authorization enforcement:
  // 1. STUDENT_VIEWER: Can ONLY view their own dossier and PUBLISHED exam results only
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId || user.studentId !== resolvedId) {
      return {
        success: false,
        error: "Access denied. You may only inspect your own student dossier.",
        code: "FORBIDDEN",
      };
    }
    return StudentRepository.getStudentDossier360(resolvedId, {
      academicYearCode,
      publishedExamsOnly: true,
    });
  }

  // 2. FACULTY_MEMBER: Can ONLY view students enrolled in assigned cohorts (and published exams only)
  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId) {
      return {
        success: false,
        error: "Access denied. Faculty member profile is unlinked from staff master.",
        code: "FORBIDDEN",
      };
    }
    const assignments = await prisma.teachingAssignment.findMany({
      where: { staffId: user.staffId },
      select: { divisionId: true },
    });
    const assignedDivisionIds = assignments
      .map((a) => a.divisionId)
      .filter((d): d is string => Boolean(d));

    const studentEnrolment = await prisma.enrolment.findFirst({
      where: {
        studentId: resolvedId,
        divisionId: { in: assignedDivisionIds },
      },
    });

    if (!studentEnrolment) {
      return {
        success: false,
        error: "Access denied. Student is not enrolled in your assigned instructional cohorts.",
        code: "FORBIDDEN",
      };
    }
    return StudentRepository.getStudentDossier360(resolvedId, {
      academicYearCode,
      publishedExamsOnly: true,
      facultyDivisionIds: assignedDivisionIds,
    });
  }

  // 3. ACADEMIC_ADMIN and SYSTEM_ADMIN: Full institutional access
  return StudentRepository.getStudentDossier360(resolvedId, { academicYearCode });
}


export async function createStudentAction(dto: CreateStudentDTO) {
  const guard = await requirePermission("WRITE_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await requireScopedProgramme(guard.data, dto.programmeId);
  if (!scope.success) return scope as Result<never>;
  return StudentRepository.createStudentWithEnrolment(dto);
}

export async function updateStudentAction(id: string, data: UpdateStudentDTO): Promise<Result<StudentWithEnrolment>> {
  const guard = await requirePermission("WRITE_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const target = await requireScopedStudent(guard.data, id);
  if (!target.success || !target.data) return scopeDenied();
  if (guard.data.role === "ACADEMIC_ADMIN") {
    const active = await prisma.enrolment.findMany({ where: { studentId: target.data, status: "ENROLLED",
      academicYear: { isCurrent: true, status: "ACTIVE" } }, select: { programmeId: true, semesterId: true,
      divisionId: true, academicYearId: true }, take: 2 });
    if (active.length !== 1 || (["programmeId", "semesterId", "divisionId", "academicYearId"] as const)
      .some(key => data[key] !== undefined && data[key] !== active[0][key])) return scopeDenied();
    const { programmeId, semesterId, divisionId, academicYearId, ...profile } = data;
    void programmeId; void semesterId; void divisionId; void academicYearId;
    const updated = await StudentRepository.updateStudent(target.data, profile);
    if (!updated.success) return updated;
    const scope = await getProgrammeScope(guard.data);
    if (!scope.success || !scope.data) return scopeDenied();
    return StudentRepository.getStudentById(target.data, scope.data.programmeIds);
  }
  return StudentRepository.updateStudent(target.data, data);
}

export async function deleteStudentAction(id: string) {
  const guard = await requirePermission("DELETE_STUDENTS");
  if (!guard.success) return guard as Result<never>;
  return StudentRepository.deleteStudent(id);
}

export async function validateEnrolmentPlacementAction(params: EnrolmentPlacementValidationParams) {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await requireScopedProgramme(guard.data, params.programmeId);
  if (!scope.success) return scope as Result<never>;
  return validateEnrolmentPlacement(params);
}

export async function diagnoseEnrolmentIntegrityAction() {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return StudentRepository.diagnoseEnrolmentIntegrity();
}

export async function previewCohortProgressionAction(params: {
  programmeId: string;
  semesterId: string;
  divisionId?: string;
  academicYearId: string;
}): Promise<Result<CohortProgressionPreviewData>> {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    return {
      success: false,
      error: "Access denied. Only institutional administrators may preview cohort progressions.",
      code: "FORBIDDEN",
    };
  }

  const scope = await requireScopedProgramme(user, params.programmeId);
  if (!scope.success) return scope as Result<never>;

  return StudentRepository.previewCohortProgression(params);
}

export async function executeCohortProgressionAction(
  params: ExecuteCohortProgressionParams
): Promise<Result<CohortProgressionResult>> {
  const guard = await requirePermission("WRITE_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    return {
      success: false,
      error: "Access denied. Only institutional administrators may execute cohort progressions.",
      code: "FORBIDDEN",
    };
  }

  const scope = await getProgrammeScope(user);
  if (!scope.success) return scope as Result<never>;
  if (scope.data) {
    const destination = await prisma.semester.findUnique({ where: { id: params.destinationSemesterId }, select: { programmeId: true } });
    const source = await prisma.semester.findUnique({ where: { id: params.sourceSemesterId }, select: { programmeId: true } });
    if (!source || !destination || !scope.data.programmeIds.includes(source.programmeId) ||
      !scope.data.programmeIds.includes(destination.programmeId) ||
      params.studentIds.some(id => !scope.data!.studentIds.includes(id))) return scopeDenied();
  }
  return StudentRepository.executeCohortProgression(params);
}

export async function progressSingleStudentAction(params: {
  studentId: string;
  destinationAcademicYearId: string;
  destinationSemesterId: string;
  destinationDivisionId: string;
}): Promise<Result<StudentWithEnrolment>> {
  const guard = await requirePermission("WRITE_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    return {
      success: false,
      error: "Access denied. Only institutional administrators may progress student semesters.",
      code: "FORBIDDEN",
    };
  }

  const target = await requireScopedStudent(user, params.studentId);
  if (!target.success || !target.data) return scopeDenied();
  const scope = await getProgrammeScope(user);
  if (!scope.success) return scope as Result<never>;
  if (scope.data) {
    const dest = await prisma.semester.findUnique({ where: { id: params.destinationSemesterId }, select: { programmeId: true } });
    if (!dest || !scope.data.programmeIds.includes(dest.programmeId)) return scopeDenied();
  }
  return StudentRepository.progressSingleStudent({ ...params, studentId: target.data });
}

export async function transferStudentDivisionAction(params: {
  enrolmentId: string;
  targetDivisionId: string;
  reason: string;
}): Promise<Result<{ enrolmentId: string; newDivisionName: string }>> {
  const guard = await requirePermission("WRITE_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
    return {
      success: false,
      error: "Access denied. Division transfers require administrative authority.",
      code: "FORBIDDEN",
    };
  }

  const enrolment = await prisma.enrolment.findUnique({ where: { id: params.enrolmentId }, select: { studentId: true } });
  if (!enrolment) return scopeDenied();
  const target = await requireScopedStudent(user, enrolment.studentId);
  if (!target.success) return scopeDenied();
  return AcademicProgressionService.transferStudentDivision({
    enrolmentId: params.enrolmentId,
    targetDivisionId: params.targetDivisionId,
    actorUserId: user.id,
    actorRole: user.role,
    reason: params.reason,
  });
}

export async function getStudentProgressionStatusAction(
  studentId: string
): Promise<Result<StudentSelfProgressionDTO>> {
  const guard = await requirePermission("READ_STUDENTS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;
  if (user.role === "ACADEMIC_ADMIN") {
    const target = await requireScopedStudent(user, studentId);
    if (!target.success || !target.data) return scopeDenied();
    studentId = target.data;
  }

  // Student viewers may only inspect their own progression status
  if (user.role === "STUDENT_VIEWER" && user.studentId !== studentId) {
    return {
      success: false,
      error: "Access denied. You may only view your own progression status.",
      code: "FORBIDDEN",
    };
  }

  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();
  return AcademicProgressionService.getStudentSelfProgression(studentId, scope.data?.programmeIds);
}

