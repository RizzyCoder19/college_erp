"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/common/Icon";
import { StatusPill, FilterBar } from "@/components/common/ui";
import { GlassSurface } from "@/components/ui/glass";
import { TactileButton } from "@/components/ui/tactile";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { buildCsvDocument } from "@/lib/utils/csv";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";
import {
  getFacilitiesOverviewAction,
  createCampusResourceAction,
  updateCampusResourceStatusAction,
  createMaintenanceRecordAction,
  updateMaintenanceStatusAction,
} from "@/lib/actions/facilities";
import type { FacilitiesOverviewDTO } from "@/lib/dal/facilitiesRepository";

type TabKey = "OVERVIEW" | "SPACES" | "MAINTENANCE" | "REPORTS";

const RESOURCE_CATEGORIES = [
  "CLASSROOM",
  "KITCHEN_LAB",
  "TRAINING_RESTAURANT",
  "COMPUTER_LAB",
  "AUDITORIUM",
  "MEETING_ROOM",
  "OTHER",
] as const;

const RESOURCE_STATUSES = ["AVAILABLE", "MAINTENANCE", "RETIRED"] as const;
const MAINT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;

const BADGE: Record<string, string> = {
  AVAILABLE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  MAINTENANCE: "bg-amber-50 text-amber-800 border-amber-200",
  RETIRED: "bg-slate-100 text-slate-600 border-slate-200",
  OPEN: "bg-rose-50 text-[#D92534] border-rose-200",
  IN_PROGRESS: "bg-amber-50 text-amber-800 border-amber-200",
  RESOLVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

const CATEGORY_COLORS: Record<string, string> = {
  CLASSROOM: "#1657D9",
  KITCHEN_LAB: "#D92534",
  TRAINING_RESTAURANT: "#0B1528",
  COMPUTER_LAB: "#0284C7",
  AUDITORIUM: "#7C3AED",
  MEETING_ROOM: "#059669",
  OTHER: "#64748B",
};

const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: "#059669",
  MAINTENANCE: "#D97706",
  RETIRED: "#64748B",
};

const MAINT_COLORS: Record<string, string> = {
  OPEN: "#D92534",
  IN_PROGRESS: "#D97706",
  RESOLVED: "#059669",
};

