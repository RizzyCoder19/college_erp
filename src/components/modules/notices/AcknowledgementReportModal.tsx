"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { AcknowledgementReportDTO } from "@/lib/dal/noticesRepository";
import { getNoticeAcknowledgementReportAction } from "@/lib/actions/notices";

interface AcknowledgementReportModalProps {
  isOpen: boolean;
  noticeId: string | null;
  onClose: () => void;
}

export const AcknowledgementReportModal: React.FC<AcknowledgementReportModalProps> = ({
  isOpen,
  noticeId,
  onClose,
}) => {
  const [report, setReport] = useState<AcknowledgementReportDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<"ALL" | "ACKNOWLEDGED" | "PENDING">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let isMounted = true;
    if (!noticeId) return;

    getNoticeAcknowledgementReportAction(noticeId)
      .then((res) => {
        if (!isMounted) return;
        if (!res.success || !res.data) {
          setError(res.error || "Failed to load acknowledgement report.");
        } else {
          setReport(res.data);
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Error fetching report.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [noticeId]);

  const filteredRecipients = useMemo(() => {
    if (!report) return [];
    return report.recipients.filter((r) => {
      // Tab filter
      if (filterTab === "ACKNOWLEDGED" && !r.hasAcknowledged) return false;
      if (filterTab === "PENDING" && r.hasAcknowledged) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = r.fullName.toLowerCase().includes(q);
        const matchEmail = r.email.toLowerCase().includes(q);
        const matchRole = r.role.toLowerCase().includes(q);
        const matchDept = r.departmentName ? r.departmentName.toLowerCase().includes(q) : false;
        const matchProg = r.programmeName ? r.programmeName.toLowerCase().includes(q) : false;
        return matchName || matchEmail || matchRole || matchDept || matchProg;
      }

      return true;
    });
  }, [report, filterTab, searchQuery]);

  if (!isOpen) return null;

  const ackPercentage =
    report && report.eligibleRecipientCount > 0
      ? Math.round((report.acknowledgedCount / report.eligibleRecipientCount) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0B1528] p-5 text-white flex items-center justify-between border-b border-[#16243E] shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#1657D9] flex items-center justify-center font-bold text-white shadow-md">
              <Icon name="clipboard-check" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base font-serif">
                Circular Acknowledgement Compliance Report
              </h3>
              <p className="text-xs text-slate-300">
                {report
                  ? `${report.noticeNumber || "Draft Notice"} • ${report.title}`
                  : "Auditing active recipient compliance across scoped cohorts."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <Icon name="x-mark" className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-slate-700">
          {isLoading && (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-[#1657D9]/20 border-t-[#1657D9] rounded-full animate-spin mx-auto"></div>
              <p className="text-xs text-slate-500 font-medium">
                Evaluating institutional cohort eligibility & acknowledgement audit...
              </p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 space-y-2">
              <div className="flex items-center space-x-2 font-bold text-xs">
                <Icon name="shield-alert" className="h-5 w-5 text-red-600 shrink-0" />
                <span>Authorization / Scope Error</span>
              </div>
              <p className="text-xs text-red-700">{error}</p>
            </div>
          )}

          {report && (
            <>
              {/* Progress Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">
                    Eligible Cohort
                  </p>
                  <p className="text-xl font-bold text-slate-900 mt-1">
                    {report.eligibleRecipientCount}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Active students/faculty</p>
                </div>

                <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200">
                  <p className="text-[11px] text-blue-700 font-semibold uppercase tracking-wider">
                    Read Receipts
                  </p>
                  <p className="text-xl font-bold text-blue-900 mt-1">
                    {report.readReceiptCount}
                  </p>
                  <p className="text-[10px] text-blue-600 mt-0.5">Explicit circular opens</p>
                </div>

                <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200">
                  <p className="text-[11px] text-emerald-700 font-semibold uppercase tracking-wider">
                    Acknowledged
                  </p>
                  <p className="text-xl font-bold text-emerald-900 mt-1">
                    {report.acknowledgedCount}{" "}
                    <span className="text-xs font-normal text-emerald-700">({ackPercentage}%)</span>
                  </p>
                  <p className="text-[10px] text-emerald-600 mt-0.5">Mandatory sign-offs</p>
                </div>

                <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200">
                  <p className="text-[11px] text-amber-700 font-semibold uppercase tracking-wider">
                    Pending
                  </p>
                  <p className="text-xl font-bold text-amber-900 mt-1">
                    {report.pendingCount}
                  </p>
                  <p className="text-[10px] text-amber-600 mt-0.5">Awaiting acknowledgement</p>
                </div>
              </div>

              {/* Visual Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-700">Institutional Compliance Progress</span>
                  <span className="text-[#1657D9]">{ackPercentage}% Complete</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${ackPercentage}%` }}
                  ></div>
                </div>
              </div>

              {/* Filter Tabs & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFilterTab("ALL")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      filterTab === "ALL"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    All ({report.recipients.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab("ACKNOWLEDGED")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      filterTab === "ACKNOWLEDGED"
                        ? "bg-white text-emerald-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Acknowledged ({report.acknowledgedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab("PENDING")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      filterTab === "PENDING"
                        ? "bg-white text-amber-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Pending ({report.pendingCount})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, role, dept..."
                    className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1657D9]"
                  />
                  <Icon
                    name="search"
                    className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
                  />
                </div>
              </div>

              {/* Recipient Breakdown Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2.5">Recipient</th>
                        <th className="px-4 py-2.5">Institutional Role</th>
                        <th className="px-4 py-2.5">Programme / Department</th>
                        <th className="px-4 py-2.5">Read Status</th>
                        <th className="px-4 py-2.5">Acknowledgement Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredRecipients.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-400 text-xs">
                            No recipients match the selected criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredRecipients.map((rec) => (
                          <tr key={rec.userId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-2.5 font-medium text-slate-900">
                              <div>{rec.fullName}</div>
                              <div className="text-[10px] text-slate-400">{rec.email}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  rec.role === "STUDENT_VIEWER"
                                    ? "bg-purple-50 text-purple-700 border border-purple-200"
                                    : "bg-blue-50 text-blue-700 border border-blue-200"
                                }`}
                              >
                                {rec.role === "STUDENT_VIEWER" ? "Student" : "Faculty"}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">
                              {rec.programmeName || rec.departmentName || "General Campus"}
                            </td>
                            <td className="px-4 py-2.5">
                              {rec.hasRead ? (
                                <span className="inline-flex items-center space-x-1 text-blue-700 font-medium text-[11px]">
                                  <Icon name="check" className="w-3.5 h-3.5 text-blue-600" />
                                  <span>{rec.readAt ? new Date(rec.readAt).toLocaleDateString() : "Read"}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">Unread</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              {rec.hasAcknowledged ? (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[10px]">
                                  <Icon name="check-circle" className="w-3 h-3 text-emerald-600" />
                                  <span>
                                    Acknowledged ({rec.acknowledgedAt ? new Date(rec.acknowledgedAt).toLocaleDateString() : "Signed"})
                                  </span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium text-[10px]">
                                  <Icon name="clock" className="w-3 h-3 text-amber-600" />
                                  <span>Pending</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#1657D9] text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition shadow-xs cursor-pointer"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
};
