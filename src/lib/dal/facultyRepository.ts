import prisma from "@/lib/db";
import { Staff, TeachingAssignment, Prisma } from "@prisma/client";
import { assertWritableAcademicYear, resolveViewingAcademicYear } from "@/lib/auth/academicYearContext";
import { Result, PaginatedResult } from "./types";

export interface FacultyDossierData {
  staff: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    phone: string;
    designation: string;
    category: string;
    status: string;
    dateOfJoining: Date;
    qualification: string | null;
    specialization: string | null;
    officeLocation: string | null;
    workloadHours: number | null;
    employmentType: string | null;
    department: {
      id: string;
      code: string;
      name: string;
    };
    hasLoginAccount: boolean;
    accountActive: boolean | null;
    accountRole: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  viewingAcademicYear: {
    id: string;
    code: string;
    name: string;
    isCurrent: boolean;
    status: string;
  } | null;
  teachingAssignments: Array<{
    id: string;
    weeklyHours: number;
    academicYear: {
      id: string;
      code: string;
      name: string;
      isCurrent: boolean;
    } | null;
    isLegacyUnmapped: boolean;
    subject: {
      id: string;
      code: string;
      title: string;
      credits: number;
      subjectType: string;
    };
    programme: {
      id: string;
      code: string;
      name: string;
    };
    semesterNumber: number;
    divisionName: string | null;
  }>;
  timetableEntries: Array<{
    id: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    room: string | null;
    sessionType: string;
    status: string;
    durationHours: number;
    subjectCode: string;
    subjectTitle: string;
    programmeCode: string;
    semesterNumber: number;
    divisionName: string | null;
    academicYearCode: string | null;
  }>;
  workloadSummary: {
    assignmentsInScope: number;
    prescribedWeeklyHours: number;
    scheduledTimetableHours: number;
    recordedAttendanceSessionsCount: number;
    legacyUnmappedAssignmentsCount: number;
  };
}

export interface CreateStaffDTO {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  category: string;
  departmentId: string;
  dateOfJoining: Date;
  status?: string;
  qualification?: string;
  specialization?: string;
  officeLocation?: string;
  workloadHours?: number;
  employmentType?: string;
}

export interface UpdateStaffDTO {
  fullName?: string;
  employeeId?: string;
  phone?: string;
  email?: string;
  designation?: string;
  category?: string;
  departmentId?: string;
  status?: string;
  qualification?: string;
  specialization?: string;
  officeLocation?: string;
  workloadHours?: number;
  employmentType?: string;
}

export interface StaffFilterParams {
  search?: string;
  departmentId?: string;
  category?: string;
  page?: number;
  pageSize?: number;
}

export type StaffWithRelations = Prisma.StaffGetPayload<{
  include: {
    department: true;
    userAccount: true;
    teachingAssignments: {
      include: {
        subject: true;
        division: true;
      };
    };
  };
}> & { photoDocument?: { staffId: string; status: string } | null };

