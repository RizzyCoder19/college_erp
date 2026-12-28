"use client";

import React from "react";
import { Icon } from "@/components/common/Icon";

export interface ModuleSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
  inputClassName?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

/**
 * Shared CampusOS module-level search primitive.
 * Enforces consistent institutional height, border contrast, readable placeholder,
 * deep-navy focus ring, clear-query control, loading feedback, and accessibility.
 */
export const ModuleSearchInput: React.FC<ModuleSearchInputProps> = ({
  value,
  onChange,
  placeholder = "Search records...",
  ariaLabel,
  id,
  disabled = false,
  isLoading = false,
  className = "",
  inputClassName = "",
  onKeyDown,
}) => {
  const hasValue = value.length > 0;

  return (
    <div className={`group relative w-full min-w-0 ${className}`}>
      <span
        className={`pointer-events-none absolute left-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md bg-slate-100/90 text-[#0B1528]/75 ring-1 ring-[#0B1528]/[0.06] transition-colors group-hover:bg-[#0B1528]/[0.06] group-hover:text-[#0B1528] group-focus-within:bg-[#D92534]/10 group-focus-within:text-[#D92534] group-focus-within:ring-[#D92534]/20 ${
          disabled ? "opacity-50" : ""
        }`}
        aria-hidden="true"
      >
        <Icon name="search" className="h-4 w-4" />
      </span>
      <input
        id={id}
        type="search"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`h-11 w-full rounded-xl border border-slate-300/95 bg-white/92 backdrop-blur-xs pl-11 pr-10 text-[13.5px] font-medium text-[#0B1528] placeholder:text-slate-500 ring-1 ring-[#0B1528]/[0.04] shadow-[0_2px_10px_-3px_rgba(11,21,40,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all duration-150 hover:bg-white hover:border-[#0B1528]/35 hover:shadow-[0_4px_14px_-4px_rgba(11,21,40,0.13)] focus:bg-white focus:border-[#0B1528] focus:outline-none focus:ring-[3px] focus:ring-[#1657D9]/15 focus:shadow-[0_0_0_4px_rgba(217,37,52,0.07),0_6px_18px_-6px_rgba(11,21,40,0.16)] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none [&::-webkit-search-cancel-button]:hidden ${inputClassName}`}
      />
      {isLoading ? (
        <span
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-slate-300 border-t-[#D92534]"
          aria-label="Searching"
        />
      ) : hasValue && !disabled ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-rose-50 hover:text-[#D92534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1528]/25 cursor-pointer"
        >
          <Icon name="x-mark" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
};
