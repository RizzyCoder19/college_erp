"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Icon } from "@/components/common/Icon";
import { getCurrentUserAction } from "@/lib/actions/auth";
import { getNoticeAudienceOptionsAction } from "@/lib/actions/notices";
import {
  AcademicEventWithRelations,
  EventType,
} from "@/lib/dal/calendarRepository";
import {
  getCalendarEventsAction,
} from "@/lib/actions/calendar";
import { EventDetailModal } from "./EventDetailModal";
import { EventFormModal } from "./EventFormModal";

type CalendarViewMode = "MONTH" | "AGENDA";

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

/**
 * High-contrast, dignified color palette aligned with CampusOS design tokens
 */
const EVENT_TYPE_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string; dot: string; lightBg: string }
> = {
  ACADEMIC_TERM: {
    label: "Term Window",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-200",
    dot: "bg-purple-600",
    lightBg: "bg-purple-500/10",
  },
  HOLIDAY: {
    label: "Holiday",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    dot: "bg-emerald-600",
    lightBg: "bg-emerald-500/10",
  },
  EXAMINATION: {
    label: "Examination",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
    dot: "bg-rose-600",
    lightBg: "bg-rose-500/10",
  },
  CULINARY_WORKSHOP: {
    label: "Culinary Workshop",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-200",
    dot: "bg-blue-600",
    lightBg: "bg-blue-500/10",
  },
  GUEST_LECTURE: {
    label: "Masterclass",
    bg: "bg-sky-50",
    text: "text-sky-800",
    border: "border-sky-200",
    dot: "bg-sky-600",
    lightBg: "bg-sky-500/10",
  },
  INSTITUTIONAL_EVENT: {
    label: "Institutional Event",
    bg: "bg-indigo-50",
    text: "text-indigo-800",
    border: "border-indigo-200",
    dot: "bg-indigo-600",
    lightBg: "bg-indigo-500/10",
  },
  SPORTS_CULTURAL: {
    label: "Sports & Cultural",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    dot: "bg-amber-600",
    lightBg: "bg-amber-500/10",
  },
  OTHER: {
    label: "Event",
    bg: "bg-slate-50",
    text: "text-slate-800",
    border: "border-slate-200",
    dot: "bg-slate-600",
    lightBg: "bg-slate-500/10",
  },
};

/**
 * Formats date as YYYY-MM-DD in Asia/Kolkata
 */
function getISTDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Format month header in Asia/Kolkata
 */
function formatMonthYearIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Format full date label in Asia/Kolkata
 */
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

/**
 * Format time in Asia/Kolkata
 */