export class FacultyRepository {
  /**
   * Retrieves paginated staff records with department and teaching assignments.
   */
  static async getStaff(params: StaffFilterParams = {}): Promise<Result<PaginatedResult<StaffWithRelations>>> {
    try {
      const page = Math.max(1, params.page || 1);
      const pageSize = Math.max(1, Math.min(100, params.pageSize || 20));
      const skip = (page - 1) * pageSize;

      const where: Prisma.StaffWhereInput = {};

      if (params.category && params.category !== "all") {
        where.category = params.category;
      }

      if (params.departmentId && params.departmentId !== "all") {
        where.departmentId = params.departmentId;
      }

      if (params.search && params.search.trim()) {
        const q = params.search.trim();
        where.OR = [
          { fullName: { contains: q } },
          { employeeId: { contains: q } },
          { designation: { contains: q } },
          { email: { contains: q } },
        ];
      }

      const [total, items] = await Promise.all([
        prisma.staff.count({ where }),
        prisma.staff.findMany({
          where,
          skip,
          take: pageSize,
          orderBy: { employeeId: "asc" },
          include: {
            photoDocument: { select: { staffId: true, status: true } },
            department: true,
            userAccount: true,
            teachingAssignments: {
              include: {
                subject: true,
                division: true,
              },
            },
          },
        }),
      ]);

      return {
        success: true,
        data: {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.ceil(total / pageSize),
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch staff";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves single staff member by ID with teaching assignments and department info.
   */
  static async getStaffById(id: string): Promise<Result<StaffWithRelations>> {
    try {
      let staff = await prisma.staff.findUnique({
        where: { id },
        include: {
          photoDocument: { select: { staffId: true, status: true } },
          department: true,
          userAccount: true,
          teachingAssignments: {
            include: {
              subject: true,
              division: true,
            },
          },
        },
      });

      if (!staff) {
        staff = await prisma.staff.findFirst({
          where: { employeeId: id },
          include: {
            photoDocument: { select: { staffId: true, status: true } },
            department: true,
            userAccount: true,
            teachingAssignments: {
              include: {
                subject: true,
                division: true,
              },
            },
          },
        });
      }

      if (!staff) {
        return { success: false, error: "Staff member not found in institutional database", code: "NOT_FOUND" };
      }

      return { success: true, data: staff };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch staff member";
      return { success: false, error: message };
    }
  }

  /**
   * Creates a new staff member with uniqueness and foreign-key validation.
   */
  static async createStaff(dto: CreateStaffDTO): Promise<Result<Staff>> {
    try {
      const cleanEmpId = dto.employeeId.trim().toUpperCase();
      const cleanEmail = dto.email.trim().toLowerCase();

      const existing = await prisma.staff.findFirst({
        where: {
          OR: [{ employeeId: cleanEmpId }, { email: cleanEmail }],
        },
      });

      if (existing) {
        if (existing.employeeId === cleanEmpId) {
          return { success: false, error: `Employee ID ${cleanEmpId} is already registered.`, code: "DUPLICATE_EMPLOYEE_ID" };
        }
        if (existing.email.toLowerCase() === cleanEmail) {
          return { success: false, error: `Email ${cleanEmail} is already in use by another staff member.`, code: "DUPLICATE_EMAIL" };
        }
      }

      const dept = await prisma.department.findUnique({
        where: { id: dto.departmentId },
      });
      if (!dept) {
        return { success: false, error: "Invalid department ID provided.", code: "INVALID_DEPARTMENT" };
      }

      const staff = await prisma.staff.create({
        data: {
          employeeId: cleanEmpId,
          fullName: dto.fullName.trim(),
          email: cleanEmail,
          phone: dto.phone.trim(),
          designation: dto.designation.trim(),
          category: dto.category,
          departmentId: dto.departmentId,
          dateOfJoining: dto.dateOfJoining,
          status: dto.status || "ACTIVE",
          qualification: dto.qualification?.trim() || null,
          specialization: dto.specialization?.trim() || null,
          officeLocation: dto.officeLocation?.trim() || null,
          workloadHours: dto.workloadHours !== undefined ? Number(dto.workloadHours) : null,
          employmentType: dto.employmentType?.trim() || null,
        },
      });

      return { success: true, data: staff };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to create staff member";
      return { success: false, error: message };
    }
  }

  /**
   * Assigns a teaching subject to a faculty member with relational integrity and compatibility verification.
   * Enforces that:
   * 1. Staff exists in institutional database.
   * 2. Subject exists in curriculum database.
   * 3. If divisionId is provided, the division belongs to the exact same semester as the subject.
   */
  static async assignTeachingSubject(
    staffId: string,
    subjectId: string,
    divisionId?: string | null,
    weeklyHours: number = 4,
    academicYearId?: string | null
  ): Promise<Result<TeachingAssignment>> {
    try {
      // 0. Validate writable academic year (defaults to official current year when omitted)
      const ayGuard = await assertWritableAcademicYear(academicYearId);
      if (!ayGuard.success || !ayGuard.data) {
        return {
          success: false,
          error: ayGuard.error || "Cannot assign teaching subject for the specified academic year.",
          code: ayGuard.code || "ACADEMIC_YEAR_READ_ONLY",
        };
      }
      const resolvedAcademicYearId = ayGuard.data.id;

      // 1. Verify staff exists
      const staff = await prisma.staff.findUnique({ where: { id: staffId } });
      if (!staff) {
        return { success: false, error: "Staff member not found in database.", code: "STAFF_NOT_FOUND" };
      }

      // 2. Verify subject exists
      const subject = await prisma.subject.findUnique({
        where: { id: subjectId },
        include: { semester: { include: { programme: true } } },
      });
      if (!subject) {
        return { success: false, error: "Subject not found in curriculum database.", code: "SUBJECT_NOT_FOUND" };
      }

      // 3. Verify division compatibility
      const cleanDivisionId: string | null = divisionId || null;
      if (cleanDivisionId) {
        const division = await prisma.division.findUnique({
          where: { id: cleanDivisionId },
          include: { semester: true },
        });
        if (!division) {
          return { success: false, error: "Specified division not found in database.", code: "DIVISION_NOT_FOUND" };
        }
        if (division.semesterId !== subject.semesterId) {
          return {
            success: false,
            error: `Relational incompatibility: Division "${division.name}" belongs to Semester ${division.semester.semesterNumber}, whereas Subject "${subject.title}" (${subject.code}) belongs to Semester ${subject.semester.semesterNumber}.`,
            code: "SUBJECT_DIVISION_SEMESTER_MISMATCH",
          };
        }
      }

      const existing = await prisma.teachingAssignment.findFirst({
        where: {
          staffId,
          subjectId,
          divisionId: cleanDivisionId,
          academicYearId: resolvedAcademicYearId,
        },
      });

      let assignment: TeachingAssignment;
      if (existing) {
        assignment = await prisma.teachingAssignment.update({
          where: { id: existing.id },
          data: { weeklyHours },
        });
      } else {
        assignment = await prisma.teachingAssignment.create({
          data: {
            academicYearId: resolvedAcademicYearId,
            staffId,
            subjectId,
            divisionId: cleanDivisionId,
            weeklyHours,
          },
        });
      }

      return { success: true, data: assignment };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to assign teaching subject";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves a comprehensive, privacy-safe Faculty Profile Dossier.
   * - Persistent staff identity & FULL multi-year teachingAssignments history remain visible across years.
   * - Legacy NULL academicYearId assignments are explicitly flagged (isLegacyUnmapped = true) and never mapped.
   * - Timetable entries, attendance session count, and workload summary scope to viewingYearId when supplied.
   * - Excludes private storage keys, password hashes, salts, and internal tokens.
   */
  static async getFacultyDossier(
    id: string,
    options?: { academicYearCode?: string }
  ): Promise<Result<FacultyDossierData>> {
    try {
      const academicYearCode = options?.academicYearCode?.trim();
      let viewingYear: { id: string; code: string; name: string; isCurrent: boolean; status: string } | null = null;
      if (academicYearCode) {
        const resolved = await resolveViewingAcademicYear(academicYearCode);
        if (!resolved) {
          return {
            success: false,
            error: `Invalid academic year '${academicYearCode}'.`,
            code: "INVALID_ACADEMIC_YEAR",
          };
        }
        viewingYear = {
          id: resolved.id,
          code: resolved.code,
          name: resolved.name,
          isCurrent: resolved.isCurrent,
          status: resolved.status,
        };
      }

      let staff = await prisma.staff.findUnique({
        where: { id },
        include: {
          department: { select: { id: true, code: true, name: true } },
          userAccount: { select: { isActive: true, role: true } },
        },
      });
      if (!staff) {
        staff = await prisma.staff.findFirst({
          where: { employeeId: id },
          include: {
            department: { select: { id: true, code: true, name: true } },
            userAccount: { select: { isActive: true, role: true } },
          },
        });
      }

      if (!staff) {
        return {
          success: false,
          error: `Faculty record '${id}' was not found.`,
          code: "NOT_FOUND",
        };
      }

      const [allAssignments, timetableEntries, attendanceCount] = await Promise.all([
        prisma.teachingAssignment.findMany({
          where: { staffId: staff.id },
          include: {
            academicYear: { select: { id: true, code: true, name: true, isCurrent: true } },
            subject: {
              include: {
                semester: {
                  include: {
                    programme: { select: { id: true, code: true, name: true } },
                  },
                },
              },
            },
            division: { select: { name: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.timetableEntry.findMany({
          where: {
            teachingAssignment: { staffId: staff.id },
            status: { not: "CANCELLED" },
            ...(viewingYear ? { academicYearId: viewingYear.id } : {}),
          },
          include: {
            subject: { select: { code: true, title: true } },
            semester: { include: { programme: { select: { code: true } } } },
            division: { select: { name: true } },
            academicYear: { select: { code: true } },
          },
          orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        }),
        prisma.attendanceSession.count({
          where: {
            facultyId: staff.id,
            status: { not: "CANCELLED" },
            ...(viewingYear ? { academicYearId: viewingYear.id } : {}),
          },
        }),
      ]);

      const calcDurationHours = (start: string, end: string): number => {
        const [sh, sm] = (start || "0:0").split(":").map(Number);
        const [eh, em] = (end || "0:0").split(":").map(Number);
        const diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
        return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 0;
      };

      const mappedAssignments = allAssignments.map((a) => ({
        id: a.id,
        weeklyHours: a.weeklyHours,
        academicYear: a.academicYear
          ? {
              id: a.academicYear.id,
              code: a.academicYear.code,
              name: a.academicYear.name,
              isCurrent: a.academicYear.isCurrent,
            }
          : null,
        isLegacyUnmapped: a.academicYearId === null,
        subject: {
          id: a.subject.id,
          code: a.subject.code,
          title: a.subject.title,
          credits: a.subject.credits,
          subjectType: a.subject.subjectType,
        },
        programme: {
          id: a.subject.semester.programme.id,
          code: a.subject.semester.programme.code,
          name: a.subject.semester.programme.name,
        },
        semesterNumber: a.subject.semester.semesterNumber,
        divisionName: a.division?.name ?? null,
      }));

      const mappedTimetable = timetableEntries.map((t) => ({
        id: t.id,
        dayOfWeek: t.dayOfWeek,
        startTime: t.startTime,
        endTime: t.endTime,
        room: t.room,
        sessionType: t.sessionType,
        status: t.status,
        durationHours: calcDurationHours(t.startTime, t.endTime),
        subjectCode: t.subject.code,
        subjectTitle: t.subject.title,
        programmeCode: t.semester.programme.code,
        semesterNumber: t.semester.semesterNumber,
        divisionName: t.division?.name ?? null,
        academicYearCode: t.academicYear?.code ?? null,
      }));

      const scopedAssignments = viewingYear
        ? mappedAssignments.filter((a) => a.academicYear?.id === viewingYear!.id)
        : mappedAssignments;
      const legacyUnmappedCount = mappedAssignments.filter((a) => a.isLegacyUnmapped).length;

      const prescribedWeeklyHours = scopedAssignments.reduce((sum, a) => sum + (a.weeklyHours || 0), 0);
      const scheduledTimetableHours = Math.round(
        mappedTimetable.reduce((sum, t) => sum + t.durationHours, 0) * 10
      ) / 10;

      return {
        success: true,
        data: {
          staff: {
            id: staff.id,
            employeeId: staff.employeeId,
            fullName: staff.fullName,
            email: staff.email,
            phone: staff.phone,
            designation: staff.designation,
            category: staff.category,
            status: staff.status,
            dateOfJoining: staff.dateOfJoining,
            qualification: staff.qualification,
            specialization: staff.specialization,
            officeLocation: staff.officeLocation,
            workloadHours: staff.workloadHours,
            employmentType: staff.employmentType,
            department: staff.department,
            hasLoginAccount: Boolean(staff.userAccount),
            accountActive: staff.userAccount?.isActive ?? null,
            accountRole: staff.userAccount?.role ?? null,
            createdAt: staff.createdAt,
            updatedAt: staff.updatedAt,
          },
          viewingAcademicYear: viewingYear,
          teachingAssignments: mappedAssignments,
          timetableEntries: mappedTimetable,
          workloadSummary: {
            assignmentsInScope: scopedAssignments.length,
            prescribedWeeklyHours,
            scheduledTimetableHours,
            recordedAttendanceSessionsCount: attendanceCount,
            legacyUnmappedAssignmentsCount: legacyUnmappedCount,
          },
        },
      };
    } catch (error: unknown) {
      console.error("[FACULTY_DOSSIER_ERROR]", error instanceof Error ? error.message : "Unknown error");
      return {
        success: false,
        error: "Unable to retrieve faculty dossier at this time.",
        code: "INTERNAL_ERROR",
      };
    }
  }

  /**
   * Removes a teaching assignment by ID with relational dependency safeguards.
   */
  static async removeTeachingAssignment(id: string): Promise<Result<boolean>> {
    try {
      const existing = await prisma.teachingAssignment.findUnique({
        where: { id },
        include: { TimetableEntry: true },
      });
      if (!existing) {
        return { success: false, error: "Teaching assignment not found.", code: "NOT_FOUND" };
      }
      if (existing.TimetableEntry && existing.TimetableEntry.length > 0) {
        return {
          success: false,
          error: "Cannot remove teaching assignment: active timetable allocations depend on this assignment.",
          code: "ASSIGNMENT_HAS_TIMETABLE_DEPENDENCY",
        };
      }
      await prisma.teachingAssignment.delete({ where: { id } });
      return { success: true, data: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to remove teaching assignment";
      return { success: false, error: message };
    }
  }

  /**
   * Updates staff details and department relation with uniqueness checks.
   */
  static async updateStaff(id: string, data: UpdateStaffDTO): Promise<Result<StaffWithRelations>> {
    try {
      let staff = await prisma.staff.findUnique({ where: { id } });
      if (!staff) {
        staff = await prisma.staff.findFirst({
          where: {
            OR: [
              { employeeId: id },
              data.employeeId ? { employeeId: data.employeeId.trim().toUpperCase() } : undefined,
              data.email ? { email: data.email.trim().toLowerCase() } : undefined,
            ].filter(Boolean) as Prisma.StaffWhereInput[],
          },
        });
      }

      if (!staff) {
        return { success: false, error: "Staff member record not found in database.", code: "NOT_FOUND" };
      }

      const targetId = staff.id;

      // Validate uniqueness
      const conflictConditions: Prisma.StaffWhereInput[] = [];
      const cleanEmpId = data.employeeId ? data.employeeId.trim().toUpperCase() : undefined;
      const cleanEmail = data.email ? data.email.trim().toLowerCase() : undefined;

      if (cleanEmpId && cleanEmpId !== staff.employeeId) {
        conflictConditions.push({ employeeId: cleanEmpId });
      }
      if (cleanEmail && cleanEmail !== staff.email.toLowerCase()) {
        conflictConditions.push({ email: cleanEmail });
      }

      if (conflictConditions.length > 0) {
        const conflict = await prisma.staff.findFirst({
          where: {
            id: { not: targetId },
            OR: conflictConditions,
          },
        });

        if (conflict) {
          if (cleanEmpId && conflict.employeeId === cleanEmpId) {
            return {
              success: false,
              error: `Employee ID "${cleanEmpId}" is already registered to "${conflict.fullName}".`,
              code: "DUPLICATE_EMPLOYEE_ID",
            };
          }
          if (cleanEmail && conflict.email.toLowerCase() === cleanEmail) {
            return {
              success: false,
              error: `Email address "${cleanEmail}" is already registered to "${conflict.fullName}".`,
              code: "DUPLICATE_EMAIL",
            };
          }
        }
      }

      if (data.departmentId) {
        const dept = await prisma.department.findUnique({ where: { id: data.departmentId } });
        if (!dept) {
          return { success: false, error: "Specified department does not exist.", code: "INVALID_DEPARTMENT" };
        }
      }

      const staffUpdate: Prisma.StaffUpdateInput = {};
      if (data.fullName !== undefined) staffUpdate.fullName = data.fullName.trim();
      if (cleanEmpId !== undefined) staffUpdate.employeeId = cleanEmpId;
      if (cleanEmail !== undefined) staffUpdate.email = cleanEmail;
      if (data.phone !== undefined) staffUpdate.phone = data.phone.trim();
      if (data.designation !== undefined) staffUpdate.designation = data.designation.trim();
      if (data.category !== undefined) staffUpdate.category = data.category;
      if (data.status !== undefined) staffUpdate.status = data.status.toUpperCase();
      if (data.departmentId !== undefined) {
        staffUpdate.department = { connect: { id: data.departmentId } };
      }
      if (data.qualification !== undefined) staffUpdate.qualification = data.qualification ? data.qualification.trim() : null;
      if (data.specialization !== undefined) staffUpdate.specialization = data.specialization ? data.specialization.trim() : null;
      if (data.officeLocation !== undefined) staffUpdate.officeLocation = data.officeLocation ? data.officeLocation.trim() : null;
      if (data.workloadHours !== undefined) staffUpdate.workloadHours = data.workloadHours !== null && !isNaN(Number(data.workloadHours)) ? Number(data.workloadHours) : null;
      if (data.employmentType !== undefined) staffUpdate.employmentType = data.employmentType ? data.employmentType.trim() : null;

      const updated = await prisma.staff.update({
        where: { id: targetId },
        data: staffUpdate,
        include: {
          department: true,
          userAccount: true,
          teachingAssignments: {
            include: {
              subject: true,
              division: true,
            },
          },
        },
      });

      return { success: true, data: updated };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to update staff member";
      return { success: false, error: message };
    }
  }

  /**
   * Deletes a staff member after removing assignments.
   */
  static async deleteStaff(id: string): Promise<Result<boolean>> {
    try {
      let staff = await prisma.staff.findUnique({ where: { id } });
      if (!staff) {
        staff = await prisma.staff.findFirst({ where: { employeeId: id } });
      }
      if (!staff) {
        return { success: false, error: "Staff member not found", code: "NOT_FOUND" };
      }

      const targetId = staff.id;

      // Historical retention safeguard: prevent deleting staff with academic records
      const [assignmentCount, attendanceCount] = await Promise.all([
        prisma.teachingAssignment.count({ where: { staffId: targetId } }),
        prisma.attendanceSession.count({ where: { facultyId: targetId } }),
      ]);
      if (assignmentCount > 0 || attendanceCount > 0) {
        return {
          success: false,
          error: `Cannot delete staff member: historical academic records exist (${assignmentCount} teaching assignment(s), ${attendanceCount} attendance session(s)).`,
          code: "STAFF_HAS_HISTORICAL_RECORDS",
        };
      }

      await prisma.$transaction(async (tx) => {
        await tx.teachingAssignment.deleteMany({ where: { staffId: targetId } });
        await tx.staff.delete({ where: { id: targetId } });
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to delete staff member";
      return { success: false, error: message };
    }
  }
}
