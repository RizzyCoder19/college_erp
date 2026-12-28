"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { StatusPill, FilterBar } from "@/components/common/ui";
import { GlassSurface } from "@/components/ui/glass";
import { TactileButton } from "@/components/ui/tactile";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { buildCsvDocument } from "@/lib/utils/csv";
import {
  getPlacementsOverviewAction,
  createEmployerAction,
  createPlacementDriveAction,
  createPlacementApplicationAction,
  updatePlacementApplicationStatusAction,
  updatePlacementDriveStatusAction,
  updateEmployerStatusAction,
  listPlacementStudentOptionsAction,
} from "@/lib/actions/placements";
import type { PlacementOverviewDTO } from "@/lib/dal/placementsRepository";

type TabKey = "OVERVIEW" | "DRIVES" | "EMPLOYERS" | "APPLICATIONS" | "REPORTS";

const DRIVE_STATUSES = ["DRAFT", "OPEN", "CLOSED", "COMPLETED", "CANCELLED"] as const;
const APP_STATUSES = ["APPLIED", "SHORTLISTED", "INTERVIEWING", "SELECTED", "REJECTED", "WITHDRAWN"] as const;
const EMPLOYER_STATUSES = ["ACTIVE", "INACTIVE"] as const;

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  CLOSED: "bg-amber-50 text-amber-800 border-amber-200",
  COMPLETED: "bg-blue-50 text-[#1657D9] border-blue-200",
  CANCELLED: "bg-rose-50 text-[#D92534] border-rose-200",
  APPLIED: "bg-slate-100 text-slate-700 border-slate-200",
  SHORTLISTED: "bg-blue-50 text-[#1657D9] border-blue-200",
  INTERVIEWING: "bg-amber-50 text-amber-800 border-amber-200",
  SELECTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-[#D92534] border-rose-200",
  WITHDRAWN: "bg-slate-100 text-slate-600 border-slate-200",
  ACTIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  INACTIVE: "bg-slate-100 text-slate-600 border-slate-200",
};

