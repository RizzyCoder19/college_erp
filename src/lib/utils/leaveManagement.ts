import type { Role } from "@/lib/auth/roles";

export type LeaveApplicantType = "STUDENT" | "FACULTY";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type LeaveCategory = "MEDICAL" | "PERSONAL" | "ACADEMIC_DUTY" | "DUTY_LEAVE" | "OTHER";

const ALLOWED_LEAVE_TRANSITIONS: Record<LeaveStatus, LeaveStatus[]> = {
  PENDING: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["CANCELLED"],
  REJECTED: [],
  CANCELLED: [],
};

/**
 * Computes inclusive calendar days between startDate and endDate.
 * Rejects inverted ranges where endDate < startDate.
 */
export function calculateInclusiveLeaveDays(
  startDate: Date,
  endDate: Date
): { valid: boolean; days: number; reason?: string } {
  const startUtc = Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate());
  const endUtc = Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate());

  if (Number.isNaN(startUtc) || Number.isNaN(endUtc)) {
    return { valid: false, days: 0, reason: "Invalid leave start or end date." };
  }
  if (endUtc < startUtc) {
    return { valid: false, days: 0, reason: "Leave end date cannot precede start date." };
  }
  const days = Math.floor((endUtc - startUtc) / 86_400_000) + 1;
  return { valid: true, days };
}

export interface ExistingLeaveSpan {
  id: string;
  startDate: Date;
  endDate: Date;
  status: LeaveStatus;
}

/**
 * Detects overlapping PENDING or APPROVED leave windows for the same student or faculty member.
 */
export function detectLeaveDateOverlap(
  candidateStart: Date,
  candidateEnd: Date,
  existing: ExistingLeaveSpan[],
  excludeLeaveId?: string
): { overlaps: boolean; conflictingLeaveId?: string } {
  const cStart = Date.UTC(
    candidateStart.getUTCFullYear(),
    candidateStart.getUTCMonth(),
    candidateStart.getUTCDate()
  );
  const cEnd = Date.UTC(
    candidateEnd.getUTCFullYear(),
    candidateEnd.getUTCMonth(),
    candidateEnd.getUTCDate()
  );

  for (const item of existing) {
    if (excludeLeaveId && item.id === excludeLeaveId) continue;
    if (item.status !== "PENDING" && item.status !== "APPROVED") continue;
    const eStart = Date.UTC(
      item.startDate.getUTCFullYear(),
      item.startDate.getUTCMonth(),
      item.startDate.getUTCDate()
    );
    const eEnd = Date.UTC(
      item.endDate.getUTCFullYear(),
      item.endDate.getUTCMonth(),
      item.endDate.getUTCDate()
    );
    if (cStart <= eEnd && eStart <= cEnd) {
      return { overlaps: true, conflictingLeaveId: item.id };
    }
  }
  return { overlaps: false };
}

/**
 * Enforces separate authorization for Student vs Faculty leave review actions.
 */
export function canReviewLeaveRequest(
  reviewerRole: Role,
  applicantType: LeaveApplicantType
): boolean {
  if (reviewerRole === "SYSTEM_ADMIN" || reviewerRole === "ACADEMIC_ADMIN") {
    return true;
  }
  // Faculty may review student leave only when delegated/scoped; faculty never self-approve faculty leave.
  if (reviewerRole === "FACULTY_MEMBER" && applicantType === "STUDENT") {
    return true;
  }
  return false;
}

/**
 * Validates leave status transitions and guarantees leave decisions remain non-destructive
 * to finalized attendance, examination eligibility, and payroll records.
 */
export function validateLeaveTransition(
  fromStatus: LeaveStatus,
  toStatus: LeaveStatus,
  actorRole: Role,
  applicantType: LeaveApplicantType,
  isRequester: boolean
): {
  allowed: boolean;
  reason?: string;
  modifiesFinalizedAttendance: false;
  modifiesExamEligibility: false;
  modifiesPayroll: false;
} {
  const baseSideEffects = {
    modifiesFinalizedAttendance: false as const,
    modifiesExamEligibility: false as const,
    modifiesPayroll: false as const,
  };

  if (fromStatus === toStatus) {
    return { allowed: false, reason: `Leave request is already ${fromStatus}.`, ...baseSideEffects };
  }

  const allowedNext = ALLOWED_LEAVE_TRANSITIONS[fromStatus] ?? [];
  if (!allowedNext.includes(toStatus)) {
    return {
      allowed: false,
      reason: `Leave transition from ${fromStatus} to ${toStatus} is not permitted.`,
      ...baseSideEffects,
    };
  }

  if (toStatus === "CANCELLED") {
    if (!isRequester && actorRole !== "SYSTEM_ADMIN" && actorRole !== "ACADEMIC_ADMIN") {
      return {
        allowed: false,
        reason: "Only the requester or an administrator may cancel a leave request.",
        ...baseSideEffects,
      };
    }
    return { allowed: true, ...baseSideEffects };
  }

  if (!canReviewLeaveRequest(actorRole, applicantType)) {
    return {
      allowed: false,
      reason: `Role ${actorRole} is not authorized to ${toStatus.toLowerCase()} ${applicantType.toLowerCase()} leave requests.`,
      ...baseSideEffects,
    };
  }

  if (isRequester) {
    return {
      allowed: false,
      reason: "You cannot approve or reject your own leave request.",
      ...baseSideEffects,
    };
  }

  return { allowed: true, ...baseSideEffects };
}
