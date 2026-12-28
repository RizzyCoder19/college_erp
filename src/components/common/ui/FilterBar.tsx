"use client";

import React from "react";
import { ModuleSearchInput } from "./ModuleSearchInput";

export interface FilterBarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  activeFilterCount?: number;
  onReset?: () => void;
  children?: React.ReactNode;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search records...",
  searchLabel = "Search records",
  activeFilterCount = 0,
  onReset,
  children,
  className = "",
}) => {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex flex-1 flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
        {onSearchChange !== undefined && (
          <ModuleSearchInput
            value={searchValue ?? ""}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
            ariaLabel={searchLabel}
            className="flex-1 min-w-[220px] max-w-md"
          />
        )}
        {children && (
          <div className="flex flex-wrap items-center gap-2.5">{children}</div>
        )}
      </div>

      {onReset && activeFilterCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-11 items-center gap-1.5 self-start lg:self-center rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-400 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>Reset filters</span>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#0B1528] px-1.5 text-[12px] font-semibold text-white rpihm-tabular">
            {activeFilterCount}
          </span>
        </button>
      )}
    </div>
  );
};
