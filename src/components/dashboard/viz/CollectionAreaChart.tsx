"use client";

import React, { useMemo, useState } from "react";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

export interface CollectionPoint {
  dateKey: string;
  label: string;
  dailyAmount: number;
  cumulativeAmount: number;
  receiptCount: number;
}

interface CollectionAreaChartProps {
  points: CollectionPoint[];
  targetDemand: number;
  totalCollected: number;
  dark?: boolean;
}

/**
 * Generates a smooth monotone-like SVG path through points without overshooting.
 */
function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const CollectionAreaChart: React.FC<CollectionAreaChartProps> = ({
  points,
  targetDemand,
  totalCollected,
  dark = true,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { ref: plotRef, active: grown } = useInViewGrow<HTMLDivElement>(0.15);

  const width = 640;
  const height = 220;
  const pad = { top: 24, right: 20, bottom: 32, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxY = useMemo(() => {
    const peak = Math.max(targetDemand, totalCollected, ...points.map((p) => p.cumulativeAmount), 1);
    return Math.ceil((peak * 1.12) / 50000) * 50000 || 50000;
  }, [targetDemand, totalCollected, points]);

  const mapped = useMemo(() => {
    if (points.length === 0) return [];
    return points.map((p, idx) => {
      const x =
        points.length === 1
          ? pad.left + plotW / 2
          : pad.left + (idx / (points.length - 1)) * plotW;
      const y = pad.top + plotH - (p.cumulativeAmount / maxY) * plotH;
      return { ...p, x, y };
    });
  }, [points, maxY, pad.left, pad.top, plotW, plotH]);

  const linePath = useMemo(() => buildSmoothPath(mapped), [mapped]);
  const areaPath = useMemo(() => {
    if (mapped.length === 0) return "";
    const baseY = pad.top + plotH;
    return `${linePath} L ${mapped[mapped.length - 1].x} ${baseY} L ${mapped[0].x} ${baseY} Z`;
  }, [linePath, mapped, pad.top, plotH]);

  const targetY = pad.top + plotH - (Math.min(targetDemand, maxY) / maxY) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY * t));
  const activePoint = hoveredIdx !== null ? mapped[hoveredIdx] : mapped[mapped.length - 1] ?? null;

  if (points.length === 0) {
    return (
      <div
        className={`rounded-xl border border-dashed p-8 text-center text-[13px] ${
          dark ? "border-white/15 bg-white/5 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        No dated fee receipts recorded for this academic year yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Live Readout Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] rpihm-tabular">
        <div className="flex flex-wrap items-center gap-4">
          <span className={dark ? "text-slate-300" : "text-slate-600"}>
            <span className="inline-block w-2.5 h-0.5 bg-[#38BDF8] mr-1.5 align-middle" />
            Cumulative Collected
          </span>
          {targetDemand > 0 && (
            <span className={dark ? "text-slate-400" : "text-slate-500"}>
              <span className="inline-block w-3 border-t border-dashed border-[#F87171] mr-1.5 align-middle" />
              Demand Target (₹{targetDemand.toLocaleString("en-IN")})
            </span>
          )}
        </div>
        {activePoint && (
          <div
            className={`px-2.5 py-1 rounded-lg border text-[12px] font-medium ${
              dark ? "bg-white/8 border-white/15 text-white" : "bg-slate-50 border-slate-200 text-[#0B1528]"
            }`}
          >
            <span className={dark ? "text-slate-300 mr-1.5" : "text-slate-500 mr-1.5"}>{activePoint.label}:</span>
            <strong className={dark ? "text-emerald-300" : "text-emerald-700"}>
              ₹{activePoint.cumulativeAmount.toLocaleString("en-IN")}
            </strong>
            <span className={dark ? "text-slate-400 ml-1.5" : "text-slate-500 ml-1.5"}>
              (+₹{activePoint.dailyAmount.toLocaleString("en-IN")}, {activePoint.receiptCount}{" "}
              {activePoint.receiptCount === 1 ? "receipt" : "receipts"})
            </span>
          </div>
        )}
      </div>

      {/* SVG Plot */}
      <div ref={plotRef} className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[300px]"
          role="img"
          aria-label="Cumulative fee collection over time"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="rpihmAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity={dark ? "0.38" : "0.28"} />
              <stop offset="65%" stopColor="#1657D9" stopOpacity={dark ? "0.12" : "0.08"} />
              <stop offset="100%" stopColor="#1657D9" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="rpihmStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>

          {/* Gridlines & Y labels */}
          {yTicks.map((val) => {
            const y = pad.top + plotH - (val / maxY) * plotH;
            return (
              <g key={val}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke={dark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)"}
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill={dark ? "#94A3B8" : "#64748B"}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {val === 0 ? "₹0" : `₹${(val / 1000).toFixed(0)}k`}
                </text>
              </g>
            );
          })}

          {/* Demand Target Line */}
          {targetDemand > 0 && (
            <line
              x1={pad.left}
              y1={targetY}
              x2={width - pad.right}
              y2={targetY}
              stroke="#F87171"
              strokeWidth="1.25"
              strokeDasharray="5 5"
              opacity="0.85"
            />
          )}

          {/* Area & Curve */}
          <path
            d={areaPath}
            fill="url(#rpihmAreaGrad)"
            className="transition-opacity duration-700"
            style={{ opacity: grown ? 1 : 0, transitionDelay: "220ms" }}
          />
          <path
            d={linePath}
            fill="none"
            stroke="url(#rpihmStrokeGrad)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={grown ? 0 : 1}
            className="rpihm-draw-path"
          />

          {/* Interactive Crosshair & Points */}
          {activePoint && hoveredIdx !== null && (
            <line
              x1={activePoint.x}
              y1={pad.top}
              x2={activePoint.x}
              y2={pad.top + plotH}
              stroke="rgba(148,163,184,0.4)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          )}

          {mapped.map((pt, idx) => {
            const isHovered = hoveredIdx === idx || (hoveredIdx === null && idx === mapped.length - 1);
            return (
              <g key={pt.dateKey}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 6 : 4}
                  fill={idx === mapped.length - 1 ? "#34D399" : "#38BDF8"}
                  stroke={dark ? "#0B1528" : "#FFFFFF"}
                  strokeWidth="2"
                  className="transition-all duration-150"
                />
                {/* Larger invisible hit target */}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="18"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                >
                  <title>{`${pt.label}: ₹${pt.cumulativeAmount.toLocaleString("en-IN")} cumulative (+₹${pt.dailyAmount.toLocaleString("en-IN")})`}</title>
                </circle>
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fill={dark ? "#CBD5E1" : "#475569"}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
