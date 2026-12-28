"use server";

import {
  AcademicRepository,
  CreateAcademicYearDTO,
  UpdateAcademicYearDTO,
  CreateDepartmentDTO,
  UpdateDepartmentDTO,
  CreateProgrammeDTO,
  UpdateProgrammeDTO,
  CreateSemesterDTO,
  UpdateSemesterDTO,
  CreateSubjectDTO,
  UpdateSubjectDTO,
  UpdateDivisionDTO,
} from "@/lib/dal/academicRepository";
import {
  AcademicLifecycleRepository,
  AcademicEntityStatus,
  AcademicEntityType,
  AcademicMasterAuditFilter,
} from "@/lib/dal/academicLifecycleRepository";
import { AcademicMasterService } from "@/lib/services/academicMasterService";
import { getUnmappedLegacyAcademicYearSummary } from "@/lib/auth/academicYearContext";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import { getProgrammeScope, requireScopedAcademicEntity, scopeDenied } from "@/lib/auth/programmeScope";

// =============================================================================
// READ ACTIONS (Authenticated)
// =============================================================================

export async function getUnmappedLegacyAcademicYearSummaryAction() {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success) return guard as Result<never>;
  return getUnmappedLegacyAcademicYearSummary();
}

export async function getAcademicYearsAction() {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
  return AcademicRepository.getAcademicYears();
}

export async function getCurrentAcademicYearAction() {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
  return AcademicRepository.getCurrentAcademicYear();
}

export async function getDepartmentsAction() {
  const guard = await requireAuth();
  if (!guard.success) return guard as Result<never>;
  return AcademicRepository.getDepartments();
}

export async function getProgrammesAction(departmentId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return AcademicRepository.getProgrammes(departmentId, scope.data ?? undefined);
}

export async function getProgrammeDetailsAction(programmeId: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success || !(await requireScopedAcademicEntity(guard.data, "Programme", programmeId)).success) return scopeDenied();
  return AcademicRepository.getProgrammeDetails(programmeId, scope.data ?? undefined);
}

export async function getSemestersAction(programmeId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return AcademicRepository.getSemesters(programmeId, scope.data ?? undefined);
}

export async function getSubjectsAction(semesterId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return AcademicRepository.getSubjects(semesterId, scope.data ?? undefined);
}

export async function getDivisionsAction(semesterId?: string) {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return AcademicRepository.getDivisions(semesterId, scope.data ?? undefined);
}

// =============================================================================
// ACADEMIC YEARS WRITE ACTIONS
// =============================================================================

export async function createAcademicYearAction(dto: CreateAcademicYearDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return AcademicMasterService.createAcademicYear(dto, guard.data);
}

export async function updateAcademicYearAction(id: string, dto: UpdateAcademicYearDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return AcademicMasterService.updateAcademicYear(id, dto, guard.data);
}

export async function setAcademicYearCurrentAction(id: string, isCurrent: boolean) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role !== "SYSTEM_ADMIN") {
    return {
      success: false,
      error: "Only the Principal (SYSTEM_ADMIN) may change the current institutional academic year.",
      code: "FORBIDDEN",
    } as Result<never>;
  }
  return AcademicMasterService.setAcademicYearCurrent(id, isCurrent, guard.data);
}

export async function deleteAcademicYearAction(id: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteAcademicYear(id, guard.data);
}

// =============================================================================
// DEPARTMENTS WRITE ACTIONS
// =============================================================================

export async function createDepartmentAction(dto: CreateDepartmentDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return AcademicMasterService.createDepartment(dto, guard.data);
}

export async function updateDepartmentAction(id: string, dto: UpdateDepartmentDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return AcademicMasterService.updateDepartment(id, dto, guard.data);
}

export async function deleteDepartmentAction(id: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteDepartment(id, guard.data);
}

// =============================================================================
// PROGRAMMES WRITE ACTIONS
// =============================================================================

export async function createProgrammeAction(dto: CreateProgrammeDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (guard.data.role === "ACADEMIC_ADMIN") return scopeDenied();
  return AcademicMasterService.createProgramme(dto, guard.data);
}

export async function updateProgrammeAction(id: string, dto: UpdateProgrammeDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Programme", id)).success ||
    (guard.data.role === "ACADEMIC_ADMIN" && dto.code !== undefined)) return scopeDenied();
  return AcademicMasterService.updateProgramme(id, dto, guard.data);
}

export async function deleteProgrammeAction(id: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteProgramme(id, guard.data);
}

// =============================================================================
// SEMESTERS WRITE ACTIONS
// =============================================================================

export async function createSemesterAction(dto: CreateSemesterDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Programme", dto.programmeId)).success) return scopeDenied();
  return AcademicMasterService.createSemester(dto, guard.data);
}

export async function updateSemesterAction(id: string, dto: UpdateSemesterDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Semester", id)).success) return scopeDenied();
  return AcademicMasterService.updateSemester(id, dto, guard.data);
}

export async function deleteSemesterAction(id: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteSemester(id, guard.data);
}

// =============================================================================
// SUBJECTS WRITE ACTIONS
// =============================================================================

export async function createSubjectAction(dto: CreateSubjectDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Semester", dto.semesterId)).success) return scopeDenied();
  return AcademicMasterService.createSubject(dto, guard.data);
}

export async function updateSubjectAction(id: string, dto: UpdateSubjectDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Subject", id)).success ||
    (dto.semesterId && !(await requireScopedAcademicEntity(guard.data, "Semester", dto.semesterId)).success)) return scopeDenied();
  return AcademicMasterService.updateSubject(id, dto, guard.data);
}

export async function deleteSubjectAction(id: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteSubject(id, guard.data);
}

// =============================================================================
// DIVISIONS WRITE ACTIONS
// =============================================================================

export async function createDivisionAction(semesterId: string, name: string, maxCapacity?: number) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Semester", semesterId)).success) return scopeDenied();
  return AcademicMasterService.createDivision({ semesterId, name, maxCapacity }, guard.data);
}

export async function updateDivisionAction(id: string, dto: UpdateDivisionDTO) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, "Division", id)).success) return scopeDenied();
  return AcademicMasterService.updateDivision(id, dto, guard.data);
}

export async function deleteDivisionAction(divisionId: string) {
  const guard = await requirePermission("DELETE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicMasterService.deleteDivision(divisionId, guard.data);
}

// =============================================================================
// LIFECYCLE TRANSITIONS & PERSISTENT AUDIT HISTORY
// =============================================================================

export async function transitionAcademicEntityStatusAction(
  entityType: AcademicEntityType,
  id: string,
  targetStatus: AcademicEntityStatus
) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedAcademicEntity(guard.data, entityType, id)).success) return scopeDenied();
  return AcademicMasterService.transitionEntityStatus(entityType, id, targetStatus, guard.data);
}

export async function getAcademicMasterAuditsAction(filter?: AcademicMasterAuditFilter) {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  return AcademicLifecycleRepository.getAudits(filter);
}
