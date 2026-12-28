"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/common/Icon";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import {
  assignSupportTicketAction,
  createSupportTicketAction,
  getSupportTicketDetailAction,
  listSupportStaffAssigneesAction,
  listSupportTicketsAction,
  replySupportTicketAction,
  transitionSupportTicketAction,
} from "@/lib/actions/supportTickets";
import type { SupportTicketStatus } from "@/lib/utils/supportTicketing";

interface TicketListItem {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  requesterUserId: string;
  requesterName: string;
  assignedToUserId: string | null;
  assignedToName: string | null;
  reopenedCount: number;
  updatedAt: string | Date;
}

interface TicketDetail extends TicketListItem {
  messages: Array<{
    id: string;
    authorUserId: string;
    authorName: string;
    authorRole: string;
    body: string;
    isInternalNote: boolean;
    createdAt: string | Date;
  }>;
  audits: Array<{
    id: string;
    actorName: string;
    action: string;
    fromStatus: string | null;
    toStatus: string | null;
    summary: string;
    createdAt: string | Date;
  }>;
}

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-sky-50 text-sky-800 border-sky-200",
  ASSIGNED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  IN_PROGRESS: "bg-amber-50 text-amber-800 border-amber-200",
  WAITING_FOR_REQUESTER: "bg-purple-50 text-purple-800 border-purple-200",
  RESOLVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-300",
};

