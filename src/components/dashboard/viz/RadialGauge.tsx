"use client";

import React from "react";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

interface RadialGaugeProps {
  percent: number;
  label: string;
  collectedText: string;
  outstandingText: string;
  demandText: string;
}

export const RadialGauge: React.FC<RadialGaugeProps> = ({
  percent,
  label,
  collectedText,
  outstandingText,
  demandText,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const { ref: gaugeRef, active: grown } = useInViewGrow<HTMLDivElement>(0.15);
  const r = 56;
  const stroke = 12;
  const circ = 2 * Math.PI * r;
  const dashOffset = grown ? circ * (1 - clamped / 100) : circ;

  return (
    <div ref={gaugeRef} className="flex flex-col items-center justify-between gap-4 h-full">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90" role="img" aria-label={`${label}: ${clamped}%`}>
          <defs>
            <linearGradient id="rpihmRadialGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <circle cx="72" cy="72" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
          <circle
            cx="72"
            cy="72"
            r={r}
            fill="none"
            stroke="url(#rpihmRadialGrad)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            className="transition-all duration-[1500ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center rpihm-tabular">
          <span className="text-3xl font-extrabold font-serif text-white leading-none">{clamped}%</span>
          <span className="text-[12px] text-slate-300 mt-1">{label}</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-[13px] rpihm-tabular">
        <div className="flex items-center justify-between rounded-lg bg-white/6 border border-white/10 px-3 py-2">
          <span className="flex items-center gap-2 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Collected
          </span>
          <strong className="text-white">{collectedText}</strong>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-white/6 border border-white/10 px-3 py-2">
          <span className="flex items-center gap-2 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            Outstanding
          </span>
          <strong className="text-rose-200">{outstandingText}</strong>
        </div>
        <div className="flex items-center justify-between px-3 pt-1 text-[12px] text-slate-400">
          <span>Active Demand</span>
          <span className="text-slate-200 font-semibold">{demandText}</span>
        </div>
      </div>
    </div>
  );
};
