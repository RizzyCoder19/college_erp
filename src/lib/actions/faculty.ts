"use server";

import prisma from "@/lib/db";
import { FacultyRepository, FacultyDossierData, CreateStaffDTO, UpdateStaffDTO, StaffFilterParams, StaffWithRelations } from "@/lib/dal/facultyRepository";
import { getCurrentUser, requirePermission } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/roles";
import { Result } from "@/lib/dal/types";

export async function getStaffAction(params?: StaffFilterParams) {
  const guard = await requirePermission("READ_FACULTY");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "FACULTY_MEMBER") {
    if (!guard.data.staffId) return { success: false as const, error: "Linked staff profile required.", code: "FORBIDDEN" };
    const row = await FacultyRepository.getStaffById(guard.data.staffId);
    if (!row.success || !row.data) return { success: false as const, error: row.error ?? "Staff profile not found.", code: row.code };
    return { success: true as const, data: { items: [row.data], total: 1, page: 1, pageSize: 1, totalPages: 1 } };
  }
  return FacultyRepository.getStaff(params);
}

export async function getStaffByIdAction(id: string) {
  const guard = await requirePermission("READ_FACULTY");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "FACULTY_MEMBER" && (!guard.data.staffId || guard.data.staffId !== id)) {
    return { success: false as const, error: "Access denied.", code: "FORBIDDEN" };
  }
  return FacultyRepository.getStaffById(id);
}

/**
 * Retrieves a faculty member's dedicated institutional dossier.
 * - Unauthenticated -> UNAUTHORIZED
 * - STUDENT_VIEWER -> FORBIDDEN (no access to private faculty dossiers)
 * - FACULTY_MEMBER -> strictly self-only (user.staffId === target staff.id)
 * - SYSTEM_ADMIN / ACADEMIC_ADMIN -> authorized institutional access
 */
export async function getFacultyDossierAction(
  id: string,
  academicYearCode?: string
): Promise<Result<FacultyDossierData>> {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  if (!id || typeof id !== "string" || !id.trim()) {
    return { success: false, error: "A valid faculty identifier is required.", code: "INVALID_ARGUMENT" };
  }

  if (user.role === "STUDENT_VIEWER") {
    return { success: false, error: "Access denied. Students cannot access faculty dossiers.", code: "FORBIDDEN" };
  }

  let target = await prisma.staff.findUnique({ where: { id: id.trim() }, select: { id: true } });
  if (!target) {
    target = await prisma.staff.findFirst({ where: { employeeId: id.trim() }, select: { id: true } });
  }
  if (!target) {
    // Do not leak existence details to unauthorized faculty callers
    if (user.role === "FACULTY_MEMBER") {
      return { success: false, error: "Access denied.", code: "FORBIDDEN" };
    }
    return { success: false, error: `Faculty record '${id}' was not found.`, code: "NOT_FOUND" };
  }

  if (user.role === "FACULTY_MEMBER") {
    if (!user.staffId || user.staffId !== target.id) {
      return {
        success: false,
        error: "Access denied. You may only view your own faculty profile.",
        code: "FORBIDDEN",
      };
    }
    return FacultyRepository.getFacultyDossier(target.id, { academicYearCode });
  }

  if (!hasPermission(user.role, "READ_FACULTY")) {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }

  return FacultyRepository.getFacultyDossier(target.id, { academicYearCode });
}

export async function createStaffAction(dto: CreateStaffDTO) {
  const guard = await requirePermission("WRITE_FACULTY");
  if (!guard.success) return guard as Result<never>;
  return FacultyRepository.createStaff(dto);
}

export async function updateStaffAction(id: string, data: UpdateStaffDTO): Promise<Result<StaffWithRelations>> {
  const guard = await requirePermission("WRITE_FACULTY");
  if (!guard.success) return guard as Result<never>;
  return FacultyRepository.updateStaff(id, data);
}

export async function assignTeachingSubjectAction(
  staffId: string,
  subjectId: string,
  divisionId?: string | null,
  weeklyHours?: number,
  academicYearId?: string | null
) {
  const guard = await requirePermission("WRITE_FACULTY");
  if (!guard.success) return guard as Result<never>;
  return FacultyRepository.assignTeachingSubject(staffId, subjectId, divisionId, weeklyHours, academicYearId);
}

export async function removeTeachingAssignmentAction(assignmentId: string) {
  const guard = await requirePermission("WRITE_FACULTY");
  if (!guard.success) return guard as Result<never>;
  return FacultyRepository.removeTeachingAssignment(assignmentId);
}

export async function deleteStaffAction(id: string) {
  const guard = await requirePermission("DELETE_FACULTY");
  if (!guard.success) return guard as Result<never>;
  return FacultyRepository.deleteStaff(id);
}
