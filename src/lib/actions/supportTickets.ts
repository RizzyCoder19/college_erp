"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/auth/guards";
import { SupportTicketRepository } from "@/lib/dal/supportTicketRepository";
import type { SupportTicketStatus } from "@/lib/utils/supportTicketing";
import type { Role } from "@/lib/auth/roles";

function safeRevalidateSupport() {
  try {
    revalidatePath("/modules/help");
    revalidatePath("/");
  } catch {
    // Allow CLI integration tests outside Next request context
  }
}

export async function listSupportTicketsAction(filters?: {
  status?: string;
  category?: string;
  query?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return SupportTicketRepository.listTickets(
    { id: auth.data.id, role: auth.data.role as Role, name: auth.data.fullName, email: auth.data.email },
    filters
  );
}

export async function getSupportTicketDetailAction(ticketId: string) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  return SupportTicketRepository.getTicketById(
    { id: auth.data.id, role: auth.data.role as Role },
    ticketId
  );
}

export async function createSupportTicketAction(input: {
  subject: string;
  category: string;
  priority?: string;
  message: string;
  programmeId?: string | null;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await SupportTicketRepository.createTicket(
    { id: auth.data.id, role: auth.data.role as Role },
    input
  );
  if (res.success) safeRevalidateSupport();
  return res;
}

export async function replySupportTicketAction(input: {
  ticketId: string;
  body: string;
  isInternalNote?: boolean;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await SupportTicketRepository.addReply(
    { id: auth.data.id, role: auth.data.role as Role },
    input.ticketId,
    { body: input.body, isInternalNote: input.isInternalNote }
  );
  if (res.success) safeRevalidateSupport();
  return res;
}

export async function assignSupportTicketAction(input: {
  ticketId: string;
  assignedToUserId: string | null;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  const res = await SupportTicketRepository.assignTicket(
    { id: auth.data.id, role: auth.data.role as Role },
    input.ticketId,
    input.assignedToUserId
  );
  if (res.success) safeRevalidateSupport();
  return res;
}

export async function transitionSupportTicketAction(input: {
  ticketId: string;
  toStatus: SupportTicketStatus;
  note?: string;
}) {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  try {
    const res = await SupportTicketRepository.transitionStatus(
      { id: auth.data.id, role: auth.data.role as Role },
      input.ticketId,
      input.toStatus,
      input.note
    );
    if (res.success) safeRevalidateSupport();
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "CONCURRENT_MODIFICATION") {
      return {
        success: false as const,
        error: "Ticket status was modified concurrently. Refresh and try again.",
        code: "CONFLICT",
      };
    }
    throw err;
  }
}

export async function listSupportStaffAssigneesAction() {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) {
    return { success: false as const, error: "Authentication required.", code: "UNAUTHORIZED" };
  }
  if (auth.data.role !== "SYSTEM_ADMIN" && auth.data.role !== "ACADEMIC_ADMIN") {
    return { success: false as const, error: "Access denied.", code: "FORBIDDEN" };
  }
  const staff = await prisma.userAccount.findMany({
    where: { isActive: true, role: { in: ["SYSTEM_ADMIN", "ACADEMIC_ADMIN"] } },
    select: { id: true, fullName: true, role: true },
    orderBy: { fullName: "asc" },
  });
  return {
    success: true as const,
    data: staff.map((s) => ({ id: s.id, name: s.fullName, role: s.role })),
  };
}
