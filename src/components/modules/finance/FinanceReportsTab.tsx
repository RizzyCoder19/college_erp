"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getFinanceCollectionReportAction } from "@/lib/actions/reports";
import { formatInr } from "@/lib/utils/money";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";

type FinanceCollectionReportData = NonNullable<
  Awaited<ReturnType<typeof getFinanceCollectionReportAction>>["data"]
>;

interface ProgrammeOption {
  id: string;
  name: string;
  code: string;
}

export function FinanceReportsTab({ programmes }: { programmes: ProgrammeOption[] }) {
  const { selectedYear } = useAcademicYear();
  const selectedYearId = selectedYear?.id;
  const [programmeId, setProgrammeId] = useState("all");
  const [report, setReport] = useState<FinanceCollectionReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getFinanceCollectionReportAction({
        programmeId: programmeId !== "all" ? programmeId : undefined,
        academicYearId: selectedYearId || undefined,
      });
      if (res.success && res.data) {
        setReport(res.data);
      } else {
        setError(res.error || "Failed to generate finance collection report.");
      }
    } catch {
      setError("Unexpected error loading finance report.");
    } finally {
      setLoading(false);
    }
  }, [programmeId, selectedYearId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      "Invoice Number",
      "Roll Number",
      "Student Name",
      "Programme",
      "Total Demand",
      "Total Paid",
      "Outstanding Balance",
      "Status",
      "Receipt Count",
    ];
    const rows = report.items.map((item) => [
      item.invoiceNumber,
      item.rollNumber,
      `"${item.studentName.replace(/"/g, '""')}"`,
      item.programmeCode,
      item.totalDemand.toFixed(2),
      item.totalPaid.toFixed(2),
      item.outstandingBalance.toFixed(2),
      item.status,
      String(item.receiptCount),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rpihm-finance-collection-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label htmlFor="report-prog" className="text-xs font-semibold text-slate-600">
            Programme Filter
          </label>
          <select
            id="report-prog"
            value={programmeId}
            onChange={(e) => setProgrammeId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="all">All Programmes</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!report || report.items.length === 0}
          className="px-4 py-2 rounded-lg bg-[#0B1528] hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
        >
          Export Collection CSV
        </button>
      </div>

      {error ? (
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center text-sm text-rose-700">
          {error}
        </div>
      ) : loading || !report ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Loading finance collection report...
        </div>
      ) : (
        <>
          {/* Summary Totals */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Active Demand</p>
              <p className="text-lg font-mono font-bold text-[#0B1528] mt-1">
                {formatInr(report.summary.totalDemand)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Total Collected</p>
              <p className="text-lg font-mono font-bold text-emerald-700 mt-1">
                {formatInr(report.summary.totalPaid)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Active Outstanding</p>
              <p className="text-lg font-mono font-bold text-[#D92534] mt-1">
                {formatInr(report.summary.outstanding)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Collection Rate</p>
              <p className="text-lg font-mono font-bold text-[#1657D9] mt-1">
                {report.summary.collectionRate}%
              </p>
            </div>
          </div>

          {/* Payment Method Distribution */}
          {report.summary.paymentMethodDistribution.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0B1528]">Collection by Payment Method</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {report.summary.paymentMethodDistribution.map((m) => (
                  <div
                    key={m.paymentMethod}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <p className="font-semibold text-slate-700">{m.paymentMethod}</p>
                    <p className="font-mono font-bold text-[#0B1528] mt-1">
                      {formatInr(m.totalCollected)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {m.receiptCount} receipt{m.receiptCount === 1 ? "" : "s"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Invoice Breakdown Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1528]">Collection Report Breakdown</h3>
              <span className="text-xs text-slate-500">{report.items.length} invoices</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Invoice No.</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Programme</th>
                    <th className="py-3 px-4 text-right">Demand</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Outstanding</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.items.map((item) => (
                    <tr key={item.invoiceId} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1528]">
                        {item.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-900">{item.studentName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{item.rollNumber}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{item.programmeCode}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800">
                        {formatInr(item.totalDemand)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-emerald-700">
                        {formatInr(item.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900">
                        {formatInr(item.outstandingBalance)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {item.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
