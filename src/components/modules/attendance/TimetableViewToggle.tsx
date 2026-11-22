"use client";

import React from "react";
import { Icon } from "@/components/common/Icon";

export type TimetableViewMode = "grid" | "list";

interface TimetableViewToggleProps {
  viewMode: TimetableViewMode;
  onViewModeChange: (mode: TimetableViewMode) => void;
  filteredCount: number;
  totalCount: number;
  showWorkloadPanel: boolean;
  onToggleWorkloadPanel: () => void;
}

export const TimetableViewToggle: React.FC<TimetableViewToggleProps> = ({
  viewMode,
  onViewModeChange,
  filteredCount,
  totalCount,
  showWorkloadPanel,
  onToggleWorkloadPanel,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-2 border-b border-slate-100">
      <div className="flex items-center space-x-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === "grid"
                ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
            title="Weekly timetable matrix grid layout"
          >
            <Icon name="calendar" className="h-3.5 w-3.5" />
            <span>Weekly Matrix Grid</span>
          </button>

          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              viewMode === "list"
                ? "bg-white text-[#1657D9] shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
            title="Standard day card list layout"
          >
            <Icon name="clipboard-check" className="h-3.5 w-3.5" />
            <span>Card List View</span>
          </button>
        </div>

        <span className="text-[11px] text-slate-500 hidden md:inline">
          Showing <span className="font-semibold text-slate-700">{filteredCount}</span> of {totalCount} slots
        </span>
      </div>

      <div className="flex items-center space-x-2">
        <button
          type="button"
          onClick={onToggleWorkloadPanel}
          className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
            showWorkloadPanel
              ? "bg-blue-50 border-blue-300 text-[#1657D9]"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
          title="Toggle faculty teaching workload and allocation report panel"
        >
          <Icon name="academic-cap" className="h-3.5 w-3.5" />
          <span>{showWorkloadPanel ? "Hide Faculty Workload" : "Faculty Workload Engine"}</span>
        </button>
      </div>
    </div>
  );
};