const STAGE_BAR_COLOR: Record<string, string> = {
  APPLIED: "bg-slate-400",
  SHORTLISTED: "bg-[#1657D9]",
  INTERVIEWING: "bg-amber-500",
  SELECTED: "bg-emerald-600",
  REJECTED: "bg-[#D92534]",
  WITHDRAWN: "bg-slate-300",
};

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const PlacementsView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [tab, setTab] = useState<TabKey>("OVERVIEW");
  const [data, setData] = useState<PlacementOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [driveStatusFilter, setDriveStatusFilter] = useState<string>("ALL");
  const [employerStatusFilter, setEmployerStatusFilter] = useState<string>("ALL");
  const [appStatusFilter, setAppStatusFilter] = useState<string>("ALL");

  // Detail inspection
  const [expandedDriveId, setExpandedDriveId] = useState<string | null>(null);
  const [expandedEmployerId, setExpandedEmployerId] = useState<string | null>(null);

  // Employer form
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [empName, setEmpName] = useState("");
  const [empIndustry, setEmpIndustry] = useState("");
  const [empLocation, setEmpLocation] = useState("");
  const [empWebsite, setEmpWebsite] = useState("");
  const [empContactName, setEmpContactName] = useState("");
  const [empContactEmail, setEmpContactEmail] = useState("");
  const [empContactPhone, setEmpContactPhone] = useState("");
  const [empNotes, setEmpNotes] = useState("");

  // Drive form
  const [showDriveForm, setShowDriveForm] = useState(false);
  const [driveEmpId, setDriveEmpId] = useState("");
  const [driveTitle, setDriveTitle] = useState("");
  const [driveRole, setDriveRole] = useState("");
  const [driveLocation, setDriveLocation] = useState("");
  const [drivePackage, setDrivePackage] = useState("");
  const [driveDate, setDriveDate] = useState("");
  const [driveDeadline, setDriveDeadline] = useState("");
  const [driveMinCgpa, setDriveMinCgpa] = useState("");
  const [driveMaxBacklogs, setDriveMaxBacklogs] = useState("");
  const [driveMinAtt, setDriveMinAtt] = useState("");
  const [driveEligibilityNotes, setDriveEligibilityNotes] = useState("");
  const [driveDescription, setDriveDescription] = useState("");

  // Record Application form
  const [showAppForm, setShowAppForm] = useState(false);
  const [appDriveId, setAppDriveId] = useState("");
  const [appStudentId, setAppStudentId] = useState("");
  const [appStageNotes, setAppStageNotes] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [studentOptions, setStudentOptions] = useState<Array<{ id: string; fullName: string; prn: string; status: string }>>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // Application stage edit inline state
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [editAppStatus, setEditAppStatus] = useState<string>("APPLIED");
  const [editAppPackage, setEditAppPackage] = useState("");
  const [editAppNotes, setEditAppNotes] = useState("");

  const fetchOverview = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);

    const res = await getPlacementsOverviewAction(selectedYearCode || undefined);
    if (res.success && res.data) {
      setData(res.data);
      setDriveEmpId((prev) => prev || res.data?.employers[0]?.id || "");
      setAppDriveId((prev) => prev || res.data?.drives.find((d) => d.status === "OPEN" || d.status === "DRAFT")?.id || res.data?.drives[0]?.id || "");
    } else {
      setError(res.error || "Unable to load placement records.");
    }
    setLoading(false);
    setRefreshing(false);
  }, [selectedYearCode]);

  useEffect(() => {
    let active = true;
    getPlacementsOverviewAction(selectedYearCode || undefined).then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setData(res.data);
        setDriveEmpId((prev) => prev || res.data?.employers[0]?.id || "");
        setAppDriveId((prev) => prev || res.data?.drives.find((d) => d.status === "OPEN" || d.status === "DRAFT")?.id || res.data?.drives[0]?.id || "");
        setError(null);
      } else {
        setError(res.error || "Unable to load placement records.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [selectedYearCode]);

  const loadStudentOptions = useCallback(async (q?: string) => {
    setLoadingStudents(true);
    const res = await listPlacementStudentOptionsAction(q);
    if (res.success && res.data) {
      setStudentOptions(res.data);
      setAppStudentId((prev) => prev || res.data?.[0]?.id || "");
    }
    setLoadingStudents(false);
  }, []);

  const handleOpenAppForm = () => {
    setTab("APPLICATIONS");
    setShowAppForm(true);
    if (studentOptions.length === 0) {
      void loadStudentOptions();
    }
  };

  const handleAddEmployer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await createEmployerAction({
      name: empName,
      industry: empIndustry,
      location: empLocation,
      website: empWebsite,
      contactName: empContactName,
      contactEmail: empContactEmail,
      contactPhone: empContactPhone,
      notes: empNotes,
    });
    if (res.success) {
      setEmpName("");
      setEmpIndustry("");
      setEmpLocation("");
      setEmpWebsite("");
      setEmpContactName("");
      setEmpContactEmail("");
      setEmpContactPhone("");
      setEmpNotes("");
      setShowEmpForm(false);
      setFeedback(`Employer '${res.data?.name}' registered.`);
      await fetchOverview(false);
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
      location: driveLocation,
      packageRange: drivePackage,
      driveDate: driveDate || null,
      applicationDeadline: driveDeadline || null,
      minCgpa: driveMinCgpa.trim() ? Number(driveMinCgpa) : null,
      maxBacklogs: driveMaxBacklogs.trim() ? Number(driveMaxBacklogs) : null,
      minAttendancePct: driveMinAtt.trim() ? Number(driveMinAtt) : null,
      eligibilityNotes: driveEligibilityNotes,
      description: driveDescription,
      status: "DRAFT",
    });
    if (res.success) {
      setDriveTitle("");
      setDriveRole("");
      setDriveLocation("");
      setDrivePackage("");
      setDriveDate("");
      setDriveDeadline("");
      setDriveMinCgpa("");
      setDriveMaxBacklogs("");
      setDriveMinAtt("");
      setDriveEligibilityNotes("");
      setDriveDescription("");
      setShowDriveForm(false);
      setFeedback(`Placement drive '${res.data?.title}' created as DRAFT.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to create placement drive.");
    }
  };

  const handleRecordApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await createPlacementApplicationAction({
      driveId: appDriveId,
      studentId: appStudentId,
      stageNotes: appStageNotes,
    });
    if (res.success) {
      setAppStageNotes("");
      setShowAppForm(false);
      setFeedback("Student application recorded.");
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to record placement application.");
    }
  };

  const handleDriveStatusChange = async (driveId: string, status: string) => {
    setFeedback(null);
    setError(null);
    const res = await updatePlacementDriveStatusAction({ driveId, status });
    if (res.success) {
      setFeedback(`Drive status updated to ${status}.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to update drive status.");
    }
  };

  const handleEmployerStatusChange = async (employerId: string, status: string) => {
    setFeedback(null);
    setError(null);
    const res = await updateEmployerStatusAction({ employerId, status });
    if (res.success) {
      setFeedback(`Employer status updated to ${status}.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to update employer status.");
    }
  };

  const handleStatusChange = async (applicationId: string, status: string, outcomePackage?: string, stageNotes?: string) => {
    setFeedback(null);
    setError(null);
    const res = await updatePlacementApplicationStatusAction({
      applicationId,
      status,
      outcomePackage,
      stageNotes,
    });
    if (res.success) {
      setEditingAppId(null);
      setFeedback(`Application status updated to ${status}.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to update status.");
    }
  };

  // Filtered datasets
  const q = search.trim().toLowerCase();

  const filteredDrives = useMemo(() => {
    return (data?.drives ?? []).filter((d) => {
      if (driveStatusFilter !== "ALL" && d.status !== driveStatusFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.employerName.toLowerCase().includes(q) ||
        d.roleTitle.toLowerCase().includes(q) ||
        (d.location || "").toLowerCase().includes(q)
      );
    });
  }, [data?.drives, driveStatusFilter, q]);

  const filteredEmployers = useMemo(() => {
    return (data?.employers ?? []).filter((e) => {
      if (employerStatusFilter !== "ALL" && e.status !== employerStatusFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        (e.industry || "").toLowerCase().includes(q) ||
        (e.location || "").toLowerCase().includes(q) ||
        (e.contactName || "").toLowerCase().includes(q)
      );
    });
  }, [data?.employers, employerStatusFilter, q]);

  const filteredApplications = useMemo(() => {
    return (data?.applications ?? []).filter((a) => {
      if (appStatusFilter !== "ALL" && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.studentPrn.toLowerCase().includes(q) ||
        a.driveTitle.toLowerCase().includes(q) ||
        a.employerName.toLowerCase().includes(q)
      );
    });
  }, [data?.applications, appStatusFilter, q]);

  // Real derived breakdowns
  const appStageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of APP_STATUSES) counts[s] = 0;
    for (const a of data?.applications ?? []) {
      counts[a.status] = (counts[a.status] ?? 0) + 1;
    }
    return counts;
  }, [data?.applications]);

  const driveStatusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of DRIVE_STATUSES) counts[s] = 0;
    for (const d of data?.drives ?? []) {
      counts[d.status] = (counts[d.status] ?? 0) + 1;
    }
    return counts;
  }, [data?.drives]);

  const handleExportEmployersCsv = () => {
    const rows = (data?.employers ?? []).map((e) => [
      e.name,
      e.industry ?? "",
      e.location ?? "",
      e.contactName ?? "",
      e.contactEmail ?? "",
      e.contactPhone ?? "",
      e.website ?? "",
      e.status,
      e.driveCount,
    ]);
    const csv = buildCsvDocument(
      ["Organization", "Industry", "Location", "Contact Name", "Contact Email", "Contact Phone", "Website", "Status", "Drives"],
      rows
    );
    downloadCsv(`placements-employers-${selectedYearCode || "all"}.csv`, csv);
  };

  const handleExportDrivesCsv = () => {
    const rows = (data?.drives ?? []).map((d) => [
      d.title,
      d.roleTitle,
      d.employerName,
      d.academicYearCode ?? "",
      d.location ?? "",
      d.packageRange ?? "",
      d.driveDate ? formatDate(d.driveDate) : "",
      d.applicationDeadline ? formatDate(d.applicationDeadline) : "",
      d.minCgpa ?? "",
      d.maxBacklogs ?? "",
      d.minAttendancePct ?? "",
      d.status,
      d.applicationCount,
      d.selectedCount,
    ]);
    const csv = buildCsvDocument(
      [
        "Drive Title",
        "Role",
        "Employer",
        "Academic Year",
        "Location",
        "Package Range",
        "Drive Date",
        "Deadline",
        "Min CGPA",
        "Max Backlogs",
        "Min Attendance %",
        "Status",
        "Applications",
        "Selected",
      ],
      rows
    );
    downloadCsv(`placements-drives-${selectedYearCode || "all"}.csv`, csv);
  };

  const handleExportApplicationsCsv = () => {
    const rows = (data?.applications ?? []).map((a) => [
      a.studentName,
      a.studentPrn,
      a.driveTitle,
      a.employerName,
      a.status,
      a.outcomePackage ?? "",
      a.offerDate ? formatDate(a.offerDate) : "",
      formatDate(a.appliedAt),
      a.stageNotes ?? "",
    ]);
    const csv = buildCsvDocument(
      ["Student Name", "PRN", "Drive", "Employer", "Status", "Outcome Package", "Offer Date", "Applied Date", "Stage Notes"],
      rows
    );
    downloadCsv(`placements-applications-${selectedYearCode || "all"}.csv`, csv);
  };

  const totalApps = data?.counts.applications ?? 0;

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (tab === "DRIVES" && driveStatusFilter !== "ALL" ? 1 : 0) +
    (tab === "EMPLOYERS" && employerStatusFilter !== "ALL" ? 1 : 0) +
    (tab === "APPLICATIONS" && appStatusFilter !== "ALL" ? 1 : 0);

  return (
    <div className="space-y-5 rpihm-reveal">
      {/* Studio Header */}
      <div className="relative overflow-hidden rounded-2xl rpihm-glass-panel">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                  Career Development &amp; Placement Studio
                </span>
                {selectedYearCode && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200 font-mono">
                    AY {selectedYearCode}
                  </span>
                )}
                <StatusPill label="Configurable Policies" tone="warning" dot />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
                Employers, Recruitment Drives &amp; Outcomes
              </h1>
              <p className="text-[13px] text-slate-600 max-w-2xl">
                Manage employer organizations, placement drives with optional eligibility thresholds, student application tracking, and formula-safe CSV exports. No institutional placement cutoffs or outcomes are assumed or fabricated.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {data && (
                <GlassSurface className="rounded-xl border border-slate-200/80 hidden sm:block">
                  <div className="flex items-center gap-3 px-3.5 py-2 text-[12px] rpihm-tabular">
                    <span className="text-slate-600">
                      Open Drives: <strong className="text-[#1657D9]">{data.counts.activeDrives}</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="text-slate-600">
                      Selected: <strong className="text-emerald-700">{data.counts.selected}</strong>
                    </span>
                  </div>
                </GlassSurface>
              )}

              <TactileButton
                variant="secondary"
                size="md"
                onClick={() => void fetchOverview(false)}
                disabled={refreshing}
              >
                {refreshing ? "Refreshing..." : "Refresh"}
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="md"
                id="placements-add-employer-btn"
                onClick={() => {
                  setTab("EMPLOYERS");
                  setShowEmpForm(true);
                }}
              >
                + Add Employer
              </TactileButton>

              <TactileButton
                variant="primary"
                size="md"
                id="placements-new-drive-btn"
                onClick={() => {
                  setTab("DRIVES");
                  setShowDriveForm(true);
                }}
              >
                + New Drive
              </TactileButton>
            </div>
          </div>

          {/* 5-Section Studio Navigation */}
          <div
            role="tablist"
            aria-label="Placements workspace sections"
            className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100"
          >
            {(
              [
                { id: "OVERVIEW", label: "Overview" },
                { id: "DRIVES", label: `Drives & Opportunities (${data?.drives.length ?? 0})` },
                { id: "EMPLOYERS", label: `Employers (${data?.employers.length ?? 0})` },
                { id: "APPLICATIONS", label: `Applications (${data?.applications.length ?? 0})` },
                { id: "REPORTS", label: "Reports & Exports" },
              ] as Array<{ id: TabKey; label: string }>
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`placements-tab-${item.id.toLowerCase()}`}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 min-h-[40px] ${active
                    ? "bg-[#0B1528] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feedback & Errors */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-900 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-[12px] font-bold text-rose-700 hover:text-rose-900 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-900 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[12px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Employers</span>
          <div className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5">{loading ? "—" : data?.counts.employers ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">Registered organizations</span>
        </div>
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-blue-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-[#1657D9] uppercase tracking-wider">Open Drives</span>
          <div className="text-2xl font-bold font-serif text-[#1657D9] mt-1.5">{loading ? "—" : data?.counts.activeDrives ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">{data?.counts.totalDrives ?? 0} total drives</span>
        </div>
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-slate-600 uppercase tracking-wider">Applications</span>
          <div className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5">{loading ? "—" : data?.counts.applications ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">Tracked student records</span>
        </div>
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-emerald-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-emerald-700 uppercase tracking-wider">Selected</span>
          <div className="text-2xl font-bold font-serif text-emerald-700 mt-1.5">{loading ? "—" : data?.counts.selected ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">Recorded offer outcomes</span>
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "OVERVIEW" && (
        <div className="space-y-5">
          {/* Policy Notice */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-[13px] text-blue-950 flex items-start gap-3">
            <Icon name="shield-check" className="h-5 w-5 text-[#1657D9] shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Policy neutrality:</strong> CGPA cutoffs, backlog limits, attendance thresholds, and package ranges are optional per-drive fields configured by authorized administrators. Blank fields indicate eligibility policy is unset.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Application Pipeline Summary */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-[15px] font-bold text-[#0B1528]">Application Pipeline</h2>
                  <p className="text-[12px] text-slate-500">Live counts grouped by recorded stage</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("APPLICATIONS")}
                  className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                >
                  View all →
                </button>
              </div>
              {totalApps === 0 ? (
                <div className="py-8 text-center text-[13px] text-slate-500 space-y-3">
                  <p>No student applications recorded for this academic year yet.</p>
                  <TactileButton variant="secondary" size="sm" onClick={handleOpenAppForm}>
                    + Record Application
                  </TactileButton>
                </div>
              ) : (
                <div className="space-y-3">
                  {APP_STATUSES.map((stage) => {
                    const count = appStageCounts[stage] ?? 0;
                    const pct = totalApps > 0 ? Math.round((count / totalApps) * 100) : 0;
                    return (
                      <div key={stage} className="space-y-1">
                        <div className="flex items-center justify-between text-[13px] rpihm-tabular">
                          <span className="font-medium text-slate-700">{stage}</span>
                          <span className="text-slate-600">
                            <strong className="text-[#0B1528]">{count}</strong> ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${STAGE_BAR_COLOR[stage] ?? "bg-slate-400"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Drive Status Summary */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-[15px] font-bold text-[#0B1528]">Recruitment Drives</h2>
                  <p className="text-[12px] text-slate-500">Breakdown by drive lifecycle status</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("DRIVES")}
                  className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                >
                  Manage drives →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {DRIVE_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      setDriveStatusFilter(status);
                      setTab("DRIVES");
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left hover:border-slate-300 hover:bg-slate-100/70 transition-colors cursor-pointer rpihm-tabular"
                  >
                    <div className="text-[12px] font-semibold text-slate-600">{status}</div>
                    <div className="text-xl font-bold text-[#0B1528] mt-1">{loading ? "—" : driveStatusCounts[status] ?? 0}</div>
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600">
                <span>Authorized student records live in the Student Directory.</span>
                <Link href="/modules/students" className="font-semibold text-[#1657D9] hover:underline">
                  Open Students →
                </Link>
              </div>
            </div>
          </div>

          {/* Implemented vs Planned Capabilities */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <h2 className="text-[15px] font-bold text-[#0B1528]">Module Capability Scope</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <Icon name="check-circle" className="h-4 w-4 text-emerald-700" />
                  Implemented &amp; Database-Backed
                </div>
                <ul className="space-y-1 text-emerald-900/90 list-disc pl-5">
                  <li>Employer directory with contact records and active/inactive lifecycle</li>
                  <li>Placement drives with optional eligibility thresholds and lifecycle status</li>
                  <li>Application recording against real student records and stage progression</li>
                  <li>Formula-safe CSV exports for employers, drives, and applications</li>
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Icon name="clock" className="h-4 w-4 text-slate-600" />
                  Planned / Not Yet Configured
                </div>
                <ul className="space-y-1 text-slate-700 list-disc pl-5">
                  <li>Dedicated student placement-readiness profiles and resume uploads</li>
                  <li>Student self-service portal applications and consent workflows</li>
                  <li>Automated eligibility screening against live attendance and CGPA</li>
                  <li>External job-board integrations and interview calendar sync</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2–4: SHARED FILTERED WORKSPACE */}
      {(tab === "DRIVES" || tab === "EMPLOYERS" || tab === "APPLICATIONS") && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {tab === "DRIVES" &&
                (["ALL", ...DRIVE_STATUSES] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDriveStatusFilter(s)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors min-h-[34px] ${driveStatusFilter === s ? "bg-[#0B1528] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                  >
                    {s}
                  </button>
                ))}
              {tab === "EMPLOYERS" &&
                (["ALL", ...EMPLOYER_STATUSES] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEmployerStatusFilter(s)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors min-h-[34px] ${employerStatusFilter === s ? "bg-[#0B1528] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                  >
                    {s}
                  </button>
                ))}
              {tab === "APPLICATIONS" &&
                (["ALL", ...APP_STATUSES] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setAppStatusFilter(s)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors min-h-[34px] ${appStatusFilter === s ? "bg-[#0B1528] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                  >
                    {s}
                  </button>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "APPLICATIONS" && (
                <TactileButton variant="primary" size="sm" onClick={handleOpenAppForm} className="shrink-0">
                  + Record Application
                </TactileButton>
              )}
              <FilterBar
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder={
                  tab === "DRIVES"
                    ? "Search drives, roles, employers..."
                    : tab === "EMPLOYERS"
                      ? "Search employers, industry, city..."
                      : "Search student, PRN, drive..."
                }
                searchLabel="Filter placements"
                activeFilterCount={activeFilterCount}
                onReset={() => {
                  setSearch("");
                  setDriveStatusFilter("ALL");
                  setEmployerStatusFilter("ALL");
                  setAppStatusFilter("ALL");
                }}
                className="border-0 bg-transparent p-0"
              />
            </div>
          </div>

          {/* Add Employer Form */}
          {showEmpForm && tab === "EMPLOYERS" && (
            <form onSubmit={handleAddEmployer} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0B1528]">Register Employer Organization</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input required value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Employer name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empIndustry} onChange={(e) => setEmpIndustry(e.target.value)} placeholder="Industry (e.g. Hospitality)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empLocation} onChange={(e) => setEmpLocation(e.target.value)} placeholder="City / Location" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empWebsite} onChange={(e) => setEmpWebsite(e.target.value)} placeholder="Website (https://...)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empContactName} onChange={(e) => setEmpContactName(e.target.value)} placeholder="Contact person" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input type="email" value={empContactEmail} onChange={(e) => setEmpContactEmail(e.target.value)} placeholder="Contact email" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empContactPhone} onChange={(e) => setEmpContactPhone(e.target.value)} placeholder="Contact phone" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={empNotes} onChange={(e) => setEmpNotes(e.target.value)} placeholder="Notes (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px] sm:col-span-2" />
              </div>
              <div className="flex justify-end gap-2">
                <TactileButton variant="secondary" size="sm" onClick={() => setShowEmpForm(false)}>
                  Cancel
                </TactileButton>
                <TactileButton type="submit" variant="primary" size="sm">
                  Save Employer
                </TactileButton>
              </div>
            </form>
          )}

          {/* Create Drive Form */}
          {showDriveForm && tab === "DRIVES" && (
            <form onSubmit={handleAddDrive} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0B1528]">Create Draft Placement Drive</div>
              {data && data.employers.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                  Register at least one employer organization before creating a placement drive.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <select required value={driveEmpId} onChange={(e) => setDriveEmpId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]">
                  <option value="">Select Employer *</option>
                  {data?.employers.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                  ))}
                </select>
                <input required value={driveTitle} onChange={(e) => setDriveTitle(e.target.value)} placeholder="Drive title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input required value={driveRole} onChange={(e) => setDriveRole(e.target.value)} placeholder="Role title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={driveLocation} onChange={(e) => setDriveLocation(e.target.value)} placeholder="Work location (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={drivePackage} onChange={(e) => setDrivePackage(e.target.value)} placeholder="Package range (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-slate-600">Drive Date (optional)</label>
                  <input type="date" value={driveDate} onChange={(e) => setDriveDate(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium text-slate-600">Application Deadline (optional)</label>
                  <input type="date" value={driveDeadline} onChange={(e) => setDriveDeadline(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                </div>
                <input type="number" step="0.1" min="0" max="10" value={driveMinCgpa} onChange={(e) => setDriveMinCgpa(e.target.value)} placeholder="Min CGPA (0–10, optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input type="number" step="1" min="0" value={driveMaxBacklogs} onChange={(e) => setDriveMaxBacklogs(e.target.value)} placeholder="Max Backlogs (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input type="number" step="1" min="0" max="100" value={driveMinAtt} onChange={(e) => setDriveMinAtt(e.target.value)} placeholder="Min Attendance % (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={driveEligibilityNotes} onChange={(e) => setDriveEligibilityNotes(e.target.value)} placeholder="Eligibility notes (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px] sm:col-span-2" />
                <textarea rows={2} value={driveDescription} onChange={(e) => setDriveDescription(e.target.value)} placeholder="Role description and instructions (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] sm:col-span-2 lg:col-span-3" />
              </div>
              <div className="flex justify-end gap-2">
                <TactileButton variant="secondary" size="sm" onClick={() => setShowDriveForm(false)}>
                  Cancel
                </TactileButton>
                <TactileButton type="submit" variant="primary" size="sm" disabled={!driveEmpId}>
                  Create Draft Drive
                </TactileButton>
              </div>
            </form>
          )}

          {/* Record Application Form */}
          {showAppForm && tab === "APPLICATIONS" && (
            <form onSubmit={handleRecordApplication} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0B1528]">Record Student Application</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <select required value={appDriveId} onChange={(e) => setAppDriveId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]">
                  <option value="">Select Drive *</option>
                  {data?.drives
                    .filter((d) => d.status !== "CANCELLED" && d.status !== "CLOSED")
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} — {d.employerName} ({d.status})
                      </option>
                    ))}
                </select>
                <div className="flex gap-2">
                  <input
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Filter student name or PRN..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]"
                  />
                  <TactileButton variant="secondary" size="sm" onClick={() => void loadStudentOptions(studentQuery)} disabled={loadingStudents}>
                    {loadingStudents ? "..." : "Find"}
                  </TactileButton>
                </div>
                <select required value={appStudentId} onChange={(e) => setAppStudentId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]">
                  <option value="">Select Student *</option>
                  {studentOptions.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.prn})
                    </option>
                  ))}
                </select>
                <input value={appStageNotes} onChange={(e) => setAppStageNotes(e.target.value)} placeholder="Initial notes (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px] sm:col-span-2 lg:col-span-3" />
              </div>
              <div className="flex justify-end gap-2">
                <TactileButton variant="secondary" size="sm" onClick={() => setShowAppForm(false)}>
                  Cancel
                </TactileButton>
                <TactileButton type="submit" variant="primary" size="sm" disabled={!appDriveId || !appStudentId}>
                  Save Application
                </TactileButton>
              </div>
            </form>
          )}

          {/* Table Content */}
          {loading ? (
            <div className="py-12 text-center text-[13px] text-slate-500">Loading placement records...</div>
          ) : tab === "DRIVES" ? (
            filteredDrives.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-slate-500 space-y-2">
                <p className="font-medium text-slate-700">No placement drives match this view.</p>
                <p>Add an employer organization first, then create a draft recruitment drive.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-3">Drive / Role</th>
                      <th className="py-3 px-3">Employer</th>
                      <th className="py-3 px-3">Schedule</th>
                      <th className="py-3 px-3">Eligibility Policy</th>
                      <th className="py-3 px-3">Applicants</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDrives.map((d) => {
                      const isExpanded = expandedDriveId === d.id;
                      return (
                        <React.Fragment key={d.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-3">
                              <div className="font-bold text-[#0B1528]">{d.title}</div>
                              <div className="text-[12px] text-slate-600">
                                {d.roleTitle}
                                {d.packageRange ? ` • ${d.packageRange}` : ""}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 font-medium text-slate-800">{d.employerName}</td>
                            <td className="py-3.5 px-3 text-[12px] text-slate-600 rpihm-tabular">
                              <div>Drive: {formatDate(d.driveDate)}</div>
                              <div>Due: {formatDate(d.applicationDeadline)}</div>
                            </td>
                            <td className="py-3.5 px-3">
                              {d.hasConfiguredEligibility ? (
                                <span className="text-[12px] text-slate-700">
                                  {[
                                    d.minCgpa !== null ? `CGPA ≥ ${d.minCgpa}` : null,
                                    d.maxBacklogs !== null ? `Backlogs ≤ ${d.maxBacklogs}` : null,
                                    d.minAttendancePct !== null ? `Att ≥ ${d.minAttendancePct}%` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" • ") || d.eligibilityNotes}
                                </span>
                              ) : (
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[12px] font-medium text-slate-600">
                                  Policy unset
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 font-medium rpihm-tabular">
                              {d.applicationCount} <span className="text-emerald-700 text-[12px]">({d.selectedCount} selected)</span>
                            </td>
                            <td className="py-3.5 px-3">
                              <select
                                value={d.status}
                                onChange={(e) => void handleDriveStatusChange(d.id, e.target.value)}
                                aria-label={`Update status for drive ${d.title}`}
                                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold cursor-pointer ${STATUS_BADGE[d.status] || STATUS_BADGE.DRAFT}`}
                              >
                                {DRIVE_STATUSES.map((s) => (
                                  <option key={s} value={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => setExpandedDriveId(isExpanded ? null : d.id)}
                                className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                              >
                                {isExpanded ? "Hide" : "Inspect"}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="p-4 text-[13px] text-slate-700">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Location &amp; Year</div>
                                    <div className="mt-1">{d.location || "Not specified"} • {d.academicYearCode ? `AY ${d.academicYearCode}` : "Unscoped"}</div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Eligibility Notes</div>
                                    <div className="mt-1">{d.eligibilityNotes || "No additional eligibility notes configured."}</div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Description</div>
                                    <div className="mt-1">{d.description || "No drive description provided."}</div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === "EMPLOYERS" ? (
            filteredEmployers.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-slate-500 space-y-2">
                <p className="font-medium text-slate-700">No employer organizations match this view.</p>
                <p>Click &ldquo;+ Add Employer&rdquo; to register an organization.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-3">Organization</th>
                      <th className="py-3 px-3">Industry</th>
                      <th className="py-3 px-3">Location</th>
                      <th className="py-3 px-3">Primary Contact</th>
                      <th className="py-3 px-3">Drives</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployers.map((emp) => {
                      const isExpanded = expandedEmployerId === emp.id;
                      const safeUrl = safeExternalUrl(emp.website);
                      return (
                        <React.Fragment key={emp.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-3 font-bold text-[#0B1528]">{emp.name}</td>
                            <td className="py-3.5 px-3 text-slate-700">{emp.industry || "—"}</td>
                            <td className="py-3.5 px-3 text-slate-700">{emp.location || "—"}</td>
                            <td className="py-3.5 px-3 text-[12px] text-slate-600">
                              <div>{emp.contactName || "—"}</div>
                              {emp.contactEmail && <div className="text-slate-500">{emp.contactEmail}</div>}
                            </td>
                            <td className="py-3.5 px-3 font-medium rpihm-tabular">{emp.driveCount}</td>
                            <td className="py-3.5 px-3">
                              <select
                                value={emp.status}
                                onChange={(e) => void handleEmployerStatusChange(emp.id, e.target.value)}
                                aria-label={`Update status for employer ${emp.name}`}
                                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold cursor-pointer ${STATUS_BADGE[emp.status] || STATUS_BADGE.ACTIVE}`}
                              >
                                {EMPLOYER_STATUSES.map((s) => (
                                  <option key={s} value={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => setExpandedEmployerId(isExpanded ? null : emp.id)}
                                className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                              >
                                {isExpanded ? "Hide" : "Inspect"}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="p-4 text-[13px] text-slate-700">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Website</div>
                                    <div className="mt-1">
                                      {safeUrl ? (
                                        <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-[#1657D9] hover:underline">
                                          {safeUrl}
                                        </a>
                                      ) : (
                                        "Not provided"
                                      )}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Phone</div>
                                    <div className="mt-1">{emp.contactPhone || "Not provided"}</div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Notes</div>
                                    <div className="mt-1">{emp.notes || "No internal notes recorded."}</div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredApplications.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-slate-500 space-y-2">
              <p className="font-medium text-slate-700">No student applications match this view.</p>
              <p>Use &ldquo;+ Record Application&rdquo; to map a student to an active or draft placement drive.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3">Drive / Employer</th>
                    <th className="py-3 px-3">Applied</th>
                    <th className="py-3 px-3">Outcome</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredApplications.map((app) => {
                    const isEditing = editingAppId === app.id;
                    return (
                      <React.Fragment key={app.id}>
                        <tr className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-3">
                            <div className="font-bold text-[#0B1528]">{app.studentName}</div>
                            <div className="text-slate-500 font-mono text-[12px]">{app.studentPrn}</div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-medium text-slate-800">{app.driveTitle}</div>
                            <div className="text-[12px] text-slate-500">{app.employerName}</div>
                          </td>
                          <td className="py-3.5 px-3 text-[12px] text-slate-600 rpihm-tabular">{formatDate(app.appliedAt)}</td>
                          <td className="py-3.5 px-3 text-[12px] text-slate-700">
                            {app.outcomePackage ? <span className="font-semibold text-emerald-700">{app.outcomePackage}</span> : "—"}
                            {app.offerDate && <div className="text-slate-500">Offered {formatDate(app.offerDate)}</div>}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_BADGE[app.status] || STATUS_BADGE.APPLIED}`}>
                              {app.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingAppId(null);
                                } else {
                                  setEditingAppId(app.id);
                                  setEditAppStatus(app.status);
                                  setEditAppPackage(app.outcomePackage ?? "");
                                  setEditAppNotes(app.stageNotes ?? "");
                                }
                              }}
                              className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                            >
                              {isEditing ? "Cancel" : "Manage"}
                            </button>
                          </td>
                        </tr>
                        {isEditing && (
                          <tr className="bg-slate-50/80">
                            <td colSpan={6} className="p-4">
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                                <div>
                                  <label className="block text-[12px] font-semibold text-slate-600 mb-1">Stage</label>
                                  <select
                                    value={editAppStatus}
                                    onChange={(e) => setEditAppStatus(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]"
                                  >
                                    {APP_STATUSES.map((s) => (
                                      <option key={s} value={s}>{s}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[12px] font-semibold text-slate-600 mb-1">Outcome Package (optional)</label>
                                  <input
                                    value={editAppPackage}
                                    onChange={(e) => setEditAppPackage(e.target.value)}
                                    placeholder="e.g. Entered offer package"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[12px] font-semibold text-slate-600 mb-1">Stage Notes (optional)</label>
                                  <input
                                    value={editAppNotes}
                                    onChange={(e) => setEditAppNotes(e.target.value)}
                                    placeholder="Interview or review notes"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]"
                                  />
                                </div>
                                <div className="flex justify-end gap-2">
                                  <TactileButton
                                    variant="primary"
                                    size="md"
                                    onClick={() => void handleStatusChange(app.id, editAppStatus, editAppPackage, editAppNotes)}
                                  >
                                    Save Outcome
                                  </TactileButton>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: REPORTS & EXPORTS */}
      {tab === "REPORTS" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-[15px] font-bold text-[#0B1528]">Formula-Safe CSV Exports</h2>
                <p className="text-[12px] text-slate-500">
                  Generated live from the active academic-year dataset using RFC 4180 escaping with spreadsheet formula-injection protection.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[14px] font-bold text-[#0B1528]">Employers Directory</div>
                  <div className="text-[12px] text-slate-600 mt-1 rpihm-tabular">{data?.employers.length ?? 0} registered records</div>
                </div>
                <TactileButton variant="secondary" size="sm" onClick={handleExportEmployersCsv} disabled={!data}>
                  Export Employers CSV
                </TactileButton>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[14px] font-bold text-[#0B1528]">Placement Drives</div>
                  <div className="text-[12px] text-slate-600 mt-1 rpihm-tabular">{data?.drives.length ?? 0} drives in scope</div>
                </div>
                <TactileButton variant="secondary" size="sm" onClick={handleExportDrivesCsv} disabled={!data}>
                  Export Drives CSV
                </TactileButton>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[14px] font-bold text-[#0B1528]">Applications &amp; Outcomes</div>
                  <div className="text-[12px] text-slate-600 mt-1 rpihm-tabular">{data?.applications.length ?? 0} tracked applications</div>
                </div>
                <TactileButton variant="secondary" size="sm" onClick={handleExportApplicationsCsv} disabled={!data}>
                  Export Applications CSV
                </TactileButton>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <h2 className="text-[15px] font-bold text-[#0B1528]">Stage Summary Table</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Application Stage</th>
                    <th className="py-2.5 px-3">Count</th>
                    <th className="py-2.5 px-3">Share of Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 rpihm-tabular">
                  {APP_STATUSES.map((s) => {
                    const count = appStageCounts[s] ?? 0;
                    const share = totalApps > 0 ? `${Math.round((count / totalApps) * 100)}%` : "0%";
                    return (
                      <tr key={s}>
                        <td className="py-2.5 px-3">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_BADGE[s] || STATUS_BADGE.APPLIED}`}>
                            {s}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#0B1528]">{count}</td>
                        <td className="py-2.5 px-3 text-slate-600">{share}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
