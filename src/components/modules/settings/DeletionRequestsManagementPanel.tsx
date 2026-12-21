"use client";

import React, { useState, useEffect, useTransition } from "react";
import {
  listDeletionRequestsAction,
  approveDeletionRequestAction,
  rejectDeletionRequestAction,
} from "@/lib/actions/deletionRequests";
import type {
  DeletionRequestDTO,
  DeletionRequestStatus,
} from "@/lib/dal/deletionRequestRepository";

interface DeletionRequestsManagementPanelProps {
  userRole: string;
}

export function DeletionRequestsManagementPanel({
  userRole,
}: DeletionRequestsManagementPanelProps) {
  const isPrincipal = userRole === "SYSTEM_ADMIN";
  const [requests, setRequests] = useState<DeletionRequestDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState<DeletionRequestStatus | "ALL">("ALL");
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Rejection modal state
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isActionInProgress, setIsActionInProgress] = useState(false);

  // Approval modal state (optional note)
  const [approvingRequestId, setApprovingRequestId] = useState<string | null>(null);
  const [approvalNote, setApprovalNote] = useState("");

  const loadRequests = React.useCallback(() => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const filter = statusFilter === "ALL" ? undefined : statusFilter;
        const res = await listDeletionRequestsAction(filter);
        if (res.success && res.data) {
          setRequests(res.data);
        } else {
          setErrorMessage(res.error || "Failed to load deletion requests.");
        }
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load deletion requests."
        );
      }
    });
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleApprove = async () => {
    if (!approvingRequestId) return;
    setIsActionInProgress(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await approveDeletionRequestAction(
        approvingRequestId,
        approvalNote.trim() || undefined
      );

      if (!res.success) {
        setErrorMessage(res.error || "Approval failed.");
        setIsActionInProgress(false);
        return;
      }

      setSuccessMessage(
        `Deletion request approved. Target record was permanently deleted (Outcome: ${res.data?.executionOutcome || "Success"}).`
      );
      setApprovingRequestId(null);
      setApprovalNote("");
      loadRequests();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to approve deletion request."
      );
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleReject = async () => {
    if (!rejectingRequestId) return;
    if (rejectReason.trim().length < 3) {
      setErrorMessage("Please provide a rejection note (at least 3 characters).");
      return;
    }

    setIsActionInProgress(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await rejectDeletionRequestAction(
        rejectingRequestId,
        rejectReason.trim()
      );

      if (!res.success) {
        setErrorMessage(res.error || "Rejection failed.");
        setIsActionInProgress(false);
        return;
      }

      setSuccessMessage("Deletion request rejected successfully.");
      setRejectingRequestId(null);
      setRejectReason("");
      loadRequests();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to reject deletion request."
      );
    } finally {
      setIsActionInProgress(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold mb-2">
              <svg className="w-3.5 h-3.5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
              Two-Person Deletion Authorization Governance
            </div>
            <h2 className="text-xl font-bold text-[#0B192C]">
              {isPrincipal
                ? "Institutional Deletion Authorizations (Principal Console)"
                : "My Deletion Requests (HOD Console)"}
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-3xl">
              {isPrincipal
                ? "As Principal (System Admin), you hold sole administrative authority to approve record deletions proposed by Department Administrators. Self-approval is prevented."
                : "Under institutional policy, Head of Department requests are routed to the Principal for formal review. Deletions cannot be executed directly."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadRequests}
              disabled={isPending}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <svg className={`w-3.5 h-3.5 ${isPending ? "animate-spin text-amber-600" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-600 mr-1">Status Filter:</span>
          {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === filter
                  ? "bg-[#071322] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {filter === "ALL" ? "All Requests" : filter.charAt(0) + filter.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="text-red-500 hover:text-red-700 font-bold ml-2">✕</button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800 font-bold ml-2">✕</button>
        </div>
      )}

      {/* Requests Table / Card List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {isPending ? (
          <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
            Loading deletion requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No {statusFilter === "ALL" ? "" : statusFilter.toLowerCase()} deletion requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-4">Entity Type</th>
                  <th className="py-3 px-4">Target Summary</th>
                  <th className="py-3 px-4">Requester & Reason</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Decision & Outcome</th>
                  {isPrincipal && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Entity Type */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${
                          req.entityType === "STUDENT"
                            ? "bg-blue-100 text-blue-800"
                            : req.entityType === "STAFF"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {req.entityType}
                      </span>
                    </td>

                    {/* Target Summary */}
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">
                        {req.targetRecordSummary}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        ID: {req.targetRecordId}
                      </div>
                    </td>

                    {/* Requester & Reason */}
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-slate-700 font-medium text-[11px]">
                        By: {req.requesterName || req.requesterId}
                        <span className="text-slate-400 font-normal ml-1">
                          ({req.requesterRole || "ACADEMIC_ADMIN"})
                        </span>
                      </div>
                      <div className="text-slate-600 text-xs italic mt-0.5 line-clamp-2">
                        &ldquo;{req.reason}&rdquo;
                      </div>
                    </td>

                    {/* Submitted Date */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 text-[11px]">
                      {new Date(req.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          req.status === "PENDING"
                            ? "bg-amber-100 text-amber-800 border border-amber-200"
                            : req.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : "bg-red-100 text-red-800 border border-red-200"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            req.status === "PENDING"
                              ? "bg-amber-500 animate-pulse"
                              : req.status === "APPROVED"
                              ? "bg-emerald-500"
                              : "bg-red-500"
                          }`}
                        />
                        {req.status}
                      </span>
                    </td>

                    {/* Decision & Outcome */}
                    <td className="py-3.5 px-4 text-[11px]">
                      {req.reviewedAt ? (
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-800">
                            Reviewer: {req.reviewerName || req.reviewerId || "Principal"}
                          </div>
                          {req.decisionNote && (
                            <div className="text-slate-600">Note: {req.decisionNote}</div>
                          )}
                          {req.executionOutcome && (
                            <div
                              className={`font-semibold ${
                                req.executionSuccess ? "text-emerald-700" : "text-red-600"
                              }`}
                            >
                              Outcome: {req.executionOutcome}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Awaiting Principal Review</span>
                      )}
                    </td>

                    {/* Action buttons (Principal only) */}
                    {isPrincipal && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {req.status === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setApprovingRequestId(req.id);
                                setApprovalNote("");
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setRejectingRequestId(req.id);
                                setRejectReason("");
                              }}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-mono">
                            Resolved
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approval Confirmation Modal */}
      {approvingRequestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3 text-emerald-600">
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Principal Authorization: Approve Deletion
                </h3>
                <p className="text-xs text-slate-500">
                  Executing Deletion of Institutional Record
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Confirming approval will immediately execute the permanent deletion of this target record. Historical audit logs will retain the deletion request record.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approval Note (Optional)
              </label>
              <input
                type="text"
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder="e.g. Approved per HOD justification."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovingRequestId(null)}
                disabled={isActionInProgress}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApprove}
                disabled={isActionInProgress}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isActionInProgress ? "Executing..." : "Confirm & Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectingRequestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Principal Authorization: Reject Deletion
                </h3>
                <p className="text-xs text-slate-500">
                  Preserving Institutional Record
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Rejecting this request leaves the target record untouched. You must record a rejection reason for institutional compliance.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rejection Note <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why deletion was refused (e.g., student has ongoing investigation, audit retention requirements, etc.)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Minimum 3 characters required ({rejectReason.length} chars)
              </div>
            </div>

            <div className="flex justify-end items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingRequestId(null)}
                disabled={isActionInProgress}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={isActionInProgress || rejectReason.trim().length < 3}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isActionInProgress ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
