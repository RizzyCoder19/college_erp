"use client";

import React, { useMemo, useState } from "react";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

export interface RankedBarItem {
  id: string;
  code: string;
  label: string;
  value: number;
  group: string;
  color: string;
}

interface RankedBarChartProps {
  items: RankedBarItem[];
  unit?: string;
  emptyText?: string;
}

export const RankedBarChart: React.FC<RankedBarChartProps> = ({
  items,
  unit = "students",
  emptyText = "No active programme enrolments recorded for this academic year.",
}) => {
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { ref: wrapRef, active: grown } = useInViewGrow<HTMLDivElement>(0.15);

  const groups = useMemo(
    () => Array.from(new Set(items.map((i) => i.group))).filter(Boolean),
    [items]
  );

  const visible = useMemo(
    () =>
      items
        .filter((i) => groupFilter === "ALL" || i.group === groupFilter)
        .sort((a, b) => b.value - a.value),
    [items, groupFilter]
  );

  const maxVal = Math.max(1, ...visible.map((v) => v.value));
  const total = visible.reduce((sum, v) => sum + v.value, 0);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-[13px] text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="space-y-4">
      {groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGroupFilter("ALL")}
            className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
              groupFilter === "ALL"
                ? "bg-[#0B1528] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All ({items.reduce((s, i) => s + i.value, 0)})
          </button>
          {groups.map((g) => {
            const sum = items.filter((i) => i.group === g).reduce((s, i) => s + i.value, 0);
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                  groupFilter === g
                    ? "bg-[#0B1528] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {g} ({sum})
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-3 rpihm-tabular">
        {visible.map((item, idx) => {
          const widthPct = Math.max(4, Math.round((item.value / maxVal) * 100));
          const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const isHovered = hoveredId === item.id;
          return (
            <div
              key={item.id}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`space-y-1.5 rounded-xl px-2.5 py-2 -mx-2.5 transition-colors ${
                isHovered ? "bg-slate-50" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[12px] font-bold text-slate-400 w-4 shrink-0">
                    {idx + 1}
                  </span>
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-semibold text-[#0B1528] truncate">{item.label}</span>
                  <span className="hidden sm:inline text-[12px] font-mono text-slate-400 shrink-0">
                    {item.code}
                  </span>
                </div>
                <span className="text-slate-600 shrink-0 whitespace-nowrap">
                  <strong className="text-[#0B1528]">{item.value}</strong>{" "}
                  <span className="text-slate-400 text-[12px]">
                    ({sharePct}% {unit === "students" ? "" : unit})
                  </span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full rpihm-grow-x"
                  style={{
                    width: grown ? `${widthPct}%` : "0%",
                    background: `linear-gradient(90deg, ${item.color}CC, ${item.color})`,
                    transitionDelay: `${idx * 120}ms`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
