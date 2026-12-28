"use client";

import React from "react";

export interface RecessedInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const RecessedInput: React.FC<RecessedInputProps> = ({
  label,
  error,
  helperText,
  id,
  className = "",
  ...rest
}) => {
  const generatedId = React.useId();
  const inputId = id || generatedId;
  const hasError = Boolean(error);

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-700">
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={hasError ? "true" : undefined}
        className={`rpihm-input-recessed px-3.5 py-2.5 min-h-[42px] ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-[12px] font-medium text-[#D92534]">{error}</p>
      ) : helperText ? (
        <p className="text-[12px] text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
};
