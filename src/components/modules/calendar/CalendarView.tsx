"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { scaleBand, scaleLinear } from "d3-scale";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { StatusPill } from "@/components/common/ui";
import { GlassSurface } from "@/components/ui/glass";
import { TactileButton } from "@/components/ui/tactile";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";
import { buildCsvDocument } from "@/lib/utils/csv";
import { getCurrentUserAction } from "@/lib/actions/auth";
import { getNoticeAudienceOptionsAction } from "@/lib/actions/notices";
import {
  AcademicEventWithRelations,
  EventType,
} from "@/lib/dal/calendarRepository";
import { getCalendarEventsAction } from "@/lib/actions/calendar";
import { EventDetailModal } from "./EventDetailModal";
import { EventFormModal } from "./EventFormModal";

type CalendarViewMode = "MONTH" | "WEEK" | "AGENDA";
type AgendaScope = "ALL" | "UPCOMING";

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

const EVENT_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Categories" },
  { value: "ACADEMIC_TERM", label: "Term Windows" },
  { value: "HOLIDAY", label: "Institutional Holidays" },
  { value: "EXAMINATION", label: "Examination Periods" },
  { value: "CULINARY_WORKSHOP", label: "Culinary Workshops" },
  { value: "GUEST_LECTURE", label: "Masterclasses & Lectures" },
  { value: "INSTITUTIONAL_EVENT", label: "Ceremonies & Assemblies" },
  { value: "SPORTS_CULTURAL", label: "Sports & Cultural" },
];

const EVENT_TYPE_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string; dot: string; bar: string }
> = {
  ACADEMIC_TERM: {
    label: "Term Window",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-200",
    dot: "bg-purple-600",
    bar: "#7C3AED",
  },
  HOLIDAY: {
    label: "Holiday",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    dot: "bg-emerald-600",
    bar: "#059669",
  },
  EXAMINATION: {
    label: "Examination",
    bg: "bg-rose-50",
    text: "text-[#B91C28]",
    border: "border-rose-200",
    dot: "bg-[#D92534]",
    bar: "#D92534",
  },
  CULINARY_WORKSHOP: {
    label: "Culinary Workshop",
    bg: "bg-blue-50",
    text: "text-[#1657D9]",
    border: "border-blue-200",
    dot: "bg-[#1657D9]",
    bar: "#1657D9",
  },
  GUEST_LECTURE: {
    label: "Masterclass",
    bg: "bg-sky-50",
    text: "text-sky-800",
    border: "border-sky-200",
    dot: "bg-sky-600",
    bar: "#0284C7",
  },
  INSTITUTIONAL_EVENT: {
    label: "Institutional Event",
    bg: "bg-indigo-50",
    text: "text-indigo-800",
    border: "border-indigo-200",
    dot: "bg-indigo-600",
    bar: "#0B1528",
  },
  SPORTS_CULTURAL: {
    label: "Sports & Cultural",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    dot: "bg-amber-600",
    bar: "#D97706",
  },
  OTHER: {
    label: "Event",
    bg: "bg-slate-50",
    text: "text-slate-800",
    border: "border-slate-200",
    dot: "bg-slate-600",
    bar: "#64748B",
  },
};

function getISTDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysISTString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function formatMonthYearIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateLabelIST(dateStr: Date | string): string {
  const d = new Date(dateStr);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function formatShortDayIST(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00+05:30`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}

function formatTimeIST(dateStr: Date | string): string {
  const d = new Date(dateStr);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

function formatEventTiming(ev: AcademicEventWithRelations): string {
  if (!ev.isAllDay) {
    return `${formatTimeIST(ev.startDate)} – ${formatTimeIST(ev.endDate)}`;
  }
  const startStr = getISTDateString(new Date(ev.startDate));
  const endStr = addDaysISTString(getISTDateString(new Date(ev.endDate)), -1);
  if (startStr === endStr) return "All-Day Event (IST)";
  return `${formatDateLabelIST(`${startStr}T00:00:00+05:30`)} – ${formatDateLabelIST(`${endStr}T00:00:00+05:30`)} (All-Day)`;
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

function isEventOnDay(event: AcademicEventWithRelations, dateStr: string): boolean {
  const cellStart = new Date(`${dateStr}T00:00:00+05:30`).getTime();
  const cellEnd = new Date(`${addDaysISTString(dateStr, 1)}T00:00:00+05:30`).getTime();
  const eventStart = new Date(event.startDate).getTime();
  const eventEnd = new Date(event.endDate).getTime();
  return cellStart < eventEnd && cellEnd > eventStart;
}

export const CalendarView: React.FC = () => {
  const { selectedYearCode, selectedYear } = useAcademicYear();
  const selectedYearId = selectedYear?.id;
  const [currentUserRole, setCurrentUserRole] = useState<string>("STUDENT");
  const [viewMode, setViewMode] = useState<CalendarViewMode>("MONTH");
  const [agendaScope, setAgendaScope] = useState<AgendaScope>("ALL");
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);

  const todayStr = useMemo(() => getISTDateString(new Date()), []);
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [selectedDayStr, setSelectedDayStr] = useState<string>(() => getISTDateString(new Date()));

  // Filters
  const [selectedEventType, setSelectedEventType] = useState<string>("ALL");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Data
  const [events, setEvents] = useState<AcademicEventWithRelations[]>([]);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Modals
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AcademicEventWithRelations | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEventWithRelations | null>(null);
  const [preselectedDate, setPreselectedDate] = useState<Date | null>(null);

  const requestIdRef = useRef(0);
  const isAdmin = currentUserRole === "SYSTEM_ADMIN" || currentUserRole === "ACADEMIC_ADMIN";

  useEffect(() => {
    getCurrentUserAction().then((res) => {
      if (res.success && res.data) {
        setCurrentUserRole(res.data.role);
      }
    });

    getNoticeAudienceOptionsAction().then((res) => {
      if (res.success && res.data) {
        setDepartments(res.data.departments || []);
      }
    });
  }, []);

  // 42-day Month grid (Mon–Sun)
  const monthGridDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const monOffset = firstOfMonth.getDay() === 0 ? 6 : firstOfMonth.getDay() - 1;
    const gridStart = new Date(year, month, 1 - monOffset);

    return Array.from({ length: 42 }, (_, i) => {
      const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const dateStr = getISTDateString(cellDate);
      return {
        date: cellDate,
        dateStr,
        isCurrentMonth: cellDate.getMonth() === month,
        isToday: dateStr === todayStr,
        dayNumber: cellDate.getDate(),
        dayOfWeek: cellDate.getDay(),
      };
    });
  }, [currentDate, todayStr]);

  // 7-day Week grid (Mon–Sun containing currentDate)
  const weekDays = useMemo(() => {
    const dayStr = getISTDateString(currentDate);
    const dt = new Date(`${dayStr}T00:00:00+05:30`);
    const dow = dt.getUTCDay(); // IST midnight is previous day 18:30 UTC
    // Compute IST day-of-week safely
    const [y, m, d] = dayStr.split("-").map(Number);
    const localDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const monOffset = localDow === 0 ? 6 : localDow - 1;
    const mondayStr = addDaysISTString(dayStr, -monOffset);
    void dow;

    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDaysISTString(mondayStr, i);
      const date = new Date(`${dateStr}T00:00:00+05:30`);
      const [yy, mm, dd] = dateStr.split("-").map(Number);
      const dayOfWeek = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
      return {
        date,
        dateStr,
        isToday: dateStr === todayStr,
        dayNumber: dd,
        dayOfWeek,
        label: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(date),
        monthShort: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short" }).format(date),
      };
    });
  }, [currentDate, todayStr]);

  // Query window based on active view
  const queryWindow = useMemo(() => {
    if (viewMode === "WEEK") {
      const first = weekDays[0].dateStr;
      const last = weekDays[weekDays.length - 1].dateStr;
      return {
        windowStart: `${first}T00:00:00+05:30`,
        windowEnd: `${addDaysISTString(last, 1)}T00:00:00+05:30`,
      };
    }
    const first = monthGridDays[0].dateStr;
    const last = monthGridDays[monthGridDays.length - 1].dateStr;
    return {
      windowStart: `${first}T00:00:00+05:30`,
      windowEnd: `${addDaysISTString(last, 1)}T00:00:00+05:30`,
    };
  }, [viewMode, monthGridDays, weekDays]);

  const loadEvents = useCallback(async () => {
    const thisRequestId = ++requestIdRef.current;
    setIsRefreshing(true);
    setServerError(null);

    try {
      const res = await getCalendarEventsAction({
        windowStart: queryWindow.windowStart,
        windowEnd: queryWindow.windowEnd,
        academicYearId: selectedYearId || undefined,
        departmentId: selectedDepartmentId !== "ALL" ? selectedDepartmentId : undefined,
        eventType: selectedEventType !== "ALL" ? (selectedEventType as EventType) : undefined,
      });

      if (thisRequestId !== requestIdRef.current) return;

      if (res.success && res.data) {
        setEvents(res.data);
        setServerError(null);
      } else {
        setServerError(res.error || "The institutional calendar schedule could not be retrieved.");
      }
    } catch (err: unknown) {
      if (thisRequestId !== requestIdRef.current) return;
      setServerError(err instanceof Error ? err.message : "An unexpected network error occurred.");
    } finally {
      if (thisRequestId === requestIdRef.current) {
        setInitialLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [queryWindow, selectedYearId, selectedDepartmentId, selectedEventType]);

  useEffect(() => {
    let active = true;
    const thisRequestId = ++requestIdRef.current;
    getCalendarEventsAction({
      windowStart: queryWindow.windowStart,
      windowEnd: queryWindow.windowEnd,
      academicYearId: selectedYearId || undefined,
      departmentId: selectedDepartmentId !== "ALL" ? selectedDepartmentId : undefined,
      eventType: selectedEventType !== "ALL" ? (selectedEventType as EventType) : undefined,
    })
      .then((res) => {
        if (!active || thisRequestId !== requestIdRef.current) return;
        if (res.success && res.data) {
          setEvents(res.data);
          setServerError(null);
        } else {
          setServerError(res.error || "The institutional calendar schedule could not be retrieved.");
        }
      })
      .catch((err: unknown) => {
        if (!active || thisRequestId !== requestIdRef.current) return;
        setServerError(err instanceof Error ? err.message : "An unexpected network error occurred.");
      })
      .finally(() => {
        if (active && thisRequestId === requestIdRef.current) {
          setInitialLoading(false);
          setIsRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [queryWindow, selectedYearId, selectedDepartmentId, selectedEventType]);

  // Client-side search & status filter
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((e) => {
      if (selectedStatus !== "ALL" && e.status !== selectedStatus) return false;
      if (viewMode === "AGENDA" && agendaScope === "UPCOMING") {
        const endMs = new Date(e.endDate).getTime();
        const todayStartMs = new Date(`${todayStr}T00:00:00+05:30`).getTime();
        if (endMs <= todayStartMs) return false;
      }
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.description && e.description.toLowerCase().includes(q)) ||
        (e.location && e.location.toLowerCase().includes(q)) ||
        (e.department && e.department.name.toLowerCase().includes(q)) ||
        (e.department && e.department.code.toLowerCase().includes(q))
      );
    });
  }, [events, selectedStatus, searchQuery, viewMode, agendaScope, todayStr]);

  const selectedDayEvents = useMemo(
    () => filteredEvents.filter((ev) => isEventOnDay(ev, selectedDayStr)),
    [filteredEvents, selectedDayStr]
  );

  const agendaGroupedEvents = useMemo(() => {
    const groups: Record<string, AcademicEventWithRelations[]> = {};
    filteredEvents.forEach((ev) => {
      const dateKey = getISTDateString(new Date(ev.startDate));
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(ev);
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredEvents]);

  // Real derived breakdown for compact summary strip
  const statusCounts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let cancelled = 0;
    for (const e of events) {
      if (e.status === "PUBLISHED") published++;
      else if (e.status === "DRAFT") draft++;
      else if (e.status === "CANCELLED") cancelled++;
    }
    return { published, draft, cancelled, total: events.length };
  }, [events]);

  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of events) {
      counts[e.eventType] = (counts[e.eventType] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([type, count]) => ({
        type,
        count,
        cfg: EVENT_TYPE_CONFIG[type] || EVENT_TYPE_CONFIG.OTHER,
      }))
      .sort((a, b) => b.count - a.count);
  }, [events]);

  const { ref: analyticsRef, active: analyticsGrown } = useInViewGrow<HTMLDivElement>(0.05);

  const monthlyDistribution = useMemo(() => {
    const counts = new Map<string, { key: string; label: string; year: number; month: number; count: number }>();
    for (const e of events) {
      const start = new Date(e.startDate);
      const istStr = getISTDateString(start);
      const [y, m] = istStr.split("-").map(Number);
      const key = `${y}-${String(m).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
      }).format(start);
      const prev = counts.get(key) ?? { key, label, year: y, month: m - 1, count: 0 };
      prev.count += 1;
      counts.set(key, prev);
    }
    return Array.from(counts.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [events]);

  const monthlyChart = useMemo(() => {
    const w = 320;
    const h = 148;
    const margin = { top: 20, right: 12, bottom: 26, left: 12 };
    const plotW = w - margin.left - margin.right;
    const plotH = h - margin.top - margin.bottom;
    const maxCount = Math.max(1, ...monthlyDistribution.map((d) => d.count));
    const x = scaleBand<string>()
      .domain(monthlyDistribution.map((d) => d.key))
      .range([0, plotW])
      .padding(0.32);
    const y = scaleLinear().domain([0, maxCount]).range([plotH, 0]);
    return { w, h, margin, plotW, plotH, maxCount, x, y };
  }, [monthlyDistribution]);

  const handlePrevPeriod = () => {
    if (viewMode === "WEEK") {
      setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7));
    } else {
      setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    }
  };

  const handleNextPeriod = () => {
    if (viewMode === "WEEK") {
      setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7));
    } else {
      setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    }
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentDate(now);
    setSelectedDayStr(getISTDateString(now));
  };

  const handleExportCsv = () => {
    const csv = buildCsvDocument(
      ["Title", "Category", "Status", "Audience", "Department", "Start (IST)", "End (IST)", "All Day", "Location", "Academic Year"],
      filteredEvents.map((ev) => [
        ev.title,
        ev.eventType,
        ev.status,
        ev.targetAudience,
        ev.department?.code ?? "",
        formatDateLabelIST(ev.startDate) + (ev.isAllDay ? "" : ` ${formatTimeIST(ev.startDate)}`),
        ev.isAllDay
          ? formatDateLabelIST(`${addDaysISTString(getISTDateString(new Date(ev.endDate)), -1)}T00:00:00+05:30`)
          : `${formatDateLabelIST(ev.endDate)} ${formatTimeIST(ev.endDate)}`,
        ev.isAllDay ? "Yes" : "No",
        ev.location ?? "",
        ev.academicYear?.code ?? "",
      ])
    );
    downloadCsv(`calendar-events-${selectedYearCode || "all"}.csv`, csv);
  };

  const periodHeading =
    viewMode === "WEEK"
      ? `${formatShortDayIST(weekDays[0].dateStr)} – ${formatShortDayIST(weekDays[6].dateStr)}`
      : formatMonthYearIST(currentDate);

  const hasActiveFilters =
    selectedEventType !== "ALL" ||
    selectedDepartmentId !== "ALL" ||
    selectedStatus !== "ALL" ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setSelectedEventType("ALL");
    setSelectedDepartmentId("ALL");
    setSelectedStatus("ALL");
    setSearchQuery("");
  };

  return (
    <div className="space-y-5 rpihm-reveal">
      {/* Studio Header */}
      <div className="relative overflow-hidden rounded-2xl rpihm-glass-panel">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                  Institutional Calendar &amp; Events Studio
                </span>
                {selectedYearCode && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200 font-mono">
                    AY {selectedYearCode}
                  </span>
                )}
                <StatusPill label="Asia/Kolkata (IST)" tone="info" dot />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
                Academic Calendar &amp; Master Schedule
              </h1>
              <p className="text-[13px] text-slate-600 max-w-2xl">
                Official term windows, examinations, holidays, culinary workshops, masterclasses, and institutional events scoped by role and academic year.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <GlassSurface className="rounded-xl border border-slate-200/80 hidden sm:block">
                <div className="flex items-center gap-3 px-3.5 py-2 text-[12px] rpihm-tabular">
                  <span className="text-slate-600">
                    Confirmed: <strong className="text-emerald-700">{initialLoading ? "—" : statusCounts.published}</strong>
                  </span>
                  {isAdmin && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-600">
                        Drafts: <strong className="text-amber-700">{initialLoading ? "—" : statusCounts.draft}</strong>
                      </span>
                    </>
                  )}
                </div>
              </GlassSurface>

              <TactileButton
                variant="secondary"
                size="md"
                onClick={handleExportCsv}
                disabled={filteredEvents.length === 0}
              >
                Export CSV
              </TactileButton>

              {isAdmin && (
                <TactileButton
                  variant="primary"
                  size="md"
                  id="calendar-schedule-event-btn"
                  onClick={() => {
                    setEditingEvent(null);
                    setPreselectedDate(new Date(`${selectedDayStr}T00:00:00+05:30`));
                    setFormModalOpen(true);
                  }}
                >
                  + Schedule Event
                </TactileButton>
              )}
            </div>
          </div>

          {/* Period Navigation, View Toggle & Filters */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-3">
              {/* View Switcher */}
              <div
                role="tablist"
                aria-label="Calendar view mode"
                className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200"
              >
                {(
                  [
                    { id: "MONTH", label: "Month" },
                    { id: "WEEK", label: "Week" },
                    { id: "AGENDA", label: "Agenda" },
                  ] as Array<{ id: CalendarViewMode; label: string }>
                ).map((mode) => {
                  const active = viewMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      id={`calendar-view-${mode.id.toLowerCase()}`}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setViewMode(mode.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer min-h-[34px] ${
                        active ? "bg-[#0B1528] text-white shadow-xs" : "text-slate-600 hover:text-[#0B1528]"
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {/* Period Stepper */}
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-0.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={handlePrevPeriod}
                    aria-label={viewMode === "WEEK" ? "Previous week" : "Previous month"}
                    className="p-1.5 rounded-lg hover:bg-white text-slate-700 cursor-pointer transition-colors"
                  >
                    <Icon name="chevron-right" className="w-4 h-4 rotate-180" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToday}
                    className="px-3 py-1 text-[12px] font-bold hover:bg-white text-[#0B1528] rounded-lg cursor-pointer transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPeriod}
                    aria-label={viewMode === "WEEK" ? "Next week" : "Next month"}
                    className="p-1.5 rounded-lg hover:bg-white text-slate-700 cursor-pointer transition-colors"
                  >
                    <Icon name="chevron-right" className="w-4 h-4" />
                  </button>
                </div>

                <h2 className="text-[15px] sm:text-base font-bold text-[#0B1528] tracking-tight whitespace-nowrap">
                  {periodHeading}
                </h2>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <ModuleSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search events..."
                ariaLabel="Search calendar events"
                className="w-full sm:w-56"
              />

              <select
                value={selectedEventType}
                onChange={(e) => setSelectedEventType(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-1.5 text-[13px] rounded-xl border border-slate-300 bg-white text-slate-700 font-medium min-h-[38px] cursor-pointer"
              >
                {EVENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={selectedDepartmentId}
                onChange={(e) => setSelectedDepartmentId(e.target.value)}
                aria-label="Filter by department"
                className="px-3 py-1.5 text-[13px] rounded-xl border border-slate-300 bg-white text-slate-700 font-medium min-h-[38px] cursor-pointer"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} • {d.name}
                  </option>
                ))}
              </select>

              {isAdmin && (
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  aria-label="Filter by status"
                  className="px-3 py-1.5 text-[13px] rounded-xl border border-slate-300 bg-white text-slate-700 font-medium min-h-[38px] cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PUBLISHED">Confirmed</option>
                  <option value="DRAFT">Draft</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2.5 py-1.5 text-[12px] font-semibold text-[#D92534] hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                >
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadEvents()}
                disabled={isRefreshing}
                aria-label="Refresh calendar"
                title="Refresh schedule"
                className="p-2 text-slate-600 hover:text-[#0B1528] rounded-xl hover:bg-slate-100 border border-slate-200 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              >
                <Icon name="arrow-path" className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#1657D9]" : ""}`} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {serverError && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Icon name="exclamation-triangle" className="w-5 h-5 text-[#D92534] shrink-0 mt-0.5" />
            <div>
              <p className="text-[13px] font-bold">Unable to Load Academic Schedule</p>
              <p className="text-[12px] text-rose-700 mt-0.5">{serverError}</p>
            </div>
          </div>
          <TactileButton variant="destructive" size="sm" onClick={() => void loadEvents()} disabled={isRefreshing}>
            Retry
          </TactileButton>
        </div>
      )}

      {/* Loading Skeleton */}
      {initialLoading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse space-y-4">
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-6 bg-slate-100 rounded" />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 28 }).map((_, i) => (
              <div key={i} className="h-20 bg-slate-50 rounded-xl border border-slate-100" />
            ))}
          </div>
        </div>
      )}

      {/* MONTH VIEW + SELECTED DAY PANEL */}
      {!initialLoading && viewMode === "MONTH" && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
          {/* Calendar Grid */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[12px] font-bold text-slate-700 py-2.5">
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div className="text-slate-600">Sat</div>
              <div className="text-[#D92534]">Sun</div>
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {monthGridDays.map((cell) => {
                const dayEvents = filteredEvents.filter((ev) => isEventOnDay(ev, cell.dateStr));
                const isSelected = selectedDayStr === cell.dateStr;
                const isSunday = cell.dayOfWeek === 0;

                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => setSelectedDayStr(cell.dateStr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedDayStr(cell.dateStr);
                      }
                    }}
                    aria-label={`${formatShortDayIST(cell.dateStr)}, ${dayEvents.length} events`}
                    className={`min-h-[68px] sm:min-h-[112px] p-1.5 sm:p-2 flex flex-col justify-between cursor-pointer transition-colors relative ${
                      !cell.isCurrentMonth
                        ? "bg-slate-50/60 text-slate-400"
                        : isSunday
                        ? "bg-rose-50/15"
                        : "bg-white"
                    } ${isSelected ? "ring-2 ring-inset ring-[#1657D9] bg-blue-50/30" : "hover:bg-slate-50/80"}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[12px] font-bold w-6 h-6 rounded-full flex items-center justify-center rpihm-tabular ${
                          cell.isToday
                            ? "bg-[#D92534] text-white shadow-xs"
                            : isSelected
                            ? "bg-[#0B1528] text-white"
                            : !cell.isCurrentMonth
                            ? "text-slate-400"
                            : isSunday
                            ? "text-[#D92534]"
                            : "text-slate-800"
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingEvent(null);
                            setPreselectedDate(cell.date);
                            setFormModalOpen(true);
                          }}
                          className="hidden sm:flex opacity-0 hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-[#1657D9] hover:bg-blue-50 rounded-lg transition-all cursor-pointer"
                          title={`Schedule on ${cell.dateStr}`}
                          aria-label={`Schedule event on ${cell.dateStr}`}
                        >
                          <span className="text-[14px] font-bold leading-none">+</span>
                        </button>
                      )}
                    </div>

                    {/* Desktop Pills */}
                    <div className="hidden sm:block space-y-1 mt-1.5 flex-1 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                        const isCancelled = ev.status === "CANCELLED";
                        const isDraft = ev.status === "DRAFT";
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEvent(ev);
                              setDetailModalOpen(true);
                            }}
                            className={`w-full text-left px-1.5 py-0.5 rounded-md text-[12px] truncate block border cursor-pointer transition-all ${
                              isCancelled
                                ? "bg-slate-100 text-slate-500 border-slate-200 line-through"
                                : isDraft
                                ? "bg-amber-50/80 text-amber-900 border-dashed border-amber-400"
                                : `${cfg.bg} ${cfg.text} ${cfg.border} hover:brightness-95`
                            }`}
                          >
                            {isDraft ? `[Draft] ${ev.title}` : ev.title}
                          </button>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <div className="text-[12px] font-semibold text-[#1657D9] pl-1">
                          +{dayEvents.length - 2} more
                        </div>
                      )}
                    </div>

                    {/* Mobile Indicator Dots */}
                    {dayEvents.length > 0 && (
                      <div className="flex sm:hidden items-center justify-center gap-1 mt-1 flex-wrap">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                          return (
                            <span
                              key={ev.id}
                              className={`h-1.5 w-1.5 rounded-full ${ev.status === "CANCELLED" ? "bg-slate-300" : cfg.dot}`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Details Panel */}
          <aside className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[12px] font-bold uppercase tracking-wider text-slate-500">Selected Day</span>
                <h3 className="text-base font-bold font-serif text-[#0B1528] mt-0.5">
                  {formatDateLabelIST(`${selectedDayStr}T00:00:00+05:30`)}
                </h3>
              </div>
              {selectedDayStr === todayStr && <StatusPill label="Today" tone="danger" dot />}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="flex-1 min-h-[160px] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 flex flex-col items-center justify-center text-center gap-3">
                <Icon name="calendar" className="w-6 h-6 text-slate-400" />
                <p className="text-[13px] text-slate-600">No events scheduled on this date.</p>
                {isAdmin && (
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingEvent(null);
                      setPreselectedDate(new Date(`${selectedDayStr}T00:00:00+05:30`));
                      setFormModalOpen(true);
                    }}
                  >
                    + Add Event
                  </TactileButton>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 flex-1">
                {selectedDayEvents.map((ev) => {
                  const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setSelectedEvent(ev);
                        setDetailModalOpen(true);
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-[#1657D9]/40 p-3.5 transition-all cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[12px] font-bold px-2 py-0.5 rounded-md border ${cfg.bg} ${cfg.text} ${cfg.border}`}>
                          {cfg.label}
                        </span>
                        {ev.status === "DRAFT" && (
                          <span className="text-[12px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            Draft
                          </span>
                        )}
                        {ev.status === "CANCELLED" && (
                          <span className="text-[12px] font-bold text-[#D92534] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                            Cancelled
                          </span>
                        )}
                      </div>
                      <div className={`text-[14px] font-bold text-[#0B1528] ${ev.status === "CANCELLED" ? "line-through text-slate-400" : ""}`}>
                        {ev.title}
                      </div>
                      <div className="text-[12px] text-slate-600 flex items-center gap-1.5">
                        <Icon name="clock" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{formatEventTiming(ev)}</span>
                      </div>
                      {ev.location && (
                        <div className="text-[12px] text-slate-500 flex items-center gap-1.5">
                          <Icon name="building-storefront" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ev.location}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* WEEK VIEW */}
      {!initialLoading && viewMode === "WEEK" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {weekDays.map((day) => {
              const dayEvents = filteredEvents.filter((ev) => isEventOnDay(ev, day.dateStr));
              return (
                <div key={day.dateStr} className={`flex flex-col min-h-[160px] md:min-h-[340px] ${day.isToday ? "bg-blue-50/20" : "bg-white"}`}>
                  <div className={`px-3 py-2.5 border-b border-slate-200 flex items-center justify-between ${day.isToday ? "bg-[#0B1528] text-white" : "bg-slate-50"}`}>
                    <div>
                      <div className={`text-[12px] font-semibold uppercase ${day.isToday ? "text-blue-200" : day.dayOfWeek === 0 ? "text-[#D92534]" : "text-slate-500"}`}>
                        {day.label}
                      </div>
                      <div className="text-[15px] font-bold rpihm-tabular">
                        {day.dayNumber} {day.monthShort}
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(null);
                          setPreselectedDate(day.date);
                          setFormModalOpen(true);
                        }}
                        aria-label={`Schedule event on ${day.dateStr}`}
                        className={`p-1 rounded-lg cursor-pointer ${day.isToday ? "hover:bg-white/15 text-white" : "hover:bg-slate-200 text-slate-600"}`}
                      >
                        <span className="text-[15px] font-bold leading-none">+</span>
                      </button>
                    )}
                  </div>

                  <div className="p-2.5 space-y-2 flex-1">
                    {dayEvents.length === 0 ? (
                      <div className="text-[12px] text-slate-400 italic py-4 text-center">No events</div>
                    ) : (
                      dayEvents.map((ev) => {
                        const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                        const isCancelled = ev.status === "CANCELLED";
                        const isDraft = ev.status === "DRAFT";
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => {
                              setSelectedEvent(ev);
                              setDetailModalOpen(true);
                            }}
                            className={`w-full text-left p-2.5 rounded-xl border cursor-pointer transition-all space-y-1 ${
                              isCancelled
                                ? "bg-slate-100 border-slate-200 text-slate-400 line-through"
                                : isDraft
                                ? "bg-amber-50 border-dashed border-amber-400 text-amber-900"
                                : `${cfg.bg} ${cfg.border} ${cfg.text} hover:shadow-2xs`
                            }`}
                          >
                            <div className="text-[13px] font-bold leading-snug">{ev.title}</div>
                            <div className="text-[12px] opacity-85">
                              {ev.isAllDay ? "All-Day" : formatTimeIST(ev.startDate)}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AGENDA VIEW */}
      {!initialLoading && viewMode === "AGENDA" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#0B1528]">Chronological Agenda</h3>
              <p className="text-[12px] text-slate-500">
                {filteredEvents.length} event{filteredEvents.length === 1 ? "" : "s"} in active window
              </p>
            </div>
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
              {(["ALL", "UPCOMING"] as AgendaScope[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setAgendaScope(sc)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-semibold cursor-pointer ${
                    agendaScope === sc ? "bg-[#0B1528] text-white" : "text-slate-600 hover:text-[#0B1528]"
                  }`}
                >
                  {sc === "ALL" ? "All in Period" : "Upcoming Only"}
                </button>
              ))}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="py-14 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#1657D9] border border-blue-100 flex items-center justify-center mx-auto">
                <Icon name="calendar" className="w-6 h-6" />
              </div>
              <h4 className="text-[14px] font-bold text-[#0B1528]">No Academic Events Found</h4>
              <p className="text-[13px] text-slate-500 max-w-sm mx-auto">
                No scheduled events match your active period and filters.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {agendaGroupedEvents.map(([dateKey, groupEvents]) => (
                <div key={dateKey} className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 text-[#0B1528] text-[12px] font-bold uppercase tracking-wider border border-slate-200">
                      {formatDateLabelIST(`${dateKey}T00:00:00+05:30`)}
                    </span>
                    <div className="h-px bg-slate-200 flex-1" />
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-slate-50/30">
                    {groupEvents.map((ev) => {
                      const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                      const isCancelled = ev.status === "CANCELLED";
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setSelectedEvent(ev);
                            setDetailModalOpen(true);
                          }}
                          className="w-full text-left p-4 hover:bg-white transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-start gap-3">
                            <span className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${isCancelled ? "bg-slate-300" : cfg.dot}`} />
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`text-[14px] font-bold ${isCancelled ? "line-through text-slate-400" : "text-[#0B1528]"}`}>
                                  {ev.title}
                                </span>
                                {ev.status === "DRAFT" && (
                                  <span className="px-2 py-0.5 rounded-md text-[12px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    Draft
                                  </span>
                                )}
                                {isCancelled && (
                                  <span className="px-2 py-0.5 rounded-md text-[12px] font-bold bg-rose-50 text-[#D92534] border border-rose-200">
                                    Cancelled
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600">
                                <span className="inline-flex items-center gap-1">
                                  <Icon name="clock" className="w-3.5 h-3.5 text-slate-400" />
                                  {formatEventTiming(ev)}
                                </span>
                                {ev.location && (
                                  <span className="inline-flex items-center gap-1">
                                    <Icon name="building-storefront" className="w-3.5 h-3.5 text-slate-400" />
                                    {ev.location}
                                  </span>
                                )}
                                {ev.department && (
                                  <span className="px-2 py-0.5 rounded-md text-[12px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                    {ev.department.code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span className={`self-start sm:self-center shrink-0 px-3 py-1 rounded-lg text-[12px] font-bold border ${cfg.bg} ${cfg.text} ${cfg.border}`}>
                            {cfg.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REAL-DATA VISUAL INTELLIGENCE SUMMARY STRIP */}
      {!initialLoading && (
        <div ref={analyticsRef} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rpihm-glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-bold text-[#0B1528]">Events by Category</h3>
                <p className="text-[12px] text-slate-600">Click any category bar to filter</p>
              </div>
              {selectedEventType !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedEventType("ALL")}
                  className="text-[12px] font-semibold text-[#1657D9] hover:underline cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>
            {categoryBreakdown.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 py-6 text-center text-[13px] text-slate-500">
                No events recorded in this viewing window.
              </div>
            ) : (
              <div className="space-y-2.5 rpihm-tabular">
                {categoryBreakdown.map((item, idx) => {
                  const pct = Math.round((item.count / Math.max(1, events.length)) * 100);
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => setSelectedEventType(item.type)}
                      className="w-full text-left space-y-1 hover:bg-white/60 rounded-lg p-1 -mx-1 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-800">{item.cfg.label}</span>
                        <span className="text-slate-600">
                          <strong className="text-[#0B1528]">{item.count}</strong> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className="h-full rounded-full rpihm-grow-x"
                          style={{
                            width: analyticsGrown ? `${pct}%` : "0%",
                            backgroundColor: item.cfg.bar,
                            transitionDelay: `${idx * 130}ms`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rpihm-glass-panel rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-[14px] font-bold text-[#0B1528]">Monthly Distribution</h3>
              <p className="text-[12px] text-slate-600">Real event counts by IST month (click to jump)</p>
            </div>
            {monthlyDistribution.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 py-8 text-center text-[13px] text-slate-500">
                No monthly distribution data in this window.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${monthlyChart.w} ${monthlyChart.h}`}
                  className="w-full h-auto"
                  role="img"
                  aria-label="Monthly distribution of institutional events"
                >
                  <g transform={`translate(${monthlyChart.margin.left}, ${monthlyChart.margin.top})`}>
                    <line
                      x1={0}
                      y1={monthlyChart.plotH}
                      x2={monthlyChart.plotW}
                      y2={monthlyChart.plotH}
                      stroke="#CBD5E1"
                      strokeWidth="1"
                    />
                    {monthlyDistribution.map((d, idx) => {
                      const bx = monthlyChart.x(d.key) ?? 0;
                      const bw = monthlyChart.x.bandwidth();
                      const bh = monthlyChart.plotH - monthlyChart.y(d.count);
                      const isCurrentMonth =
                        currentDate.getFullYear() === d.year && currentDate.getMonth() === d.month;
                      return (
                        <g
                          key={d.key}
                          className="cursor-pointer"
                          onClick={() => {
                            setCurrentDate(new Date(d.year, d.month, 1));
                            setViewMode("MONTH");
                          }}
                        >
                          <rect
                            x={bx}
                            y={monthlyChart.plotH - bh}
                            width={bw}
                            height={Math.max(4, bh)}
                            rx={6}
                            fill={isCurrentMonth ? "#D92534" : "#1657D9"}
                            className="rpihm-grow-y"
                            style={{
                              transform: analyticsGrown ? "scaleY(1)" : "scaleY(0)",
                              opacity: analyticsGrown ? 0.92 : 0,
                              transitionDelay: `${idx * 140}ms`,
                            }}
                          />
                          <text
                            x={bx + bw / 2}
                            y={monthlyChart.plotH - bh - 6}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill="#0B1528"
                            className="transition-opacity duration-700"
                            style={{
                              fontVariantNumeric: "tabular-nums",
                              opacity: analyticsGrown ? 1 : 0,
                              transitionDelay: `${260 + idx * 140}ms`,
                            }}
                          >
                            {d.count}
                          </text>
                          <text
                            x={bx + bw / 2}
                            y={monthlyChart.plotH + 18}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="600"
                            fill={isCurrentMonth ? "#B91C28" : "#475569"}
                          >
                            {d.label}
                          </text>
                          <title>{`${d.label} ${d.year}: ${d.count} ${d.count === 1 ? "event" : "events"}`}</title>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
            )}
          </div>

          <div className="rpihm-glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-[14px] font-bold text-[#0B1528]">Window Snapshot</h3>
            <div className="grid grid-cols-3 gap-2 rpihm-tabular">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-center">
                <div className="text-xl font-bold font-serif text-emerald-800">{statusCounts.published}</div>
                <div className="text-[12px] text-emerald-700 font-medium">Confirmed</div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-center">
                <div className="text-xl font-bold font-serif text-amber-800">{statusCounts.draft}</div>
                <div className="text-[12px] text-amber-700 font-medium">Draft</div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-center">
                <div className="text-xl font-bold font-serif text-[#D92534]">{statusCounts.cancelled}</div>
                <div className="text-[12px] text-rose-700 font-medium">Cancelled</div>
              </div>
            </div>
            <p className="text-[12px] text-slate-600">
              Non-administrative roles view only confirmed events within their authorized departments.
            </p>
          </div>
        </div>
      )}

      {/* Modals */}
      <EventDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedEvent(null);
        }}
        event={selectedEvent}
        userRole={currentUserRole}
        onEventUpdated={() => void loadEvents()}
        onEdit={(ev) => {
          setEditingEvent(ev);
          setPreselectedDate(null);
          setFormModalOpen(true);
        }}
      />

      <EventFormModal
        isOpen={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingEvent(null);
          setPreselectedDate(null);
        }}
        onSaved={() => void loadEvents()}
        initialData={editingEvent}
        departments={departments}
        preselectedDate={preselectedDate}
      />
    </div>
  );
};
