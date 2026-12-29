"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import {
  acknowledgeLeaveDecisionAction,
  getUnacknowledgedLeaveDecisionsAction,
} from "@/lib/actions/leave";

interface LeaveDecisionItem {
  id: string;
  requestNumber: string;
  status: string;
  leaveCategory: string;
  startDate: string | Date;
  endDate: string | Date;
  totalDays: number;
  reviewerName: string | null;
  reviewRemarks: string | null;
}

export const LeaveDecisionPopup: React.FC = () => {
  const identity = useWorkspaceIdentity();
  const router = useRouter();
  const [decisions, setDecisions] = useState<LeaveDecisionItem[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!identity?.id) return;
    let active = true;
    getUnacknowledgedLeaveDecisionsAction()
      .then((res) => {
        if (active && res.success && res.data.length > 0) {
          setDecisions(res.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [identity?.id]);

  if (decisions.length === 0) return null;

  const dismissAll = async (navigateToLeave: boolean) => {
    setBusy(true);
    try {
      await Promise.all(decisions.map((d) => acknowledgeLeaveDecisionAction(d.id)));
      setDecisions([]);
      if (navigateToLeave) {
        const dest =
          identity?.role === "STUDENT_VIEWER"
            ? "/portal/student?tab=leave"
            : identity?.role === "FACULTY_MEMBER"
              ? "/portal/faculty?tab=leave"
              : "/modules/attendance?tab=leave";
        router.push(dest);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-decision-popup-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 bg-[#0F2447] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Icon name="bell" className="h-5 w-5 text-amber-300" />
            <h2 id="leave-decision-popup-title" className="text-sm font-bold">
              Leave Request Update
            </h2>
          </div>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
            {decisions.length} decision{decisions.length > 1 ? "s" : ""}
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 p-5 space-y-3">
          {decisions.map((d) => {
            const approved = d.status === "APPROVED";
            return (
              <div key={d.id} className="pt-2 first:pt-0 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0F2447]">{d.requestNumber}</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      approved
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {approved ? "APPROVED" : "REJECTED"}
                  </span>
                </div>
                <p className="text-slate-700">
                  Your <span className="font-semibold">{d.leaveCategory}</span> leave request for{" "}
                  <span className="font-semibold">
                    {new Date(d.startDate).toISOString().slice(0, 10)} →{" "}
                    {new Date(d.endDate).toISOString().slice(0, 10)}
                  </span>{" "}
                  ({d.totalDays} day(s)) has been{" "}
                  <span className="font-semibold">{d.status.toLowerCase()}</span>
                  {d.reviewerName ? ` by ${d.reviewerName}` : ""}.
                </p>
                {d.reviewRemarks && (
                  <p className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                    Remarks: {d.reviewRemarks}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => dismissAll(true)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            View Leave
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => dismissAll(false)}
            className="rounded-lg bg-[#0F2447] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173566] cursor-pointer disabled:opacity-50"
          >
            {busy ? "Saving..." : "Acknowledge & Dismiss"}
          </button>
        </div>
      </div>
    </div>
  );
};