export const SupportTicketingPanel: React.FC = () => {
  const identity = useWorkspaceIdentity();
  const isStaff =
    identity?.role === "SYSTEM_ADMIN" || identity?.role === "ACADEMIC_ADMIN";

  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form
  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [subject, setSubject] = useState<string>("");
  const [category, setCategory] = useState<string>("ACADEMIC");
  const [priority, setPriority] = useState<string>("NORMAL");
  const [message, setMessage] = useState<string>("");

  // Reply form
  const [replyBody, setReplyBody] = useState<string>("");
  const [isInternalNote, setIsInternalNote] = useState<boolean>(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await listSupportTicketsAction({ status: statusFilter });
      if (!res.success) {
        setError(res.error);
        setTickets([]);
      } else {
        setError(null);
        setTickets(res.data);
      }
    } catch {
      setError("Failed to load support tickets.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    listSupportTicketsAction({ status: statusFilter })
      .then((res) => {
        if (!active) return;
        if (!res.success) {
          setError(res.error);
          setTickets([]);
        } else {
          setError(null);
          setTickets(res.data);
        }
      })
      .catch(() => {
        if (active) setError("Failed to load support tickets.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter]);

  useEffect(() => {
    if (!isStaff) return;
    listSupportStaffAssigneesAction().then((res) => {
      if (res.success) setAssignees(res.data);
    });
  }, [isStaff]);

  const openDetail = async (ticketId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await getSupportTicketDetailAction(ticketId);
      if (!res.success) {
        setError(res.error);
      } else {
        setSelectedTicket(res.data);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await createSupportTicketAction({
        subject,
        category,
        priority,
        message,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setSubject("");
      setMessage("");
      setShowCreate(false);
      setNotice(`Ticket ${res.data.ticketNumber} submitted.`);
      await loadTickets();
      await openDetail(res.data.id);
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await replySupportTicketAction({
        ticketId: selectedTicket.id,
        body: replyBody,
        isInternalNote: isStaff && isInternalNote,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setReplyBody("");
      setIsInternalNote(false);
      setNotice("Reply posted.");
      await openDetail(selectedTicket.id);
      await loadTickets();
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (assignedToUserId: string) => {
    if (!selectedTicket) return;
    setBusy(true);
    setError(null);
    try {
      const res = await assignSupportTicketAction({
        ticketId: selectedTicket.id,
        assignedToUserId: assignedToUserId || null,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice("Ticket assignment updated.");
      await openDetail(selectedTicket.id);
      await loadTickets();
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (toStatus: SupportTicketStatus) => {
    if (!selectedTicket) return;
    setBusy(true);
    setError(null);
    try {
      const res = await transitionSupportTicketAction({
        ticketId: selectedTicket.id,
        toStatus,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(`Ticket moved to ${toStatus}.`);
      await openDetail(selectedTicket.id);
      await loadTickets();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-serif">
            {isStaff ? "Support Ticket Queue" : "My Support Tickets"}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {isStaff
              ? "Manage incoming institutional support requests, assign handlers, add private internal notes, and track resolution."
              : "Submit helpdesk tickets, follow updates, reply to staff, and reopen resolved tickets if an issue persists."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter tickets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="WAITING_FOR_REQUESTER">Waiting for Requester</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2447] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173566] cursor-pointer"
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            {showCreate ? "Close Form" : "New Support Ticket"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="ACADEMIC">Academic</option>
                  <option value="FINANCE">Finance</option>
                  <option value="PORTAL_ACCESS">Portal Access</option>
                  <option value="TIMETABLE">Timetable</option>
                  <option value="FACILITIES">Facilities</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              required
              minLength={5}
              maxLength={4000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Provide details so support staff can investigate..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#D92534] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#B81E2B] disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Submitting..." : "Submit Ticket"}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Ticket List */}
        <div className="lg:col-span-5 space-y-2">
          {loading ? (
            <p className="text-xs text-slate-500 py-6 text-center">Loading support tickets...</p>
          ) : tickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              No support tickets found for the current filter.
            </div>
          ) : (
            tickets.map((t) => {
              const active = selectedTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openDetail(t.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    active
                      ? "border-[#0F2447] bg-slate-50"
                      : "border-slate-200 bg-white hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#0F2447]">
                      {t.ticketNumber}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        STATUS_BADGE[t.status] ?? "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {t.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 mt-1 line-clamp-1">
                    {t.subject}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span>{t.category}</span>
                    <span>•</span>
                    <span>{t.priority}</span>
                    {t.assignedToName && (
                      <>
                        <span>•</span>
                        <span>Assigned: {t.assignedToName}</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Ticket Thread & Controls */}
        <div className="lg:col-span-7">
          {!selectedTicket ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              Select a ticket from the list to view conversation history, status actions, and audit log.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F2447]">
                      {selectedTicket.ticketNumber}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        STATUS_BADGE[selectedTicket.status] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {selectedTicket.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">
                    {selectedTicket.subject}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Requester: {selectedTicket.requesterName} • Category: {selectedTicket.category} • Priority: {selectedTicket.priority}
                  </p>
                </div>

                {/* Staff / Requester Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {isStaff && (
                    <>
                      <select
                        aria-label="Assign ticket handler"
                        value={selectedTicket.assignedToUserId ?? ""}
                        onChange={(e) => handleAssign(e.target.value)}
                        disabled={busy}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                      >
                        <option value="">Unassigned</option>
                        {assignees.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                      {selectedTicket.status !== "IN_PROGRESS" &&
                        selectedTicket.status !== "RESOLVED" &&
                        selectedTicket.status !== "CLOSED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTransition("IN_PROGRESS")}
                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 cursor-pointer"
                          >
                            Start Work
                          </button>
                        )}
                      {selectedTicket.status !== "RESOLVED" && selectedTicket.status !== "CLOSED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransition("RESOLVED")}
                          className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                      {selectedTicket.status === "RESOLVED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransition("CLOSED")}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          Close
                        </button>
                      )}
                    </>
                  )}
                  {(selectedTicket.status === "RESOLVED" || selectedTicket.status === "CLOSED") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransition("OPEN")}
                      className="rounded-lg border border-[#0F2447] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F2447] cursor-pointer"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 text-xs ${
                      m.isInternalNote
                        ? "border-amber-200 bg-amber-50/70"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                      <span className="font-semibold text-slate-800">
                        {m.authorName}
                        {m.isInternalNote && (
                          <span className="ml-2 rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            INTERNAL NOTE
                          </span>
                        )}
                      </span>
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-700 whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))}
              </div>

              {/* Reply form */}
              <form onSubmit={handleReply} className="space-y-2 border-t border-slate-200 pt-3">
                <textarea
                  required
                  minLength={2}
                  maxLength={4000}
                  rows={2}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Write a reply..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="flex items-center justify-between">
                  {isStaff ? (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-800 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                      />
                      Internal staff note (hidden from requester)
                    </label>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#0F2447] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173566] disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? "Sending..." : "Post Reply"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
