import prisma from "@/lib/db";
import type { Role } from "@/lib/auth/roles";
import { getProgrammeScope } from "@/lib/auth/programmeScope";
import {
  canPerformTicketAction,
  stripInternalNotesForRequester,
  validateSupportTicketTransition,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
} from "@/lib/utils/supportTicketing";

export interface TicketActor {
  id: string;
  role: Role;
  name?: string | null;
  email?: string | null;
}

const VALID_CATEGORIES: SupportTicketCategory[] = [
  "ACADEMIC",
  "FINANCE",
  "PORTAL_ACCESS",
  "TIMETABLE",
  "FACILITIES",
  "OTHER",
];

const VALID_PRIORITIES: SupportTicketPriority[] = ["LOW", "NORMAL", "HIGH", "URGENT"];

function isStaffRole(role: Role): boolean {
  return role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
}

async function canAccessTicket(
  actor: TicketActor,
  ticket: { requesterUserId: string; assignedToUserId: string | null; programmeId: string | null }
): Promise<boolean> {
  if (actor.role === "SYSTEM_ADMIN") return true;
  if (ticket.requesterUserId === actor.id || ticket.assignedToUserId === actor.id) return true;
  if (actor.role === "ACADEMIC_ADMIN") {
    if (!ticket.programmeId) return true;
    const scopeRes = await getProgrammeScope(actor);
    if (!scopeRes.success) return false;
    if (!scopeRes.data) return true;
    return scopeRes.data.programmeIds.includes(ticket.programmeId);
  }
  return false;
}

