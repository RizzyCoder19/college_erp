import prisma from "@/lib/db";
import { DivisionCapacityError, lockAndCheckDivisionCapacityInTx, runCapacityTransaction } from "@/lib/dal/divisionCapacity";
import type { Role } from "@/lib/auth/roles";
import { getProgrammeScope } from "@/lib/auth/programmeScope";
import {
  detectDuplicateAdmissionApplicant,
  normalizeContactEmail,
  normalizeContactPhone,
  validateAdmissionConversionReadiness,
  validateAdmissionStageTransition,
  type AdmissionStage,
} from "@/lib/utils/admissionsFunnel";

export interface AdmissionsActor {
  id: string;
  role: Role;
  name?: string | null;
}

function canManageAdmissions(role: Role): boolean {
  return role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
}

async function assertProgrammeInScope(actor: AdmissionsActor, programmeId: string) {
  const programme = await prisma.programme.findUnique({ where: { id: programmeId } });
  if (!programme) {
    return { ok: false as const, error: "Selected programme does not exist.", code: "NOT_FOUND" };
  }
  const scopeRes = await getProgrammeScope(actor);
  if (!scopeRes.success) {
    return { ok: false as const, error: "Access denied for this programme scope.", code: "FORBIDDEN" };
  }
  if (scopeRes.data && !scopeRes.data.programmeIds.includes(programmeId)) {
    return { ok: false as const, error: "Access denied for this programme's admissions pipeline.", code: "FORBIDDEN" };
  }
  return { ok: true as const, programme };
}

