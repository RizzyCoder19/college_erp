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
  CreateDivisionDTO,
  UpdateDivisionDTO,
} from "@/lib/dal/academicRepository";
import {
  AcademicLifecycleRepository,
  AcademicEntityStatus,
  AcademicEntityType,
  AcademicMasterAuditFilter,
} from "@/lib/dal/academicLifecycleRepository";
import { AuthenticatedUser } from "@/lib/auth/session";
import { Result } from "@/lib/dal/types";

export class AcademicMasterService {
  static async transitionEntityStatus(
    entityType: AcademicEntityType,
    id: string,
    targetStatus: AcademicEntityStatus,
    actor: AuthenticatedUser
  ) {
    return AcademicLifecycleRepository.transitionStatus(entityType, id, targetStatus, {
      id: actor.id,
      role: actor.role,
    });
  }

  static async getAuditHistory(filter?: AcademicMasterAuditFilter) {
    return AcademicLifecycleRepository.getAudits(filter);
  }

  static async createAcademicYear(dto: CreateAcademicYearDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createAcademicYear(dto, { id: actor.id, role: actor.role });
  }

  static async updateAcademicYear(id: string, dto: UpdateAcademicYearDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateAcademicYear(id, dto, { id: actor.id, role: actor.role });
  }

  static async setAcademicYearCurrent(id: string, isCurrent: boolean, actor: AuthenticatedUser) {
    return AcademicRepository.setAcademicYearCurrent(id, isCurrent, { id: actor.id, role: actor.role });
  }

  static async deleteAcademicYear(id: string, actor: AuthenticatedUser): Promise<Result<boolean>> {
    return AcademicRepository.deleteAcademicYear(id, { id: actor.id, role: actor.role });
  }

  static async createDepartment(dto: CreateDepartmentDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createDepartment(dto, { id: actor.id, role: actor.role });
  }

  static async updateDepartment(id: string, dto: UpdateDepartmentDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateDepartment(id, dto, { id: actor.id, role: actor.role });
  }

  static async deleteDepartment(id: string, actor: AuthenticatedUser) {
    return AcademicRepository.deleteDepartment(id, { id: actor.id, role: actor.role });
  }

  static async createProgramme(dto: CreateProgrammeDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createProgramme(dto, { id: actor.id, role: actor.role });
  }

  static async updateProgramme(id: string, dto: UpdateProgrammeDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateProgramme(id, dto, { id: actor.id, role: actor.role });
  }

  static async deleteProgramme(id: string, actor: AuthenticatedUser) {
    return AcademicRepository.deleteProgramme(id, { id: actor.id, role: actor.role });
  }

  static async createSemester(dto: CreateSemesterDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createSemester(dto, { id: actor.id, role: actor.role });
  }

  static async updateSemester(id: string, dto: UpdateSemesterDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateSemester(id, dto, { id: actor.id, role: actor.role });
  }

  static async deleteSemester(id: string, actor: AuthenticatedUser) {
    return AcademicRepository.deleteSemester(id, { id: actor.id, role: actor.role });
  }

  static async createSubject(dto: CreateSubjectDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createSubject(dto, { id: actor.id, role: actor.role });
  }

  static async updateSubject(id: string, dto: UpdateSubjectDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateSubject(id, dto, { id: actor.id, role: actor.role });
  }

  static async deleteSubject(id: string, actor: AuthenticatedUser) {
    return AcademicRepository.deleteSubject(id, { id: actor.id, role: actor.role });
  }

  static async createDivision(dto: CreateDivisionDTO, actor: AuthenticatedUser) {
    return AcademicRepository.createDivision(dto, { id: actor.id, role: actor.role });
  }

  static async updateDivision(id: string, dto: UpdateDivisionDTO, actor: AuthenticatedUser) {
    return AcademicRepository.updateDivision(id, dto, { id: actor.id, role: actor.role });
  }

  static async deleteDivision(id: string, actor: AuthenticatedUser) {
    return AcademicRepository.deleteDivision(id, { id: actor.id, role: actor.role });
  }
}