export const SupportTicketRepository = {
  async listTickets(
    actor: TicketActor,
    filters?: { status?: string; category?: string; query?: string }
  ) {
    const scopeRes = actor.role === "ACADEMIC_ADMIN" ? await getProgrammeScope(actor) : null;
    if (scopeRes && !scopeRes.success) {
      return { success: true as const, data: [] };
    }

    const where: Record<string, unknown> = {};
    if (actor.role === "STUDENT_VIEWER" || actor.role === "FACULTY_MEMBER") {
      where.OR = [{ requesterUserId: actor.id }, { assignedToUserId: actor.id }];
    } else if (actor.role === "ACADEMIC_ADMIN" && scopeRes?.data) {
      where.OR = [
        { programmeId: null },
        { programmeId: { in: scopeRes.data.programmeIds } },
        { requesterUserId: actor.id },
        { assignedToUserId: actor.id },
      ];
    }

    if (filters?.status && filters.status !== "ALL") {
      where.status = filters.status;
    }
    if (filters?.category && filters.category !== "ALL") {
      where.category = filters.category;
    }

    const rows = await prisma.supportTicket.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    });

    const q = filters?.query?.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.ticketNumber.toLowerCase().includes(q) ||
            r.subject.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q)
        )
      : rows;

    const userIds = Array.from(
      new Set(
        filtered.flatMap((t) =>
          [t.requesterUserId, t.assignedToUserId].filter((v): v is string => Boolean(v))
        )
      )
    );
    const users =
      userIds.length > 0
        ? await prisma.userAccount.findMany({
            where: { id: { in: userIds } },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return {
      success: true as const,
      data: filtered.map((t) => ({
        ...t,
        requesterName: userMap.get(t.requesterUserId)?.fullName ?? "Campus User",
        assignedToName: t.assignedToUserId
          ? (userMap.get(t.assignedToUserId)?.fullName ?? "Assigned Staff")
          : null,
      })),
    };
  },

  async getTicketById(actor: TicketActor, ticketId: string) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
        audits: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!ticket) {
      return { success: false as const, error: "Support ticket not found.", code: "NOT_FOUND" };
    }

    const allowed = await canAccessTicket(actor, ticket);
    if (!allowed) {
      return { success: false as const, error: "Access denied for this ticket.", code: "FORBIDDEN" };
    }

    const visibleMessages = stripInternalNotesForRequester(ticket.messages, actor.role);
    const userIds = Array.from(
      new Set(
        [
          ticket.requesterUserId,
          ticket.assignedToUserId,
          ...visibleMessages.map((m) => m.authorUserId),
          ...ticket.audits.map((a) => a.actorUserId),
        ].filter((v): v is string => Boolean(v))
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

    return {
      success: true as const,
      data: {
        ...ticket,
        requesterName: userMap.get(ticket.requesterUserId)?.fullName ?? "Campus User",
        assignedToName: ticket.assignedToUserId
          ? (userMap.get(ticket.assignedToUserId)?.fullName ?? "Assigned Staff")
          : null,
        messages: visibleMessages.map((m) => ({
          ...m,
          authorName: userMap.get(m.authorUserId)?.fullName ?? "Campus User",
        })),
        audits: ticket.audits.map((a) => ({
          ...a,
          actorName: userMap.get(a.actorUserId)?.fullName ?? "Campus User",
        })),
      },
    };
  },

  async createTicket(
    actor: TicketActor,
    input: {
      subject: string;
      category: string;
      priority?: string;
      message: string;
      programmeId?: string | null;
    }
  ) {
    const subject = input.subject.trim();
    const body = input.message.trim();
    if (subject.length < 4 || subject.length > 160) {
      return {
        success: false as const,
        error: "Subject must be between 4 and 160 characters.",
        code: "VALIDATION_ERROR",
      };
    }
    if (body.length < 5 || body.length > 4000) {
      return {
        success: false as const,
        error: "Description must be between 5 and 4000 characters.",
        code: "VALIDATION_ERROR",
      };
    }

    const category = VALID_CATEGORIES.includes(input.category as SupportTicketCategory)
      ? (input.category as SupportTicketCategory)
      : "OTHER";
    const priority = VALID_PRIORITIES.includes((input.priority ?? "NORMAL") as SupportTicketPriority)
      ? ((input.priority ?? "NORMAL") as SupportTicketPriority)
      : "NORMAL";

    const year = new Date().getFullYear();

    const created = await prisma.$transaction(async (tx) => {
      const count = await tx.supportTicket.count();
      const ticketNumber = `TKT-${year}-${String(count + 1).padStart(4, "0")}`;

      const ticket = await tx.supportTicket.create({
        data: {
          ticketNumber,
          subject,
          category,
          priority,
          status: "OPEN",
          requesterUserId: actor.id,
          requesterRole: actor.role,
          programmeId: input.programmeId || null,
        },
      });

      await tx.supportTicketMessage.create({
        data: {
          ticketId: ticket.id,
          authorUserId: actor.id,
          authorRole: actor.role,
          body,
          isInternalNote: false,
        },
      });

      await tx.supportTicketAudit.create({
        data: {
          ticketId: ticket.id,
          actorUserId: actor.id,
          action: "CREATED",
          fromStatus: null,
          toStatus: "OPEN",
          summary: `Ticket ${ticketNumber} created (${category}, ${priority}).`,
        },
      });

      return ticket;
    });

    return { success: true as const, data: created };
  },

  async addReply(
    actor: TicketActor,
    ticketId: string,
    input: { body: string; isInternalNote?: boolean }
  ) {
    const body = input.body.trim();
    if (body.length < 2 || body.length > 4000) {
      return {
        success: false as const,
        error: "Reply message must be between 2 and 4000 characters.",
        code: "VALIDATION_ERROR",
      };
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      return { success: false as const, error: "Support ticket not found.", code: "NOT_FOUND" };
    }

    const accessible = await canAccessTicket(actor, ticket);
    if (!accessible) {
      return { success: false as const, error: "Access denied for this ticket.", code: "FORBIDDEN" };
    }

    const isInternal = Boolean(input.isInternalNote);
    const allowed = canPerformTicketAction(
      actor.role,
      isInternal ? "ADD_INTERNAL_NOTE" : "REPLY_PUBLIC",
      {
        isRequester: ticket.requesterUserId === actor.id,
        isAssignee: ticket.assignedToUserId === actor.id,
      }
    );
    if (!allowed) {
      return {
        success: false as const,
        error: isInternal
          ? "Only support staff may add internal notes."
          : "You are not authorized to reply to this ticket.",
        code: "FORBIDDEN",
      };
    }

    const message = await prisma.$transaction(async (tx) => {
      const msg = await tx.supportTicketMessage.create({
        data: {
          ticketId,
          authorUserId: actor.id,
          authorRole: actor.role,
          body,
          isInternalNote: isInternal,
        },
      });

      await tx.supportTicketAudit.create({
        data: {
          ticketId,
          actorUserId: actor.id,
          action: isInternal ? "NOTE_ADDED" : "REPLY_ADDED",
          fromStatus: ticket.status,
          toStatus: ticket.status,
          summary: isInternal ? "Internal staff note added." : "Public reply posted.",
        },
      });

      await tx.supportTicket.update({
        where: { id: ticketId },
        data: { updatedAt: new Date() },
      });

      return msg;
    });

    return { success: true as const, data: message };
  },

  async assignTicket(actor: TicketActor, ticketId: string, assignedToUserId: string | null) {
    if (!isStaffRole(actor.role)) {
      return {
        success: false as const,
        error: "Only authorized support staff may assign tickets.",
        code: "FORBIDDEN",
      };
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      return { success: false as const, error: "Support ticket not found.", code: "NOT_FOUND" };
    }
    const accessible = await canAccessTicket(actor, ticket);
    if (!accessible) {
      return { success: false as const, error: "Access denied for this ticket.", code: "FORBIDDEN" };
    }

    let assigneeName = "Unassigned";
    if (assignedToUserId) {
      const target = await prisma.userAccount.findUnique({
        where: { id: assignedToUserId },
        select: { id: true, fullName: true, role: true, isActive: true },
      });
      if (!target || !target.isActive || !isStaffRole(target.role as Role)) {
        return {
          success: false as const,
          error: "Assignee must be an active Principal or HOD staff account.",
          code: "VALIDATION_ERROR",
        };
      }
      assigneeName = target.fullName;
    }

    const nextStatus: SupportTicketStatus =
      assignedToUserId && ticket.status === "OPEN"
        ? "ASSIGNED"
        : (ticket.status as SupportTicketStatus);

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          assignedToUserId,
          status: nextStatus,
        },
      });

      await tx.supportTicketAudit.create({
        data: {
          ticketId,
          actorUserId: actor.id,
          action: "ASSIGNED",
          fromStatus: ticket.status,
          toStatus: nextStatus,
          summary: assignedToUserId
            ? `Assigned ticket to ${assigneeName}.`
            : "Cleared ticket assignment.",
        },
      });

      return res;
    });

    return { success: true as const, data: updated };
  },

  async transitionStatus(
    actor: TicketActor,
    ticketId: string,
    toStatus: SupportTicketStatus,
    note?: string
  ) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      return { success: false as const, error: "Support ticket not found.", code: "NOT_FOUND" };
    }

    const accessible = await canAccessTicket(actor, ticket);
    if (!accessible) {
      return { success: false as const, error: "Access denied for this ticket.", code: "FORBIDDEN" };
    }

    const isRequester = ticket.requesterUserId === actor.id;
    const check = validateSupportTicketTransition(
      ticket.status as SupportTicketStatus,
      toStatus,
      actor.role,
      isRequester
    );
    if (!check.allowed) {
      return { success: false as const, error: check.reason ?? "Invalid transition.", code: "FORBIDDEN" };
    }

    const isReopen =
      (ticket.status === "RESOLVED" || ticket.status === "CLOSED") && toStatus === "OPEN";
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const countResult = await tx.supportTicket.updateMany({
        where: { id: ticketId, status: ticket.status },
        data: {
          status: toStatus,
          resolvedAt: toStatus === "RESOLVED" ? now : isReopen ? null : ticket.resolvedAt,
          closedAt: toStatus === "CLOSED" ? now : isReopen ? null : ticket.closedAt,
          reopenedCount: isReopen ? { increment: 1 } : undefined,
        },
      });
      if (countResult.count === 0) {
        throw new Error("CONCURRENT_MODIFICATION");
      }

      await tx.supportTicketAudit.create({
        data: {
          ticketId,
          actorUserId: actor.id,
          action: isReopen ? "REOPENED" : toStatus === "CLOSED" ? "CLOSED" : "STATUS_CHANGED",
          fromStatus: ticket.status,
          toStatus,
          summary: note?.trim()
            ? `Status changed ${ticket.status} → ${toStatus}: ${note.trim()}`
            : `Status changed ${ticket.status} → ${toStatus}.`,
        },
      });

      return tx.supportTicket.findUniqueOrThrow({ where: { id: ticketId } });
    });

    return { success: true as const, data: updated };
  },

  async getDashboardSummary(actor: TicketActor) {
    const list = await this.listTickets(actor);
    const items = list.data;
    return {
      total: items.length,
      open: items.filter((t) => t.status === "OPEN" || t.status === "ASSIGNED").length,
      inProgress: items.filter(
        (t) => t.status === "IN_PROGRESS" || t.status === "WAITING_FOR_REQUESTER"
      ).length,
      resolved: items.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
    };
  },
};
