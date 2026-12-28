"use server";

import { requireAuth } from "@/lib/auth/guards";
import { SupportTicketRepository } from "@/lib/dal/supportTicketRepository";
import { AdmissionsRepository } from "@/lib/dal/admissionsRepository";
import { LeaveRepository } from "@/lib/dal/leaveRepository";
import type { Role } from "@/lib/auth/roles";

export interface V1OperationalSummaryData {
  tickets: {
    total: number;
    open: number;
    awaitingStaffAction: number;
    inProgress: number;
    resolved: number;
  };
  admissions: {
    total: number;
    offered: number;
    converted: number;
    pendingReview: number;
    byStage: Record<string, number>;
  } | null;
  leave: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    studentPending: number;
    facultyPending: number;
  };
}

export async function loadV1OperationalSummaryForActor(actor: {
  id: string;
  role: Role;
  name?: string | null;
  studentId?: string | null;
  staffId?: string | null;
}): Promise<V1OperationalSummaryData> {
  const [ticketRes, admissionRes, leaveRes] = await Promise.all([
    SupportTicketRepository.listTickets(actor),
    actor.role === "SYSTEM_ADMIN" || actor.role === "ACADEMIC_ADMIN"
      ? AdmissionsRepository.listApplications(actor)
      : Promise.resolve(null),
    LeaveRepository.listLeaveRequests(actor),
  ]);

  const ticketItems = ticketRes.data;
  const tickets = {
    total: ticketItems.length,
    open: ticketItems.filter((t) => t.status === "OPEN" || t.status === "ASSIGNED").length,
    awaitingStaffAction: ticketItems.filter(
      (t) => t.status === "OPEN" || t.status === "ASSIGNED" || t.status === "IN_PROGRESS"
    ).length,
    inProgress: ticketItems.filter(
      (t) => t.status === "IN_PROGRESS" || t.status === "WAITING_FOR_REQUESTER"
    ).length,
    resolved: ticketItems.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
  };

  let admissions: V1OperationalSummaryData["admissions"] = null;
  if (admissionRes && admissionRes.success) {
    const apps = admissionRes.data;
    const byStage: Record<string, number> = {};
    for (const app of apps) {
      byStage[app.stage] = (byStage[app.stage] ?? 0) + 1;
    }
    admissions = {
      total: apps.length,
      offered: apps.filter((a) => a.stage === "OFFERED").length,
      converted: apps.filter((a) => Boolean(a.convertedEnrolmentId)).length,
      pendingReview: apps.filter((a) =>
        ["SUBMITTED", "UNDER_REVIEW", "DECISION_PENDING"].includes(a.stage)
      ).length,
      byStage,
    };
  }

  const leaveItems = leaveRes.data;
  const leave = {
    total: leaveItems.length,
    pending: leaveItems.filter((i) => i.status === "PENDING").length,
    approved: leaveItems.filter((i) => i.status === "APPROVED").length,
    rejected: leaveItems.filter((i) => i.status === "REJECTED").length,
    studentPending: leaveItems.filter(
      (i) => i.applicantType === "STUDENT" && i.status === "PENDING"
    ).length,
    facultyPending: leaveItems.filter(
      (i) => i.applicantType === "FACULTY" && i.status === "PENDING"
    ).length,
  };

  return { tickets, admissions, leave };
}

/**
 * Unified V1 operational summary for Dashboard & Reports integration.
 * Respects caller role and programme scope across Support, Admissions, and Leave.
 */
export async function getV1OperationalSummaryAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }

  const data = await loadV1OperationalSummaryForActor({
    id: auth.data.id,
    role: auth.data.role as Role,
    name: auth.data.fullName,
    studentId: auth.data.studentId,
    staffId: auth.data.staffId,
  });

  return {
    success: true as const,
    data,
  };
}
