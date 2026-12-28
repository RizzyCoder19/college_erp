"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  getV1OperationalSummaryAction,
  type V1OperationalSummaryData,
} from "@/lib/actions/v1Operations";

export const V1OperationalReportsPanel: React.FC = () => {
  const [data, setData] = useState<V1OperationalSummaryData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getV1OperationalSummaryAction()
      .then((res) => {
        if (!active) return;
        if (!res.success) {
          setError(res.error);
        } else {
          setData(res.data);
        }
      })
      .catch(() => {
        if (active) setError("Failed to load V1 operational summary.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
        Loading Support, Admissions, and Leave operational summary...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-xs text-rose-800">
        {error ?? "Operational summary unavailable."}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 font-serif">
          Support, Admissions &amp; Leave Operational Summary
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Live scoped counts from persistent V1 operational tables. Policy-dependent SLA, admission success rate, and leave entitlement quotas are omitted until formally defined.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Help &amp; Support Tickets</span>
            <Link href="/modules/help" className="text-[11px] font-semibold text-[#1657D9] hover:underline">
              Open →
            </Link>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div><dt className="text-slate-500">Total</dt><dd className="font-bold text-slate-900">{data.tickets.total}</dd></div>
            <div><dt className="text-slate-500">Open / Assigned</dt><dd className="font-bold text-sky-700">{data.tickets.open}</dd></div>
            <div><dt className="text-slate-500">In Progress</dt><dd className="font-bold text-amber-700">{data.tickets.inProgress}</dd></div>
            <div><dt className="text-slate-500">Resolved / Closed</dt><dd className="font-bold text-emerald-700">{data.tickets.resolved}</dd></div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Admissions Funnel</span>
            <Link href="/modules/students" className="text-[11px] font-semibold text-[#1657D9] hover:underline">
              Open →
            </Link>
          </div>
          {data.admissions ? (
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-slate-500">Applications</dt><dd className="font-bold text-slate-900">{data.admissions.total}</dd></div>
              <div><dt className="text-slate-500">Pending Review</dt><dd className="font-bold text-amber-700">{data.admissions.pendingReview}</dd></div>
              <div><dt className="text-slate-500">Offered</dt><dd className="font-bold text-sky-700">{data.admissions.offered}</dd></div>
              <div><dt className="text-slate-500">Converted</dt><dd className="font-bold text-emerald-700">{data.admissions.converted}</dd></div>
            </dl>
          ) : (
            <p className="text-xs text-slate-500">Restricted to Principal &amp; HOD admissions roles.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Leave Requests</span>
            <Link href="/modules/attendance" className="text-[11px] font-semibold text-[#1657D9] hover:underline">
              Open →
            </Link>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div><dt className="text-slate-500">Student Pending</dt><dd className="font-bold text-amber-700">{data.leave.studentPending}</dd></div>
            <div><dt className="text-slate-500">Faculty Pending</dt><dd className="font-bold text-amber-700">{data.leave.facultyPending}</dd></div>
            <div><dt className="text-slate-500">Approved</dt><dd className="font-bold text-emerald-700">{data.leave.approved}</dd></div>
            <div><dt className="text-slate-500">Rejected</dt><dd className="font-bold text-rose-700">{data.leave.rejected}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
};
