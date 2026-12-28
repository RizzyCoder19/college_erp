"use client";

import React, { useState } from "react";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

export interface SegmentItem {
  key: string;
  label: string;
  value: number;
  color: string;
  hint?: string;
}

interface SegmentedPipelineProps {
  items: SegmentItem[];
  emptyText: string;
}

export const SegmentedPipeline: React.FC<SegmentedPipelineProps> = ({ items, emptyText }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const { ref: pipeRef, active: grown } = useInViewGrow<HTMLDivElement>(0.15);
  const total = items.reduce((s, i) => s + i.value, 0);

  if (total === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-6 px-4 text-center text-[13px] text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div ref={pipeRef} className="space-y-3.5 rpihm-tabular">
      {/* Proportional Stacked Bar */}
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100 p-0.5 gap-0.5">
        {items
          .filter((i) => i.value > 0)
          .map((item, idx) => {
            const pct = (item.value / total) * 100;
            const dimmed = hoveredKey !== null && hoveredKey !== item.key;
            return (
              <div
                key={item.key}
                style={{
                  width: grown ? `${pct}%` : "0%",
                  backgroundColor: item.color,
                  opacity: dimmed ? 0.35 : 1,
                  transitionDelay: `${idx * 140}ms`,
                }}
                onMouseEnter={() => setHoveredKey(item.key)}
                onMouseLeave={() => setHoveredKey(null)}
                title={`${item.label}: ${item.value} (${Math.round(pct)}%)`}
                className="h-full rounded-full rpihm-grow-x cursor-pointer"
              />
            );
          })}
      </div>

      {/* Breakdown Rows */}
      <div className="grid grid-cols-2 gap-2 text-[13px]">
        {items.map((item) => {
          const pct = Math.round((item.value / total) * 100);
          const active = hoveredKey === item.key;
          return (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                active ? "bg-slate-100 border-slate-300" : "bg-slate-50/70 border-slate-200/70"
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-slate-700 font-medium truncate">{item.label}</span>
              </span>
              <span className="text-slate-600 shrink-0 text-[12px]">
                <strong className="text-[#0B1528]">{item.value}</strong> ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
