import prisma from "@/lib/db";
import { cache } from "react";
import {
  Prisma,
  AcademicYear,
  Department,
  Programme,
  Semester,
  Subject,
  Division,
} from "@prisma/client";
import { Result } from "./types";
import type { ProgrammeScope } from "@/lib/auth/programmeScope";
import { enrichSubject, SubjectCurriculumMetadata } from "@/data/canonicalCurriculumManifest";
import { recordMasterAuditTx, AcademicAuditActor } from "./academicLifecycleRepository";

export interface CreateAcademicYearDTO {
  code: string;
  name: string;
  startDate: Date | string;
  endDate: Date | string;
  isCurrent?: boolean;
}

export interface UpdateAcademicYearDTO {
  code?: string;
  name?: string;
  startDate?: Date | string;
  endDate?: Date | string;
}

export interface CreateDepartmentDTO {
  code: string;
  name: string;
  hodStaffId?: string | null;
}

export interface UpdateDepartmentDTO {
  code?: string;
  name?: string;
  hodStaffId?: string | null;
}

export interface CreateProgrammeDTO {
  code: string;
  name: string;
  degreeLevel: string;
  durationYears: number;
  departmentId: string;
}

export interface UpdateProgrammeDTO {
  code?: string;
  name?: string;
  degreeLevel?: string;
  durationYears?: number;
  departmentId?: string;
}

export interface CreateSemesterDTO {
  programmeId: string;
  semesterNumber: number;
  termType: string;
}

export interface UpdateSemesterDTO {
  semesterNumber?: number;
  termType?: string;
}

export interface CreateSubjectDTO {
  code: string;
  title: string;
  credits: number;
  subjectType: string;
  semesterId: string;
}

export interface UpdateSubjectDTO {
  code?: string;
  title?: string;
  credits?: number;
  subjectType?: string;
  semesterId?: string;
}

export interface CreateDivisionDTO {
  semesterId: string;
  name: string;
  maxCapacity?: number;
}

export interface UpdateDivisionDTO {
  name?: string;
  maxCapacity?: number;
}

export interface AcademicProgrammeDTO {
  id: string;
  code: string;
  name: string;
  degreeLevel: string;
  durationYears: number;
  departmentId: string;
  departmentName: string;
  status: string;
  archivedAt: Date | null;
  semesterCount: number;
  divisionCount: number;
  subjectCount: number;
  enrolmentCount: number;
}

export type AcademicYearWithTerms = Prisma.AcademicYearGetPayload<{
  include: { terms: true };
}>;

export type DepartmentWithCounts = Prisma.DepartmentGetPayload<{
  include: {
    _count: {
      select: { programmes: true; staff: true };
    };
  };
}>;

export type ProgrammeSubjectWithRelations = Prisma.SubjectGetPayload<{
  include: {
    teachingAssignments: {
      include: {
        staff: true;
        division: true;
      };
    };
  };
}> & {
  metadata: SubjectCurriculumMetadata;
};

export type ProgrammeSemesterDetails = Omit<
  Prisma.SemesterGetPayload<{
    include: {
      divisions: true;
      subjects: {
        include: {
          teachingAssignments: {
            include: {
              staff: true;
              division: true;
            };
          };
        };
      };
      enrolments: {
        include: {
          student: true;
          division: true;
        };
      };
    };
  }>,
  "subjects"
> & {
  subjects: ProgrammeSubjectWithRelations[];
};

export type ProgrammeDetails = Omit<
  Prisma.ProgrammeGetPayload<{
    include: {
      department: true;
      semesters: {
        include: {
          divisions: true;
          subjects: {
            include: {
              teachingAssignments: {
                include: {
                  staff: true;
                  division: true;
                };
              };
            };
          };
          enrolments: {
            include: {
              student: true;
              division: true;
            };
          };
        };
      };
      _count: {
        select: {
          enrolments: true;
        };
      };
    };
  }>,
  "semesters"
> & {
  semesters: ProgrammeSemesterDetails[];
};

export type SubjectWithRelations = Prisma.SubjectGetPayload<{
  include: {
    semester: {
      include: { programme: true };
    };
    teachingAssignments: {
      include: { staff: true; division: true };
    };
  };
}> & {
  metadata: SubjectCurriculumMetadata;
};

export type SemesterWithProgramme = Prisma.SemesterGetPayload<{
  include: { programme: true };
}>;

