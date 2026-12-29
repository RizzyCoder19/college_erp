import prisma from "@/lib/db";
import type { Role } from "@/lib/auth/roles";
import { getProgrammeScope } from "@/lib/auth/programmeScope";
import {
  calculateInclusiveLeaveDays,
  detectLeaveDateOverlap,
  validateLeaveTransition,
  type LeaveApplicantType,
  type LeaveCategory,
  type LeaveStatus,
} from "@/lib/utils/leaveManagement";

export interface LeaveActor {
  id: string;
  role: Role;
  name?: string | null;
  studentId?: string | null;
  staffId?: string | null;
}

const VALID_CATEGORIES: LeaveCategory[] = [
  "MEDICAL",
  "PERSONAL",
  "ACADEMIC_DUTY",
  "DUTY_LEAVE",
  "OTHER",
];

async function getScopedStaffIdsForHod(programmeIds: string[]): Promise<string[]> {
  if (programmeIds.length === 0) return [];
  const assignments = await prisma.teachingAssignment.findMany({
    where: { division: { semester: { programmeId: { in: programmeIds } } } },
    select: { staffId: true },
  });
  return Array.from(new Set(assignments.map((a) => a.staffId)));
}

export const LeaveRepository = {
  async listLeaveRequests(
    actor: LeaveActor,
    filters?: { applicantType?: string; status?: string; programmeId?: string; query?: string }
  ) {
    const where: Record<string, unknown> = {};

    if (actor.role === "STUDENT_VIEWER") {
      if (!actor.studentId) return { success: true as const, data: [] };
      where.studentId = actor.studentId;
    } else if (actor.role === "FACULTY_MEMBER") {
      where.OR = [
        { requesterUserId: actor.id },
        ...(actor.staffId ? [{ staffId: actor.staffId }] : []),
      ];
    } else if (actor.role === "ACADEMIC_ADMIN") {
      const scopeRes = await getProgrammeScope(actor);
      if (!scopeRes.success) {
        return { success: true as const, data: [] };
      }
      if (scopeRes.data) {
        const scopedStaffIds = await getScopedStaffIdsForHod(scopeRes.data.programmeIds);
        where.OR = [
          { programmeId: { in: scopeRes.data.programmeIds } },
          ...(scopedStaffIds.length > 0
            ? [{ applicantType: "FACULTY", staffId: { in: scopedStaffIds } }]
            : []),
          { requesterUserId: actor.id },
        ];
      }
    }

    if (filters?.applicantType && filters.applicantType !== "ALL") {
      where.applicantType = filters.applicantType;
    }
    if (filters?.status && filters.status !== "ALL") {
      where.status = filters.status;
    }
    if (filters?.programmeId && filters.programmeId !== "ALL") {
      // Intersect the requested filter with the role-derived predicate above.
      where.AND = [{ programmeId: filters.programmeId }];
    }

    const rows = await prisma.leaveRequest.findMany({
      where,
      include: { audits: { orderBy: { createdAt: "desc" }, take: 5 } },
      orderBy: [{ createdAt: "desc" }],
      take: 150,
    });

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.requesterUserId, r.reviewedByUserId])
          .filter((v): v is string => Boolean(v))
      )
    );
    const users =
      userIds.length > 0
        ? await prisma.userAccount.findMany({
            where: { id: { in: userIds } },
            select: { id: true, fullName: true, role: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const q = filters?.query?.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.requestNumber.toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q) ||
            r.leaveCategory.toLowerCase().includes(q) ||
            (userMap.get(r.requesterUserId)?.fullName ?? "").toLowerCase().includes(q)
        )
      : rows;

    return {
      success: true as const,
      data: filtered.map((r) => ({
        ...r,
        requesterName: userMap.get(r.requesterUserId)?.fullName ?? "Campus User",
        reviewerName: r.reviewedByUserId ? (userMap.get(r.reviewedByUserId)?.fullName ?? "Reviewer") : null,
      })),
    };
  },

  async submitLeaveRequest(
    actor: LeaveActor,
    input: {
      applicantType: LeaveApplicantType;
      leaveCategory: string;
      startDateIso: string;
      endDateIso: string;
      reason: string;
      studentId?: string | null;
      staffId?: string | null;
      programmeId?: string | null;
      academicYearId?: string | null;
    }
  ) {
    const reason = input.reason.trim();
    if (reason.length < 5 || reason.length > 2000) {
      return {
        success: false as const,
        error: "Leave reason must be between 5 and 2000 characters.",
        code: "VALIDATION_ERROR",
      };
    }

    if (actor.role === "STUDENT_VIEWER" && input.applicantType !== "STUDENT") {
      return { success: false as const, error: "Students can only submit student leave requests.", code: "FORBIDDEN" };
    }
    if (actor.role === "FACULTY_MEMBER" && input.applicantType !== "FACULTY") {
      return { success: false as const, error: "Faculty can only submit faculty leave requests for themselves.", code: "FORBIDDEN" };
    }

    const startDate = new Date(input.startDateIso);
    const endDate = new Date(input.endDateIso);
    const dayCalc = calculateInclusiveLeaveDays(startDate, endDate);
    if (!dayCalc.valid) {
      return { success: false as const, error: dayCalc.reason ?? "Invalid leave dates.", code: "VALIDATION_ERROR" };
    }

    const targetStudentId =
      input.applicantType === "STUDENT" ? (input.studentId ?? actor.studentId ?? null) : null;
    const targetStaffId =
      input.applicantType === "FACULTY" ? (input.staffId ?? actor.staffId ?? null) : null;

    if ((actor.role === "STUDENT_VIEWER" && (!actor.studentId || targetStudentId !== actor.studentId)) ||
        (actor.role === "FACULTY_MEMBER" && (!actor.staffId || targetStaffId !== actor.staffId))) {
      return { success: false as const, error: "Leave requests must use your linked profile.", code: "FORBIDDEN" };
    }

    if (input.applicantType === "STUDENT" && !targetStudentId && actor.role === "STUDENT_VIEWER") {
      return {
        success: false as const,
        error: "Your account is not linked to a Student record.",
        code: "VALIDATION_ERROR",
      };
    }
    if (input.applicantType === "FACULTY" && !targetStaffId && actor.role === "FACULTY_MEMBER") {
      return {
        success: false as const,
        error: "Your account is not linked to a Staff record.",
        code: "VALIDATION_ERROR",
      };
    }

    let academicYearId = input.academicYearId ?? null;
    if (!academicYearId) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { isCurrent: true },
        select: { id: true },
      });
      const fallbackYear = currentYear ?? (await prisma.academicYear.findFirst({ select: { id: true } }));
      if (!fallbackYear) {
        return { success: false as const, error: "No academic year configured.", code: "NOT_FOUND" };
      }
      academicYearId = fallbackYear.id;
    }

    let programmeId = input.programmeId ?? null;
    if (targetStudentId) {
      const enrolments = await prisma.enrolment.findMany({
        where: { studentId: targetStudentId, academicYearId, status: "ENROLLED" },
        select: { programmeId: true },
        take: 2,
      });
      if (enrolments.length !== 1 || (programmeId && programmeId !== enrolments[0].programmeId)) {
        return { success: false as const, error: "A unique matching student enrolment is required.", code: "VALIDATION_ERROR" };
      }
      programmeId = enrolments[0].programmeId;
    } else if (input.applicantType === "STUDENT") {
      return { success: false as const, error: "A student profile is required.", code: "VALIDATION_ERROR" };
    }
    if (programmeId && !(await prisma.programme.findUnique({ where: { id: programmeId }, select: { id: true } }))) {
      return { success: false as const, error: "Programme not found.", code: "NOT_FOUND" };
    }
    if (actor.role === "ACADEMIC_ADMIN") {
      const scope = await getProgrammeScope(actor);
      if (!scope.success) {
        return { success: false as const, error: "Verified programme scope is required.", code: "FORBIDDEN" };
      }
      if (input.applicantType === "STUDENT") {
        if (!programmeId || (scope.data && !scope.data.programmeIds.includes(programmeId))) {
          return { success: false as const, error: "Verified programme scope is required.", code: "FORBIDDEN" };
        }
      } else if (programmeId && scope.data && !scope.data.programmeIds.includes(programmeId)) {
        return { success: false as const, error: "Verified programme scope is required.", code: "FORBIDDEN" };
      }
    }

    // Overlap check against existing PENDING or APPROVED leave spans
    const existingWhere =
      targetStudentId
        ? { studentId: targetStudentId }
        : targetStaffId
          ? { staffId: targetStaffId }
          : { requesterUserId: actor.id };

    const existingSpans = await prisma.leaveRequest.findMany({
      where: existingWhere,
      select: { id: true, startDate: true, endDate: true, status: true },
    });
    const overlap = detectLeaveDateOverlap(
      startDate,
      endDate,
      existingSpans.map((s) => ({
        id: s.id,
        startDate: s.startDate,
        endDate: s.endDate,
        status: s.status as LeaveStatus,
      }))
    );
    if (overlap.overlaps) {
      return {
        success: false as const,
        error: "Leave dates overlap with an existing PENDING or APPROVED leave request.",
        code: "DATE_OVERLAP",
      };
    }

    const leaveCategory = VALID_CATEGORIES.includes(input.leaveCategory as LeaveCategory)
      ? (input.leaveCategory as LeaveCategory)
      : "OTHER";
    const yr = new Date().getFullYear();

    const created = await prisma.$transaction(async (tx) => {
      const count = await tx.leaveRequest.count();
      const requestNumber = `LVE-${yr}-${String(count + 1).padStart(4, "0")}`;

      const req = await tx.leaveRequest.create({
        data: {
          requestNumber,
          applicantType: input.applicantType,
          studentId: targetStudentId,
          staffId: targetStaffId,
          requesterUserId: actor.id,
          academicYearId,
          programmeId,
          leaveCategory,
          startDate,
          endDate,
          totalDays: dayCalc.days,
          reason,
          status: "PENDING",
        },
      });

      await tx.leaveDecisionAudit.create({
        data: {
          leaveRequestId: req.id,
          actorUserId: actor.id,
          action: "SUBMITTED",
          fromStatus: null,
          toStatus: "PENDING",
          remarks: `Submitted ${input.applicantType} leave (${dayCalc.days} day(s)).`,
        },
      });

      return req;
    });

    return { success: true as const, data: created };
  },

  async reviewOrCancelLeave(
    actor: LeaveActor,
    leaveRequestId: string,
    toStatus: "APPROVED" | "REJECTED" | "CANCELLED",
    remarks?: string
  ) {
    const existing = await prisma.leaveRequest.findUnique({ where: { id: leaveRequestId } });
    if (!existing) {
      return { success: false as const, error: "Leave request not found.", code: "NOT_FOUND" };
    }

    if (actor.role === "ACADEMIC_ADMIN") {
      const scopeRes = await getProgrammeScope(actor);
      if (!scopeRes.success) {
        return { success: false as const, error: "Access denied outside your assigned programme scope.", code: "FORBIDDEN" };
      }
      const isSelfCancel = toStatus === "CANCELLED" && existing.requesterUserId === actor.id;
      if (!isSelfCancel && scopeRes.data) {
        const inProgrammeScope =
          Boolean(existing.programmeId) && scopeRes.data.programmeIds.includes(existing.programmeId!);
        let inFacultyScope = false;
        if (!inProgrammeScope && existing.applicantType === "FACULTY" && existing.staffId) {
          const scopedStaffIds = await getScopedStaffIdsForHod(scopeRes.data.programmeIds);
          inFacultyScope = scopedStaffIds.includes(existing.staffId);
        }
        if (!inProgrammeScope && !inFacultyScope) {
          return {
            success: false as const,
            error: existing.programmeId
              ? "Access denied outside your assigned programme scope."
              : "Leave has no verified programme.",
            code: "FORBIDDEN",
          };
        }
      }
    }

    if (actor.role === "FACULTY_MEMBER" && toStatus !== "CANCELLED") {
      return {
        success: false as const,
        error: "Faculty members cannot approve or reject leave requests; contact Principal or HOD.",
        code: "FORBIDDEN",
      };
    }

    const check = validateLeaveTransition(
      existing.status as LeaveStatus,
      toStatus,
      actor.role,
      existing.applicantType as LeaveApplicantType,
      existing.requesterUserId === actor.id
    );
    if (!check.allowed) {
      return { success: false as const, error: check.reason ?? "Action not permitted.", code: "FORBIDDEN" };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.leaveRequest.updateMany({
        where: { id: leaveRequestId, status: existing.status },
        data: {
          status: toStatus,
          reviewedByUserId: toStatus === "CANCELLED" ? existing.reviewedByUserId : actor.id,
          reviewedAt: toStatus === "CANCELLED" ? existing.reviewedAt : new Date(),
          reviewRemarks: remarks?.trim() || existing.reviewRemarks,
        },
      });
      if (res.count === 0) throw new Error("CONCURRENT_MODIFICATION");

      await tx.leaveDecisionAudit.create({
        data: {
          leaveRequestId,
          actorUserId: actor.id,
          action: toStatus,
          fromStatus: existing.status,
          toStatus,
          remarks: remarks?.trim() || null,
        },
      });

      return tx.leaveRequest.findUniqueOrThrow({ where: { id: leaveRequestId } });
    });

    return { success: true as const, data: updated };
  },

  async getLeaveSummary(actor: LeaveActor) {
    const res = await this.listLeaveRequests(actor);
    const items = res.data;
    return {
      total: items.length,
      pending: items.filter((i) => i.status === "PENDING").length,
      approved: items.filter((i) => i.status === "APPROVED").length,
      studentPending: items.filter((i) => i.applicantType === "STUDENT" && i.status === "PENDING").length,
      facultyPending: items.filter((i) => i.applicantType === "FACULTY" && i.status === "PENDING").length,
    };
  },

  async listApprovablePendingLeave(actor: LeaveActor) {
    if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
      return { success: true as const, data: [] };
    }
    const res = await this.listLeaveRequests(actor, { status: "PENDING" });
    return {
      success: true as const,
      data: res.data.filter((r) => r.requesterUserId !== actor.id),
    };
  },

  async listUnacknowledgedLeaveDecisions(actor: LeaveActor) {
    const rows = await prisma.leaveRequest.findMany({
      where: {
        requesterUserId: actor.id,
        status: { in: ["APPROVED", "REJECTED"] },
        requesterAcknowledgedAt: null,
      },
      orderBy: [{ reviewedAt: "desc" }, { updatedAt: "desc" }],
      take: 20,
    });
    const reviewerIds = Array.from(
      new Set(rows.map((r) => r.reviewedByUserId).filter((v): v is string => Boolean(v)))
    );
    const reviewers =
      reviewerIds.length > 0
        ? await prisma.userAccount.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true },
          })
        : [];
    const reviewerMap = new Map(reviewers.map((u) => [u.id, u.fullName]));
    return {
      success: true as const,
      data: rows.map((r) => ({
        ...r,
        reviewerName: r.reviewedByUserId ? (reviewerMap.get(r.reviewedByUserId) ?? "Reviewer") : null,
      })),
    };
  },

  async acknowledgeLeaveDecision(actor: LeaveActor, leaveRequestId: string) {
    const existing = await prisma.leaveRequest.findUnique({
      where: { id: leaveRequestId },
      select: { id: true, requesterUserId: true, status: true, requesterAcknowledgedAt: true },
    });
    if (!existing) {
      return { success: false as const, error: "Leave request not found.", code: "NOT_FOUND" };
    }
    if (existing.requesterUserId !== actor.id) {
      return {
        success: false as const,
        error: "You can only dismiss your own leave decision notification.",
        code: "FORBIDDEN",
      };
    }
    if (existing.status !== "APPROVED" && existing.status !== "REJECTED") {
      return {
        success: false as const,
        error: "Only approved or rejected leave decisions can be dismissed.",
        code: "VALIDATION_ERROR",
      };
    }
    if (existing.requesterAcknowledgedAt) {
      return { success: true as const, data: { id: existing.id, requesterAcknowledgedAt: existing.requesterAcknowledgedAt } };
    }
    const updated = await prisma.leaveRequest.update({
      where: { id: existing.id },
      data: { requesterAcknowledgedAt: new Date() },
      select: { id: true, requesterAcknowledgedAt: true },
    });
    return { success: true as const, data: updated };
  },
};
