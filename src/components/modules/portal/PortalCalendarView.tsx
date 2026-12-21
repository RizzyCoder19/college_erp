"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import {
  AcademicEventWithRelations,
  EventType,
} from "@/lib/dal/calendarRepository";
import { getCalendarEventsAction } from "@/lib/actions/calendar";
import { EventDetailModal } from "@/components/modules/calendar/EventDetailModal";

type CalendarViewMode = "MONTH" | "AGENDA";

interface PortalCalendarViewProps {
  userRole: "STUDENT_VIEWER" | "FACULTY_MEMBER";
  contextTitle?: string;
  contextSubtitle?: string;
  departmentName?: string | null;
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

function getISTDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatMonthYearIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateRangeIST(startDate: Date | string, endDate: Date | string, isAllDay: boolean): string {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isAllDay) {
    const startStr = getISTDateString(start);
    // Exclusive end: subtract 1 calendar day in IST to get final active day
    const [y, m, dNum] = getISTDateString(end).split("-").map(Number);
    const lastActive = new Date(Date.UTC(y, m - 1, dNum - 1));
    const ly = lastActive.getUTCFullYear();
    const lm = String(lastActive.getUTCMonth() + 1).padStart(2, "0");
    const ld = String(lastActive.getUTCDate()).padStart(2, "0");
    const finalDayStr = `${ly}-${lm}-${ld}`;

    if (startStr === finalDayStr) {
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(start);
    }

    const fmtStart = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    }).format(start);

    const fmtEnd = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(`${finalDayStr}T00:00:00.000+05:30`));

    return `${fmtStart} – ${fmtEnd}`;
  }

  const fmtStart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(start);

  const fmtEnd = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(end);

  return `${fmtStart} to ${fmtEnd}`;
}

