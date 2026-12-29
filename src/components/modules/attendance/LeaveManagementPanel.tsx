"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import {
  listLeaveRequestsAction,
  reviewOrCancelLeaveAction,
  submitLeaveRequestAction,
} from "@/lib/actions/leave";
import type { LeaveApplicantType } from "@/lib/utils/leaveManagement";

interface LeaveItem {
  id: string;
  requestNumber: string;
  applicantType: string;
  requesterUserId: string;
  requesterName: string;
  reviewerName: string | null;
  leaveCategory: string;
  startDate: string | Date;
  endDate: string | Date;
  totalDays: number;
  reason: string;
  status: string;
  reviewRemarks: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-800",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-800",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-700",
};

interface LeaveManagementPanelProps {
  onChanged?: () => void;
}

export const LeaveManagementPanel: React.FC<LeaveManagementPanelProps> = ({ onChanged }) => {
  const identity = useWorkspaceIdentity();
  const role = identity?.role ?? "";
  const isAdmin = role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN";
  const isFaculty = role === "FACULTY_MEMBER";

  const [requests, setRequests] = useState<LeaveItem[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showSubmit, setShowSubmit] = useState<boolean>(false);
  const [applicantType, setApplicantType] = useState<LeaveApplicantType>(
    isAdmin || isFaculty ? "FACULTY" : "STUDENT"
  );
  const effectiveApplicantType: LeaveApplicantType = isAdmin
    ? applicantType
    : isFaculty
      ? "FACULTY"
      : "STUDENT";
  const [leaveCategory, setLeaveCategory] = useState<string>("MEDICAL");
  const [startDateIso, setStartDateIso] = useState<string>("");
  const [endDateIso, setEndDateIso] = useState<string>("");
  const [reason, setReason] = useState<string>("");

  const loadRequests = useCallback(async () => {
    try {
      const res = await listLeaveRequestsAction({
        applicantType: typeFilter,
        status: statusFilter,
      });
      if (!res.success) {
        setError(res.error);
        setRequests([]);
      } else {
        setError(null);
        setRequests(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    listLeaveRequestsAction({
      applicantType: typeFilter,
      status: statusFilter,
    })
      .then((res) => {
        if (!active) return;
        if (!res.success) {
          setError(res.error);
          setRequests([]);
        } else {
          setError(null);
          setRequests(res.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [typeFilter, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await submitLeaveRequestAction({
        applicantType: effectiveApplicantType,
        leaveCategory,
        startDateIso,
        endDateIso,
        reason,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setReason("");
      setStartDateIso("");
      setEndDateIso("");
      setShowSubmit(false);
      setNotice(`Leave request ${res.data.requestNumber} submitted (${res.data.totalDays} day(s)).`);
      await loadRequests();
      onChanged?.();
      window.dispatchEvent(new Event("campusos:leave-state-changed"));
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (
    leaveRequestId: string,
    decision: "APPROVED" | "REJECTED" | "CANCELLED"
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await reviewOrCancelLeaveAction({ leaveRequestId, decision });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(`Leave request updated to ${decision}. Finalized attendance/exam/payroll records remain untouched.`);
      await loadRequests();
      onChanged?.();
      window.dispatchEvent(new Event("campusos:leave-state-changed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-serif">
            Student &amp; Faculty Leave Management
          </h2>
          <p className="text-xs text-slate-600">
            Submit and review leave requests with overlap checks. Approvals never silently alter finalized attendance, exams, or payroll.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter leave type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Types</option>
            <option value="STUDENT">Student Leave</option>
            <option value="FACULTY">Faculty Leave</option>
          </select>
          <select
            aria-label="Filter leave status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={() => setShowSubmit((prev) => !prev)}
            className="rounded-lg bg-[#0F2447] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173566] cursor-pointer"
          >
            {showSubmit ? "Close Form" : "Apply for Leave"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {showSubmit && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {isAdmin && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Applicant Type</label>
                <select
                  value={applicantType}
                  onChange={(e) => setApplicantType(e.target.value as LeaveApplicantType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="STUDENT">Student</option>
                  <option value="FACULTY">Faculty</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={leaveCategory}
                onChange={(e) => setLeaveCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="MEDICAL">Medical</option>
                <option value="PERSONAL">Personal</option>
                <option value="ACADEMIC_DUTY">Academic Duty</option>
                <option value="DUTY_LEAVE">Duty Leave</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={startDateIso}
                onChange={(e) => setStartDateIso(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                required
                value={endDateIso}
                onChange={(e) => setEndDateIso(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Reason</label>
            <textarea
              required
              minLength={5}
              maxLength={2000}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain leave purpose..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#D92534] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#B81E2B] cursor-pointer"
            >
              {busy ? "Submitting..." : "Submit Leave Request"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 py-6 text-center">Loading leave requests...</p>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
          No leave requests match your current filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-semibold border-y border-slate-200">
                <th className="py-2.5 px-3">Ref #</th>
                <th className="py-2.5 px-3">Requester</th>
                <th className="py-2.5 px-3">Type / Category</th>
                <th className="py-2.5 px-3">Dates</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => {
                const isOwnRequest = r.requesterUserId === identity?.id;
                const canReview = r.status === "PENDING" && !isOwnRequest && isAdmin;
                const canCancel =
                  (r.status === "PENDING" || r.status === "APPROVED") &&
                  (isAdmin || isOwnRequest);
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono font-semibold text-[#0F2447]">
                      {r.requestNumber}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{r.requesterName}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{r.reason}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-800">{r.applicantType}</span>
                      <div className="text-[11px] text-slate-500">{r.leaveCategory}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div>
                        {new Date(r.startDate).toISOString().slice(0, 10)} →{" "}
                        {new Date(r.endDate).toISOString().slice(0, 10)}
                      </div>
                      <div className="text-[11px] text-slate-500">{r.totalDays} day(s)</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_COLORS[r.status] ?? "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canReview && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r.id, "APPROVED")}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(r.id, "REJECTED")}
                              className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecision(r.id, "CANCELLED")}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
