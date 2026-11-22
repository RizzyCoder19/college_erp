"use client";

import React, { useState, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { FacultyTimetableEntryDTO } from "@/lib/actions/portalFaculty";
import {
  computeGridTimeBounds,
  computeDaySlotLayout,
  TimetableCardItem,
  PositionedTimetableSlot,
} from "@/components/modules/attendance/timetableLayout";

export interface FacultyWeeklyTimetableMatrixProps {
  timetable: FacultyTimetableEntryDTO[] | null;
  isLoading: boolean;
  error: string | null;
  onRefresh?: () => void;
  onLaunchAttendance?: (entry: FacultyTimetableEntryDTO, campusDate?: string) => void;
  onInitiateAttendance?: (entry: FacultyTimetableEntryDTO, campusDate?: string) => void;
}

export const ALL_DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;

export interface CampusDayRef {
  campusWeekday: string;
  campusDateString: string;
  isAcademicDay: boolean;
}

/**
 * Pure helper: Computes campus-local calendar date and weekday in Asia/Kolkata.
 * Ensures the matrix attendance shortcut strictly derives date from the campus timezone.
 */
export function getCampusDateAndDay(dateInput: Date | string | number = new Date()): CampusDayRef {
  const d = typeof dateInput === "object" && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    throw new RangeError("Invalid time value passed to getCampusDateAndDay");
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(d);
  let weekdayStr = "";
  let year = "";
  let month = "";
  let day = "";

  for (const part of parts) {
    if (part.type === "weekday") weekdayStr = part.value.toUpperCase();
    if (part.type === "year") year = part.value;
    if (part.type === "month") month = part.value;
    if (part.type === "day") day = part.value;
  }

  const isAcademicDay = (ALL_DAYS as readonly string[]).includes(weekdayStr);

  return {
    campusWeekday: weekdayStr,
    campusDateString: `${year}-${month}-${day}`,
    isAcademicDay,
  };
}

export function mapFacultyEntryToCardItem(e: FacultyTimetableEntryDTO): TimetableCardItem {
  return {
    id: e.id,
    dayOfWeek: e.dayOfWeek,
    startTime: e.startTime,
    endTime: e.endTime,
    room: e.room,
    sessionType: e.sessionType || "THEORY",
    subjectId: e.subjectId,
    teachingAssignmentId: e.teachingAssignmentId,
    subject: {
      id: e.subjectId,
      code: e.subjectCode,
      title: e.subjectTitle,
    },
    division: {
      name: e.divisionName || "Cohort-Wide",
    },
    isCancelled: e.status === "CANCELLED",
  };
}

export const FacultyWeeklyTimetableMatrix: React.FC<FacultyWeeklyTimetableMatrixProps> = ({
  timetable,
  isLoading,
  error,
  onRefresh,
  onLaunchAttendance,
  onInitiateAttendance,
}) => {
  const [viewMode, setViewMode] = useState<"matrix" | "list">("matrix");
  const [dayFilter, setDayFilter] = useState<string>("ALL");

  const handleLaunch = onLaunchAttendance || onInitiateAttendance;
  const campusRef = useMemo(() => getCampusDateAndDay(), []);

  // Filter out any cancelled slots defensively
  const activeEntries = useMemo(() => {
    if (!timetable || !Array.isArray(timetable)) return [];
    return timetable.filter((e) => e.status !== "CANCELLED");
  }, [timetable]);

  // Convert FacultyTimetableEntryDTO to TimetableCardItem for layout math
  const cardItems = useMemo<TimetableCardItem[]>(() => {
    return activeEntries.map(mapFacultyEntryToCardItem);
  }, [activeEntries]);

  // Filtered entries by day
  const filteredCardItems = useMemo(() => {
    return cardItems.filter((t) => dayFilter === "ALL" || t.dayOfWeek === dayFilter);
  }, [cardItems, dayFilter]);

  // Dynamic Grid Bounds
  const timeBounds = useMemo(() => {
    return computeGridTimeBounds(filteredCardItems, 480, 1080);
  }, [filteredCardItems]);

  const displayDays = useMemo(() => {
    if (dayFilter !== "ALL" && (ALL_DAYS as readonly string[]).includes(dayFilter)) {
      return [dayFilter];
    }
    return ALL_DAYS;
  }, [dayFilter]);

  const pxPerMinute = 1.25; // 75px per hour
  const totalGridHeightPx = timeBounds.totalMinutes * pxPerMinute;

  // Day layouts with side-by-side overlap resolution
  const dayLayouts = useMemo(() => {
    const map = new Map<string, PositionedTimetableSlot[]>();
    for (const day of displayDays) {
      const daySlots = filteredCardItems.filter((e) => e.dayOfWeek === day);
      const layout = computeDaySlotLayout(daySlots, timeBounds.startMinutes, pxPerMinute);
      map.set(day, layout);
    }
    return map;
  }, [displayDays, filteredCardItems, timeBounds.startMinutes, pxPerMinute]);

  function getSessionTheme(sessionType: string) {
    switch (sessionType) {
      case "PRACTICAL_LAB":
      case "PRACTICAL_KITCHEN":
        return {
          card: "bg-emerald-50/95 border-emerald-300 text-emerald-950 hover:border-emerald-500",
          badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
          timeBadge: "bg-emerald-200/70 text-emerald-900",
          borderAccent: "border-l-4 border-l-emerald-600",
        };
      case "TUTORIAL":
        return {
          card: "bg-purple-50/95 border-purple-300 text-purple-950 hover:border-purple-500",
          badge: "bg-purple-100 text-purple-800 border-purple-200",
          timeBadge: "bg-purple-200/70 text-purple-900",
          borderAccent: "border-l-4 border-l-purple-600",
        };
      case "THEORY":
      default:
        return {
          card: "bg-blue-50/95 border-blue-300 text-blue-950 hover:border-[#1657D9]",
          badge: "bg-blue-100 text-blue-800 border-blue-200",
          timeBadge: "bg-blue-200/70 text-blue-900",
          borderAccent: "border-l-4 border-l-[#1657D9]",
        };
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Header & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
            <Icon name="calendar" className="h-5 w-5 text-[#1657D9]" />
            <span>Weekly Teaching Timetable &amp; Schedule Matrix</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Institutional schedule of class lectures and laboratory blocks across all your assigned programmes and cohorts.
          </p>
        </div>

        <div className="flex items-center space-x-2 self-start sm:self-auto">
          {/* View mode toggle */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                viewMode === "matrix"
                  ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Continuous Weekly Time-Matrix Grid"
            >
              Matrix Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                viewMode === "list"
                  ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Daily Cards List View"
            >
              Card List
            </button>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Icon name="arrow-path" className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Day Filter Pills */}
      {activeEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl text-xs font-semibold border border-slate-200/80">
          <button
            type="button"
            onClick={() => setDayFilter("ALL")}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              dayFilter === "ALL"
                ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            All Academic Days ({activeEntries.length})
          </button>
          {ALL_DAYS.map((day) => {
            const count = activeEntries.filter((t) => t.dayOfWeek === day).length;
            const isSelected = dayFilter === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setDayFilter(day)}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer flex items-center space-x-1.5 ${
                  isSelected
                    ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>{day.slice(0, 3)}</span>
                {count > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isSelected ? "bg-blue-100 text-[#1657D9]" : "bg-slate-200 text-slate-700"
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center space-y-2">
          <div className="h-7 w-7 border-2 border-slate-300 border-t-[#1657D9] rounded-full animate-spin" />
          <span className="text-xs text-slate-500 font-medium">Loading faculty teaching schedule matrix...</span>
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-3">
          <Icon name="exclamation-circle" className="h-5 w-5 text-rose-600 shrink-0" />
          <div>
            <span className="font-bold">Schedule Notice: </span>
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Empty State: 0 total entries */}
      {!isLoading && !error && activeEntries.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs space-y-2">
          <div className="h-14 w-14 rounded-2xl bg-blue-50 text-[#1657D9] flex items-center justify-center mx-auto border border-blue-100">
            <Icon name="calendar" className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Timetable Slots Published</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No weekly timetable slots have been scheduled for your teaching assignments yet.
            Published schedules finalized by Academic Administration will appear here automatically.
          </p>
          <div className="mt-3 inline-flex items-center px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500 font-medium">
            <span>Faculty Profile Verified • 0 Active Scheduled Commitments</span>
          </div>
        </div>
      )}

      {/* Non-empty schedule */}
      {!isLoading && !error && activeEntries.length > 0 && (
        <>
          {/* MODE 1: MATRIX GRID VIEW */}
          {viewMode === "matrix" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span className="font-medium">
                  Timeline: {timeBounds.hourlyMarkers[0]} – {timeBounds.hourlyMarkers[timeBounds.hourlyMarkers.length - 1]}
                </span>
                <span className="text-[11px] text-slate-400">
                  Showing {filteredCardItems.length} of {activeEntries.length} sessions
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                <div className="overflow-x-auto min-w-full">
                  <div
                    className="min-w-[800px]"
                    style={{ minWidth: displayDays.length === 1 ? "100%" : `${Math.max(860, displayDays.length * 150)}px` }}
                  >
                    {/* Day Column Headers */}
                    <div className="grid grid-cols-[64px_repeat(auto-fit,minmax(140px,1fr))] border-b border-slate-200 bg-slate-50/90 sticky top-0 z-20">
                      <div className="p-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center border-r border-slate-200">
                        Time
                      </div>
                      {displayDays.map((day) => {
                        const slots = dayLayouts.get(day) || [];
                        return (
                          <div
                            key={day}
                            className="p-3 text-center border-r border-slate-200 last:border-r-0"
                          >
                            <div className="text-xs font-bold text-slate-900 tracking-wide">{day}</div>
                            <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                              {slots.length} {slots.length === 1 ? "Session" : "Sessions"}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Matrix Grid Body */}
                    <div
                      className="relative grid grid-cols-[64px_repeat(auto-fit,minmax(140px,1fr))]"
                      style={{ height: `${totalGridHeightPx}px` }}
                    >
                      {/* Left Column: Hourly Time Gutter */}
                      <div className="relative border-r border-slate-200 bg-slate-50/50 select-none">
                        {timeBounds.hourlyMarkers.map((marker, idx) => {
                          const top = idx * 60 * pxPerMinute;
                          return (
                            <div
                              key={marker}
                              className="absolute left-0 right-0 border-t border-slate-200 px-1.5 pt-1 text-[10px] font-mono font-medium text-slate-500 text-center"
                              style={{ top: `${top}px` }}
                            >
                              {marker}
                            </div>
                          );
                        })}
                      </div>

                      {/* Day Columns */}
                      {displayDays.map((day) => {
                        const slots = dayLayouts.get(day) || [];
                        return (
                          <div
                            key={day}
                            className="relative border-r border-slate-200 last:border-r-0 bg-white"
                          >
                            {/* Horizontal guide lines */}
                            {timeBounds.hourlyMarkers.map((marker, idx) => {
                              const top = idx * 60 * pxPerMinute;
                              return (
                                <div
                                  key={`guide-${day}-${marker}`}
                                  className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                                  style={{ top: `${top}px` }}
                                />
                              );
                            })}

                            {/* Empty day placeholder */}
                            {slots.length === 0 && (
                              <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
                                <span className="text-[11px] text-slate-300 font-medium">No classes scheduled</span>
                              </div>
                            )}

                            {/* Positioned Session Cards */}
                            {slots.map((slot) => {
                              const ent = slot.entry;
                              const origDto = activeEntries.find((d) => d.id === ent.id);
                              const theme = getSessionTheme(ent.sessionType);
                              const isEligibleToday = !!(origDto && origDto.status !== "CANCELLED" && origDto.dayOfWeek === campusRef.campusWeekday);

                              return (
                                <div
                                  key={ent.id}
                                  className={`absolute rounded-xl border p-2.5 transition-all overflow-hidden z-10 shadow-2xs flex flex-col justify-between ${theme.card} ${theme.borderAccent}`}
                                  style={{
                                    top: `${slot.topPx}px`,
                                    height: `${slot.heightPx}px`,
                                    left: `${slot.leftPercent}%`,
                                    width: `calc(${slot.widthPercent}% - 4px)`,
                                    marginLeft: "2px",
                                    marginRight: "2px",
                                  }}
                                >
                                  <div>
                                    {/* Time badge & session type */}
                                    <div className="flex items-start justify-between gap-1">
                                      <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-md font-bold ${theme.timeBadge}`}>
                                        {ent.startTime} - {ent.endTime}
                                      </span>
                                      <span className={`text-[9px] font-semibold px-1.5 py-0.2 rounded-full border ${theme.badge}`}>
                                        {ent.sessionType}
                                      </span>
                                    </div>

                                    {/* Subject Code & Title */}
                                    <div className="mt-1">
                                      <div className="text-[11px] font-bold leading-tight truncate text-slate-900" title={ent.subject.title}>
                                        {ent.subject.title}
                                      </div>
                                      <div className="text-[9px] font-mono text-slate-500 truncate mt-0.5">
                                        {ent.subject.code}
                                      </div>
                                    </div>

                                    {/* Programme, Division, Room */}
                                    {slot.heightPx >= 75 && (
                                      <div className="mt-1 pt-1 border-t border-black/5 space-y-0.5 text-[10px] text-slate-600 leading-tight">
                                        {origDto && (
                                          <div className="truncate font-medium text-slate-800">
                                            🎓 {origDto.programmeCode} Sem {origDto.semesterNumber} • {origDto.divisionName}
                                          </div>
                                        )}
                                        <div className="truncate text-slate-700">
                                          📍 {ent.room ? `Room ${ent.room}` : "Room TBA"}
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Stage 4D: Direct Matrix Attendance Launch Action */}
                                  {handleLaunch && origDto && (
                                    <div className="mt-auto pt-1 border-t border-black/5 flex items-center justify-between gap-1">
                                      {isEligibleToday ? (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleLaunch(origDto, campusRef.campusDateString);
                                          }}
                                          aria-label={`Record roll-call attendance for ${ent.subject.title} (${ent.startTime} - ${ent.endTime})`}
                                          title={`Launch Attendance Roll-Call (${campusRef.campusDateString})`}
                                          className="w-full inline-flex items-center justify-center space-x-1 px-2 py-0.5 rounded-md bg-[#1657D9] text-white hover:bg-blue-700 text-[10px] font-semibold shadow-2xs transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9] focus:ring-offset-1"
                                        >
                                          <Icon name="clipboard-check" className="h-3 w-3 shrink-0" />
                                          <span>Record Attendance</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled
                                          aria-disabled="true"
                                          aria-label={`Attendance launch unavailable: scheduled for ${ent.dayOfWeek} (today is ${campusRef.campusWeekday})`}
                                          title={`Attendance roll-call available only on ${ent.dayOfWeek}s (Today is ${campusRef.campusWeekday})`}
                                          className="w-full inline-flex items-center justify-center space-x-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-400 border border-slate-200 text-[9px] font-medium cursor-not-allowed opacity-80"
                                        >
                                          <Icon name="clock" className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                                          <span>{ent.dayOfWeek.slice(0, 3)} Only</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: CARD LIST VIEW (Preserves existing roll-call button) */}
          {viewMode === "list" && (
            <div className="space-y-4">
              {filteredCardItems.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
                  No classes scheduled for {dayFilter}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeEntries
                    .filter((e) => dayFilter === "ALL" || e.dayOfWeek === dayFilter)
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs hover:border-[#1657D9]/40 transition-all space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 uppercase tracking-wider">{entry.dayOfWeek}</span>
                          <span className="font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#1657D9]">
                            {entry.startTime} – {entry.endTime}
                          </span>
                        </div>

                        <div>
                          <span className="text-[11px] font-mono font-bold text-[#1657D9]">{entry.subjectCode}</span>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5">{entry.subjectTitle}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {entry.programmeCode} Sem {entry.semesterNumber} • {entry.divisionName}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                          <span className="flex items-center space-x-1">
                            <Icon name="building-storefront" className="h-3.5 w-3.5 text-slate-400" />
                            <span>{entry.room || "Location TBA"}</span>
                          </span>
                          <span className="font-medium text-slate-700">{entry.sessionType}</span>
                        </div>

                        {/* Preserved roll-call button in List View */}
                        {(onInitiateAttendance || onLaunchAttendance) && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => (onInitiateAttendance || onLaunchAttendance)?.(entry, entry.dayOfWeek === campusRef.campusWeekday ? campusRef.campusDateString : undefined)}
                              aria-label={`Initiate roll-call attendance for ${entry.subjectCode}: ${entry.subjectTitle}`}
                              className="w-full inline-flex items-center justify-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#1657D9] hover:bg-[#1657D9] hover:text-white border border-blue-200 text-xs font-semibold transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#1657D9] focus:ring-offset-1"
                            >
                              <Icon name="clipboard-check" className="h-3.5 w-3.5" />
                              <span>Initiate Attendance</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
