"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import { LeaveRepository } from "@/lib/dal/leaveRepository";
import type { LeaveApplicantType } from "@/lib/utils/leaveManagement";
import type { Role } from "@/lib/auth/roles";

function safeRevalidateLeave() {
  try {
    revalidatePath("/modules/attendance");
    revalidatePath("/portal/student");
    revalidatePath("/portal/faculty");
    revalidatePath("/");
  } catch {
    // Allow CLI tests outside Next request context
  }
}

export async function listLeaveRequestsAction(filters?: {
  applicantType?: string;
  status?: string;
  programmeId?: string;
  query?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return LeaveRepository.listLeaveRequests(
    {
      id: auth.data.id,
      role: auth.data.role as Role,
      name: auth.data.fullName,
      studentId: auth.data.studentId,
      staffId: auth.data.staffId,
    },
    filters
  );
}

export async function submitLeaveRequestAction(input: {
  applicantType: LeaveApplicantType;
  leaveCategory: string;
  startDateIso: string;
  endDateIso: string;
  reason: string;
  studentId?: string | null;
  staffId?: string | null;
  programmeId?: string | null;
  academicYearId?: string | null;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await LeaveRepository.submitLeaveRequest(
    {
      id: auth.data.id,
      role: auth.data.role as Role,
      name: auth.data.fullName,
      studentId: auth.data.studentId,
      staffId: auth.data.staffId,
    },
    input
  );
  if (res.success) safeRevalidateLeave();
  return res;
}

export async function reviewOrCancelLeaveAction(input: {
  leaveRequestId: string;
  decision: "APPROVED" | "REJECTED" | "CANCELLED";
  remarks?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  try {
    const res = await LeaveRepository.reviewOrCancelLeave(
      {
        id: auth.data.id,
        role: auth.data.role as Role,
        name: auth.data.fullName,
        studentId: auth.data.studentId,
        staffId: auth.data.staffId,
      },
      input.leaveRequestId,
      input.decision,
      input.remarks
    );
    if (res.success) safeRevalidateLeave();
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "CONCURRENT_MODIFICATION") {
      return {
        success: false as const,
        error: "Leave request status changed concurrently. Refresh and try again.",
        code: "CONFLICT",
      };
    }
    throw err;
  }
}

export async function getApprovablePendingLeaveAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return LeaveRepository.listApprovablePendingLeave({
    id: auth.data.id,
    role: auth.data.role as Role,
    name: auth.data.fullName,
    studentId: auth.data.studentId,
    staffId: auth.data.staffId,
  });
}

export async function getUnacknowledgedLeaveDecisionsAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return LeaveRepository.listUnacknowledgedLeaveDecisions({
    id: auth.data.id,
    role: auth.data.role as Role,
    name: auth.data.fullName,
    studentId: auth.data.studentId,
    staffId: auth.data.staffId,
  });
}

export async function acknowledgeLeaveDecisionAction(leaveRequestId: string) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await LeaveRepository.acknowledgeLeaveDecision(
    {
      id: auth.data.id,
      role: auth.data.role as Role,
      name: auth.data.fullName,
      studentId: auth.data.studentId,
      staffId: auth.data.staffId,
    },
    leaveRequestId
  );
  if (res.success) safeRevalidateLeave();
  return res;
}
