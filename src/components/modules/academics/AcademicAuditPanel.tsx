"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getAcademicMasterAuditsAction } from "@/lib/actions/academics";
import type { AcademicMasterAuditItem } from "@/lib/dal/academicLifecycleRepository";

export const AcademicAuditPanel: React.FC = () => {
  const [items, setItems] = useState<AcademicMasterAuditItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entityType, setEntityType] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const loadAudits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAcademicMasterAuditsAction({
        entityType,
        action,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        pageSize,
      });
      if (!res.success || !res.data) {
        setError(res.error || "Failed to load audit records.");
      } else {
        setItems(res.data.items);
        setTotal(res.data.total);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit records.");
    } finally {
      setLoading(false);
    }
  }, [entityType, action, fromDate, toDate, page]);

  useEffect(() => {
    loadAudits();
  }, [loadAudits]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs text-[13px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={entityType}
            onChange={(e) => {
              setPage(1);
              setEntityType(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Entities</option>
            <option value="AcademicYear">AcademicYear</option>
            <option value="Department">Department</option>
            <option value="Programme">Programme</option>
            <option value="Semester">Semester</option>
            <option value="Subject">Subject</option>
            <option value="Division">Division</option>
          </select>

          <select
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Operations</option>
            <option value="CREATE">CREATE</option>
            <option value="UPDATE">UPDATE</option>
            <option value="ACTIVATE">ACTIVATE</option>
            <option value="DEACTIVATE">DEACTIVATE</option>
            <option value="ARCHIVE">ARCHIVE</option>
            <option value="REACTIVATE">REACTIVATE</option>
            <option value="DELETE">DELETE</option>
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPage(1);
              setFromDate(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200"
            title="From Date"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPage(1);
              setToDate(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200"
            title="To Date"
          />
        </div>

        <button
          type="button"
          onClick={loadAudits}
          className="px-3 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Refresh Audit Log
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Actor</th>
              <th className="py-3 px-4">Operation</th>
              <th className="py-3 px-4">Entity</th>
              <th className="py-3 px-4">Before / After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  Loading audit history...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No audit events match the selected filters.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {new Date(row.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.actorName}</div>
                    <div className="text-[11px] text-slate-500">{row.actorRole}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#1657D9] border border-blue-200">
                      {row.action}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.entityType}</div>
                    <div className="text-[11px] font-mono text-slate-500">{row.entityLabel || row.entityId}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 max-w-md break-all space-y-1">
                    {row.beforeJson && (
                      <div>
                        <span className="text-slate-400">Before:</span> {row.beforeJson}
                      </div>
                    )}
                    {row.afterJson && (
                      <div>
                        <span className="text-slate-400">After:</span> {row.afterJson}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          Total events: <strong>{total}</strong> (Page {page} of {totalPages})
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};