export class AcademicRepository {
  /**
   * Retrieves all academic years, ordered by start date descending.
   */
  static async getAcademicYears(): Promise<Result<AcademicYearWithTerms[]>> {
    try {
      const years = await prisma.academicYear.findMany({
        orderBy: { startDate: "desc" },
        include: { terms: true },
      });
      return { success: true, data: years };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch academic years";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves the currently active academic year and terms.
   */
  static async getCurrentAcademicYear(): Promise<Result<AcademicYearWithTerms>> {
    try {
      const current = await prisma.academicYear.findFirst({
        where: { isCurrent: true },
        include: { terms: true },
      });
      if (!current) {
        return { success: false, error: "No active academic year configured" };
      }
      return { success: true, data: current };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch active academic year";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves all departments with programme counts and staff counts.
   */
  static getDepartments = cache(async (): Promise<Result<DepartmentWithCounts[]>> => {
    try {
      const departments = await prisma.department.findMany({
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: { programmes: true, staff: true },
          },
        },
      });
      return { success: true, data: departments };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch departments";
      return { success: false, error: message };
    }
  });

  /**
   * Retrieves all programmes with their department information.
   */
  static async getProgrammes(departmentId?: string, scope?: ProgrammeScope): Promise<Result<AcademicProgrammeDTO[]>> {
    try {
      const programmes = await prisma.programme.findMany({
        where: { ...(departmentId ? { departmentId } : {}), ...(scope ? { id: { in: scope.programmeIds } } : {}) },
        orderBy: { code: "asc" },
        include: {
          department: true,
          semesters: {
            include: {
              _count: {
                select: {
                  divisions: true,
                  subjects: true,
                  enrolments: true,
                },
              },
            },
          },
          _count: {
            select: {
              enrolments: true,
            },
          },
        },
      });

      const formatted: AcademicProgrammeDTO[] = programmes.map((p) => {
        const divisionCount = p.semesters.reduce((acc, s) => acc + s._count.divisions, 0);
        const subjectCount = p.semesters.reduce((acc, s) => acc + s._count.subjects, 0);
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          degreeLevel: p.degreeLevel,
          durationYears: p.durationYears,
          departmentId: p.departmentId,
          departmentName: p.department.name,
          status: p.status,
          archivedAt: p.archivedAt ?? null,
          semesterCount: p.semesters.length,
          divisionCount,
          subjectCount,
          enrolmentCount: p._count.enrolments,
        };
      });

      return { success: true, data: formatted };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch programmes";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves full details of a programme including semesters, divisions, and subjects.
   */
  static async getProgrammeDetails(programmeId: string, scope?: ProgrammeScope): Promise<Result<ProgrammeDetails>> {
    try {
      const programme = await prisma.programme.findUnique({
        where: { id: programmeId },
        include: {
          department: true,
          semesters: {
            orderBy: { semesterNumber: "asc" },
            include: {
              divisions: true,
              subjects: {
                include: {
                  teachingAssignments: {
                    include: {
                      staff: true,
                      division: true,
                    },
                  },
                },
              },
              enrolments: {
                ...(scope ? { where: { studentId: { in: scope.studentIds }, programmeId: { in: scope.programmeIds } } } : {}),
                include: {
                  student: true,
                  division: true,
                },
              },
            },
          },
          _count: {
            select: {
              enrolments: true,
            },
          },
        },
      });

      if (!programme) {
        return { success: false, error: "Programme not found", code: "NOT_FOUND" };
      }

      const enrichedProgramme: ProgrammeDetails = {
        ...programme,
        semesters: programme.semesters.map((sem) => ({
          ...sem,
          subjects: sem.subjects.map(enrichSubject),
        })),
      };

      return { success: true, data: enrichedProgramme };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch programme details";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves subjects by semester or programme.
   */
  static async getSemesters(programmeId?: string, scope?: ProgrammeScope): Promise<Result<SemesterWithProgramme[]>> {
    try {
      const where: Prisma.SemesterWhereInput = {};
      if (programmeId) where.programmeId = programmeId;
      if (scope) where.AND = [{ programmeId: { in: scope.programmeIds } }];
      const semesters = await prisma.semester.findMany({
        where,
        include: { programme: true },
        orderBy: [{ programme: { code: "asc" } }, { semesterNumber: "asc" }],
      });
      return { success: true, data: semesters };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch semesters";
      return { success: false, error: message };
    }
  }

  static async getSubjects(semesterId?: string, scope?: ProgrammeScope): Promise<Result<SubjectWithRelations[]>> {
    try {
      const subjects = await prisma.subject.findMany({
        where: { ...(semesterId ? { semesterId } : {}), ...(scope ? { semester: { programmeId: { in: scope.programmeIds } } } : {}) },
        orderBy: { code: "asc" },
        include: {
          semester: {
            include: { programme: true },
          },
          teachingAssignments: {
            include: { staff: true, division: true },
          },
        },
      });
      const enrichedSubjects: SubjectWithRelations[] = subjects.map(enrichSubject);
      return { success: true, data: enrichedSubjects };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch subjects";
      return { success: false, error: message };
    }
  }
  /**
   * Creates a new academic division under a specified semester with validation.
   * Enforces:
   * 1. Target semester exists.
   * 2. Division name is valid.
   * 3. Max capacity is a positive integer (default 60, min 1, max 200).
   * 4. Uniqueness per semester (semesterId + name).
   */
  static async createDivision(dto: CreateDivisionDTO, actor?: AcademicAuditActor): Promise<Result<Division>> {
    try {
      const cleanName = dto.name.trim();
      if (!cleanName) {
        return { success: false, error: "Division name cannot be empty.", code: "INVALID_DIVISION_NAME" };
      }

      const capacity = dto.maxCapacity !== undefined ? Math.floor(Number(dto.maxCapacity)) : 60;
      if (isNaN(capacity) || capacity < 1 || capacity > 200) {
        return { success: false, error: "Division capacity must be between 1 and 200.", code: "INVALID_CAPACITY" };
      }

      // Check semester existence and active status
      const semester = await prisma.semester.findUnique({
        where: { id: dto.semesterId },
        include: { programme: true },
      });
      if (!semester) {
        return { success: false, error: "Target semester record not found.", code: "SEMESTER_NOT_FOUND" };
      }
      if (semester.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot create division under ${semester.status} Semester ${semester.semesterNumber}.`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      // Check duplicate division name in same semester
      const existing = await prisma.division.findUnique({
        where: {
          semesterId_name: {
            semesterId: dto.semesterId,
            name: cleanName,
          },
        },
      });
      if (existing) {
        return {
          success: false,
          error: `Division "${cleanName}" already exists in Semester ${semester.semesterNumber} of ${semester.programme.name}.`,
          code: "DUPLICATE_DIVISION",
        };
      }

      const division = await prisma.$transaction(async (tx) => {
        const created = await tx.division.create({
          data: {
            semesterId: dto.semesterId,
            name: cleanName,
            maxCapacity: capacity,
          },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "Division",
            entityId: created.id,
            entityLabel: `${semester.programme.code} Sem ${semester.semesterNumber} ${created.name}`,
            after: { name: created.name, maxCapacity: created.maxCapacity, semesterId: created.semesterId, status: created.status },
          });
        }
        return created;
      });

      return { success: true, data: division };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to create division";
      return { success: false, error: message };
    }
  }

  static async getDivisions(semesterId?: string, scope?: ProgrammeScope) {
    try {
      const divisions = await prisma.division.findMany({
        where: { ...(semesterId ? { semesterId } : {}), ...(scope ? { semester: { programmeId: { in: scope.programmeIds } } } : {}) },
        include: {
          semester: { include: { programme: { include: { department: true } } } },
          _count: {
            select: {
              enrolments: true,
              teachingAssignments: true,
              TimetableEntry: true,
              AttendanceSession: true,
            },
          },
        },
        orderBy: [
          { semester: { programme: { name: "asc" } } },
          { semester: { semesterNumber: "asc" } },
          { name: "asc" },
        ],
      });
      return { success: true, data: divisions };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to load divisions." };
    }
  }

  /**
   * Updates an existing academic division's name or capacity.
   */
  static async updateDivision(divisionId: string, dto: UpdateDivisionDTO, actor?: AcademicAuditActor): Promise<Result<Division>> {
    try {
      const existing = await prisma.division.findUnique({
        where: { id: divisionId },
        include: { semester: { include: { programme: true } } },
      });
      if (!existing) {
        return { success: false, error: "Division not found.", code: "NOT_FOUND" };
      }

      const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
      if (!nextName) {
        return { success: false, error: "Division name cannot be empty.", code: "INVALID_DIVISION_NAME" };
      }

      const nextCapacity =
        dto.maxCapacity !== undefined ? Math.floor(Number(dto.maxCapacity)) : existing.maxCapacity;
      if (isNaN(nextCapacity) || nextCapacity < 1 || nextCapacity > 200) {
        return { success: false, error: "Division capacity must be between 1 and 200.", code: "INVALID_CAPACITY" };
      }

      if (nextName !== existing.name) {
        const duplicate = await prisma.division.findUnique({
          where: {
            semesterId_name: { semesterId: existing.semesterId, name: nextName },
          },
        });
        if (duplicate && duplicate.id !== divisionId) {
          return {
            success: false,
            error: `Division "${nextName}" already exists in Semester ${existing.semester.semesterNumber} of ${existing.semester.programme.name}.`,
            code: "DUPLICATE_DIVISION",
          };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.division.update({
          where: { id: divisionId },
          data: { name: nextName, maxCapacity: nextCapacity },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "Division",
            entityId: row.id,
            entityLabel: `${existing.semester.programme.code} Sem ${existing.semester.semesterNumber} ${row.name}`,
            before: { name: existing.name, maxCapacity: existing.maxCapacity },
            after: { name: row.name, maxCapacity: row.maxCapacity },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update division." };
    }
  }

  /**
   * Deletes an academic division only if it has no associated enrolments, teaching assignments,
   * timetable entries, attendance sessions, or assessment submissions.
   */
  static async deleteDivision(divisionId: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const division = await prisma.division.findUnique({
        where: { id: divisionId },
        include: {
          semester: { include: { programme: true } },
          _count: {
            select: {
              enrolments: true,
              teachingAssignments: true,
              TimetableEntry: true,
              AttendanceSession: true,
              assessmentSubmissions: true,
            },
          },
        },
      });

      if (!division) {
        return { success: false, error: "Division not found.", code: "NOT_FOUND" };
      }

      if (division._count.enrolments > 0) {
        return {
          success: false,
          error: `Cannot delete division "${division.name}": ${division._count.enrolments} student enrolment(s) are placed in this cohort.`,
          code: "DIVISION_IN_USE",
        };
      }
      if (division._count.teachingAssignments > 0) {
        return {
          success: false,
          error: `Cannot delete division "${division.name}": ${division._count.teachingAssignments} teaching assignment(s) reference it.`,
          code: "DIVISION_IN_USE",
        };
      }
      if (division._count.TimetableEntry > 0 || division._count.AttendanceSession > 0 || division._count.assessmentSubmissions > 0) {
        return {
          success: false,
          error: `Cannot delete division "${division.name}": operational timetable, attendance, or assessment records reference it.`,
          code: "DIVISION_IN_USE",
        };
      }

      await prisma.$transaction(async (tx) => {
        await tx.division.delete({ where: { id: divisionId } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "Division",
            entityId: divisionId,
            entityLabel: `${division.semester.programme.code} Sem ${division.semester.semesterNumber} ${division.name}`,
            before: { name: division.name, maxCapacity: division.maxCapacity, status: division.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to delete division";
      return { success: false, error: message };
    }
  }

  // ===========================================================================
  // ACADEMIC YEARS CRUD & LIFECYCLE
  // ===========================================================================

  static async createAcademicYear(dto: CreateAcademicYearDTO, actor?: AcademicAuditActor): Promise<Result<AcademicYear>> {
    try {
      const code = dto.code.trim().toUpperCase();
      const name = dto.name.trim();
      const startDate = new Date(dto.startDate);
      const endDate = new Date(dto.endDate);

      if (!code || !name) {
        return { success: false, error: "Academic year code and name are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate <= startDate) {
        return { success: false, error: "End date must be strictly after start date.", code: "INVALID_DATE_RANGE" };
      }

      const dupCode = await prisma.academicYear.findUnique({ where: { code } });
      if (dupCode) {
        return { success: false, error: `Academic year code "${code}" already exists.`, code: "DUPLICATE_ACADEMIC_YEAR" };
      }

      const created = await prisma.$transaction(async (tx) => {
        if (dto.isCurrent) {
          await tx.academicYear.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
        }
        const row = await tx.academicYear.create({
          data: { code, name, startDate, endDate, isCurrent: Boolean(dto.isCurrent) },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "AcademicYear",
            entityId: row.id,
            entityLabel: row.code,
            after: { code: row.code, name: row.name, isCurrent: row.isCurrent, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: created };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to create academic year." };
    }
  }

  static async updateAcademicYear(id: string, dto: UpdateAcademicYearDTO, actor?: AcademicAuditActor): Promise<Result<AcademicYear>> {
    try {
      const existing = await prisma.academicYear.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Academic year not found.", code: "NOT_FOUND" };
      }

      const code = dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code;
      const name = dto.name !== undefined ? dto.name.trim() : existing.name;
      const startDate = dto.startDate !== undefined ? new Date(dto.startDate) : existing.startDate;
      const endDate = dto.endDate !== undefined ? new Date(dto.endDate) : existing.endDate;

      if (!code || !name) {
        return { success: false, error: "Academic year code and name are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate <= startDate) {
        return { success: false, error: "End date must be strictly after start date.", code: "INVALID_DATE_RANGE" };
      }
      if (code !== existing.code) {
        const dup = await prisma.academicYear.findUnique({ where: { code } });
        if (dup && dup.id !== id) {
          return { success: false, error: `Academic year code "${code}" already exists.`, code: "DUPLICATE_ACADEMIC_YEAR" };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.academicYear.update({
          where: { id },
          data: { code, name, startDate, endDate },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "AcademicYear",
            entityId: row.id,
            entityLabel: row.code,
            before: { code: existing.code, name: existing.name },
            after: { code: row.code, name: row.name },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update academic year." };
    }
  }

  static async setAcademicYearCurrent(id: string, isCurrent: boolean, actor?: AcademicAuditActor): Promise<Result<AcademicYear>> {
    try {
      const existing = await prisma.academicYear.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Academic year not found.", code: "NOT_FOUND" };
      }
      if (isCurrent && existing.status !== "ACTIVE") {
        return {
          success: false,
          error: `Only an ACTIVE academic year can be set as current (current status: ${existing.status}).`,
          code: "CANNOT_ACTIVATE_NON_ACTIVE_YEAR",
        };
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (isCurrent) {
          await tx.academicYear.updateMany({ where: { isCurrent: true, id: { not: id } }, data: { isCurrent: false } });
        }
        const row = await tx.academicYear.update({ where: { id }, data: { isCurrent } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: isCurrent ? "ACTIVATE" : "DEACTIVATE",
            entityType: "AcademicYear",
            entityId: row.id,
            entityLabel: row.code,
            before: { isCurrent: existing.isCurrent, status: existing.status },
            after: { isCurrent: row.isCurrent, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update current academic year." };
    }
  }

  static async deleteAcademicYear(id: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const ay = await prisma.academicYear.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              enrolments: true,
              feeStructures: true,
              examSessions: true,
              academicEvents: true,
              academicPolicies: true,
              governanceMeetings: true,
            },
          },
        },
      });
      if (!ay) return { success: false, error: "Academic year not found.", code: "NOT_FOUND" };
      if (ay.isCurrent) {
        return { success: false, error: "Cannot delete the currently active academic year.", code: "ACADEMIC_YEAR_ACTIVE" };
      }
      const totalRefs =
        ay._count.enrolments +
        ay._count.feeStructures +
        ay._count.examSessions +
        ay._count.academicEvents +
        ay._count.academicPolicies +
        ay._count.governanceMeetings;
      if (totalRefs > 0) {
        return {
          success: false,
          error: `Cannot delete academic year "${ay.code}": ${totalRefs} operational record(s) reference it.`,
          code: "ACADEMIC_YEAR_IN_USE",
        };
      }
      await prisma.$transaction(async (tx) => {
        await tx.academicYear.delete({ where: { id } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "AcademicYear",
            entityId: id,
            entityLabel: ay.code,
            before: { code: ay.code, name: ay.name, status: ay.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to delete academic year." };
    }
  }

  // ===========================================================================
  // DEPARTMENTS CRUD
  // ===========================================================================

  static async createDepartment(dto: CreateDepartmentDTO, actor?: AcademicAuditActor): Promise<Result<Department>> {
    try {
      const code = dto.code.trim().toUpperCase();
      const name = dto.name.trim();
      const hodStaffId = dto.hodStaffId?.trim() || null;

      if (!code || !name) {
        return { success: false, error: "Department code and name are required.", code: "VALIDATION_ERROR" };
      }
      const dup = await prisma.department.findUnique({ where: { code } });
      if (dup) {
        return { success: false, error: `Department code "${code}" already exists.`, code: "DUPLICATE_DEPARTMENT" };
      }
      if (hodStaffId) {
        const staff = await prisma.staff.findUnique({ where: { id: hodStaffId } });
        if (!staff) return { success: false, error: "Selected HOD staff member not found.", code: "STAFF_NOT_FOUND" };
      }

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.department.create({ data: { code, name, hodStaffId } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "Department",
            entityId: row.id,
            entityLabel: row.code,
            after: { code: row.code, name: row.name, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: created };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to create department." };
    }
  }

  static async updateDepartment(id: string, dto: UpdateDepartmentDTO, actor?: AcademicAuditActor): Promise<Result<Department>> {
    try {
      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) return { success: false, error: "Department not found.", code: "NOT_FOUND" };

      const code = dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code;
      const name = dto.name !== undefined ? dto.name.trim() : existing.name;
      const hodStaffId = dto.hodStaffId !== undefined ? (dto.hodStaffId?.trim() || null) : existing.hodStaffId;

      if (!code || !name) {
        return { success: false, error: "Department code and name are required.", code: "VALIDATION_ERROR" };
      }
      if (code !== existing.code) {
        const dup = await prisma.department.findUnique({ where: { code } });
        if (dup && dup.id !== id) {
          return { success: false, error: `Department code "${code}" already exists.`, code: "DUPLICATE_DEPARTMENT" };
        }
      }
      if (hodStaffId) {
        const staff = await prisma.staff.findUnique({ where: { id: hodStaffId } });
        if (!staff) return { success: false, error: "Selected HOD staff member not found.", code: "STAFF_NOT_FOUND" };
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.department.update({ where: { id }, data: { code, name, hodStaffId } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "Department",
            entityId: row.id,
            entityLabel: row.code,
            before: { code: existing.code, name: existing.name, hodStaffId: existing.hodStaffId },
            after: { code: row.code, name: row.name, hodStaffId: row.hodStaffId },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update department." };
    }
  }

  static async deleteDepartment(id: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const dept = await prisma.department.findUnique({
        where: { id },
        include: {
          _count: { select: { programmes: true, staff: true, notices: true, academicEvents: true } },
        },
      });
      if (!dept) return { success: false, error: "Department not found.", code: "NOT_FOUND" };

      const refs = dept._count.programmes + dept._count.staff + dept._count.notices + dept._count.academicEvents;
      if (refs > 0) {
        return {
          success: false,
          error: `Cannot delete department "${dept.name}": ${refs} linked programme, staff, notice, or event record(s) exist.`,
          code: "DEPARTMENT_IN_USE",
        };
      }
      await prisma.$transaction(async (tx) => {
        await tx.department.delete({ where: { id } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "Department",
            entityId: id,
            entityLabel: dept.code,
            before: { code: dept.code, name: dept.name, status: dept.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to delete department." };
    }
  }

  // ===========================================================================
  // PROGRAMMES CRUD
  // ===========================================================================

  static async createProgramme(dto: CreateProgrammeDTO, actor?: AcademicAuditActor): Promise<Result<Programme>> {
    try {
      const code = dto.code.trim().toUpperCase();
      const name = dto.name.trim();
      const degreeLevel = dto.degreeLevel.trim().toUpperCase();
      const durationYears = Math.floor(Number(dto.durationYears));

      if (!code || !name || !degreeLevel) {
        return { success: false, error: "Programme code, name, and degree level are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(durationYears) || durationYears < 1 || durationYears > 10) {
        return { success: false, error: "Duration years must be between 1 and 10.", code: "VALIDATION_ERROR" };
      }

      const dept = await prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!dept) return { success: false, error: "Parent department not found.", code: "DEPARTMENT_NOT_FOUND" };
      if (dept.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot create programme under ${dept.status} department "${dept.code}".`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      const dup = await prisma.programme.findUnique({ where: { code } });
      if (dup) {
        return { success: false, error: `Programme code "${code}" already exists.`, code: "DUPLICATE_PROGRAMME" };
      }

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.programme.create({
          data: { code, name, degreeLevel, durationYears, departmentId: dto.departmentId },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "Programme",
            entityId: row.id,
            entityLabel: row.code,
            after: { code: row.code, name: row.name, departmentId: row.departmentId, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: created };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to create programme." };
    }
  }

  static async updateProgramme(id: string, dto: UpdateProgrammeDTO, actor?: AcademicAuditActor): Promise<Result<Programme>> {
    try {
      const existing = await prisma.programme.findUnique({ where: { id } });
      if (!existing) return { success: false, error: "Programme not found.", code: "NOT_FOUND" };

      const code = dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code;
      const name = dto.name !== undefined ? dto.name.trim() : existing.name;
      const degreeLevel = dto.degreeLevel !== undefined ? dto.degreeLevel.trim().toUpperCase() : existing.degreeLevel;
      const durationYears = dto.durationYears !== undefined ? Math.floor(Number(dto.durationYears)) : existing.durationYears;
      const departmentId = dto.departmentId !== undefined ? dto.departmentId : existing.departmentId;

      if (!code || !name || !degreeLevel) {
        return { success: false, error: "Programme code, name, and degree level are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(durationYears) || durationYears < 1 || durationYears > 10) {
        return { success: false, error: "Duration years must be between 1 and 10.", code: "VALIDATION_ERROR" };
      }
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept) return { success: false, error: "Parent department not found.", code: "DEPARTMENT_NOT_FOUND" };
      if (departmentId !== existing.departmentId && dept.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot assign programme to ${dept.status} department "${dept.code}".`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      if (code !== existing.code) {
        const dup = await prisma.programme.findUnique({ where: { code } });
        if (dup && dup.id !== id) {
          return { success: false, error: `Programme code "${code}" already exists.`, code: "DUPLICATE_PROGRAMME" };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.programme.update({
          where: { id },
          data: { code, name, degreeLevel, durationYears, departmentId },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "Programme",
            entityId: row.id,
            entityLabel: row.code,
            before: { code: existing.code, name: existing.name, departmentId: existing.departmentId, durationYears: existing.durationYears },
            after: { code: row.code, name: row.name, departmentId: row.departmentId, durationYears: row.durationYears },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update programme." };
    }
  }

  static async deleteProgramme(id: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const prog = await prisma.programme.findUnique({
        where: { id },
        include: {
          _count: { select: { semesters: true, enrolments: true, FeeStructure: true, notices: true } },
        },
      });
      if (!prog) return { success: false, error: "Programme not found.", code: "NOT_FOUND" };

      const refs = prog._count.semesters + prog._count.enrolments + prog._count.FeeStructure + prog._count.notices;
      if (refs > 0) {
        return {
          success: false,
          error: `Cannot delete programme "${prog.name}": ${refs} linked semester, enrolment, fee structure, or notice record(s) exist.`,
          code: "PROGRAMME_IN_USE",
        };
      }
      await prisma.$transaction(async (tx) => {
        await tx.programme.delete({ where: { id } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "Programme",
            entityId: id,
            entityLabel: prog.code,
            before: { code: prog.code, name: prog.name, status: prog.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to delete programme." };
    }
  }

  // ===========================================================================
  // SEMESTERS CRUD
  // ===========================================================================

  static async createSemester(dto: CreateSemesterDTO, actor?: AcademicAuditActor): Promise<Result<Semester>> {
    try {
      const semesterNumber = Math.floor(Number(dto.semesterNumber));
      const termType = dto.termType.trim().toUpperCase();
      if (isNaN(semesterNumber) || semesterNumber < 1 || semesterNumber > 16) {
        return { success: false, error: "Semester number must be between 1 and 16.", code: "VALIDATION_ERROR" };
      }
      if (termType !== "ODD" && termType !== "EVEN") {
        return { success: false, error: "Term type must be ODD or EVEN.", code: "VALIDATION_ERROR" };
      }

      const prog = await prisma.programme.findUnique({ where: { id: dto.programmeId } });
      if (!prog) return { success: false, error: "Parent programme not found.", code: "PROGRAMME_NOT_FOUND" };
      if (prog.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot create semester under ${prog.status} programme "${prog.code}".`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      const dup = await prisma.semester.findUnique({
        where: { programmeId_semesterNumber: { programmeId: dto.programmeId, semesterNumber } },
      });
      if (dup) {
        return {
          success: false,
          error: `Semester ${semesterNumber} already exists for programme ${prog.code}.`,
          code: "DUPLICATE_SEMESTER",
        };
      }

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.semester.create({
          data: { programmeId: dto.programmeId, semesterNumber, termType },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "Semester",
            entityId: row.id,
            entityLabel: `${prog.code} Sem ${row.semesterNumber}`,
            after: { programmeId: row.programmeId, semesterNumber: row.semesterNumber, termType: row.termType, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: created };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to create semester." };
    }
  }

  static async updateSemester(id: string, dto: UpdateSemesterDTO, actor?: AcademicAuditActor): Promise<Result<Semester>> {
    try {
      const existing = await prisma.semester.findUnique({ where: { id }, include: { programme: true } });
      if (!existing) return { success: false, error: "Semester not found.", code: "NOT_FOUND" };

      const semesterNumber =
        dto.semesterNumber !== undefined ? Math.floor(Number(dto.semesterNumber)) : existing.semesterNumber;
      const termType = dto.termType !== undefined ? dto.termType.trim().toUpperCase() : existing.termType;

      if (isNaN(semesterNumber) || semesterNumber < 1 || semesterNumber > 16) {
        return { success: false, error: "Semester number must be between 1 and 16.", code: "VALIDATION_ERROR" };
      }
      if (termType !== "ODD" && termType !== "EVEN") {
        return { success: false, error: "Term type must be ODD or EVEN.", code: "VALIDATION_ERROR" };
      }

      if (semesterNumber !== existing.semesterNumber) {
        const dup = await prisma.semester.findUnique({
          where: { programmeId_semesterNumber: { programmeId: existing.programmeId, semesterNumber } },
        });
        if (dup && dup.id !== id) {
          return {
            success: false,
            error: `Semester ${semesterNumber} already exists for programme ${existing.programme.code}.`,
            code: "DUPLICATE_SEMESTER",
          };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.semester.update({ where: { id }, data: { semesterNumber, termType } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "Semester",
            entityId: row.id,
            entityLabel: `${existing.programme.code} Sem ${row.semesterNumber}`,
            before: { semesterNumber: existing.semesterNumber, termType: existing.termType },
            after: { semesterNumber: row.semesterNumber, termType: row.termType },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update semester." };
    }
  }

  static async deleteSemester(id: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const sem = await prisma.semester.findUnique({
        where: { id },
        include: {
          programme: true,
          _count: {
            select: {
              subjects: true,
              divisions: true,
              enrolments: true,
              timetableEntries: true,
              attendanceSessions: true,
              examResultSummaries: true,
            },
          },
        },
      });
      if (!sem) return { success: false, error: "Semester not found.", code: "NOT_FOUND" };

      const refs =
        sem._count.subjects +
        sem._count.divisions +
        sem._count.enrolments +
        sem._count.timetableEntries +
        sem._count.attendanceSessions +
        sem._count.examResultSummaries;
      if (refs > 0) {
        return {
          success: false,
          error: `Cannot delete Semester ${sem.semesterNumber}: ${refs} linked subject, division, enrolment, or operational record(s) exist.`,
          code: "SEMESTER_IN_USE",
        };
      }
      await prisma.$transaction(async (tx) => {
        await tx.semester.delete({ where: { id } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "Semester",
            entityId: id,
            entityLabel: `${sem.programme.code} Sem ${sem.semesterNumber}`,
            before: { semesterNumber: sem.semesterNumber, termType: sem.termType, status: sem.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to delete semester." };
    }
  }

  // ===========================================================================
  // SUBJECTS CRUD
  // ===========================================================================

  static async createSubject(dto: CreateSubjectDTO, actor?: AcademicAuditActor): Promise<Result<Subject>> {
    try {
      const code = dto.code.trim().toUpperCase();
      const title = dto.title.trim();
      const credits = Number(dto.credits);
      const subjectType = dto.subjectType.trim().toUpperCase();

      if (!code || !title || !subjectType) {
        return { success: false, error: "Subject code, title, and type are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(credits) || credits <= 0 || credits > 30) {
        return { success: false, error: "Subject credits must be greater than 0 and at most 30.", code: "VALIDATION_ERROR" };
      }

      const sem = await prisma.semester.findUnique({ where: { id: dto.semesterId } });
      if (!sem) return { success: false, error: "Parent semester not found.", code: "SEMESTER_NOT_FOUND" };
      if (sem.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot create subject under ${sem.status} Semester ${sem.semesterNumber}.`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      const dup = await prisma.subject.findUnique({ where: { code } });
      if (dup) {
        return { success: false, error: `Subject code "${code}" already exists.`, code: "DUPLICATE_SUBJECT" };
      }

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.subject.create({
          data: { code, title, credits, subjectType, semesterId: dto.semesterId },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "CREATE",
            entityType: "Subject",
            entityId: row.id,
            entityLabel: row.code,
            after: { code: row.code, title: row.title, credits: row.credits, semesterId: row.semesterId, status: row.status },
          });
        }
        return row;
      });
      return { success: true, data: created };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to create subject." };
    }
  }

  static async updateSubject(id: string, dto: UpdateSubjectDTO, actor?: AcademicAuditActor): Promise<Result<Subject>> {
    try {
      const existing = await prisma.subject.findUnique({ where: { id } });
      if (!existing) return { success: false, error: "Subject not found.", code: "NOT_FOUND" };

      const code = dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code;
      const title = dto.title !== undefined ? dto.title.trim() : existing.title;
      const credits = dto.credits !== undefined ? Number(dto.credits) : existing.credits;
      const subjectType = dto.subjectType !== undefined ? dto.subjectType.trim().toUpperCase() : existing.subjectType;
      const semesterId = dto.semesterId !== undefined ? dto.semesterId : existing.semesterId;

      if (!code || !title || !subjectType) {
        return { success: false, error: "Subject code, title, and type are required.", code: "VALIDATION_ERROR" };
      }
      if (isNaN(credits) || credits <= 0 || credits > 30) {
        return { success: false, error: "Subject credits must be greater than 0 and at most 30.", code: "VALIDATION_ERROR" };
      }
      const sem = await prisma.semester.findUnique({ where: { id: semesterId } });
      if (!sem) return { success: false, error: "Parent semester not found.", code: "SEMESTER_NOT_FOUND" };
      if (semesterId !== existing.semesterId && sem.status !== "ACTIVE") {
        return {
          success: false,
          error: `Cannot move subject to ${sem.status} Semester ${sem.semesterNumber}.`,
          code: "PARENT_NOT_ACTIVE",
        };
      }

      if (code !== existing.code) {
        const dup = await prisma.subject.findUnique({ where: { code } });
        if (dup && dup.id !== id) {
          return { success: false, error: `Subject code "${code}" already exists.`, code: "DUPLICATE_SUBJECT" };
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.subject.update({
          where: { id },
          data: { code, title, credits, subjectType, semesterId },
        });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "UPDATE",
            entityType: "Subject",
            entityId: row.id,
            entityLabel: row.code,
            before: { code: existing.code, title: existing.title, credits: existing.credits, semesterId: existing.semesterId },
            after: { code: row.code, title: row.title, credits: row.credits, semesterId: row.semesterId },
          });
        }
        return row;
      });
      return { success: true, data: updated };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to update subject." };
    }
  }

  static async deleteSubject(id: string, actor?: AcademicAuditActor): Promise<Result<boolean>> {
    try {
      const subj = await prisma.subject.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              teachingAssignments: true,
              assessmentComponents: true,
              subjectResults: true,
              TimetableEntry: true,
              AttendanceSession: true,
            },
          },
        },
      });
      if (!subj) return { success: false, error: "Subject not found.", code: "NOT_FOUND" };

      const refs =
        subj._count.teachingAssignments +
        subj._count.assessmentComponents +
        subj._count.subjectResults +
        subj._count.TimetableEntry +
        subj._count.AttendanceSession;
      if (refs > 0) {
        return {
          success: false,
          error: `Cannot delete subject "${subj.code}": ${refs} teaching assignment, assessment, timetable, attendance, or result record(s) reference it.`,
          code: "SUBJECT_IN_USE",
        };
      }
      await prisma.$transaction(async (tx) => {
        await tx.subject.delete({ where: { id } });
        if (actor) {
          await recordMasterAuditTx(tx, {
            actor,
            action: "DELETE",
            entityType: "Subject",
            entityId: id,
            entityLabel: subj.code,
            before: { code: subj.code, title: subj.title, status: subj.status },
          });
        }
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : "Failed to delete subject." };
    }
  }
}