function labelize(s: string): string {
  return s
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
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

interface DonutDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

const InteractiveDonutChart: React.FC<{
  title: string;
  subtitle: string;
  data: DonutDatum[];
  emptyText: string;
  onSelectKey?: (key: string) => void;
}> = ({ title, subtitle, data, emptyText, onSelectKey }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const nonZero = data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    const items: Array<DonutDatum & { dash: number; offset: number }> = [];
    let running = 0;
    for (const item of nonZero) {
      const fraction = total > 0 ? item.value / total : 0;
      const dash = fraction * circumference;
      items.push({ ...item, dash, offset: -running });
      running += dash;
    }
    return items;
  }, [nonZero, total, circumference]);

  const activeItem = hoveredKey ? nonZero.find((d) => d.key === hoveredKey) : null;
  const { ref: chartRef, active: grown } = useInViewGrow<HTMLDivElement>(0.15);

  return (
    <div ref={chartRef} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col gap-4">
      <div>
        <h3 className="text-[15px] font-bold text-[#0B1528]">{title}</h3>
        <p className="text-[12px] text-slate-500">{subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="flex-1 min-h-[170px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex items-center justify-center p-5 text-center text-[13px] text-slate-500">
          {emptyText}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative h-40 w-40 shrink-0">
            <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label={title}>
              <circle cx="80" cy="80" r={radius} fill="none" stroke="#F1F5F9" strokeWidth={strokeWidth} />
              {segments.map((seg) => {
                const isHovered = hoveredKey === seg.key;
                return (
                  <circle
                    key={seg.key}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={`${grown ? seg.dash : 0} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    strokeLinecap="butt"
                    className={`transition-all duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${onSelectKey ? "cursor-pointer" : ""}`}
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onSelectKey?.(seg.key)}
                  >
                    <title>{`${seg.label}: ${seg.value} (${Math.round((seg.value / total) * 100)}%)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none rpihm-tabular px-4">
              <span className="text-2xl font-bold font-serif text-[#0B1528] leading-none">
                {activeItem ? activeItem.value : total}
              </span>
              <span className="text-[12px] text-slate-500 mt-1 leading-tight truncate max-w-full">
                {activeItem ? activeItem.label : "Total"}
              </span>
            </div>
          </div>

          <ul className="flex-1 w-full space-y-2 text-[13px] rpihm-tabular">
            {nonZero.map((d) => {
              const pct = Math.round((d.value / total) * 100);
              const isHovered = hoveredKey === d.key;
              return (
                <li key={d.key}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredKey(d.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onSelectKey?.(d.key)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 transition-colors text-left ${isHovered ? "bg-slate-100" : "hover:bg-slate-50"
                      } ${onSelectKey ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                      <span className="text-slate-700 font-medium truncate">{d.label}</span>
                    </span>
                    <span className="text-slate-600 shrink-0">
                      <strong className="text-[#0B1528]">{d.value}</strong> ({pct}%)
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

export const FacilitiesView: React.FC = () => {
  const { selectedYearCode } = useAcademicYear();
  const [tab, setTab] = useState<TabKey>("OVERVIEW");
  const [data, setData] = useState<FacilitiesOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [resourceStatusFilter, setResourceStatusFilter] = useState<string>("ALL");
  const [maintStatusFilter, setMaintStatusFilter] = useState<string>("ALL");

  // Expandable detail states
  const [expandedResourceId, setExpandedResourceId] = useState<string | null>(null);
  const [expandedMaintId, setExpandedMaintId] = useState<string | null>(null);

  // Forms
  const [showResForm, setShowResForm] = useState(false);
  const [resCode, setResCode] = useState("");
  const [resName, setResName] = useState("");
  const [resCat, setResCat] = useState<string>("CLASSROOM");
  const [resLoc, setResLoc] = useState("");
  const [resCap, setResCap] = useState("");
  const [resNotes, setResNotes] = useState("");

  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintResId, setMaintResId] = useState("");
  const [maintTitle, setMaintTitle] = useState("");
  const [maintDesc, setMaintDesc] = useState("");

  const fetchOverview = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
    const res = await getFacilitiesOverviewAction();
    if (res.success && res.data) {
      setData(res.data);
      const firstId = res.data.resources[0]?.id || "";
      setMaintResId((prev) => prev || firstId);
    } else {
      setError(res.error || "Unable to load facilities records.");
    }
    } catch {
      setError("Unable to load facilities records.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getFacilitiesOverviewAction().then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setData(res.data);
        const firstId = res.data.resources[0]?.id || "";
        setMaintResId((prev) => prev || firstId);
        setError(null);
      } else {
        setError(res.error || "Unable to load facilities records.");
      }
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("Unable to load facilities records.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await createCampusResourceAction({
      code: resCode,
      name: resName,
      category: resCat,
      location: resLoc,
      capacity: resCap.trim() ? Number(resCap) : null,
      notes: resNotes,
    });
    if (res.success) {
      setResCode("");
      setResName("");
      setResLoc("");
      setResCap("");
      setResNotes("");
      setShowResForm(false);
      setFeedback(`Campus resource '${res.data?.code}' added.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to add resource.");
    }
  };

  const handleResourceStatus = async (resourceId: string, status: "AVAILABLE" | "MAINTENANCE" | "RETIRED") => {
    setError(null);
    setFeedback(null);
    const res = await updateCampusResourceStatusAction({ resourceId, status });
    if (res.success) {
      setFeedback(`Resource status updated to ${labelize(status)}.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to update resource status.");
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await createMaintenanceRecordAction({
      resourceId: maintResId,
      title: maintTitle,
      description: maintDesc,
    });
    if (res.success) {
      setMaintTitle("");
      setMaintDesc("");
      setShowMaintForm(false);
      setFeedback("Maintenance ticket logged.");
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to log maintenance.");
    }
  };

  const handleMaintStatus = async (maintenanceId: string, status: "OPEN" | "IN_PROGRESS" | "RESOLVED") => {
    setError(null);
    setFeedback(null);
    const res = await updateMaintenanceStatusAction({ maintenanceId, status });
    if (res.success) {
      setFeedback(`Maintenance status updated to ${labelize(status)}.`);
      await fetchOverview(false);
    } else {
      setError(res.error || "Failed to update maintenance status.");
    }
  };

  // Real derived chart datasets
  const categoryData = useMemo<DonutDatum[]>(() => {
    const counts: Record<string, number> = {};
    for (const r of data?.resources ?? []) {
      counts[r.category] = (counts[r.category] ?? 0) + 1;
    }
    return RESOURCE_CATEGORIES.map((cat) => ({
      key: cat,
      label: labelize(cat),
      value: counts[cat] ?? 0,
      color: CATEGORY_COLORS[cat] ?? "#64748B",
    }));
  }, [data?.resources]);

  const statusData = useMemo<DonutDatum[]>(() => {
    const counts: Record<string, number> = {};
    for (const r of data?.resources ?? []) {
      counts[r.status] = (counts[r.status] ?? 0) + 1;
    }
    return RESOURCE_STATUSES.map((st) => ({
      key: st,
      label: labelize(st),
      value: counts[st] ?? 0,
      color: STATUS_COLORS[st] ?? "#64748B",
    }));
  }, [data?.resources]);

  const maintCounts = useMemo(() => {
    const counts: Record<string, number> = { OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    for (const m of data?.maintenances ?? []) {
      counts[m.status] = (counts[m.status] ?? 0) + 1;
    }
    return counts;
  }, [data?.maintenances]);

  const capacityByCategory = useMemo(() => {
    const map: Record<string, { category: string; label: string; totalCapacity: number; countWithCap: number }> = {};
    for (const r of data?.resources ?? []) {
      if (r.capacity === null || r.capacity === undefined) continue;
      if (!map[r.category]) {
        map[r.category] = { category: r.category, label: labelize(r.category), totalCapacity: 0, countWithCap: 0 };
      }
      map[r.category].totalCapacity += r.capacity;
      map[r.category].countWithCap += 1;
    }
    return Object.values(map).sort((a, b) => b.totalCapacity - a.totalCapacity);
  }, [data?.resources]);

  const maxCap = Math.max(1, ...capacityByCategory.map((c) => c.totalCapacity));
  const totalMaint = data?.maintenances.length ?? 0;

  // Filtered datasets
  const q = search.trim().toLowerCase();

  const filteredResources = useMemo(() => {
    return (data?.resources ?? []).filter((r) => {
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
      if (resourceStatusFilter !== "ALL" && r.status !== resourceStatusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.location || "").toLowerCase().includes(q)
      );
    });
  }, [data?.resources, categoryFilter, resourceStatusFilter, q]);

  const filteredMaint = useMemo(() => {
    return (data?.maintenances ?? []).filter((m) => {
      if (maintStatusFilter !== "ALL" && m.status !== maintStatusFilter) return false;
      if (!q) return true;
      return (
        m.resourceCode.toLowerCase().includes(q) ||
        m.resourceName.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        (m.description || "").toLowerCase().includes(q)
      );
    });
  }, [data?.maintenances, maintStatusFilter, q]);

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (tab === "SPACES" && categoryFilter !== "ALL" ? 1 : 0) +
    (tab === "SPACES" && resourceStatusFilter !== "ALL" ? 1 : 0) +
    (tab === "MAINTENANCE" && maintStatusFilter !== "ALL" ? 1 : 0);

  const exportResourcesCsv = () => {
    const csv = buildCsvDocument(
      ["Code", "Name", "Category", "Location", "Capacity", "Status", "Open Maintenance", "Notes"],
      (data?.resources ?? []).map((r) => [
        r.code,
        r.name,
        r.category,
        r.location ?? "",
        r.capacity ?? "",
        r.status,
        r.openMaintenanceCount,
        r.notes ?? "",
      ])
    );
    downloadCsv(`facilities-resources-${selectedYearCode || "all"}.csv`, csv);
  };

  const exportMaintCsv = () => {
    const csv = buildCsvDocument(
      ["Resource Code", "Resource Name", "Issue Title", "Description", "Status", "Reported By", "Created At", "Resolved At"],
      (data?.maintenances ?? []).map((m) => [
        m.resourceCode,
        m.resourceName,
        m.title,
        m.description ?? "",
        m.status,
        m.reportedByName,
        formatDateTime(m.createdAt),
        m.resolvedAt ? formatDateTime(m.resolvedAt) : "",
      ])
    );
    downloadCsv(`facilities-maintenance-${selectedYearCode || "all"}.csv`, csv);
  };

  return (
    <div className="space-y-5 rpihm-reveal">
      {/* Studio Hero with Authentic RPIHM Campus Signage Photograph */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="relative min-h-[200px] sm:min-h-[220px] flex flex-col justify-end overflow-hidden bg-[#0B1528]">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt="R. P. Institute of Hospitality and Management, Vasai campus entrance signage"
            fill
            sizes="(max-width: 768px) 100vw, 1280px"
            className="object-cover object-center opacity-50"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1528] via-[#0B1528]/75 to-[#0B1528]/45" />
          <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />

          <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-white/15 text-white border border-white/25 backdrop-blur-xs">
                  Campus Facilities &amp; Operations Studio
                </span>
                {selectedYearCode && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[#1657D9]/80 text-white border border-blue-300/30 font-mono">
                    AY {selectedYearCode}
                  </span>
                )}
                <StatusPill label="Configurable Inventory" tone="info" dot />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-white">
                Campus Spaces, Assets &amp; Maintenance
              </h1>
              <p className="text-[13px] text-slate-200 leading-relaxed">
                Manage classrooms, hospitality kitchens, training restaurants, labs, and maintenance tickets from live database records.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {data && (
                <GlassSurface className="rounded-xl border border-white/60 hidden sm:block">
                  <div className="flex items-center gap-3 px-3.5 py-2 text-[12px] text-[#0B1528] font-medium rpihm-tabular">
                    <span>
                      Available: <strong className="text-emerald-700">{data.counts.available}</strong>
                    </span>
                    <span className="text-slate-400">|</span>
                    <span>
                      Open Issues: <strong className="text-[#D92534]">{data.counts.openMaintenance}</strong>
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
                variant="primary"
                size="md"
                id="facilities-add-resource-btn"
                onClick={() => {
                  setTab("SPACES");
                  setShowResForm(true);
                }}
              >
                + Add Resource
              </TactileButton>
            </div>
          </div>
        </div>

        {/* 4-Section Studio Navigation */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-slate-100">
          <div
            role="tablist"
            aria-label="Facilities workspace sections"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {(
              [
                { id: "OVERVIEW", label: "Overview" },
                { id: "SPACES", label: `Campus Spaces (${data ? data.resources.length : "—"})` },
                { id: "MAINTENANCE", label: `Maintenance (${data ? data.maintenances.length : "—"})` },
                { id: "REPORTS", label: "Reports & Exports" },
              ] as Array<{ id: TabKey; label: string }>
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`facilities-tab-${item.id.toLowerCase()}`}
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

      {loading && <p role="status" className="text-sm text-slate-600">Loading facilities records…</p>}
      {data && <>
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Total Spaces</span>
          <div className="text-2xl font-bold font-serif text-[#0B1528] mt-1.5">{loading ? "—" : data?.counts.resources ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">{data?.counts.available ?? 0} available now</span>
        </div>
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-rose-200 shadow-2xs rpihm-tabular">
          <span className="text-[12px] font-bold text-[#D92534] uppercase tracking-wider">Open Maintenance</span>
          <div className="text-2xl font-bold font-serif text-[#D92534] mt-1.5">{loading ? "—" : data?.counts.openMaintenance ?? 0}</div>
          <span className="text-[12px] text-slate-500 mt-1 block">Unresolved tickets</span>
        </div>
      </div>

      {/* TAB 1: OVERVIEW (Charts + Activity + Authentic Campus Reference Imagery) */}
      {tab === "OVERVIEW" && (
        <div className="space-y-5">
          {/* Interactive SVG Analytics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <InteractiveDonutChart
              title="Resources by Category"
              subtitle="Click any segment to filter Campus Spaces"
              data={categoryData}
              emptyText="No campus spaces configured yet. Add a resource to view category distribution."
              onSelectKey={(key) => {
                setCategoryFilter(key);
                setTab("SPACES");
              }}
            />

            <InteractiveDonutChart
              title="Operational Status Distribution"
              subtitle="Live availability across registered campus resources"
              data={statusData}
              emptyText="No campus resource status records available yet."
              onSelectKey={(key) => {
                setResourceStatusFilter(key);
                setTab("SPACES");
              }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Maintenance by Status Horizontal Bar Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-[#0B1528]">Maintenance Requests by Status</h3>
                  <p className="text-[12px] text-slate-500">Click a stage to inspect matching tickets</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("MAINTENANCE")}
                  className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                >
                  Open queue →
                </button>
              </div>

              {totalMaint === 0 ? (
                <div className="min-h-[140px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex items-center justify-center p-5 text-center text-[13px] text-slate-500">
                  No maintenance tickets logged yet.
                </div>
              ) : (
                <div className="space-y-3 rpihm-tabular">
                  {MAINT_STATUSES.map((st) => {
                    const count = maintCounts[st] ?? 0;
                    const pct = totalMaint > 0 ? Math.round((count / totalMaint) * 100) : 0;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setMaintStatusFilter(st);
                          setTab("MAINTENANCE");
                        }}
                        className="w-full text-left space-y-1.5 rounded-lg p-1.5 -mx-1.5 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-slate-700">{labelize(st)}</span>
                          <span className="text-slate-600">
                            <strong className="text-[#0B1528]">{count}</strong> ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: MAINT_COLORS[st] }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Capacity by Category Bar Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div>
                <h3 className="text-[15px] font-bold text-[#0B1528]">Configured Capacity by Category</h3>
                <p className="text-[12px] text-slate-500">Derived strictly from spaces with entered capacity values</p>
              </div>
              {capacityByCategory.length === 0 ? (
                <div className="min-h-[140px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex items-center justify-center p-5 text-center text-[13px] text-slate-500">
                  No capacity values configured yet. Capacities are never assumed.
                </div>
              ) : (
                <div className="space-y-3 rpihm-tabular">
                  {capacityByCategory.map((item) => {
                    const widthPct = Math.round((item.totalCapacity / maxCap) * 100);
                    return (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-medium text-slate-700">{item.label}</span>
                          <span className="text-slate-600">
                            <strong className="text-[#0B1528]">{item.totalCapacity}</strong> seats ({item.countWithCap}{" "}
                            {item.countWithCap === 1 ? "space" : "spaces"})
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${widthPct}%`, backgroundColor: CATEGORY_COLORS[item.category] ?? "#1657D9" }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Authentic Campus Imagery & Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-[15px] font-bold text-[#0B1528]">RPIHM Vasai Campus Gallery</h3>
                  <p className="text-[12px] text-slate-500">Authentic repository photographs (no stock or fabricated imagery)</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <figure className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <div className="relative aspect-[16/10] w-full bg-slate-200">
                    <Image
                      src="/images/campus-front-gate.jpg"
                      alt="RPIHM Vasai campus entrance gate"
                      fill
                      sizes="(max-width: 640px) 100vw, 400px"
                      className="object-cover object-center"
                    />
                  </div>
                  <figcaption className="px-3 py-2 text-[12px] text-slate-600">
                    <strong className="text-[#0B1528]">Main Entrance Gate</strong> — `public/images/campus-front-gate.jpg`
                  </figcaption>
                </figure>
                <figure className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <div className="relative aspect-[16/10] w-full bg-slate-200">
                    <Image
                      src="/images/campus-corridor.png"
                      alt="RPIHM Vasai campus corridor and walkway"
                      fill
                      sizes="(max-width: 640px) 100vw, 400px"
                      className="object-cover object-top"
                    />
                  </div>
                  <figcaption className="px-3 py-2 text-[12px] text-slate-600">
                    <strong className="text-[#0B1528]">Campus Walkway</strong> — `public/images/campus-corridor.png`
                  </figcaption>
                </figure>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-[15px] font-bold text-[#0B1528]">Recent Activity</h3>
                <Icon name="clock" className="h-4 w-4 text-slate-400" />
              </div>
              {(!data || data.maintenances.length === 0) ? (
                <div className="py-8 text-center text-[13px] text-slate-500">
                  No recent maintenance tickets recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 text-[13px]">
                  {data.maintenances.slice(0, 6).map((m) => (
                    <li key={`m-${m.id}`} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0B1528] truncate">{m.title}</div>
                        <div className="text-[12px] text-slate-500">{m.resourceCode} • Maintenance</div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${BADGE[m.status] || BADGE.OPEN}`}>
                        {labelize(m.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TABS 2–3: OPERATIONAL WORKSPACES */}
      {(tab === "SPACES" || tab === "MAINTENANCE") && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {tab === "SPACES" && (
                <>
                  {(["ALL", ...RESOURCE_STATUSES] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setResourceStatusFilter(s)}
                      className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer min-h-[34px] ${resourceStatusFilter === s ? "bg-[#0B1528] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                    >
                      {s === "ALL" ? "All Statuses" : labelize(s)}
                    </button>
                  ))}
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filter by category"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] font-medium min-h-[34px]"
                  >
                    <option value="ALL">All Categories</option>
                    {RESOURCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{labelize(c)}</option>
                    ))}
                  </select>
                </>
              )}
              {tab === "MAINTENANCE" &&
                (["ALL", ...MAINT_STATUSES] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setMaintStatusFilter(s)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer min-h-[34px] ${maintStatusFilter === s ? "bg-[#0B1528] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                  >
                    {s === "ALL" ? "All Tickets" : labelize(s)}
                  </button>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "MAINTENANCE" && (
                <TactileButton variant="destructive" size="sm" onClick={() => setShowMaintForm((v) => !v)}>
                  + Log Issue
                </TactileButton>
              )}
              <FilterBar
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder={
                  tab === "SPACES"
                    ? "Search code, name, location..."
                    : "Search ticket or resource..."
                }
                searchLabel="Filter facilities"
                activeFilterCount={activeFilterCount}
                onReset={() => {
                  setSearch("");
                  setCategoryFilter("ALL");
                  setResourceStatusFilter("ALL");
                  setMaintStatusFilter("ALL");
                }}
                className="border-0 bg-transparent p-0"
              />
            </div>
          </div>

          {/* Add Resource Form */}
          {showResForm && tab === "SPACES" && (
            <form onSubmit={handleAddResource} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0B1528]">Add Campus Space / Resource</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input required value={resCode} onChange={(e) => setResCode(e.target.value)} placeholder="Code (e.g. LAB-01) *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input required value={resName} onChange={(e) => setResName(e.target.value)} placeholder="Resource name *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <select value={resCat} onChange={(e) => setResCat(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]">
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{labelize(c)}</option>
                  ))}
                </select>
                <input value={resLoc} onChange={(e) => setResLoc(e.target.value)} placeholder="Location / Floor" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input type="number" min="0" value={resCap} onChange={(e) => setResCap(e.target.value)} placeholder="Capacity (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="Notes (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
              </div>
              <div className="flex justify-end gap-2">
                <TactileButton variant="secondary" size="sm" onClick={() => setShowResForm(false)}>Cancel</TactileButton>
                <TactileButton type="submit" variant="primary" size="sm">Save Resource</TactileButton>
              </div>
            </form>
          )}

          {/* Log Maintenance Form */}
          {showMaintForm && tab === "MAINTENANCE" && (
            <form onSubmit={handleAddMaintenance} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0B1528]">Log Maintenance Ticket</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select required value={maintResId} onChange={(e) => setMaintResId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]">
                  <option value="">Select Resource *</option>
                  {data?.resources.map((r) => (
                    <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
                  ))}
                </select>
                <input required value={maintTitle} onChange={(e) => setMaintTitle(e.target.value)} placeholder="Issue title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
                <input value={maintDesc} onChange={(e) => setMaintDesc(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] min-h-[40px]" />
              </div>
              <div className="flex justify-end gap-2">
                <TactileButton variant="secondary" size="sm" onClick={() => setShowMaintForm(false)}>Cancel</TactileButton>
                <TactileButton type="submit" variant="destructive" size="sm" disabled={!maintResId}>Log Maintenance</TactileButton>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-[13px] text-slate-500">Loading facilities records...</div>
          ) : tab === "SPACES" ? (
            filteredResources.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-slate-500 space-y-2">
                <p className="font-medium text-slate-700">No campus spaces match this filter.</p>
                <p>Click &ldquo;+ Add Resource&rdquo; to register a classroom, kitchen lab, restaurant, or hall.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-3">Code</th>
                      <th className="py-3 px-3">Space / Resource</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Location / Capacity</th>
                      <th className="py-3 px-3">Activity</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredResources.map((r) => {
                      const isExpanded = expandedResourceId === r.id;
                      return (
                        <React.Fragment key={r.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-3 font-mono font-bold text-[#0B1528]">{r.code}</td>
                            <td className="py-3.5 px-3 font-semibold text-[#0B1528]">{r.name}</td>
                            <td className="py-3.5 px-3 text-slate-700">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[r.category] ?? "#64748B" }} />
                                {labelize(r.category)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-slate-600 rpihm-tabular">
                              {r.location || "—"}{r.capacity !== null ? ` • Cap: ${r.capacity}` : ""}
                            </td>
                            <td className="py-3.5 px-3 text-[12px] text-slate-600 rpihm-tabular">
                              {r.openMaintenanceCount} open {r.openMaintenanceCount === 1 ? "issue" : "issues"}
                            </td>
                            <td className="py-3.5 px-3">
                              <select
                                value={r.status}
                                onChange={(e) => void handleResourceStatus(r.id, e.target.value as "AVAILABLE" | "MAINTENANCE" | "RETIRED")}
                                aria-label={`Update status for ${r.code}`}
                                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold cursor-pointer ${BADGE[r.status] || BADGE.AVAILABLE}`}
                              >
                                {RESOURCE_STATUSES.map((s) => (
                                  <option key={s} value={s}>{labelize(s)}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => setExpandedResourceId(isExpanded ? null : r.id)}
                                className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                              >
                                {isExpanded ? "Hide" : "Inspect"}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="p-4 text-[13px] text-slate-700">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-[12px] text-slate-500">
                                    Room-specific photograph not uploaded yet.
                                  </div>
                                  <div className="md:col-span-2 space-y-2">
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Resource Notes</div>
                                    <p>{r.notes || "No operational notes recorded for this space."}</p>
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
          ) : filteredMaint.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-slate-500 space-y-2">
                <p className="font-medium text-slate-700">No maintenance tickets match this view.</p>
                <p>Click &ldquo;+ Log Issue&rdquo; to record a facility maintenance request.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-3">Resource</th>
                      <th className="py-3 px-3">Issue</th>
                      <th className="py-3 px-3">Reported</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMaint.map((m) => {
                      const isExpanded = expandedMaintId === m.id;
                      return (
                        <React.Fragment key={m.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-3 font-semibold text-[#0B1528]">{m.resourceCode} — {m.resourceName}</td>
                            <td className="py-3.5 px-3">
                              <div className="font-medium text-slate-900">{m.title}</div>
                              <div className="text-[12px] text-slate-500">{m.description || `By ${m.reportedByName}`}</div>
                            </td>
                            <td className="py-3.5 px-3 text-[12px] text-slate-600 rpihm-tabular">{formatDateTime(m.createdAt)}</td>
                            <td className="py-3.5 px-3">
                              <select
                                value={m.status}
                                onChange={(e) => void handleMaintStatus(m.id, e.target.value as "OPEN" | "IN_PROGRESS" | "RESOLVED")}
                                aria-label={`Update maintenance status for ${m.title}`}
                                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold cursor-pointer ${BADGE[m.status] || BADGE.OPEN}`}
                              >
                                {MAINT_STATUSES.map((s) => (
                                  <option key={s} value={s}>{labelize(s)}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => setExpandedMaintId(isExpanded ? null : m.id)}
                                className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                              >
                                {isExpanded ? "Hide" : "Inspect"}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={5} className="p-4 text-[13px] text-slate-700">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Reported By</div>
                                    <div className="mt-1">{m.reportedByName}</div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Resolved At</div>
                                    <div className="mt-1">{m.resolvedAt ? formatDateTime(m.resolvedAt) : "Pending resolution"}</div>
                                  </div>
                                  <div>
                                    <div className="text-[12px] font-bold text-slate-500 uppercase">Description</div>
                                    <div className="mt-1">{m.description || "No detailed description provided."}</div>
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

      {/* TAB 4: REPORTS & EXPORTS */}
      {tab === "REPORTS" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-[15px] font-bold text-[#0B1528]">Formula-Safe CSV Exports</h2>
              <p className="text-[12px] text-slate-500">Generated live from database records using RFC 4180 escaping with formula-injection protection.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[14px] font-bold text-[#0B1528]">Campus Spaces &amp; Assets</div>
                  <div className="text-[12px] text-slate-600 mt-1 rpihm-tabular">{data?.resources.length ?? 0} registered records</div>
                </div>
                <TactileButton variant="secondary" size="sm" onClick={exportResourcesCsv} disabled={!data}>
                  Export Spaces CSV
                </TactileButton>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[14px] font-bold text-[#0B1528]">Maintenance Log</div>
                  <div className="text-[12px] text-slate-600 mt-1 rpihm-tabular">{data?.maintenances.length ?? 0} tickets logged</div>
                </div>
                <TactileButton variant="secondary" size="sm" onClick={exportMaintCsv} disabled={!data}>
                  Export Maintenance CSV
                </TactileButton>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
            <h2 className="text-[15px] font-bold text-[#0B1528]">Category Inventory Summary</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Registered Spaces</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 rpihm-tabular">
                  {categoryData.map((c) => (
                    <tr key={c.key}>
                      <td className="py-2.5 px-3 font-medium text-slate-800 inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                        {c.label}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0B1528]">{c.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </>}
    </div>
  );
};
