"use client";

import React from "react";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, { pill: string; dot: string }> = {
  success: {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-600",
  },
  warning: {
    pill: "bg-amber-50 text-amber-900 border-amber-200",
    dot: "bg-amber-600",
  },
  danger: {
    pill: "bg-rose-50 text-rose-800 border-rose-200",
    dot: "bg-rose-600",
  },
  info: {
    pill: "bg-blue-50 text-blue-800 border-blue-200",
    dot: "bg-[#1657D9]",
  },
  neutral: {
    pill: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-500",
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = "neutral",
  dot = false,
  className = "",
}) => {
  const styles = TONE_CLASSES[tone];
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold leading-5 whitespace-nowrap ${styles.pill} ${className}`}
    >
      {dot && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />}
      <span>{label}</span>
    </span>
  );
};
