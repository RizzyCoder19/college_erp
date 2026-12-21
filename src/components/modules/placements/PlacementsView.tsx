"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import {
  getPlacementsOverviewAction,
  createEmployerAction,
  createPlacementDriveAction,
  updatePlacementApplicationStatusAction,
} from "@/lib/actions/placements";
import type { PlacementOverviewDTO } from "@/lib/dal/placementsRepository";

type TabKey = "DRIVES" | "EMPLOYERS" | "APPLICATIONS";

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DRAFT: "bg-slate-100 text-slate-600 border-slate-200",
  CLOSED: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
  APPLIED: "bg-slate-100 text-slate-700 border-slate-200",
  SHORTLISTED: "bg-blue-50 text-blue-700 border-blue-200",
  INTERVIEWING: "bg-amber-50 text-amber-700 border-amber-200",
  SELECTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  WITHDRAWN: "bg-slate-100 text-slate-500 border-slate-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  INACTIVE: "bg-slate-100 text-slate-600 border-slate-200",
};

export const PlacementsView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [tab, setTab] = useState<TabKey>("DRIVES");
  const [data, setData] = useState<PlacementOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Employer form
  const [empName, setEmpName] = useState("");
  const [empIndustry, setEmpIndustry] = useState("");
  const [empLocation, setEmpLocation] = useState("");
  const [showEmpForm, setShowEmpForm] = useState(false);

  // Drive form
  const [driveEmpId, setDriveEmpId] = useState("");
  const [driveTitle, setDriveTitle] = useState("");
  const [driveRole, setDriveRole] = useState("");
  const [drivePackage, setDrivePackage] = useState("");
  const [driveMinCgpa, setDriveMinCgpa] = useState("");
  const [driveMinAtt, setDriveMinAtt] = useState("");
  const [showDriveForm, setShowDriveForm] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getPlacementsOverviewAction(selectedYearCode || undefined);
    if (res.success && res.data) {
      setData(res.data);
      if (!driveEmpId && res.data.employers[0]?.id) {
        setDriveEmpId(res.data.employers[0].id);
      }
    } else {
      setError(res.error || "Unable to load placement records.");
    }
    setLoading(false);
  }, [selectedYearCode, driveEmpId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddEmployer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await createEmployerAction({
      name: empName,
      industry: empIndustry,
      location: empLocation,
    });
    if (res.success) {
      setEmpName("");
      setEmpIndustry("");
      setEmpLocation("");
      setShowEmpForm(false);
      setFeedback(`Employer '${res.data?.name}' saved.`);
      await loadData();
    } else {
      setError(res.error || "Failed to save employer.");
    }
  };

  const handleAddDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await createPlacementDriveAction({
      employerId: driveEmpId,
      academicYearCode: selectedYearCode || undefined,
      title: driveTitle,
      roleTitle: driveRole,
      packageRange: drivePackage,
      minCgpa: driveMinCgpa.trim() ? Number(driveMinCgpa) : null,
      minAttendancePct: driveMinAtt.trim() ? Number(driveMinAtt) : null,
      status: "DRAFT",
    });
    if (res.success) {
      setDriveTitle("");
      setDriveRole("");
      setDrivePackage("");
      setDriveMinCgpa("");
      setDriveMinAtt("");
      setShowDriveForm(false);
      setFeedback(`Placement drive '${res.data?.title}' created as DRAFT.`);
      await loadData();
    } else {
      setError(res.error || "Failed to create placement drive.");
    }
  };

  const handleStatusChange = async (applicationId: string, status: string) => {
    setFeedback(null);
    setError(null);
    const res = await updatePlacementApplicationStatusAction({ applicationId, status });
    if (res.success) {
      setFeedback(`Application status updated to ${status}.`);
      await loadData();
    } else {
      setError(res.error || "Failed to update status.");
    }
  };

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-[#1657D9] flex items-center space-x-1 font-medium">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="font-bold text-slate-900">Placements &amp; Industry</span>
      </nav>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-2xl bg-[#0F2447] text-white shrink-0">
            <Icon name="briefcase" className="h-7 w-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-slate-900 font-serif">
                Placements &amp; Industry Cell
              </h1>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Configurable Policies
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Manage employer organizations, placement drives with optional configurable eligibility criteria, student applications, and selection outcomes. No unapproved college placement cutoffs are hardcoded.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("EMPLOYERS");
              setShowEmpForm(true);
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            + Add Employer
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("DRIVES");
              setShowDriveForm(true);
            }}
            className="rounded-xl bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163360] cursor-pointer"
          >
            + New Placement Drive
          </button>
        </div>
      </div>

      {/* Policy Notice */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
        <Icon name="shield-check" className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
        <span>
          <strong>Policy neutrality:</strong> CGPA cutoffs, backlog limits, attendance thresholds, and package ranges are optional fields configured per drive by authorized administrators. Blank fields indicate eligibility policy is unset.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Employers", value: data?.counts.employers ?? 0, sub: "Registered organizations" },
          { label: "Open Drives", value: data?.counts.activeDrives ?? 0, sub: `${data?.counts.totalDrives ?? 0} total drives` },
          { label: "Applications", value: data?.counts.applications ?? 0, sub: "Tracked student records" },
          { label: "Selected Outcomes", value: data?.counts.selected ?? 0, sub: "Recorded offer statuses" },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</div>
            <div className="mt-2 text-2xl font-extrabold text-[#0F172A]">{loading ? "—" : kpi.value}</div>
            <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Tabs & Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap gap-2">
            {(["DRIVES", "EMPLOYERS", "APPLICATIONS"] as TabKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === k
                    ? "bg-[#0F2447] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {k === "DRIVES"
                  ? `Drives (${data?.drives.length ?? 0})`
                  : k === "EMPLOYERS"
                  ? `Employers (${data?.employers.length ?? 0})`
                  : `Applications (${data?.applications.length ?? 0})`}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter records..."
            aria-label="Filter placements"
            className="w-full sm:w-64 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-[#0F2447] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Create Employer Form */}
        {showEmpForm && tab === "EMPLOYERS" && (
          <form onSubmit={handleAddEmployer} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input required value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Employer name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input value={empIndustry} onChange={(e) => setEmpIndustry(e.target.value)} placeholder="Industry (e.g. Hospitality)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input value={empLocation} onChange={(e) => setEmpLocation(e.target.value)} placeholder="City / Location" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded-lg bg-[#0F2447] px-3 py-2 text-xs font-semibold text-white cursor-pointer">Save</button>
              <button type="button" onClick={() => setShowEmpForm(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            </div>
          </form>
        )}

        {/* Create Drive Form */}
        {showDriveForm && tab === "DRIVES" && (
          <form onSubmit={handleAddDrive} className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select required value={driveEmpId} onChange={(e) => setDriveEmpId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
              <option value="">Select Employer *</option>
              {data?.employers.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
            <input required value={driveTitle} onChange={(e) => setDriveTitle(e.target.value)} placeholder="Drive title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input required value={driveRole} onChange={(e) => setDriveRole(e.target.value)} placeholder="Role title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input value={drivePackage} onChange={(e) => setDrivePackage(e.target.value)} placeholder="Package range (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input type="number" step="0.1" min="0" max="10" value={driveMinCgpa} onChange={(e) => setDriveMinCgpa(e.target.value)} placeholder="Min CGPA (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <input type="number" step="1" min="0" max="100" value={driveMinAtt} onChange={(e) => setDriveMinAtt(e.target.value)} placeholder="Min Attendance % (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowDriveForm(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0F2447] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Create Draft Drive</button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading placement records...</div>
        ) : tab === "DRIVES" ? (
          (data?.drives.filter((d) => !q || d.title.toLowerCase().includes(q) || d.employerName.toLowerCase().includes(q) || d.roleTitle.toLowerCase().includes(q)) ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No placement drives configured yet for this view. Add an employer first, then create a draft drive.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Drive / Role</th>
                    <th className="py-2.5 px-3">Employer</th>
                    <th className="py-2.5 px-3">Eligibility Policy</th>
                    <th className="py-2.5 px-3">Applications</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.drives
                    .filter((d) => !q || d.title.toLowerCase().includes(q) || d.employerName.toLowerCase().includes(q) || d.roleTitle.toLowerCase().includes(q))
                    .map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{d.title}</div>
                          <div className="text-slate-500">{d.roleTitle}{d.packageRange ? ` • ${d.packageRange}` : ""}</div>
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-700">{d.employerName}</td>
                        <td className="py-3 px-3">
                          {d.hasConfiguredEligibility ? (
                            <span className="text-slate-700">
                              {[
                                d.minCgpa !== null ? `CGPA ≥ ${d.minCgpa}` : null,
                                d.maxBacklogs !== null ? `Backlogs ≤ ${d.maxBacklogs}` : null,
                                d.minAttendancePct !== null ? `Att ≥ ${d.minAttendancePct}%` : null,
                              ]
                                .filter(Boolean)
                                .join(" • ") || d.eligibilityNotes}
                            </span>
                          ) : (
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              Policy unset
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium">{d.applicationCount} ({d.selectedCount} selected)</td>
                        <td className="py-3 px-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[d.status] || STATUS_BADGE.DRAFT}`}>
                            {d.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "EMPLOYERS" ? (
          (data?.employers.filter((e) => !q || e.name.toLowerCase().includes(q) || (e.industry || "").toLowerCase().includes(q)) ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No employers registered yet. Click &ldquo;+ Add Employer&rdquo; to create one.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Organization</th>
                    <th className="py-2.5 px-3">Industry</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Drives</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.employers
                    .filter((e) => !q || e.name.toLowerCase().includes(q) || (e.industry || "").toLowerCase().includes(q))
                    .map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-bold text-slate-900">{emp.name}</td>
                        <td className="py-3 px-3 text-slate-600">{emp.industry || "—"}</td>
                        <td className="py-3 px-3 text-slate-600">{emp.location || "—"}</td>
                        <td className="py-3 px-3 font-medium">{emp.driveCount}</td>
                        <td className="py-3 px-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[emp.status] || STATUS_BADGE.ACTIVE}`}>
                            {emp.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : (data?.applications.filter((a) => !q || a.studentName.toLowerCase().includes(q) || a.driveTitle.toLowerCase().includes(q)) ?? []).length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No student applications recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-y border-slate-200">
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Drive / Employer</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Update Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.applications
                  .filter((a) => !q || a.studentName.toLowerCase().includes(q) || a.driveTitle.toLowerCase().includes(q))
                  .map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{app.studentName}</div>
                        <div className="text-slate-500 font-mono text-[11px]">{app.studentPrn}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">{app.driveTitle}</div>
                        <div className="text-slate-500">{app.employerName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[app.status] || STATUS_BADGE.APPLIED}`}>
                          {app.status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={app.status}
                          onChange={(e) => void handleStatusChange(app.id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          aria-label={`Update status for ${app.studentName}`}
                        >
                          {["APPLIED", "SHORTLISTED", "INTERVIEWING", "SELECTED", "REJECTED", "WITHDRAWN"].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
