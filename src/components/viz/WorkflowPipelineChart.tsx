"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { WorkflowStageDatum } from "@/lib/viz/types";
import { selectWorkflowVisualization } from "@/lib/viz/autoSelect";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

interface WorkflowPipelineChartProps {
  title: string;
  subtitle: string;
  unitLabel: string;
  stages: WorkflowStageDatum[];
  emptyReason: string;
  actionHref?: string;
  actionLabel?: string;
  variant?: "light" | "command";
}

export const WorkflowPipelineChart: React.FC<WorkflowPipelineChartProps> = ({
  title,
  subtitle,
  unitLabel,
  stages,
  emptyReason,
  actionHref,
  actionLabel,
  variant = "light",
}) => {
  const isDark = variant === "command";
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const { ref: cardRef, active: grown } = useInViewGrow<HTMLDivElement>(0.05);
  const rec = selectWorkflowVisualization(stages, emptyReason);
  const total = rec.totalValue;

  if (rec.kind === "EMPTY") {
    return (
      <div
        className={`rounded-xl border border-dashed px-4 py-3 flex items-center justify-between gap-3 ${
          isDark
            ? "border-slate-700 bg-slate-900/50"
            : "border-slate-300/90 bg-white/55"
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full shrink-0 ${isDark ? "bg-slate-600" : "bg-slate-300"}`} />
            <h3 className={`text-[13px] font-bold truncate ${isDark ? "text-slate-200" : "text-slate-700"}`}>{title}</h3>
          </div>
          <p className={`text-[12px] mt-0.5 leading-snug ${isDark ? "text-slate-400" : "text-slate-500"}`}>{rec.rationale}</p>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className={`text-[12px] font-semibold hover:underline shrink-0 whitespace-nowrap ${
              isDark ? "text-cyan-300" : "text-[#1657D9]"
            }`}
          >
            {actionLabel}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={`rounded-2xl p-4 space-y-3 ${isDark ? "rpihm-cmd-panel" : "rpihm-glass-panel"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`text-[14.5px] font-bold leading-snug ${isDark ? "text-white" : "text-[#0B1528]"}`}>{title}</h3>
          <p className={`text-[12px] mt-0.5 ${isDark ? "text-slate-400" : "text-slate-600"}`}>{subtitle}</p>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className={`text-[12px] font-semibold hover:underline shrink-0 ${
              isDark ? "text-cyan-300" : "text-[#1657D9]"
            }`}
          >
            {actionLabel}
          </Link>
        )}
      </div>

      <div className="space-y-2.5 rpihm-tabular">
        <div className={`flex h-3 w-full overflow-hidden rounded-full p-0.5 gap-0.5 ${isDark ? "bg-white/10" : "bg-slate-200/70"}`}>
          {stages
            .filter((s) => s.value > 0)
            .map((stage, idx) => {
              const pct = (stage.value / total) * 100;
              const dimmed = hoveredKey !== null && hoveredKey !== stage.key;
              return (
                <div
                  key={stage.key}
                  style={{
                    width: grown ? `${pct}%` : "0%",
                    backgroundColor: stage.color,
                    opacity: dimmed ? 0.35 : 1,
                    transitionDelay: `${idx * 140}ms`,
                  }}
                  onMouseEnter={() => setHoveredKey(stage.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  title={`${stage.label}: ${stage.value} ${unitLabel} (${Math.round(pct)}%)`}
                  className="h-full rounded-full rpihm-grow-x cursor-pointer"
                />
              );
            })}
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[12.5px]">
          {stages.map((stage) => {
            const pct = total > 0 ? Math.round((stage.value / total) * 100) : 0;
            const active = hoveredKey === stage.key;
            return (
              <div
                key={stage.key}
                onMouseEnter={() => setHoveredKey(stage.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                  isDark
                    ? active
                      ? "bg-white/10 border-cyan-400/35"
                      : "bg-white/[0.04] border-white/[0.08]"
                    : active
                      ? "bg-white border-slate-300 shadow-2xs"
                      : "bg-white/70 border-slate-200/70"
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />
                  <span className={`font-medium truncate ${isDark ? "text-slate-200" : "text-slate-700"}`}>{stage.label}</span>
                </span>
                <span className={`shrink-0 text-[12px] ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                  <strong className={isDark ? "text-white" : "text-[#0B1528]"}>{stage.value}</strong> ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