export const PortalCalendarView: React.FC<PortalCalendarViewProps> = ({
  userRole,
  contextTitle = "Events & Academic Calendar",
  contextSubtitle = "Institutional master schedule of terms, examinations, holidays, and workshops.",
  departmentName,
}) => {
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>("MONTH");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [events, setEvents] = useState<AcademicEventWithRelations[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDay, setSelectedDay] = useState<string | null>(() => getISTDateString(new Date()));
  const [selectedEvent, setSelectedEvent] = useState<AcademicEventWithRelations | null>(null);

  // Compute viewing window for active month
  const { windowStart, windowEnd } = useMemo(() => {
    const istStr = getISTDateString(currentDate);
    const [y, m] = istStr.split("-").map(Number);

    // Expand window slightly before and after month to cover grid overlap
    const start = new Date(Date.UTC(y, m - 2, 20));
    const end = new Date(Date.UTC(y, m + 1, 10));

    return {
      windowStart: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}T00:00:00.000+05:30`,
      windowEnd: `${end.getUTCFullYear()}-${String(end.getUTCMonth() + 1).padStart(2, "0")}-${String(end.getUTCDate()).padStart(2, "0")}T00:00:00.000+05:30`,
    };
  }, [currentDate]);

  const fetchEvents = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getCalendarEventsAction({
        windowStart,
        windowEnd,
        eventType: selectedCategory !== "ALL" ? (selectedCategory as EventType) : undefined,
      });

      if (!res.success) {
        setError(res.error || "Failed to load calendar events.");
        setEvents([]);
      } else {
        setEvents(res.data || []);
      }
    } catch {
      setError("An unexpected network error occurred while loading calendar events.");
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  }, [windowStart, windowEnd, selectedCategory]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Client-side search filtering
  const filteredEvents = useMemo(() => {
    if (!searchQuery.trim()) return events;
    const q = searchQuery.toLowerCase().trim();
    return events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        ev.description?.toLowerCase().includes(q) ||
        ev.location?.toLowerCase().includes(q) ||
        ev.department?.name.toLowerCase().includes(q)
    );
  }, [events, searchQuery]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const total = filteredEvents.length;
    const holidays = filteredEvents.filter((e) => e.eventType === "HOLIDAY").length;
    const exams = filteredEvents.filter((e) => e.eventType === "EXAMINATION").length;
    const workshops = filteredEvents.filter(
      (e) => e.eventType === "CULINARY_WORKSHOP" || e.eventType === "GUEST_LECTURE"
    ).length;

    return { total, holidays, exams, workshops };
  }, [filteredEvents]);

  // Month navigation helpers
  const handlePrevMonth = () => {
    const [y, m, d] = getISTDateString(currentDate).split("-").map(Number);
    setCurrentDate(new Date(Date.UTC(y, m - 2, d)));
  };

  const handleNextMonth = () => {
    const [y, m, d] = getISTDateString(currentDate).split("-").map(Number);
    setCurrentDate(new Date(Date.UTC(y, m, d)));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
    setSelectedDay(getISTDateString(new Date()));
  };

  // Calendar Grid builder
  const calendarDays = useMemo(() => {
    const istStr = getISTDateString(currentDate);
    const [year, month] = istStr.split("-").map(Number);

    const firstDayOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const lastDayOfMonth = new Date(Date.UTC(year, month, 0));

    // Sunday = 0, Monday = 1, etc.
    let startDayOfWeek = firstDayOfMonth.getUTCDay();
    // Shift so Monday is 0, Sunday is 6
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

    const days: Array<{
      dateString: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      events: AcademicEventWithRelations[];
    }> = [];

    const todayStr = getISTDateString(new Date());

    // Padding days from previous month
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(year, month - 1, -i));
      const dateStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      days.push({
        dateString: dateStr,
        dayNumber: d.getUTCDate(),
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        events: [],
      });
    }

    // Days of current month
    const totalDaysInMonth = lastDayOfMonth.getUTCDate();
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      days.push({
        dateString: dateStr,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        events: [],
      });
    }

    // Trailing days to complete the 7-column grid
    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        const d = new Date(Date.UTC(year, month, i));
        const dateStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
        days.push({
          dateString: dateStr,
          dayNumber: d.getUTCDate(),
          isCurrentMonth: false,
          isToday: dateStr === todayStr,
          events: [],
        });
      }
    }

    // Map events to days (half-open intersection: event.startDate < dayEnd && event.endDate > dayStart)
    days.forEach((dayObj) => {
      const dayStart = new Date(`${dayObj.dateString}T00:00:00.000+05:30`);
      const dayEnd = new Date(`${dayObj.dateString}T23:59:59.999+05:30`);

      dayObj.events = filteredEvents.filter((ev) => {
        const evStart = new Date(ev.startDate);
        const evEnd = new Date(ev.endDate);
        return evStart <= dayEnd && evEnd > dayStart;
      });
    });

    return days;
  }, [currentDate, filteredEvents]);

  // Selected Day's events
  const selectedDayEvents = useMemo(() => {
    if (!selectedDay) return [];
    const target = calendarDays.find((d) => d.dateString === selectedDay);
    return target ? target.events : [];
  }, [selectedDay, calendarDays]);

  // Agenda list (chronologically sorted)
  const agendaEvents = useMemo(() => {
    return [...filteredEvents].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
  }, [filteredEvents]);

  return (
    <div className="space-y-6">
      {/* 1. Header Banner matching CampusOS Comfort styling */}
      <div className="bg-card-comfort rounded-2xl border border-comfort p-6 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-[#1657D9] flex items-center justify-center shrink-0 border border-blue-100">
              <Icon name="calendar" className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">{contextTitle}</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  READ-ONLY
                </span>
                {departmentName && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    {departmentName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">{contextSubtitle}</p>
            </div>
          </div>

          {/* View Mode Toggle Pill */}
          <div className="flex items-center space-x-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setViewMode("MONTH")}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "MONTH"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon name="calendar" className="w-3.5 h-3.5" />
              <span>Month Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("AGENDA")}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "AGENDA"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon name="clipboard-check" className="w-3.5 h-3.5" />
              <span>Upcoming Agenda</span>
            </button>
          </div>
        </div>

        {/* 2. Four Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              SCHEDULED EVENTS
            </span>
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1 block">
              {isLoading ? "–" : metrics.total}
            </span>
            <span className="text-[10px] text-slate-400">Total in current window</span>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
              CAMPUS HOLIDAYS
            </span>
            <span className="text-2xl font-extrabold text-emerald-900 tracking-tight mt-1 block">
              {isLoading ? "–" : metrics.holidays}
            </span>
            <span className="text-[10px] text-emerald-700/70">Institutional recesses</span>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200/80">
            <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block">
              EXAM WINDOWS
            </span>
            <span className="text-2xl font-extrabold text-rose-900 tracking-tight mt-1 block">
              {isLoading ? "–" : metrics.exams}
            </span>
            <span className="text-[10px] text-rose-700/70">Evaluations & finals</span>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80">
            <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block">
              WORKSHOPS & LECTURES
            </span>
            <span className="text-2xl font-extrabold text-blue-900 tracking-tight mt-1 block">
              {isLoading ? "–" : metrics.workshops}
            </span>
            <span className="text-[10px] text-blue-700/70">Labs, culinary, & guests</span>
          </div>
        </div>
      </div>

      {/* 3. Controls & Filter Bar */}
      <div className="bg-card-comfort rounded-xl border border-comfort p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Month Navigator */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              aria-label="Previous month"
            >
              <Icon name="chevron-left" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              aria-label="Next month"
            >
              <Icon name="chevron-right" className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-800 ml-2">
              {formatMonthYearIST(currentDate)}
            </span>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Icon
              name="search"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events, topics, labs..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pt-2 border-t border-slate-100 no-scrollbar">
          {EVENT_TYPE_OPTIONS.map((opt) => {
            const isActive = selectedCategory === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSelectedCategory(opt.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white font-semibold shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Main Body: Month Grid or Agenda List */}
      {error ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-rose-200 shadow-2xs">
          <div className="h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
            <Icon name="shield-alert" className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Failed to load calendar events</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={fetchEvents}
            className="mt-4 px-4 py-2 rounded-xl bg-[#1657D9] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="bg-card-comfort rounded-2xl border border-comfort p-12 text-center shadow-2xs">
          <div className="inline-flex items-center space-x-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-[#1657D9] animate-pulse"></span>
            <span>Loading scheduled events and institutional deadlines...</span>
          </div>
        </div>
      ) : viewMode === "MONTH" ? (
        /* ==================== MONTH GRID VIEW ==================== */
        <div className="space-y-4">
          <div className="bg-card-comfort rounded-2xl border border-comfort overflow-hidden shadow-2xs">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-center text-xs font-bold text-slate-600">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((dayName) => (
                <div key={dayName} className="py-2.5">
                  {dayName}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {calendarDays.map((day) => {
                const isSelected = selectedDay === day.dateString;
                return (
                  <div
                    key={day.dateString}
                    onClick={() => setSelectedDay(day.dateString)}
                    className={`min-h-[96px] sm:min-h-[115px] p-2 flex flex-col justify-between transition-colors cursor-pointer ${
                      day.isCurrentMonth ? "bg-white" : "bg-slate-50/50 text-slate-400"
                    } ${isSelected ? "ring-2 ring-inset ring-[#1657D9] bg-blue-50/20" : "hover:bg-slate-50/70"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold inline-flex items-center justify-center h-6 w-6 rounded-full ${
                          day.isToday
                            ? "bg-[#1657D9] text-white shadow-2xs"
                            : isSelected
                            ? "bg-slate-800 text-white"
                            : day.isCurrentMonth
                            ? "text-slate-800"
                            : "text-slate-400"
                        }`}
                      >
                        {day.dayNumber}
                      </span>

                      {day.events.length > 0 && (
                        <span className="text-[10px] font-mono text-slate-400 font-semibold sm:hidden">
                          {day.events.length}
                        </span>
                      )}
                    </div>

                    {/* Event chips */}
                    <div className="mt-1 space-y-1 flex-1 overflow-hidden">
                      {day.events.slice(0, 3).map((ev) => {
                        const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEvent(ev);
                            }}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate flex items-center space-x-1 border ${cfg.bg} ${cfg.text} ${cfg.border} hover:opacity-90 transition-opacity`}
                            title={ev.title}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
                            <span className="truncate">{ev.title}</span>
                          </button>
                        );
                      })}
                      {day.events.length > 3 && (
                        <span className="text-[9px] text-slate-500 font-semibold block pl-1">
                          +{day.events.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Agenda Drawer / Card */}
          {selectedDay && (
            <div className="bg-card-comfort rounded-2xl border border-comfort p-5 shadow-2xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <Icon name="calendar" className="w-4 h-4 text-[#1657D9]" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Events on{" "}
                    {new Intl.DateTimeFormat("en-IN", {
                      timeZone: "Asia/Kolkata",
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }).format(new Date(`${selectedDay}T00:00:00.000+05:30`))}
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "event" : "events"}
                </span>
              </div>

              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No academic events, holidays, or examination windows scheduled on this date.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                  {selectedDayEvents.map((ev) => {
                    const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
                    return (
                      <div
                        key={ev.id}
                        onClick={() => setSelectedEvent(ev)}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${cfg.bg} ${cfg.text} ${cfg.border}`}
                            >
                              {cfg.label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {ev.targetAudience === "CAMPUS_WIDE"
                                ? "Campus-Wide"
                                : ev.department?.code || "Department"}
                            </span>
                          </div>
                          <h4 className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">
                            {ev.title}
                          </h4>
                          {ev.location && (
                            <p className="text-[11px] text-slate-500 mt-1 flex items-center space-x-1">
                              <span>📍</span>
                              <span className="truncate">{ev.location}</span>
                            </p>
                          )}
                        </div>
                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium">
                            {formatDateRangeIST(ev.startDate, ev.endDate, ev.isAllDay)}
                          </span>
                          <span className="text-blue-600 font-semibold hover:underline">
                            Details →
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ==================== UPCOMING AGENDA VIEW ==================== */
        <div className="space-y-3">
          {agendaEvents.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <div className="h-12 w-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Icon name="calendar" className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">No scheduled events found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No events match your current category and search filters for this academic window.
              </p>
            </div>
          ) : (
            agendaEvents.map((ev) => {
              const cfg = EVENT_TYPE_CONFIG[ev.eventType] || EVENT_TYPE_CONFIG.OTHER;
              return (
                <div
                  key={ev.id}
                  onClick={() => setSelectedEvent(ev)}
                  className="bg-card-comfort rounded-xl border border-comfort p-4 hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start space-x-3.5">
                    <div
                      className={`h-11 w-11 rounded-xl flex flex-col items-center justify-center shrink-0 border ${cfg.bg} ${cfg.border} ${cfg.text}`}
                    >
                      <span className="text-[9px] font-extrabold uppercase tracking-wider">
                        {new Intl.DateTimeFormat("en-IN", {
                          timeZone: "Asia/Kolkata",
                          month: "short",
                        }).format(new Date(ev.startDate))}
                      </span>
                      <span className="text-sm font-black leading-tight">
                        {new Intl.DateTimeFormat("en-IN", {
                          timeZone: "Asia/Kolkata",
                          day: "numeric",
                        }).format(new Date(ev.startDate))}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${cfg.bg} ${cfg.text} ${cfg.border}`}
                        >
                          {cfg.label}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {ev.targetAudience === "CAMPUS_WIDE"
                            ? "Campus-Wide"
                            : `Dept: ${ev.department?.name || ev.departmentId}`}
                        </span>
                        {ev.isAllDay && (
                          <span className="text-[10px] font-mono text-slate-400">All-Day</span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 mt-1.5">{ev.title}</h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                        <span>🗓️ {formatDateRangeIST(ev.startDate, ev.endDate, ev.isAllDay)}</span>
                        {ev.location && <span>📍 {ev.location}</span>}
                      </div>

                      {ev.description && (
                        <p className="text-xs text-slate-600 mt-2 line-clamp-2 max-w-2xl">
                          {ev.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end shrink-0">
                    <button
                      type="button"
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      View Details →
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. Read-Only Event Detail Modal */}
      <EventDetailModal
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        event={selectedEvent}
        userRole={userRole}
        readOnly={true}
      />
    </div>
  );
};