export const AdmissionsRepository = {
  async getFormOptions(actor: AdmissionsActor) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Admissions access requires Principal or HOD role.", code: "FORBIDDEN" };
    }
    const scopeRes = await getProgrammeScope(actor);
    if (!scopeRes.success) {
      return { success: false as const, error: "Access denied for this programme scope.", code: "FORBIDDEN" };
    }
    const programmes = await prisma.programme.findMany({
      where: {
        status: "ACTIVE",
        ...(scopeRes.data ? { id: { in: scopeRes.data.programmeIds } } : {}),
      },
      include: {
        semesters: {
          orderBy: { semesterNumber: "asc" },
          include: { divisions: { orderBy: { name: "asc" } } },
        },
      },
      orderBy: { code: "asc" },
    });
    const academicYears = await prisma.academicYear.findMany({
      orderBy: [{ isCurrent: "desc" }, { startDate: "desc" }],
    });
    return { success: true as const, data: { programmes, academicYears } };
  },

  async listApplications(
    actor: AdmissionsActor,
    filters?: { stage?: string; programmeId?: string; query?: string }
  ) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Admissions access requires Principal or HOD role.", code: "FORBIDDEN" };
    }
    const scopeRes = await getProgrammeScope(actor);
    if (!scopeRes.success) {
      return { success: false as const, error: "Access denied for this programme scope.", code: "FORBIDDEN" };
    }
    const where: Record<string, unknown> = {};
    if (scopeRes.data) {
      where.programmeId = { in: scopeRes.data.programmeIds };
    }
    if (filters?.programmeId && filters.programmeId !== "ALL") {
      if (scopeRes.data && !scopeRes.data.programmeIds.includes(filters.programmeId)) {
        return { success: false as const, error: "Access denied for this programme's admissions pipeline.", code: "FORBIDDEN" };
      }
      where.programmeId = filters.programmeId;
    }
    if (filters?.stage && filters.stage !== "ALL") {
      where.stage = filters.stage;
    }

    const apps = await prisma.admissionApplication.findMany({
      where,
      include: {
        applicant: true,
        activities: { orderBy: { createdAt: "desc" }, take: 5 },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 150,
    });

    const programmes = await prisma.programme.findMany({
      select: { id: true, code: true, name: true },
    });
    const progMap = new Map(programmes.map((p) => [p.id, p]));
    const years = await prisma.academicYear.findMany({
      select: { id: true, name: true, isCurrent: true },
    });
    const yearMap = new Map(years.map((y) => [y.id, y]));

    const q = filters?.query?.trim().toLowerCase();
    const filtered = q
      ? apps.filter(
          (a) =>
            a.applicationNumber.toLowerCase().includes(q) ||
            a.applicant.fullName.toLowerCase().includes(q) ||
            (a.applicant.normalizedEmail ?? "").toLowerCase().includes(q) ||
            (a.applicant.normalizedPhone ?? "").toLowerCase().includes(q)
        )
      : apps;

    return {
      success: true as const,
      data: filtered.map((a) => ({
        ...a,
        programmeCode: progMap.get(a.programmeId)?.code ?? "UNKNOWN",
        programmeName: progMap.get(a.programmeId)?.name ?? "Unknown Programme",
        academicYearName: yearMap.get(a.academicYearId)?.name ?? "Academic Year",
      })),
    };
  },

  async registerProspectAndApplication(
    actor: AdmissionsActor,
    input: {
      fullName: string;
      email?: string;
      phone?: string;
      guardianName?: string;
      guardianPhone?: string;
      sourceChannel?: string;
      programmeId: string;
      academicYearId: string;
      notes?: string;
    }
  ) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Only Principal or HOD may register admissions prospects.", code: "FORBIDDEN" };
    }

    const fullName = input.fullName.trim();
    const normalizedEmail = normalizeContactEmail(input.email);
    const normalizedPhone = normalizeContactPhone(input.phone);

    if (fullName.length < 2 || fullName.length > 120) {
      return { success: false as const, error: "Applicant full name is required (2-120 chars).", code: "VALIDATION_ERROR" };
    }
    if (!normalizedEmail && !normalizedPhone) {
      return {
        success: false as const,
        error: "Provide at least an email address or phone number for duplicate protection.",
        code: "VALIDATION_ERROR",
      };
    }

    const progCheck = await assertProgrammeInScope(actor, input.programmeId);
    if (!progCheck.ok) {
      return { success: false as const, error: progCheck.error, code: progCheck.code };
    }
    if (progCheck.programme.status !== "ACTIVE") {
      return { success: false as const, error: "New admissions require an active programme.", code: "VALIDATION_ERROR" };
    }

    const year = await prisma.academicYear.findUnique({ where: { id: input.academicYearId } });
    if (!year) {
      return { success: false as const, error: "Selected academic year was not found.", code: "NOT_FOUND" };
    }

    const existingApplicants = await prisma.admissionApplicant.findMany({
      select: { id: true, fullName: true, normalizedEmail: true, normalizedPhone: true },
    });
    const dupCheck = detectDuplicateAdmissionApplicant(
      { email: normalizedEmail, phone: normalizedPhone },
      existingApplicants
    );
    if (dupCheck.duplicate) {
      return {
        success: false as const,
        error: `Duplicate prospect detected by ${dupCheck.matchedBy} (Applicant ID: ${dupCheck.matchedApplicantId}).`,
        code: "DUPLICATE_APPLICANT",
      };
    }

    if (normalizedEmail) {
      const existingStudent = await prisma.student.findUnique({ where: { email: normalizedEmail } });
      if (existingStudent) {
        return {
          success: false as const,
          error: `Email ${normalizedEmail} already belongs to enrolled student ${existingStudent.rollNumber}.`,
          code: "DUPLICATE_STUDENT",
        };
      }
    }

    const yrNum = new Date().getFullYear();

    const created = await prisma.$transaction(async (tx) => {
      const count = await tx.admissionApplication.count();
      const applicationNumber = `ADM-${yrNum}-${String(count + 1).padStart(4, "0")}`;

      const applicant = await tx.admissionApplicant.create({
        data: {
          fullName,
          normalizedEmail,
          normalizedPhone,
          guardianName: input.guardianName?.trim() || null,
          guardianPhone: normalizeContactPhone(input.guardianPhone),
          sourceChannel: input.sourceChannel?.trim() || "WALK_IN",
        },
      });

      const application = await tx.admissionApplication.create({
        data: {
          applicationNumber,
          applicantId: applicant.id,
          academicYearId: input.academicYearId,
          programmeId: input.programmeId,
          stage: "ENQUIRY",
          decisionNotes: input.notes?.trim() || null,
        },
      });

      await tx.admissionActivity.create({
        data: {
          applicationId: application.id,
          actorUserId: actor.id,
          activityType: "CREATED",
          fromStage: null,
          toStage: "ENQUIRY",
          summary: `Prospect ${fullName} registered for ${progCheck.programme.code} (${applicationNumber}).`,
        },
      });

      return { applicant, application };
    });

    return { success: true as const, data: created };
  },

  async transitionStage(
    actor: AdmissionsActor,
    applicationId: string,
    toStage: AdmissionStage,
    notes?: string
  ) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Only Principal or HOD may transition admission stages.", code: "FORBIDDEN" };
    }
    const app = await prisma.admissionApplication.findUnique({ where: { id: applicationId } });
    if (!app) {
      return { success: false as const, error: "Application not found.", code: "NOT_FOUND" };
    }
    const progCheck = await assertProgrammeInScope(actor, app.programmeId);
    if (!progCheck.ok) {
      return { success: false as const, error: progCheck.error, code: progCheck.code };
    }

    const check = validateAdmissionStageTransition(app.stage as AdmissionStage, toStage);
    if (!check.allowed) {
      return { success: false as const, error: check.reason ?? "Invalid stage transition.", code: "VALIDATION_ERROR" };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.admissionApplication.updateMany({
        where: { id: applicationId, stage: app.stage },
        data: {
          stage: toStage,
          decisionNotes: notes?.trim() ? notes.trim() : app.decisionNotes,
        },
      });
      if (res.count === 0) throw new Error("CONCURRENT_MODIFICATION");

      await tx.admissionActivity.create({
        data: {
          applicationId,
          actorUserId: actor.id,
          activityType: "STAGE_CHANGE",
          fromStage: app.stage,
          toStage,
          summary: notes?.trim()
            ? `Stage moved ${app.stage} → ${toStage}: ${notes.trim()}`
            : `Stage moved ${app.stage} → ${toStage}.`,
        },
      });
      return tx.admissionApplication.findUniqueOrThrow({ where: { id: applicationId } });
    });

    return { success: true as const, data: updated };
  },

  async updateDocumentsAndFollowUp(
    actor: AdmissionsActor,
    applicationId: string,
    input: { documentsVerified?: boolean; followUpIso?: string | null; notes?: string }
  ) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Forbidden.", code: "FORBIDDEN" };
    }
    const app = await prisma.admissionApplication.findUnique({ where: { id: applicationId } });
    if (!app) {
      return { success: false as const, error: "Application not found.", code: "NOT_FOUND" };
    }
    const progCheck = await assertProgrammeInScope(actor, app.programmeId);
    if (!progCheck.ok) {
      return { success: false as const, error: progCheck.error, code: progCheck.code };
    }

    const followUpAt = input.followUpIso ? new Date(input.followUpIso) : undefined;
    if (followUpAt && Number.isNaN(followUpAt.getTime())) {
      return { success: false as const, error: "Invalid follow-up date.", code: "VALIDATION_ERROR" };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextDoc =
        typeof input.documentsVerified === "boolean" ? input.documentsVerified : app.documentsVerified;
      const res = await tx.admissionApplication.update({
        where: { id: applicationId },
        data: {
          documentsVerified: nextDoc,
          followUpAt: input.followUpIso === null ? null : followUpAt ?? app.followUpAt,
          decisionNotes: input.notes?.trim() ? input.notes.trim() : app.decisionNotes,
        },
      });
      await tx.admissionActivity.create({
        data: {
          applicationId,
          actorUserId: actor.id,
          activityType: "DOC_CHECK",
          summary: `Updated verification (${nextDoc ? "Verified" : "Pending"})${
            followUpAt ? ` and follow-up (${followUpAt.toISOString().slice(0, 10)})` : ""
          }.`,
        },
      });
      return res;
    });

    return { success: true as const, data: updated };
  },

  async convertToStudentAndEnrolment(
    actor: AdmissionsActor,
    applicationId: string,
    input: { semesterId: string; divisionId: string; dobIso: string }
  ) {
    if (!canManageAdmissions(actor.role)) {
      return { success: false as const, error: "Only Principal or HOD may convert offered applicants.", code: "FORBIDDEN" };
    }
    const app = await prisma.admissionApplication.findUnique({
      where: { id: applicationId },
      include: { applicant: true },
    });
    if (!app) {
      return { success: false as const, error: "Application not found.", code: "NOT_FOUND" };
    }
    const progCheck = await assertProgrammeInScope(actor, app.programmeId);
    if (!progCheck.ok) {
      return { success: false as const, error: progCheck.error, code: progCheck.code };
    }

    const dob = new Date(input.dobIso);
    if (Number.isNaN(dob.getTime())) {
      return { success: false as const, error: "Valid date of birth is required for Student creation.", code: "VALIDATION_ERROR" };
    }

    const email = app.applicant.normalizedEmail ?? `${app.applicationNumber.toLowerCase()}@pending.rpihm.ac.in`;
    const existingStudent = await prisma.student.findUnique({ where: { email } });

    const readiness = validateAdmissionConversionReadiness({
      stage: app.stage as AdmissionStage,
      programmeCode: progCheck.programme.code,
      documentsVerified: app.documentsVerified,
      existingConvertedStudentId: app.applicant.convertedStudentId ?? app.convertedEnrolmentId,
      matchingActiveStudentId: existingStudent?.id ?? null,
    });
    if (!readiness.ready) {
      return { success: false as const, error: readiness.reason ?? "Conversion blocked.", code: "CONVERSION_BLOCKED" };
    }

    const division = await prisma.division.findUnique({
      where: { id: input.divisionId },
      include: { semester: true },
    });
    if (!division || division.semesterId !== input.semesterId || division.semester.programmeId !== app.programmeId) {
      return {
        success: false as const,
        error: "Division and semester must belong to the application's programme.",
        code: "VALIDATION_ERROR",
      };
    }

    try {
      const result = await runCapacityTransaction(async (tx) => {
        const cap = await lockAndCheckDivisionCapacityInTx(tx, {
          divisionId: input.divisionId,
          academicYearId: app.academicYearId,
        });
        if (!cap.allowed) {
          throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
        }

        const studentCount = await tx.student.count();
        const seq = String(studentCount + 1).padStart(3, "0");
        const yr = new Date().getFullYear();
        const rollNumber = `RPIHM-${yr}-${seq}-${app.applicationNumber.slice(-4)}`;
        const prn = `${yr}0164${String(studentCount + 1).padStart(8, "0")}`;

        const student = await tx.student.create({
          data: {
            rollNumber,
            prn,
            fullName: app.applicant.fullName,
            email,
            phone: app.applicant.normalizedPhone ?? "0000000000",
            dob,
            status: "ACTIVE",
            currentSemester: division.semester.semesterNumber,
            guardianName: app.applicant.guardianName,
            guardianPhone: app.applicant.guardianPhone,
          },
        });

        const enrolment = await tx.enrolment.create({
          data: {
            studentId: student.id,
            academicYearId: app.academicYearId,
            programmeId: app.programmeId,
            semesterId: input.semesterId,
            divisionId: input.divisionId,
            status: "ENROLLED",
          },
        });

        await tx.admissionApplicant.update({
          where: { id: app.applicantId },
          data: { convertedStudentId: student.id },
        });

        await tx.admissionApplication.update({
          where: { id: app.id },
          data: { convertedEnrolmentId: enrolment.id },
        });

        await tx.admissionActivity.create({
          data: {
            applicationId: app.id,
            actorUserId: actor.id,
            activityType: "CONVERSION",
            fromStage: app.stage,
            toStage: app.stage,
            summary: `Converted to Student (${student.rollNumber}) and Enrolment (${enrolment.id}). No auto-invoice created.`,
          },
        });

        return { student, enrolment };
      });

      return { success: true as const, data: result };
    } catch (error: unknown) {
      if (error instanceof DivisionCapacityError) {
        return { success: false as const, error: error.message, code: error.code };
      }
      throw error;
    }
  },

  async getPipelineSummary(actor: AdmissionsActor) {
    const res = await this.listApplications(actor);
    if (!res.success) return null;
    const apps = res.data;
    return {
      total: apps.length,
      offered: apps.filter((a) => a.stage === "OFFERED").length,
      converted: apps.filter((a) => Boolean(a.convertedEnrolmentId)).length,
      pendingReview: apps.filter((a) =>
        ["SUBMITTED", "UNDER_REVIEW", "DECISION_PENDING"].includes(a.stage)
      ).length,
    };
  },
};
