"use client";

import React, { useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import {
  TimetableCardItem,
  computeGridTimeBounds,
  computeDaySlotLayout,
  PositionedTimetableSlot,
} from "./timetableLayout";

interface TimetableMatrixGridProps {
  entries: TimetableCardItem[];
  onSelectEntry: (entry: TimetableCardItem) => void;
  onCancelEntry: (entryId: string) => void;
  dayFilter: string;
  facultyFilter: string;
  pxPerMinute?: number;
}

const ALL_DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

export const TimetableMatrixGrid: React.FC<TimetableMatrixGridProps> = ({
  entries,
  onSelectEntry,
  onCancelEntry,
  dayFilter,
  facultyFilter,
  pxPerMinute = 1.25, // 75px per 60-minute interval
}) => {
  // 1. Filter entries by day and faculty
  const filteredEntries = useMemo(() => {
    return entries.filter((t) => {
      if (dayFilter !== "ALL" && t.dayOfWeek !== dayFilter) return false;
      if (facultyFilter !== "ALL" && t.teachingAssignment?.staffId !== facultyFilter) return false;
      return true;
    });
  }, [entries, dayFilter, facultyFilter]);

  // 2. Compute dynamic time bounds (defaults to 08:00-18:00, expands if slots start earlier or end later)
  const timeBounds = useMemo(() => {
    return computeGridTimeBounds(filteredEntries, 480, 1080);
  }, [filteredEntries]);

  // 3. Days to display
  const displayDays = useMemo(() => {
    if (dayFilter !== "ALL" && ALL_DAYS.includes(dayFilter)) {
      return [dayFilter];
    }
    return ALL_DAYS;
  }, [dayFilter]);

  // 4. Compute layout slots for each day
  const dayLayouts = useMemo(() => {
    const map = new Map<string, PositionedTimetableSlot[]>();
    for (const day of displayDays) {
      const dayItems = filteredEntries.filter((e) => e.dayOfWeek === day);
      const layout = computeDaySlotLayout(dayItems, timeBounds.startMinutes, pxPerMinute);
      map.set(day, layout);
    }
    return map;
  }, [displayDays, filteredEntries, timeBounds.startMinutes, pxPerMinute]);

  const totalGridHeightPx = timeBounds.totalMinutes * pxPerMinute;

  // Session type styling helpers
  function getSessionTypeTheme(sessionType: string) {
    switch (sessionType) {
      case "PRACTICAL_LAB":
        return {
          card: "bg-emerald-50/95 border-emerald-300 text-emerald-950 shadow-2xs hover:border-emerald-500",
          badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
          timeBadge: "bg-emerald-200/70 text-emerald-900 font-bold",
          borderAccent: "border-l-4 border-l-emerald-600",
        };
      case "TUTORIAL":
        return {
          card: "bg-purple-50/95 border-purple-300 text-purple-950 shadow-2xs hover:border-purple-500",
          badge: "bg-purple-100 text-purple-800 border-purple-200",
          timeBadge: "bg-purple-200/70 text-purple-900 font-bold",
          borderAccent: "border-l-4 border-l-purple-600",
        };
      case "THEORY":
      default:
        return {
          card: "bg-blue-50/95 border-blue-300 text-blue-950 shadow-2xs hover:border-[#1657D9]",
          badge: "bg-blue-100 text-blue-800 border-blue-200",
          timeBadge: "bg-blue-200/70 text-blue-900 font-bold",
          borderAccent: "border-l-4 border-l-[#1657D9]",
        };
    }
  }

  return (
    <div className="space-y-3">
      {/* Legend & Grid Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center space-x-3">
          <span className="text-[11px] font-semibold text-slate-500">Session Types:</span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1657D9]"></span>
            <span className="text-slate-700 font-medium">THEORY</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
            <span className="text-slate-700 font-medium">PRACTICAL_LAB</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
            <span className="text-slate-700 font-medium">TUTORIAL</span>
          </span>
        </div>

        <div className="text-[11px] text-slate-400">
          Continuous Timeline: {timeBounds.hourlyMarkers[0]} – {timeBounds.hourlyMarkers[timeBounds.hourlyMarkers.length - 1]}
        </div>
      </div>

      {/* Main Grid Wrapper with horizontal scroll support */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto min-w-full">
          <div
            className="min-w-[800px]"
            style={{ minWidth: displayDays.length === 1 ? "100%" : `${Math.max(860, displayDays.length * 150)}px` }}
          >
            {/* Header: Day columns */}
            <div className="grid grid-cols-[64px_repeat(auto-fit,minmax(140px,1fr))] border-b border-slate-200 bg-slate-50/90 sticky top-0 z-20">
              <div className="p-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center border-r border-slate-200">
                Time
              </div>
              {displayDays.map((day) => {
                const daySlots = dayLayouts.get(day) || [];
                return (
                  <div
                    key={day}
                    className="p-3 text-center border-r border-slate-200 last:border-r-0"
                  >
                    <div className="text-xs font-bold text-slate-900 tracking-wide">{day}</div>
                    <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                      {daySlots.length} {daySlots.length === 1 ? "Session" : "Sessions"}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Grid Body: Timeline + Day columns */}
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
                    {/* Hourly Horizontal Background Guide Lines */}
                    {timeBounds.hourlyMarkers.map((marker, idx) => {
                      const top = idx * 60 * pxPerMinute;
                      return (
                        <div
                          key={`line-${day}-${marker}`}
                          className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                          style={{ top: `${top}px` }}
                        />
                      );
                    })}

                    {/* Empty Day State */}
                    {slots.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
                        <span className="text-[11px] text-slate-300 font-medium">No sessions scheduled</span>
                      </div>
                    )}

                    {/* Positioned Session Cards */}
                    {slots.map((slot) => {
                      const ent = slot.entry;
                      const theme = getSessionTypeTheme(ent.sessionType);
                      const isCancelled = Boolean(ent.isCancelled);

                      return (
                        <div
                          key={ent.id}
                          className={`absolute rounded-xl border p-2 transition-all group overflow-hidden z-10 ${
                            isCancelled
                              ? "bg-slate-100 border-slate-300 text-slate-400 opacity-60"
                              : `${theme.card} ${theme.borderAccent}`
                          }`}
                          style={{
                            top: `${slot.topPx}px`,
                            height: `${slot.heightPx}px`,
                            left: `${slot.leftPercent}%`,
                            width: `calc(${slot.widthPercent}% - 4px)`,
                            marginLeft: "2px",
                            marginRight: "2px",
                          }}
                        >
                          {/* Card Header: Time & Action Buttons */}
                          <div className="flex items-start justify-between gap-1">
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded-md ${
                                isCancelled
                                  ? "bg-slate-200 text-slate-600 line-through"
                                  : theme.timeBadge
                              }`}
                            >
                              {ent.startTime} - {ent.endTime}
                            </span>

                            <div className="flex items-center space-x-0.5 opacity-90 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectEntry(ent);
                                }}
                                title="Edit timetable slot"
                                className="p-0.5 rounded hover:bg-black/5 text-slate-600 hover:text-[#1657D9] cursor-pointer"
                              >
                                <Icon name="pencil" className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCancelEntry(ent.id);
                                }}
                                title="Cancel or delete timetable slot"
                                className="p-0.5 rounded hover:bg-black/5 text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                <Icon name="x-mark" className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {/* Subject Code & Title */}
                          <div className="mt-1">
                            <div className={`text-[11px] font-bold leading-tight truncate ${isCancelled ? "line-through text-slate-500" : ""}`} title={ent.subject.title}>
                              {ent.subject.title}
                            </div>
                            <div className="text-[9px] font-mono text-slate-500 truncate mt-0.5">
                              {ent.subject.code} • {ent.sessionType}
                            </div>
                          </div>

                          {/* Faculty, Room & Cohort Details */}
                          {slot.heightPx >= 65 && (
                            <div className="mt-1 pt-1 border-t border-black/5 space-y-0.5 text-[10px] text-slate-600 leading-tight">
                              <div className="truncate font-medium" title={ent.teachingAssignment?.staff?.fullName || "Assigned"}>
                                👨‍🏫 {ent.teachingAssignment?.staff?.fullName || "Assigned"}
                              </div>
                              {ent.room && (
                                <div className="truncate text-slate-700" title={ent.room}>
                                  📍 {ent.room}
                                </div>
                              )}
                              <div className="truncate text-slate-500" title={ent.division?.name || "Cohort-Wide"}>
                                👥 {ent.division?.name || "Cohort-Wide"}
                              </div>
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
  );
};