function formatTimeIST(dateStr: Date | string): string {
  const d = new Date(dateStr);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export const CalendarView: React.FC = () => {
  const [currentUserRole, setCurrentUserRole] = useState<string>("STUDENT");
  const [viewMode, setViewMode] = useState<CalendarViewMode>("MONTH");
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);

  // Navigation State (defaults to current date in IST)
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  // Filter State
  const [selectedEventType, setSelectedEventType] = useState<string>("ALL");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Data State
  const [events, setEvents] = useState<AcademicEventWithRelations[]>([]);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Modals State
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AcademicEventWithRelations | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEventWithRelations | null>(null);
  const [preselectedDate, setPreselectedDate] = useState<Date | null>(null);

  // Request race condition guard
  const requestIdRef = useRef(0);

  const isAdmin = currentUserRole === "SYSTEM_ADMIN" || currentUserRole === "ACADEMIC_ADMIN";

  // Load user role and department options once on mount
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

  // Compute Calendar Month Grid (42 cells: 6 rows of 7 days, Monday to Sunday)
  const monthGridDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstOfMonth = new Date(year, month, 1);
    const startDayOfWeek = firstOfMonth.getDay();
    // Monday is 1, Sunday is 0 -> map Sunday to 6, otherwise subtract 1
    const monOffset = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

    const gridStart = new Date(year, month, 1 - monOffset);

    const cells: Array<{
      date: Date;
      dateStr: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      dayNumber: number;
      dayOfWeek: number;
    }> = [];

    const todayStr = getISTDateString(new Date());

    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const dateStr = getISTDateString(cellDate);
      cells.push({
        date: cellDate,
        dateStr,
        isCurrentMonth: cellDate.getMonth() === month,
        isToday: dateStr === todayStr,
        dayNumber: cellDate.getDate(),
        dayOfWeek: cellDate.getDay(),
      });
    }

    return cells;
  }, [currentDate]);

  // Window Start & End for API queries
  const queryWindow = useMemo(() => {
    const firstCell = monthGridDays[0];
    const lastCell = monthGridDays[monthGridDays.length - 1];

    const windowStart = `${firstCell.dateStr}T00:00:00+05:30`;
    const [y, m, d] = lastCell.dateStr.split("-").map(Number);
    const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
    const nextDayStr = `${nextDay.getUTCFullYear()}-${String(nextDay.getUTCMonth() + 1).padStart(2, "0")}-${String(nextDay.getUTCDate()).padStart(2, "0")}`;
    const windowEnd = `${nextDayStr}T00:00:00+05:30`;

    return { windowStart, windowEnd };
  }, [monthGridDays]);

  // Fetch events for active window with race condition protection
  const loadEvents = useCallback(async () => {
    const thisRequestId = ++requestIdRef.current;
    setIsRefreshing(true);
    setServerError(null);

    try {
      const res = await getCalendarEventsAction({
        windowStart: queryWindow.windowStart,
        windowEnd: queryWindow.windowEnd,
        departmentId: selectedDepartmentId !== "ALL" ? selectedDepartmentId : undefined,
        eventType: selectedEventType !== "ALL" ? (selectedEventType as EventType) : undefined,
      });

      // Avoid race conditions: only update state if this is the newest request
      if (thisRequestId !== requestIdRef.current) return;

      if (res.success && res.data) {
        setEvents(res.data);
        setServerError(null);
      } else {
        setServerError(res.error || "The institutional calendar schedule could not be retrieved.");
      }
    } catch (err: unknown) {
      if (thisRequestId !== requestIdRef.current) return;
      setServerError(
        err instanceof Error
          ? err.message
          : "An unexpected network or communication error occurred."
      );
    } finally {
      if (thisRequestId === requestIdRef.current) {
        setInitialLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [queryWindow, selectedDepartmentId, selectedEventType]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Filter events in memory by search query
  const filteredEvents = useMemo(() => {
    if (!searchQuery.trim()) return events;
    const q = searchQuery.toLowerCase();
    return events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.description && e.description.toLowerCase().includes(q)) ||
        (e.location && e.location.toLowerCase().includes(q)) ||
        (e.department && e.department.name.toLowerCase().includes(q))
    );
  }, [events, searchQuery]);

  // Check if an event intersects a given calendar day [dateStr 00:00, dateStr+1 00:00)
  const isEventOnDay = (event: AcademicEventWithRelations, dateStr: string) => {
    const dayStartIso = `${dateStr}T00:00:00+05:30`;
    const [y, m, d] = dateStr.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const nextStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
    const dayEndIso = `${nextStr}T00:00:00+05:30`;

    const eventStart = new Date(event.startDate).getTime();
    const eventEnd = new Date(event.endDate).getTime();
    const cellStart = new Date(dayStartIso).getTime();
    const cellEnd = new Date(dayEndIso).getTime();

    return cellStart < eventEnd && cellEnd > eventStart;
  };

  // Month navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Metrics summary
  const metrics = useMemo(() => {
    if (serverError) {
      return { total: "—", exams: "—", workshops: "—", holidays: "—", unavailable: true };
    }
    const total = events.length;
    const exams = events.filter((e) => e.eventType === "EXAMINATION").length;
    const workshops = events.filter(
      (e) => e.eventType === "CULINARY_WORKSHOP" || e.eventType === "GUEST_LECTURE"
    ).length;
    const holidays = events.filter((e) => e.eventType === "HOLIDAY").length;

    return { total, exams, workshops, holidays, unavailable: false };
  }, [events, serverError]);

  // Group events by date for Agenda view
  const agendaGroupedEvents = useMemo(() => {
    const groups: Record<string, AcademicEventWithRelations[]> = {};

    filteredEvents.forEach((ev) => {
      const dateKey = getISTDateString(new Date(ev.startDate));
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(ev);
    });

    // Sort date keys chronologically
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredEvents]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 1. Page Header (Dark Navy #0B1528 with Editorial Institutional Hierarchy) */}
      <div className="bg-[#0B1528] rounded-2xl p-6 sm:p-7 text-white shadow-xl border border-[#16243E] relative overflow-hidden">
        {/* Subtle royal blue ambient accent */}
        <div className="absolute right-0 top-0 bottom-0 w-96 bg-gradient-to-l from-[#1657D9]/20 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center space-x-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#1657D9] flex items-center justify-center font-bold text-white shadow-lg ring-1 ring-white/10 shrink-0">
                <Icon name="calendar" className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
                  Academic Calendar & Institutional Scheduling
                </h1>
                <p className="text-xs sm:text-sm text-slate-300/80 font-medium">
                  RPIHM Official Master Schedule • Academic Terms, Practical Labs, Exams & Ceremonies
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-3 self-start md:self-center">
            {/* View Mode Toggle */}
            <div
              role="group"
              aria-label="Calendar view mode"
              className="flex items-center bg-slate-900/90 p-1 rounded-xl border border-slate-700/80 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setViewMode("MONTH")}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "MONTH"
                    ? "bg-[#1657D9] text-white shadow-xs font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Month Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("AGENDA")}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "AGENDA"
                    ? "bg-[#1657D9] text-white shadow-xs font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Agenda List
              </button>
            </div>

            {/* Schedule Event Button (Admin only) */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setPreselectedDate(null);
                  setFormModalOpen(true);
                }}
                className="px-4 py-2 bg-[#1657D9] hover:bg-[#1346af] active:scale-98 text-white text-xs font-bold rounded-xl shadow-md hover:shadow-lg flex items-center space-x-2 transition-all cursor-pointer ring-1 ring-white/20 focus:outline-hidden focus:ring-2 focus:ring-white"
              >
                <Icon name="plus" className="w-4 h-4" />
                <span>Schedule Event</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. Summary Metrics Bar (Category-differentiated with clear loading & error states) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6 pt-5 border-t border-slate-800/80 text-xs">
          {/* Total Events */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
            <div>
              <span className="text-slate-400 block text-[11px] font-semibold uppercase tracking-wider">
                Scheduled Events
              </span>
              <div className="mt-0.5">
                {initialLoading ? (
                  <div className="h-6 w-12 bg-slate-800 rounded animate-pulse" />
                ) : (
                  <span className="text-xl font-extrabold text-white tracking-tight">
                    {metrics.total}
                  </span>
                )}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-[#1657D9] border border-blue-500/20 flex items-center justify-center shrink-0">
              <Icon name="calendar" className="w-4 h-4" />
            </div>
          </div>

          {/* Exams */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
            <div>
              <span className="text-rose-300/80 block text-[11px] font-semibold uppercase tracking-wider">
                Exam Windows
              </span>
              <div className="mt-0.5">
                {initialLoading ? (
                  <div className="h-6 w-12 bg-slate-800 rounded animate-pulse" />
                ) : (
                  <span className="text-xl font-extrabold text-rose-300 tracking-tight">
                    {metrics.exams}
                  </span>
                )}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
              <Icon name="document-text" className="w-4 h-4" />
            </div>
          </div>

          {/* Culinary Workshops & Masterclasses */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
            <div>
              <span className="text-blue-300/80 block text-[11px] font-semibold uppercase tracking-wider">
                Workshops & Lectures
              </span>
              <div className="mt-0.5">
                {initialLoading ? (
                  <div className="h-6 w-12 bg-slate-800 rounded animate-pulse" />
                ) : (
                  <span className="text-xl font-extrabold text-blue-300 tracking-tight">
                    {metrics.workshops}
                  </span>
                )}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
              <Icon name="academic-cap" className="w-4 h-4" />
            </div>
          </div>

          {/* Institutional Holidays */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
            <div>
              <span className="text-emerald-300/80 block text-[11px] font-semibold uppercase tracking-wider">
                Campus Holidays
              </span>
              <div className="mt-0.5">
                {initialLoading ? (
                  <div className="h-6 w-12 bg-slate-800 rounded animate-pulse" />
                ) : (
                  <span className="text-xl font-extrabold text-emerald-300 tracking-tight">
                    {metrics.holidays}
                  </span>
                )}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Icon name="building-storefront" className="w-4 h-4" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Controls & Navigation Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Month Navigation */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
              aria-label="Previous month"
            >
              <Icon name="chevron-left" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="px-3 py-1 text-xs font-bold hover:bg-white text-slate-700 rounded-lg transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
              aria-label="Next month"
            >
              <Icon name="chevron-right" className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-base font-bold text-slate-900 min-w-[170px] font-sans tracking-tight">
            {formatMonthYearIST(currentDate)}
          </h2>
        </div>

        {/* Filters and Search Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative">
            <Icon
              name="magnifying-glass"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search schedule..."
              className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] w-40 sm:w-48 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <Icon name="x-mark" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <select
            value={selectedEventType}
            onChange={(e) => setSelectedEventType(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-all cursor-pointer"
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Department Dropdown */}
          <select
            value={selectedDepartmentId}
            onChange={(e) => setSelectedDepartmentId(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 focus:border-[#1657D9] transition-all cursor-pointer"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} • {d.name}
              </option>
            ))}
          </select>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={loadEvents}
            disabled={isRefreshing}
            className="p-2 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
            title="Refresh schedule"
            aria-label="Refresh calendar"
          >
            <Icon name="arrow-path" className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#1657D9]" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4. Error State with Explicit Retry Action */}
      {serverError && (
        <div
          role="alert"
          className="p-4 sm:p-5 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-900 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200"
        >
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
              <Icon name="exclamation-triangle" className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-rose-900">
                Unable to Load Academic Schedule
              </h3>
              <p className="text-xs text-rose-700 mt-0.5 leading-relaxed">
                {serverError}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadEvents}
            disabled={isRefreshing}
            className="px-4 py-2 bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer self-start sm:self-center shrink-0 focus:outline-hidden focus:ring-2 focus:ring-rose-500"
          >
            <Icon name="arrow-path" className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Retry Query</span>
          </button>
        </div>
      )}

      {/* 5. Skeleton Loading State (Prevents layout shift) */}
      {initialLoading && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden animate-pulse">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 py-3 text-center text-xs font-semibold text-slate-400">
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
            <div>Sun</div>
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="min-h-[110px] p-2 bg-slate-50/30 flex flex-col justify-between">
                <div className="w-5 h-5 rounded-full bg-slate-200" />
                <div className="space-y-1.5">
                  <div className="h-3 w-3/4 bg-slate-200 rounded" />
                  <div className="h-3 w-1/2 bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. View Content: MONTH Grid */}
      {!initialLoading && viewMode === "MONTH" && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-center text-xs font-bold text-slate-700 py-3 tracking-wide">
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div className="text-slate-600 bg-slate-100/50">Sat</div>
            <div className="text-rose-700 bg-rose-50/30">Sun</div>
          </div>

          {/* 42-day Calendar Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {monthGridDays.map((cell) => {
              const dayEvents = filteredEvents.filter((ev) => isEventOnDay(ev, cell.dateStr));
              const isNonMonth = !cell.isCurrentMonth;
              const isSunday = cell.dayOfWeek === 0;
              const isSaturday = cell.dayOfWeek === 6;

              return (
                <div
                  key={cell.dateStr}
                  className={`min-h-[115px] sm:min-h-[130px] p-2 flex flex-col justify-between transition-colors group relative ${
                    isNonMonth
                      ? "bg-slate-50/50 text-slate-400"
                      : isSunday
                      ? "bg-rose-50/10 text-slate-800"
                      : isSaturday
                      ? "bg-slate-50/20 text-slate-800"
                      : "bg-white text-slate-800"
                  } ${cell.isToday ? "ring-2 ring-inset ring-[#1657D9] bg-blue-50/20" : ""}`}
                >
                  {/* Cell Top Header (Date Number & Quick Schedule Button) */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                        cell.isToday
                          ? "bg-[#1657D9] text-white shadow-xs"
                          : isNonMonth
                          ? "text-slate-400"
                          : isSunday
                          ? "text-rose-700"
                          : "text-slate-700"
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(null);
                          setPreselectedDate(cell.date);
                          setFormModalOpen(true);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-[#1657D9] hover:bg-blue-50 rounded-lg transition-all cursor-pointer focus:outline-hidden"
                        title={`Schedule event on ${cell.dateStr}`}
                        aria-label={`Schedule event on ${cell.dateStr}`}
                      >
                        <Icon name="plus" className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Event Badges List */}
                  <div className="space-y-1 flex-1 overflow-y-auto max-h-[85px] pr-0.5">
                    {dayEvents.slice(0, 3).map((ev) => {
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
                          className={`w-full text-left px-2 py-1 rounded-lg text-[11px] truncate block border transition-all cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-[#1657D9] ${
                            isCancelled
                              ? "bg-slate-100 text-slate-400 border-slate-200 line-through"
                              : `${cfg.bg} ${cfg.text} ${cfg.border} hover:shadow-2xs hover:brightness-95`
                          }`}
                          title={`${ev.title}${ev.isAllDay ? " (All-day)" : ` (${formatTimeIST(ev.startDate)})`}`}
                        >
                          <span className="font-bold">{ev.title}</span>
                          {!ev.isAllDay && (
                            <span className="text-[10px] opacity-80 ml-1 font-normal">
                              {formatTimeIST(ev.startDate)}
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {dayEvents.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          // Switch to Agenda view filtered on this day
                          setViewMode("AGENDA");
                        }}
                        className="text-[10px] text-[#1657D9] hover:underline font-bold pl-1 pt-0.5 block cursor-pointer"
                      >
                        +{dayEvents.length - 3} more events
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. View Content: AGENDA View (Chronological grouping) */}
      {!initialLoading && viewMode === "AGENDA" && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Chronological Schedule
              </h3>
              <p className="text-xs text-slate-500">
                {filteredEvents.length} event{filteredEvents.length === 1 ? "" : "s"} scheduled in active view
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setPreselectedDate(null);
                  setFormModalOpen(true);
                }}
                className="px-3.5 py-1.5 bg-[#1657D9] hover:bg-[#1346af] text-white text-xs font-bold rounded-xl shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer"
              >
                <Icon name="plus" className="w-3.5 h-3.5" />
                <span>New Event</span>
              </button>
            )}
          </div>

          {filteredEvents.length === 0 ? (
            /* Distinct Deliberate Empty State */
            <div className="text-center py-16 px-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#1657D9] border border-blue-100 flex items-center justify-center mx-auto mb-3 shadow-2xs">
                <Icon name="calendar" className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 tracking-tight">
                No Academic Events Found
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
                There are no examinations, term milestones, culinary workshops, or holidays matching the active criteria.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setPreselectedDate(null);
                    setFormModalOpen(true);
                  }}
                  className="mt-4 px-4 py-2 bg-[#1657D9] hover:bg-[#1346af] text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center space-x-1.5 transition-all cursor-pointer"
                >
                  <Icon name="plus" className="w-4 h-4" />
                  <span>Schedule First Event</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {agendaGroupedEvents.map(([dateKey, groupEvents]) => (
                <div key={dateKey} className="space-y-3">
                  {/* Date Heading Pill */}
                  <div className="flex items-center space-x-2">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider border border-slate-200">
                      {formatDateLabelIST(`${dateKey}T00:00:00+05:30`)}
                    </span>
                    <div className="h-px bg-slate-200 flex-1" />
                  </div>

                  {/* Events on this date */}
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-slate-50/30">
                    {groupEvents.map((ev) => {
                      const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                      const isCancelled = ev.status === "CANCELLED";

                      return (
                        <div
                          key={ev.id}
                          onClick={() => {
                            setSelectedEvent(ev);
                            setDetailModalOpen(true);
                          }}
                          className="p-4 hover:bg-white transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                        >
                          <div className="flex items-start space-x-3.5">
                            <div className={`w-3 h-3 rounded-full mt-1 ${cfg.dot} shrink-0 ring-4 ring-white shadow-xs`} />
                            <div>
                              <div className="flex items-center space-x-2.5">
                                <h4
                                  className={`text-sm font-bold tracking-tight group-hover:text-[#1657D9] transition-colors ${
                                    isCancelled ? "text-slate-400 line-through" : "text-slate-900"
                                  }`}
                                >
                                  {ev.title}
                                </h4>
                                {isCancelled && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    Cancelled
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 mt-1">
                                <span className="flex items-center space-x-1 font-medium">
                                  <Icon name="clock" className="w-3.5 h-3.5 text-slate-400" />
                                  <span>
                                    {ev.isAllDay
                                      ? (() => {
                                          const startStr = getISTDateString(new Date(ev.startDate));
                                          const [ey, em, ed] = getISTDateString(new Date(ev.endDate)).split("-").map(Number);
                                          const inclusiveEnd = new Date(Date.UTC(ey, em - 1, ed - 1));
                                          const endStr = `${inclusiveEnd.getUTCFullYear()}-${String(inclusiveEnd.getUTCMonth() + 1).padStart(2, "0")}-${String(inclusiveEnd.getUTCDate()).padStart(2, "0")}`;
                                          if (startStr === endStr) {
                                            return "All-Day Event";
                                          }
                                          return `${formatDateLabelIST(`${startStr}T00:00:00+05:30`)} – ${formatDateLabelIST(`${endStr}T00:00:00+05:30`)} (All-Day)`;
                                        })()
                                      : `${formatTimeIST(ev.startDate)} – ${formatTimeIST(ev.endDate)}`}
                                  </span>
                                </span>

                                {ev.location && (
                                  <span className="flex items-center space-x-1">
                                    <Icon name="building-storefront" className="w-3.5 h-3.5 text-slate-400" />
                                    <span>{ev.location}</span>
                                  </span>
                                )}

                                {ev.department && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {ev.department.code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2 self-start sm:self-center shrink-0">
                            <span
                              className={`px-3 py-1 rounded-lg text-xs font-bold border ${cfg.bg} ${cfg.text} ${cfg.border}`}
                            >
                              {cfg.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. Event Detail Modal */}
      <EventDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedEvent(null);
        }}
        event={selectedEvent}
        userRole={currentUserRole}
        onEventUpdated={loadEvents}
        onEdit={(eventToEdit) => {
          setEditingEvent(eventToEdit);
          setPreselectedDate(null);
          setFormModalOpen(true);
        }}
      />

      {/* 9. Event Form Modal (Create / Edit) */}
      <EventFormModal
        isOpen={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingEvent(null);
          setPreselectedDate(null);
        }}
        onSaved={loadEvents}
        initialData={editingEvent}
        departments={departments}
        preselectedDate={preselectedDate}
      />
    </div>
  );
};
