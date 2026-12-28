import type { Role } from "@/lib/auth/roles";

export type SupportTicketStatus =
  | "OPEN"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "WAITING_FOR_REQUESTER"
  | "RESOLVED"
  | "CLOSED";

export type SupportTicketCategory =
  | "ACADEMIC"
  | "FINANCE"
  | "PORTAL_ACCESS"
  | "TIMETABLE"
  | "FACILITIES"
  | "OTHER";

export type SupportTicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type SupportTicketAction =
  | "CREATE"
  | "ASSIGN"
  | "REPLY_PUBLIC"
  | "ADD_INTERNAL_NOTE"
  | "RESOLVE"
  | "CLOSE"
  | "REOPEN";

const ALLOWED_TRANSITIONS: Record<SupportTicketStatus, SupportTicketStatus[]> = {
  OPEN: ["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "RESOLVED", "CLOSED"],
  ASSIGNED: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["ASSIGNED", "WAITING_FOR_REQUESTER", "RESOLVED", "CLOSED"],
  WAITING_FOR_REQUESTER: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  RESOLVED: ["OPEN", "CLOSED"],
  CLOSED: ["OPEN"],
};

export interface TicketTransitionResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Validates whether a Help & Support ticket can move between two lifecycle states.
 */
export function validateSupportTicketTransition(
  fromStatus: SupportTicketStatus,
  toStatus: SupportTicketStatus,
  actorRole: Role,
  isRequester: boolean
): TicketTransitionResult {
  if (fromStatus === toStatus) {
    return { allowed: false, reason: `Ticket is already in ${fromStatus} state.` };
  }

  const nextStates = ALLOWED_TRANSITIONS[fromStatus] ?? [];
  if (!nextStates.includes(toStatus)) {
    return {
      allowed: false,
      reason: `Transition from ${fromStatus} to ${toStatus} is not permitted.`,
    };
  }

  const isStaffHandler = actorRole === "SYSTEM_ADMIN" || actorRole === "ACADEMIC_ADMIN";
  if ((fromStatus === "RESOLVED" || fromStatus === "CLOSED") && toStatus === "OPEN") {
    if (!isRequester && !isStaffHandler) {
      return {
        allowed: false,
        reason: "Only the ticket requester or authorized support staff can reopen a ticket.",
      };
    }
    return { allowed: true };
  }

  if (!isStaffHandler) {
    return {
      allowed: false,
      reason: "Only authorized support staff (Principal/HOD) may advance ticket workflow status.",
    };
  }

  return { allowed: true };
}

/**
 * Enforces role-based permissions for Help & Support ticket actions.
 */
export function canPerformTicketAction(
  role: Role,
  action: SupportTicketAction,
  context: { isRequester: boolean; isAssignee: boolean }
): boolean {
  const isStaffHandler = role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
  switch (action) {
    case "CREATE":
      return true; // All authenticated campus roles can raise support tickets
    case "ASSIGN":
    case "ADD_INTERNAL_NOTE":
    case "RESOLVE":
    case "CLOSE":
      return isStaffHandler;
    case "REPLY_PUBLIC":
      return isStaffHandler || context.isRequester || context.isAssignee;
    case "REOPEN":
      return isStaffHandler || context.isRequester;
    default:
      return false;
  }
}

/**
 * Strips internal staff-only notes before returning ticket threads to requesters.
 */
export function stripInternalNotesForRequester<T extends { isInternalNote: boolean }>(
  messages: T[],
  viewerRole: Role
): T[] {
  if (viewerRole === "SYSTEM_ADMIN" || viewerRole === "ACADEMIC_ADMIN") {
    return messages;
  }
  return messages.filter((msg) => !msg.isInternalNote);
}
