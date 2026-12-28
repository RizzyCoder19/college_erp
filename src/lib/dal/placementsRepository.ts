import prisma from "@/lib/db";
import type { ProgrammeScope } from "@/lib/auth/programmeScope";
import { Result } from "./types";

export interface PlacementOverviewDTO {
  counts: {
    employers: number;
    activeDrives: number;
    totalDrives: number;
    applications: number;
    selected: number;
  };
  employers: Array<{
    id: string;
    name: string;
    industry: string | null;
    website: string | null;
    contactName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    location: string | null;
    notes: string | null;
    status: string;
    driveCount: number;
  }>;
  drives: Array<{
    id: string;
    employerId: string;
    employerName: string;
    academicYearId: string | null;
    academicYearCode: string | null;
    title: string;
    roleTitle: string;
    description: string | null;
    location: string | null;
    packageRange: string | null;
    applicationDeadline: Date | null;
    driveDate: Date | null;
    minCgpa: number | null;
    maxBacklogs: number | null;
    minAttendancePct: number | null;
    eligibilityNotes: string | null;
    hasConfiguredEligibility: boolean;
    status: string;
    applicationCount: number;
    selectedCount: number;
  }>;
  applications: Array<{
    id: string;
    driveId: string;
    driveTitle: string;
    employerName: string;
    studentId: string;
    studentName: string;
    studentPrn: string;
    status: string;
    stageNotes: string | null;
    outcomePackage: string | null;
    offerDate: Date | null;
    appliedAt: Date;
  }>;
}

const VALID_DRIVE_STATUSES = ["DRAFT", "OPEN", "CLOSED", "COMPLETED", "CANCELLED"] as const;
const VALID_EMPLOYER_STATUSES = ["ACTIVE", "INACTIVE"] as const;
const VALID_APP_STATUSES = ["APPLIED", "SHORTLISTED", "INTERVIEWING", "SELECTED", "REJECTED", "WITHDRAWN"] as const;

