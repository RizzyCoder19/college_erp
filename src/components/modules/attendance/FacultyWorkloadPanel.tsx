"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Icon } from "@/components/common/Icon";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { getFacultyWorkloadReportAction } from "@/lib/actions/workloadActions";
import {
  DepartmentWorkloadDTO,
  StaffWorkloadSummary,
  ClassificationCode,
  AllocationStatus,
} from "@/lib/services/workloadService";

interface FacultyWorkloadPanelProps {
  semesterId: string;
  requestedDepartmentId?: string;
}

export const FacultyWorkloadPanel: React.FC<FacultyWorkloadPanelProps> = ({
  semesterId,
  requestedDepartmentId,
}) => {
  const { selectedYear } = useAcademicYear();
  const selectedYearId = selectedYear?.id;
  const [data, setData] = useState<DepartmentWorkloadDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(semesterId));
  const [error, setError] = useState<string | null>(null);
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  const fetchReport = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    if (!semesterId) {
      return;
    }

    Promise.resolve().then(() => {
      if (isCancelled) return;
      setLoading(true);
      setError(null);
    });

    getFacultyWorkloadReportAction({
      semesterId,
      requestedDepartmentId,
      academicYearId: selectedYearId,
    })
      .then((res) => {
        if (isCancelled) return;
        if (res.success && res.data) {
          setData(res.data);
        } else {
          setError(res.error || "Unable to retrieve faculty workload report.");
          setData(null);
        }
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        const msg = err instanceof Error ? err.message : "An unexpected network error occurred.";
        setError(msg);
        setData(null);
      })
      .finally(() => {
        if (!isCancelled) {
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [semesterId, requestedDepartmentId, selectedYearId, refreshTrigger]);

  function getClassificationBadge(code: ClassificationCode, outcome: string) {
    switch (code) {
      case "CAT-01":
        return {
          bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          label: "Teaching Faculty (CAT-01)",
          title: "Confirmed Teaching Staff with active assignments",
        };
      case "CAT-02":
        return {
          bg: "bg-amber-50 text-amber-700 border-amber-200",
          label: "Teaching Unassigned (CAT-02)",
          title: "Confirmed Teaching Staff with 0 teaching assignments in current semester",
        };
      case "CAT-03":
        return {
          bg: "bg-slate-100 text-slate-700 border-slate-200",
          label: "Non-Teaching Staff (CAT-03)",
          title: "Confirmed Administrative / Non-Teaching Staff",
        };
      case "CAT-04":
        return {
          bg: "bg-rose-50 text-rose-700 border-rose-200 font-bold",
          label: "Contradiction (CAT-04)",
          title: "Administrative Staff with anomalous teaching assignment",
        };
      case "CAT-05":
        return {
          bg: "bg-gray-100 text-gray-700 border-gray-200",
          label: "Technical Staff (CAT-05)",
          title: "Technical / Lab Instructor without direct assignment",
        };
      case "CAT-06":
        return {
          bg: "bg-purple-50 text-purple-700 border-purple-200",
          label: "Technical Assigned (CAT-06)",
          title: "Technical / Lab Instructor holding teaching assignment",
        };
      case "CAT-07":
      default:
        return {
          bg: "bg-yellow-50 text-yellow-800 border-yellow-200",
          label: `Unclassified (${code || "CAT-07"})`,
          title: outcome || "Unknown or unmapped category",
        };
    }
  }

  function getAllocationStatusBadge(status: AllocationStatus) {
    switch (status) {
      case "FULLY_SCHEDULED":
        return {
          bg: "bg-emerald-100 text-emerald-800 border-emerald-300",
          label: "Fully Scheduled",
        };
      case "PENDING_TIMETABLE_COMPLETENESS":
        return {
          bg: "bg-blue-50 text-blue-700 border-blue-200",
          label: "Pending Completeness",
        };
      case "UNDER_ALLOCATED":
        return {
          bg: "bg-amber-100 text-amber-800 border-amber-300",
          label: "Under-Allocated",
        };
      case "OVER_SCHEDULED":
        return {
          bg: "bg-rose-100 text-rose-800 border-rose-300 font-bold",
          label: "Over-Scheduled",
        };
      case "NO_ASSIGNMENTS":
      default:
        return {
          bg: "bg-slate-100 text-slate-600 border-slate-200",
          label: "No Assignments",
        };
    }
  }

  const filteredFaculty = (data?.facultyWorkloads || []).filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.fullName.toLowerCase().includes(q) ||
      f.employeeId.toLowerCase().includes(q) ||
      (f.designation && f.designation.toLowerCase().includes(q))
    );
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="text-sm font-bold text-slate-900">
              Institutional Faculty Workload &amp; Allocation Engine
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#1657D9] border border-blue-200">
              Workstream 4
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Evaluates teaching workload distribution, schedule completion, and classification outcomes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Icon name="arrow-path" className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center space-y-2">
          <div className="h-6 w-6 border-2 border-slate-300 border-t-[#1657D9] rounded-full animate-spin" />
          <span>Computing faculty workload distribution &amp; classification outcomes...</span>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
          <div className="font-bold flex items-center space-x-1.5">
            <Icon name="exclamation-circle" className="h-4 w-4 text-rose-600" />
            <span>Workload Reporting Notice</span>
          </div>
          <p>{error}</p>
        </div>
      )}

      {/* Content */}
      {!loading && !error && data && (
        <div className="space-y-4">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Total Staff
              </span>
              <span className="text-lg font-bold text-slate-900 mt-1 block">
                {data.totalActiveStaffCount}
              </span>
              <span className="text-[10px] text-slate-500">
                {data.teachingFacultyCount} Teaching Eligible
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Assigned Workload
              </span>
              <span className="text-lg font-bold text-slate-900 mt-1 block">
                {data.totalAssignedHours.toFixed(1)} <span className="text-xs font-normal text-slate-500">hrs/wk</span>
              </span>
              <span className="text-[10px] text-slate-500">Across active subjects</span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Scheduled in Timetable
              </span>
              <span className="text-lg font-bold text-slate-900 mt-1 block">
                {data.totalScheduledHours.toFixed(1)} <span className="text-xs font-normal text-slate-500">hrs/wk</span>
              </span>
              <span className="text-[10px] text-slate-500">In timetable matrix</span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Timetable State
              </span>
              <span className="text-xs font-bold text-slate-800 mt-2 block">
                {data.reportStatus === "INSUFFICIENT_DATA" ? (
                  <span className="text-amber-700">Data Pending</span>
                ) : (
                  <span className="text-blue-700">In Progress (Draft)</span>
                )}
              </span>
              <span className="text-[10px] text-slate-500">
                Authoritative Lock: False
              </span>
            </div>
          </div>

          {/* Relational Anomalies Alert */}
          {data.anomalies && data.anomalies.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
              <div className="font-bold flex items-center space-x-1.5">
                <Icon name="exclamation-triangle" className="h-4 w-4 text-amber-600" />
                <span>Detected Relational Anomalies ({data.anomalies.length})</span>
              </div>
              <div className="space-y-1 pl-2">
                {data.anomalies.map((anom, idx) => (
                  <div key={idx} className="text-[11px] text-amber-800">
                    • <span className="font-semibold">{anom.type}:</span> {anom.details} (Expected: {anom.expected}, Actual: {anom.actual})
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status Message if present */}
          {data.statusMessage && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
              {data.statusMessage}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="relative flex-1 max-w-sm">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search faculty by name or ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#1657D9]"
              />
              <span className="absolute left-2.5 top-2 text-slate-400">
                <Icon name="magnifying-glass" className="h-3.5 w-3.5" />
              </span>
            </div>

            <span className="text-xs text-slate-500">
              {filteredFaculty.length} Faculty Members
            </span>
          </div>

          {/* Faculty Workload Table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Faculty Member</th>
                    <th className="py-2.5 px-3">Classification</th>
                    <th className="py-2.5 px-3 text-center">Assigned</th>
                    <th className="py-2.5 px-3 text-center">Scheduled</th>
                    <th className="py-2.5 px-3 text-center">Variance</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredFaculty.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                        No faculty members matched the search query.
                      </td>
                    </tr>
                  ) : (
                    filteredFaculty.map((staff: StaffWorkloadSummary) => {
                      const classBadge = getClassificationBadge(
                        staff.classification.code,
                        staff.classification.classification
                      );
                      const allocBadge = getAllocationStatusBadge(staff.allocationStatus);
                      const isExpanded = expandedStaffId === staff.staffId;

                      return (
                        <React.Fragment key={staff.staffId}>
                          <tr className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">{staff.fullName}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {staff.employeeId} {staff.designation ? `• ${staff.designation}` : ""}
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${classBadge.bg}`}
                                title={classBadge.title}
                              >
                                {classBadge.label}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-center font-mono font-medium">
                              {staff.assignedWeeklyHours.toFixed(1)} hrs
                            </td>

                            <td className="py-2.5 px-3 text-center font-mono font-medium">
                              {staff.scheduledWeeklyHours.toFixed(1)} hrs
                            </td>

                            <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                              {staff.scheduleVariance === null ? (
                                <span className="text-slate-400" title="Timetable completeness pending confirmation">
                                  —
                                </span>
                              ) : staff.scheduleVariance === 0 ? (
                                <span className="text-emerald-600 font-bold">0.0</span>
                              ) : staff.scheduleVariance > 0 ? (
                                <span className="text-blue-600 font-bold">+{staff.scheduleVariance.toFixed(1)}</span>
                              ) : (
                                <span className="text-rose-600 font-bold">{staff.scheduleVariance.toFixed(1)}</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-center">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${allocBadge.bg}`}>
                                {allocBadge.label}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              {staff.assignmentDetails.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setExpandedStaffId(isExpanded ? null : staff.staffId)}
                                  className="text-[11px] font-bold text-[#1657D9] hover:underline cursor-pointer"
                                >
                                  {isExpanded ? "Hide" : `View (${staff.assignmentDetails.length})`}
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400">None</span>
                              )}
                            </td>
                          </tr>

                          {/* Expanded Assignment Details */}
                          {isExpanded && staff.assignmentDetails.length > 0 && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={7} className="p-3 pl-8">
                                <div className="space-y-1.5">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                    Assigned Subjects &amp; Division Cohorts:
                                  </span>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {staff.assignmentDetails.map((a) => (
                                      <div
                                        key={a.assignmentId}
                                        className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] space-y-0.5"
                                      >
                                        <div className="flex items-center justify-between">
                                          <span className="font-bold text-slate-900">{a.subjectCode} - {a.subjectTitle}</span>
                                          <span className="text-[10px] font-mono text-slate-500">
                                            {a.divisionName || "Cohort-Wide"}
                                          </span>
                                        </div>
                                        <div className="flex items-center justify-between text-[10px] text-slate-600">
                                          <span>Assigned: {a.assignedWeeklyHours}h | Scheduled: {a.scheduledWeeklyHours}h</span>
                                          <span className="font-medium text-slate-700">
                                            {a.timetableEntriesCount} slots
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
