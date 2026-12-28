"use client";

import React from "react";

export interface TactileToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export const TactileToggle: React.FC<TactileToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}) => {
  const generatedId = React.useId();
  const toggleId = id || generatedId;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <label
          htmlFor={toggleId}
          className={`block text-[14px] font-semibold ${
            disabled ? "text-slate-400" : "text-slate-900 cursor-pointer"
          }`}
        >
          {label}
        </label>
        {description && (
          <p className="text-[12px] text-slate-500 truncate">{description}</p>
        )}
      </div>

      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="rpihm-toggle-track shrink-0"
      >
        <span className="rpihm-toggle-thumb" aria-hidden="true" />
      </button>
    </div>
  );
};