export class PlacementsRepository {
  static async getOverview(academicYearCode?: string, scope?: ProgrammeScope): Promise<Result<PlacementOverviewDTO>> {
    try {
      let ayId: string | undefined;
      if (academicYearCode) {
        const ay = await prisma.academicYear.findUnique({ where: { code: academicYearCode }, select: { id: true } });
        ayId = ay?.id;
      }

      const [employers, drives, applications] = await Promise.all([
        prisma.employer.findMany({
          include: { _count: { select: { drives: true } } },
          orderBy: { name: "asc" },
        }),
        prisma.placementDrive.findMany({
          where: ayId ? { OR: [{ academicYearId: ayId }, { academicYearId: null }] } : undefined,
          include: {
            employer: { select: { name: true } },
            academicYear: { select: { code: true } },
            applications: { ...(scope ? { where: { studentId: { in: scope.studentIds } } } : {}), select: { status: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.placementApplication.findMany({
          where: {
            ...(ayId ? { drive: { OR: [{ academicYearId: ayId }, { academicYearId: null }] } } : {}),
            ...(scope ? { studentId: { in: scope.studentIds } } : {}),
          },
          include: {
            drive: { select: { title: true, employer: { select: { name: true } } } },
            student: { select: { fullName: true, prn: true } },
          },
          orderBy: { appliedAt: "desc" },
        }),
      ]);

      return {
        success: true,
        data: {
          counts: {
            employers: employers.length,
            activeDrives: drives.filter((d) => d.status === "OPEN").length,
            totalDrives: drives.length,
            applications: applications.length,
            selected: applications.filter((a) => a.status === "SELECTED").length,
          },
          employers: employers.map((e) => ({
            id: e.id,
            name: e.name,
            industry: e.industry,
            website: e.website,
            contactName: e.contactName,
            contactEmail: e.contactEmail,
            contactPhone: e.contactPhone,
            location: e.location,
            notes: e.notes,
            status: e.status,
            driveCount: e._count.drives,
          })),
          drives: drives.map((d) => ({
            id: d.id,
            employerId: d.employerId,
            employerName: d.employer.name,
            academicYearId: d.academicYearId,
            academicYearCode: d.academicYear?.code ?? null,
            title: d.title,
            roleTitle: d.roleTitle,
            description: d.description,
            location: d.location,
            packageRange: d.packageRange,
            applicationDeadline: d.applicationDeadline,
            driveDate: d.driveDate,
            minCgpa: d.minCgpa,
            maxBacklogs: d.maxBacklogs,
            minAttendancePct: d.minAttendancePct,
            eligibilityNotes: d.eligibilityNotes,
            hasConfiguredEligibility:
              d.minCgpa !== null || d.maxBacklogs !== null || d.minAttendancePct !== null || Boolean(d.eligibilityNotes?.trim()),
            status: d.status,
            applicationCount: d.applications.length,
            selectedCount: d.applications.filter((a) => a.status === "SELECTED").length,
          })),
          applications: applications.map((a) => ({
            id: a.id,
            driveId: a.driveId,
            driveTitle: a.drive.title,
            employerName: a.drive.employer.name,
            studentId: a.studentId,
            studentName: a.student.fullName,
            studentPrn: a.student.prn,
            status: a.status,
            stageNotes: a.stageNotes,
            outcomePackage: a.outcomePackage,
            offerDate: a.offerDate,
            appliedAt: a.appliedAt,
          })),
        },
      };
    } catch (err) {
      console.error("[PlacementsRepository.getOverview]", err);
      return { success: false, error: "Failed to load placement records.", code: "DATABASE_ERROR" };
    }
  }

  static async createEmployer(input: {
    name: string;
    industry?: string;
    website?: string;
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
    location?: string;
    notes?: string;
  }): Promise<Result<{ id: string; name: string }>> {
    const name = input.name?.trim();
    if (!name || name.length < 2) {
      return { success: false, error: "Employer name must be at least 2 characters.", code: "VALIDATION_ERROR" };
    }
    try {
      const existing = await prisma.employer.findUnique({ where: { name } });
      if (existing) {
        return { success: false, error: `Employer '${name}' already exists.`, code: "DUPLICATE" };
      }
      const created = await prisma.employer.create({
        data: {
          name,
          industry: input.industry?.trim() || null,
          website: input.website?.trim() || null,
          contactName: input.contactName?.trim() || null,
          contactEmail: input.contactEmail?.trim() || null,
          contactPhone: input.contactPhone?.trim() || null,
          location: input.location?.trim() || null,
          notes: input.notes?.trim() || null,
          status: "ACTIVE",
        },
        select: { id: true, name: true },
      });
      return { success: true, data: created };
    } catch (err) {
      console.error("[PlacementsRepository.createEmployer]", err);
      return { success: false, error: "Failed to create employer record.", code: "DATABASE_ERROR" };
    }
  }

  static async createDrive(input: {
    employerId: string;
    academicYearCode?: string;
    title: string;
    roleTitle: string;
    description?: string;
    location?: string;
    packageRange?: string;
    applicationDeadline?: string | Date | null;
    driveDate?: string | Date | null;
    minCgpa?: number | null;
    maxBacklogs?: number | null;
    minAttendancePct?: number | null;
    eligibilityNotes?: string;
    status?: string;
  }): Promise<Result<{ id: string; title: string; status: string }>> {
    const title = input.title?.trim();
    const roleTitle = input.roleTitle?.trim();
    if (!input.employerId || !title || !roleTitle) {
      return { success: false, error: "Employer, drive title, and role title are required.", code: "VALIDATION_ERROR" };
    }
    const status = (input.status || "DRAFT").toUpperCase();
    if (!(VALID_DRIVE_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid drive status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    if (input.minCgpa !== undefined && input.minCgpa !== null && (input.minCgpa < 0 || input.minCgpa > 10)) {
      return { success: false, error: "Minimum CGPA must be between 0 and 10.", code: "VALIDATION_ERROR" };
    }
    if (input.minAttendancePct !== undefined && input.minAttendancePct !== null && (input.minAttendancePct < 0 || input.minAttendancePct > 100)) {
      return { success: false, error: "Minimum attendance percentage must be between 0 and 100.", code: "VALIDATION_ERROR" };
    }

    try {
      const emp = await prisma.employer.findUnique({ where: { id: input.employerId }, select: { id: true } });
      if (!emp) return { success: false, error: "Employer not found.", code: "NOT_FOUND" };

      let academicYearId: string | null = null;
      if (input.academicYearCode) {
        const ay = await prisma.academicYear.findUnique({ where: { code: input.academicYearCode }, select: { id: true } });
        academicYearId = ay?.id ?? null;
      }

      const parsedDeadline = input.applicationDeadline ? new Date(input.applicationDeadline) : null;
      const parsedDriveDate = input.driveDate ? new Date(input.driveDate) : null;
      if (parsedDeadline && Number.isNaN(parsedDeadline.getTime())) {
        return { success: false, error: "Invalid application deadline date.", code: "VALIDATION_ERROR" };
      }
      if (parsedDriveDate && Number.isNaN(parsedDriveDate.getTime())) {
        return { success: false, error: "Invalid drive date.", code: "VALIDATION_ERROR" };
      }

      const created = await prisma.placementDrive.create({
        data: {
          employerId: input.employerId,
          academicYearId,
          title,
          roleTitle,
          description: input.description?.trim() || null,
          location: input.location?.trim() || null,
          packageRange: input.packageRange?.trim() || null,
          applicationDeadline: parsedDeadline,
          driveDate: parsedDriveDate,
          minCgpa: input.minCgpa ?? null,
          maxBacklogs: input.maxBacklogs ?? null,
          minAttendancePct: input.minAttendancePct ?? null,
          eligibilityNotes: input.eligibilityNotes?.trim() || null,
          status,
        },
        select: { id: true, title: true, status: true },
      });
      return { success: true, data: created };
    } catch (err) {
      console.error("[PlacementsRepository.createDrive]", err);
      return { success: false, error: "Failed to create placement drive.", code: "DATABASE_ERROR" };
    }
  }

  static async createApplication(input: {
    driveId: string;
    studentId: string;
    stageNotes?: string;
  }): Promise<Result<{ id: string; status: string }>> {
    if (!input.driveId || !input.studentId) {
      return { success: false, error: "Drive and student are required.", code: "VALIDATION_ERROR" };
    }
    try {
      const [drive, student] = await Promise.all([
        prisma.placementDrive.findUnique({ where: { id: input.driveId }, select: { id: true, status: true } }),
        prisma.student.findUnique({ where: { id: input.studentId }, select: { id: true } }),
      ]);
      if (!drive) return { success: false, error: "Placement drive not found.", code: "NOT_FOUND" };
      if (!student) return { success: false, error: "Student not found.", code: "NOT_FOUND" };
      if (drive.status !== "OPEN") {
        return { success: false, error: `Cannot apply to a ${drive.status} placement drive. Only OPEN drives accept applications.`, code: "INVALID_STATE" };
      }

      const existing = await prisma.placementApplication.findUnique({
        where: { driveId_studentId: { driveId: input.driveId, studentId: input.studentId } },
      });
      if (existing) {
        return { success: false, error: "This student has already applied to this placement drive.", code: "DUPLICATE" };
      }

      const created = await prisma.placementApplication.create({
        data: {
          driveId: input.driveId,
          studentId: input.studentId,
          status: "APPLIED",
          stageNotes: input.stageNotes?.trim() || null,
        },
        select: { id: true, status: true },
      });
      return { success: true, data: created };
    } catch (err) {
      const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code?: unknown }).code) : "";
      if (code === "P2002") {
        return { success: false, error: "This student has already applied to this placement drive.", code: "DUPLICATE" };
      }
      console.error("[PlacementsRepository.createApplication]", err);
      return { success: false, error: "Failed to record placement application.", code: "DATABASE_ERROR" };
    }
  }

  static async updateDriveStatus(input: {
    driveId: string;
    status: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const status = (input.status || "").toUpperCase();
    if (!(VALID_DRIVE_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid drive status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    try {
      const existing = await prisma.placementDrive.findUnique({ where: { id: input.driveId }, select: { id: true, status: true } });
      if (!existing) return { success: false, error: "Placement drive not found.", code: "NOT_FOUND" };
      if ((existing.status === "CANCELLED" || existing.status === "COMPLETED") && status !== existing.status) {
        return {
          success: false,
          error: `Placement drive in terminal status '${existing.status}' cannot transition to '${status}'.`,
          code: "INVALID_STATE",
        };
      }

      const updated = await prisma.placementDrive.update({
        where: { id: input.driveId },
        data: { status },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[PlacementsRepository.updateDriveStatus]", err);
      return { success: false, error: "Failed to update placement drive status.", code: "DATABASE_ERROR" };
    }
  }

  static async updateEmployerStatus(input: {
    employerId: string;
    status: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const status = (input.status || "").toUpperCase();
    if (!(VALID_EMPLOYER_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid employer status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    try {
      const updated = await prisma.employer.update({
        where: { id: input.employerId },
        data: { status },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[PlacementsRepository.updateEmployerStatus]", err);
      return { success: false, error: "Failed to update employer status.", code: "DATABASE_ERROR" };
    }
  }

  static async listStudentOptions(query?: string, scope?: ProgrammeScope): Promise<Result<Array<{ id: string; fullName: string; prn: string; status: string }>>> {
    try {
      const q = query?.trim();
      const students = await prisma.student.findMany({
        where: {
          ...(scope ? { id: { in: scope.studentIds } } : {}),
          ...(q ? {
              OR: [
                { fullName: { contains: q } },
                { prn: { contains: q } },
              ],
            } : {}),
        },
        select: { id: true, fullName: true, prn: true, status: true },
        orderBy: { fullName: "asc" },
        take: 50,
      });
      return { success: true, data: students };
    } catch (err) {
      console.error("[PlacementsRepository.listStudentOptions]", err);
      return { success: false, error: "Failed to load student directory options.", code: "DATABASE_ERROR" };
    }
  }

  static async updateApplicationStatus(input: {
    applicationId: string;
    status: string;
    stageNotes?: string;
    outcomePackage?: string;
  }): Promise<Result<{ id: string; status: string }>> {
    const status = (input.status || "").toUpperCase();
    if (!(VALID_APP_STATUSES as readonly string[]).includes(status)) {
      return { success: false, error: `Invalid application status '${status}'.`, code: "VALIDATION_ERROR" };
    }
    try {
      const existing = await prisma.placementApplication.findUnique({ where: { id: input.applicationId }, select: { id: true, status: true } });
      if (!existing) return { success: false, error: "Placement application not found.", code: "NOT_FOUND" };
      if ((existing.status === "WITHDRAWN" || existing.status === "REJECTED") && status !== existing.status) {
        return {
          success: false,
          error: `Application in terminal status '${existing.status}' cannot transition to '${status}'.`,
          code: "INVALID_STATE",
        };
      }

      const updated = await prisma.placementApplication.update({
        where: { id: input.applicationId },
        data: {
          status,
          stageNotes: input.stageNotes?.trim() || undefined,
          outcomePackage: input.outcomePackage?.trim() || undefined,
          offerDate: status === "SELECTED" ? new Date() : undefined,
        },
        select: { id: true, status: true },
      });
      return { success: true, data: updated };
    } catch (err) {
      console.error("[PlacementsRepository.updateApplicationStatus]", err);
      return { success: false, error: "Failed to update application status.", code: "DATABASE_ERROR" };
    }
  }
}
