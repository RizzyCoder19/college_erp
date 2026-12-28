"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { scaleBand, scaleLinear } from "d3-scale";
import { line, curveStepAfter } from "d3-shape";
import type { PaymentChannelDatum, TreasuryPoint } from "@/lib/viz/types";
import { GlassSurface } from "@/components/ui/glass";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

interface TreasuryIntelligenceChartProps {
  academicYearCode: string;
  points: TreasuryPoint[];
  totalInvoiced: number;
  totalCollected: number;
  pendingInvoicesCount: number;
  paymentChannels: PaymentChannelDatum[];
  variant?: "light" | "command";
}

interface ChartPoint extends TreasuryPoint {
  isZeroDay: boolean;
}

type RangeMode = "ALL" | "LAST_30" | "RECEIPT_DAYS";

function formatCompactINR(amount: number): string {
  if (amount >= 100000) {
    const lakhs = amount / 100000;
    return `₹${lakhs % 1 === 0 ? lakhs.toFixed(0) : lakhs.toFixed(2).replace(/0$/, "")}L`;
  }
  if (amount >= 1000) {
    const k = amount / 1000;
    return `₹${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatISTShortDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(date);
}

function formatISTDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function computeSharedDomainMax(rawMax: number): { max: number; ticks: number[] } {
  const safeMax = Math.max(rawMax, 1);
  let step: number;
  if (safeMax <= 120000) step = 20000;
  else if (safeMax <= 250000) step = 50000;
  else if (safeMax <= 600000) step = 100000;
  else if (safeMax <= 1500000) step = 250000;
  else step = 500000;

  // Bound the tick count as totals grow.
  step = Math.max(step, Math.ceil((safeMax * 1.08) / (5 * step)) * step);
  const max = Math.ceil((safeMax * 1.08) / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= max; v += step) ticks.push(v);
  return { max, ticks };
}

function buildChartSeries(points: TreasuryPoint[]): { series: ChartPoint[]; isAggregated: boolean } {
  if (points.length === 0) return { series: [], isAggregated: false };
  const sorted = [...points].sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  if (sorted.length === 1) {
    return {
      series: [{ ...sorted[0], cumulativeAmount: sorted[0].dailyAmount, isZeroDay: sorted[0].dailyAmount === 0 }],
      isAggregated: false,
    };
  }

  const startMs = new Date(`${sorted[0].dateKey}T12:00:00+05:30`).getTime();
  const endMs = new Date(`${sorted[sorted.length - 1].dateKey}T12:00:00+05:30`).getTime();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const spanDays = Math.round((endMs - startMs) / DAY_MS) + 1;

  if (spanDays > 90) {
    const WEEK_MS = 7 * DAY_MS;
    const buckets = new Map<string, { dateKey: string; label: string; dailyAmount: number; receiptCount: number }>();
    for (const pt of sorted) {
      const t = new Date(`${pt.dateKey}T12:00:00+05:30`).getTime();
      const weekIdx = Math.floor((t - startMs) / WEEK_MS);
      const bucketDate = new Date(startMs + weekIdx * WEEK_MS);
      const key = formatISTDateKey(bucketDate);
      const existing = buckets.get(key) ?? {
        dateKey: key,
        label: `Wk ${formatISTShortDate(bucketDate)}`,
        dailyAmount: 0,
        receiptCount: 0,
      };
      existing.dailyAmount += pt.dailyAmount;
      existing.receiptCount += pt.receiptCount;
      buckets.set(key, existing);
    }
    let running = 0;
    const weekly = Array.from(buckets.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .map((b) => {
        running += b.dailyAmount;
        return { ...b, cumulativeAmount: running, isZeroDay: b.dailyAmount === 0 };
      });
    return { series: weekly, isAggregated: true };
  }

  const byKey = new Map<string, TreasuryPoint>();
  for (const pt of sorted) byKey.set(pt.dateKey, pt);

  const filled: ChartPoint[] = [];
  let running = 0;
  for (let ms = startMs; ms <= endMs + 1000; ms += DAY_MS) {
    const dt = new Date(ms);
    const key = formatISTDateKey(dt);
    const existing = byKey.get(key);
    if (existing) {
      running += existing.dailyAmount;
      filled.push({
        dateKey: key,
        label: existing.label || formatISTShortDate(dt),
        dailyAmount: existing.dailyAmount,
        cumulativeAmount: running,
        receiptCount: existing.receiptCount,
        isZeroDay: existing.dailyAmount === 0,
      });
    } else {
      filled.push({
        dateKey: key,
        label: formatISTShortDate(dt),
        dailyAmount: 0,
        cumulativeAmount: running,
        receiptCount: 0,
        isZeroDay: true,
      });
    }
  }
  return { series: filled, isAggregated: false };
}

const CHANNEL_COLORS = ["#1657D9", "#0F766E", "#B45309", "#0B1528"];

export const TreasuryIntelligenceChart: React.FC<TreasuryIntelligenceChartProps> = ({
  academicYearCode,
  points,
  totalInvoiced,
  totalCollected,
  pendingInvoicesCount,
  paymentChannels,
}) => {
  const [rangeMode, setRangeMode] = useState<RangeMode>("ALL");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const { ref: plotContainerRef, active: grown } = useInViewGrow<HTMLDivElement>(0.04);

  const { series: fullSeries, isAggregated } = useMemo(() => buildChartSeries(points), [points]);

  const visiblePoints = useMemo<ChartPoint[]>(() => {
    if (rangeMode === "RECEIPT_DAYS") return fullSeries.filter((p) => !p.isZeroDay);
    if (rangeMode === "LAST_30" && fullSeries.length > 30) return fullSeries.slice(-30);
    return fullSeries;
  }, [fullSeries, rangeMode]);

  const totalOutstanding = Math.max(0, totalInvoiced - totalCollected);
  const realizationPct =
    totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0;
  const totalReceipts = useMemo(() => points.reduce((sum, p) => sum + p.receiptCount, 0), [points]);
  const totalChannelAmt = useMemo(() => paymentChannels.reduce((sum, c) => sum + c.amount, 0), [paymentChannels]);

  // Crisp precision financial plot geometry
  const width = 920;
  const height = 310;
  const margin = { top: 24, right: 24, bottom: 48, left: 82 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { max: yMax, ticks: yTicks } = useMemo(() => {
    const rawMax = Math.max(
      totalInvoiced,
      totalCollected,
      ...visiblePoints.map((p) => Math.max(p.dailyAmount, p.cumulativeAmount)),
      1
    );
    return computeSharedDomainMax(rawMax);
  }, [totalInvoiced, totalCollected, visiblePoints]);

  const xScale = useMemo(() => {
    const n = visiblePoints.length;
    const pad = n <= 1 ? 0.56 : n <= 4 ? 0.36 : n <= 10 ? 0.24 : 0.14;
    return scaleBand<string>()
      .domain(visiblePoints.map((p) => p.dateKey))
      .range([0, plotW])
      .padding(pad);
  }, [visiblePoints, plotW]);

  const yScale = useMemo(() => scaleLinear().domain([0, yMax]).range([plotH, 0]), [yMax, plotH]);

  // Sharp, exact stepped cumulative path (discrete financial events, zero artificial curve)
  const stepLinePath = useMemo(() => {
    if (visiblePoints.length === 0) return "";
    if (visiblePoints.length === 1) {
      const bandX = xScale(visiblePoints[0].dateKey) ?? 0;
      const y = yScale(visiblePoints[0].cumulativeAmount);
      return `M ${bandX} ${y} L ${bandX + xScale.bandwidth()} ${y}`;
    }
    return (
      line<ChartPoint>()
        .x((d) => (xScale(d.dateKey) ?? 0) + xScale.bandwidth() / 2)
        .y((d) => yScale(d.cumulativeAmount))
        .curve(curveStepAfter)(visiblePoints) ?? ""
    );
  }, [visiblePoints, xScale, yScale]);

  const latestReceiptKey =
    [...visiblePoints].reverse().find((p) => !p.isZeroDay)?.dateKey ??
    visiblePoints[visiblePoints.length - 1]?.dateKey ??
    null;
  const activeKey = hoveredKey ?? selectedKey ?? latestReceiptKey;
  const activePoint = visiblePoints.find((p) => p.dateKey === activeKey) ?? null;
  const remainingAfterActive = activePoint
    ? Math.max(0, totalInvoiced - activePoint.cumulativeAmount)
    : totalOutstanding;

  const n = visiblePoints.length;
  const barWidthCap = n <= 4 ? 64 : n <= 10 ? 40 : n <= 30 ? 20 : 12;
  const xTickStep = n <= 8 ? 1 : n <= 16 ? 2 : n <= 32 ? 4 : Math.ceil(n / 8);
  const showBarValues = n <= 6;
  const hasZeroDays = fullSeries.some((p) => p.isZeroDay);
  const demandTargetY = totalInvoiced > 0 ? yScale(totalInvoiced) : null;

  if (points.length === 0) {
    return (
      <GlassSurface intensity="medium" refraction={true} radius={16} className="border border-white/85 shadow-sm">
        <section className="p-5 sm:p-6 space-y-3" aria-label="Treasury Intelligence">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold font-serif text-[#0B1528]">
                Fee Collection Ledger &amp; Trajectory
              </h2>
              <p className="text-[12.5px] text-slate-600 mt-0.5">AY {academicYearCode} • 0 verified receipts</p>
            </div>
            <Link href="/modules/finance" className="rpihm-btn rpihm-btn-secondary px-3 py-1.5 text-[12.5px]">
              Finance Studio →
            </Link>
          </div>
          <div className="rounded-lg border border-dashed border-slate-300 bg-white py-8 px-5 text-center text-[13.5px] text-slate-600">
            No verified fee receipts recorded for AY {academicYearCode} yet. Active demand is ₹
            {totalInvoiced.toLocaleString("en-IN")}.
          </div>
        </section>
      </GlassSurface>
    );
  }

  return (
    <GlassSurface intensity="medium" refraction={true} radius={18} className="border border-white/85 shadow-sm">
      <section aria-label="Treasury Intelligence — Daily and Cumulative Fee Collection">
        <div className="p-5 sm:p-6 space-y-4">
          {/* Editorial Header & Compact Tabular Ledger Figures */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-slate-200/80 pb-3.5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] uppercase tracking-wider font-bold text-[#0B1528]">
                <span>Treasury Intelligence</span>
                <span className="text-slate-300">•</span>
                <span className="font-mono text-slate-600">AY {academicYearCode}</span>
                {isAggregated && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 normal-case font-medium">
                    Weekly buckets
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold font-serif text-[#0B1528] leading-tight">
                Fee Collection Ledger &amp; Cumulative Position
              </h2>
              <p className="text-[12.5px] text-slate-600 rpihm-tabular">
                {totalReceipts} verified {totalReceipts === 1 ? "receipt" : "receipts"} • {pendingInvoicesCount} pending {pendingInvoicesCount === 1 ? "invoice" : "invoices"} (cancelled excluded)
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-x-6 gap-y-2 rpihm-tabular shrink-0">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Collected</div>
                <div className="text-[19px] font-bold text-[#0F766E] leading-tight">
                  ₹{totalCollected.toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Demand</div>
                <div className="text-[19px] font-bold text-[#0B1528] leading-tight">
                  ₹{totalInvoiced.toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Outstanding</div>
                <div className="text-[19px] font-bold text-[#B91C2A] leading-tight">
                  ₹{totalOutstanding.toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Realised</div>
                <div className="text-[19px] font-bold text-[#1657D9] leading-tight">
                  {realizationPct}%
                </div>
              </div>
            </div>
          </div>

          {/* Series Key & Interval Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-[#1657D9]" />
                <span>Daily Receipts (₹)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex items-center">
                  <span className="h-[2px] w-4 bg-[#0F766E]" />
                  <span className="h-1.5 w-1.5 bg-[#0F766E] -ml-1" />
                </span>
                <span>Cumulative Total (step)</span>
              </span>
              {demandTargetY !== null && (
                <span className="inline-flex items-center gap-1.5 text-[#B91C2A]">
                  <span className="w-4 border-t border-dashed border-[#B91C2A]" />
                  <span>Target ₹{totalInvoiced.toLocaleString("en-IN")}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(fullSeries.length > 30 || hasZeroDays) && (
                <div className="inline-flex bg-slate-100 p-0.5 rounded-md border border-slate-200" role="group" aria-label="Date interval display">
                  <button
                    type="button"
                    onClick={() => setRangeMode("ALL")}
                    className={`px-2.5 py-1 rounded text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      rangeMode === "ALL" ? "bg-[#0B1528] text-white" : "text-slate-600 hover:text-[#0B1528]"
                    }`}
                  >
                    All Days
                  </button>
                  {fullSeries.length > 30 && (
                    <button
                      type="button"
                      onClick={() => setRangeMode("LAST_30")}
                      className={`px-2.5 py-1 rounded text-[11.5px] font-semibold cursor-pointer transition-colors ${
                        rangeMode === "LAST_30" ? "bg-[#0B1528] text-white" : "text-slate-600 hover:text-[#0B1528]"
                      }`}
                    >
                      30d
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRangeMode("RECEIPT_DAYS")}
                    className={`px-2.5 py-1 rounded text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      rangeMode === "RECEIPT_DAYS" ? "bg-[#0B1528] text-white" : "text-slate-600 hover:text-[#0B1528]"
                    }`}
                  >
                    Active Dates
                  </button>
                </div>
              )}

              <Link href="/modules/finance" className="rpihm-btn rpihm-btn-primary px-3 py-1 text-[12px]">
                Finance Ledger →
              </Link>
            </div>
          </div>

          {/* Solid Crisp White Financial Plotting Frame */}
          <div ref={plotContainerRef} className="rounded-lg bg-white border border-slate-200 p-3.5 sm:p-4 space-y-2.5">
            {/* Precision Readout Bar */}
            {activePoint && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 border border-slate-200 px-3 py-1.5 text-[12px] font-mono rpihm-tabular"
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-700">
                  <strong className="text-[#0B1528] font-sans">{activePoint.label} (IST)</strong>
                  <span className="text-slate-300">|</span>
                  <span>
                    DAILY <strong className="text-[#1657D9]">₹{activePoint.dailyAmount.toLocaleString("en-IN")}</strong>{" "}
                    <span className="text-slate-500 font-sans">({activePoint.receiptCount} {activePoint.receiptCount === 1 ? "rcpt" : "rcpts"})</span>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    CUM <strong className="text-[#0F766E]">₹{activePoint.cumulativeAmount.toLocaleString("en-IN")}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    REM <strong className="text-[#B91C2A]">₹{remainingAfterActive.toLocaleString("en-IN")}</strong>
                  </span>
                </div>
                {selectedKey !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="text-[11.5px] font-sans font-semibold text-slate-500 hover:text-[#B91C2A] cursor-pointer"
                  >
                    Unpin ×
                  </button>
                )}
              </div>
            )}

            {/* Sharp Financial SVG Plot */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-auto min-w-[600px] block"
                role="img"
                aria-label={`Financial ledger chart showing daily receipt bars and stepped cumulative total reaching ₹${totalCollected.toLocaleString("en-IN")} against ₹${totalInvoiced.toLocaleString("en-IN")} demand target.`}
                onMouseLeave={() => setHoveredKey(null)}
              >
                <g transform={`translate(${margin.left}, ${margin.top})`}>
                  {/* Thin, deliberate horizontal gridlines */}
                  {yTicks.map((tickVal) => {
                    const y = yScale(tickVal);
                    const isTargetTick = tickVal === totalInvoiced;
                    return (
                      <g key={tickVal}>
                        <line
                          x1={0}
                          y1={y}
                          x2={plotW}
                          y2={y}
                          stroke={tickVal === 0 ? "#64748B" : "#E5EAF0"}
                          strokeWidth={tickVal === 0 ? "1" : "1"}
                        />
                        <text
                          x={-10}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="14"
                          fontWeight={isTargetTick ? "700" : "500"}
                          fill={isTargetTick ? "#B91C2A" : "#475569"}
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {tickVal === 0 ? "₹0" : formatCompactINR(tickVal)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Active Date Vertical & Horizontal Crosshair */}
                  {activePoint && (
                    <>
                      <line
                        x1={(xScale(activePoint.dateKey) ?? 0) + xScale.bandwidth() / 2}
                        y1={0}
                        x2={(xScale(activePoint.dateKey) ?? 0) + xScale.bandwidth() / 2}
                        y2={plotH}
                        stroke="#94A3B8"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                      />
                      <line
                        x1={0}
                        y1={yScale(activePoint.cumulativeAmount)}
                        x2={plotW}
                        y2={yScale(activePoint.cumulativeAmount)}
                        stroke="#0F766E"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                        opacity="0.35"
                      />
                    </>
                  )}

                  {/* Solid Flat-Edge Daily Receipt Bars */}
                  {visiblePoints.map((pt, idx) => {
                    const bandX = xScale(pt.dateKey) ?? 0;
                    const bw = xScale.bandwidth();
                    const renderW = Math.min(bw, barWidthCap);
                    const bx = bandX + (bw - renderW) / 2;
                    const by = yScale(pt.dailyAmount);
                    const bh = pt.isZeroDay ? 0 : Math.max(2, plotH - by);
                    const isActive = activeKey === pt.dateKey;

                    return (
                      <g key={`bar-${pt.dateKey}`}>
                        {bh > 0 && (
                          <rect
                            x={bx}
                            y={by}
                            width={renderW}
                            height={bh}
                            rx={2}
                            fill="#1657D9"
                            stroke={isActive ? "#0B3CA0" : "none"}
                            strokeWidth={isActive ? 1.5 : 0}
                            opacity={grown ? (isActive ? 1 : 0.88) : 0}
                            className="rpihm-grow-y"
                            style={{
                              transform: grown ? "scaleY(1)" : "scaleY(0)",
                              transitionDelay: `${Math.min(idx * 65, 500)}ms`,
                            }}
                          />
                        )}
                        {showBarValues && !pt.isZeroDay && (
                          <text
                            x={bx + renderW / 2}
                            y={bh >= 28 ? by + 16 : by - 6}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill={bh >= 28 ? "#FFFFFF" : "#0B1528"}
                            className="pointer-events-none"
                            style={{ fontVariantNumeric: "tabular-nums" }}
                          >
                            {formatCompactINR(pt.dailyAmount)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Restrained Demand Target Reference Line */}
                  {demandTargetY !== null && (
                    <g>
                      <line
                        x1={0}
                        y1={demandTargetY}
                        x2={plotW}
                        y2={demandTargetY}
                        stroke="#B91C2A"
                        strokeWidth="1.25"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={plotW - 2}
                        y={demandTargetY - 6}
                        textAnchor="end"
                        fontSize="11"
                        fontWeight="700"
                        fill="#B91C2A"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        Demand ₹{totalInvoiced.toLocaleString("en-IN")}
                      </text>
                    </g>
                  )}

                  {/* Sharp Stepped Cumulative Line */}
                  {stepLinePath && (
                    <path
                      d={stepLinePath}
                      fill="none"
                      stroke="#0F766E"
                      strokeWidth="2.2"
                      strokeLinejoin="miter"
                      pathLength={1}
                      strokeDasharray={1}
                      strokeDashoffset={grown ? 0 : 1}
                      className="rpihm-draw-path"
                    />
                  )}

                  {/* Crisp Markers, Labels, X-Axis Dates & Hit Zones */}
                  {visiblePoints.map((pt, idx) => {
                    const bandX = xScale(pt.dateKey) ?? 0;
                    const bw = xScale.bandwidth();
                    const cx = bandX + bw / 2;
                    const cy = yScale(pt.cumulativeAmount);
                    const isActive = activeKey === pt.dateKey;
                    const isLatest = pt.dateKey === latestReceiptKey;
                    const showXTick = idx % xTickStep === 0 || idx === visiblePoints.length - 1 || isActive;

                    return (
                      <g key={`pt-${pt.dateKey}`}>
                        {(!pt.isZeroDay || n <= 12 || isActive) && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isActive ? 4.8 : isLatest ? 4.2 : pt.isZeroDay ? 2.5 : 3.6}
                            fill={isActive || isLatest ? "#0F766E" : "#FFFFFF"}
                            stroke="#0F766E"
                            strokeWidth="2"
                          />
                        )}

                        {n <= 6 && !pt.isZeroDay && (
                          <text
                            x={cx}
                            y={Math.max(12, cy - 10)}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="700"
                            fill="#0F766E"
                            style={{ fontVariantNumeric: "tabular-nums" }}
                          >
                            {formatCompactINR(pt.cumulativeAmount)}
                          </text>
                        )}

                        {showXTick && (
                          <text
                            x={cx}
                            y={plotH + 20}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight={isActive ? "700" : "500"}
                            fill={isActive ? "#0B1528" : "#64748B"}
                          >
                            {pt.label}
                          </text>
                        )}

                        {n <= 6 && !pt.isZeroDay && (
                          <text x={cx} y={plotH + 35} textAnchor="middle" fontSize="10.5" fill="#64748B">
                            {pt.receiptCount} {pt.receiptCount === 1 ? "rcpt" : "rcpts"}
                          </text>
                        )}

                        <rect
                          x={bandX}
                          y={0}
                          width={bw}
                          height={plotH + 40}
                          fill="transparent"
                          role="button"
                          tabIndex={0}
                          aria-pressed={selectedKey === pt.dateKey}
                          aria-label={`${pt.label}: daily ₹${pt.dailyAmount.toLocaleString("en-IN")} (${pt.receiptCount} receipts), cumulative ₹${pt.cumulativeAmount.toLocaleString("en-IN")}, remaining ₹${Math.max(0, totalInvoiced - pt.cumulativeAmount).toLocaleString("en-IN")}`}
                          className="cursor-pointer focus:outline-none"
                          onMouseEnter={() => setHoveredKey(pt.dateKey)}
                          onFocus={() => setHoveredKey(pt.dateKey)}
                          onBlur={() => setHoveredKey(null)}
                          onClick={() => setSelectedKey((prev) => (prev === pt.dateKey ? null : pt.dateKey))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedKey((prev) => (prev === pt.dateKey ? null : pt.dateKey));
                            }
                          }}
                        />
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Compact Reconciled Payment Channels Bar */}
            <div className="pt-2.5 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2 text-[12px] rpihm-tabular">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-bold text-[#0B1528] uppercase tracking-wider text-[11px]">Channels</span>
                {paymentChannels.map((ch, idx) => {
                  const pct = totalChannelAmt > 0 ? Math.round((ch.amount / totalChannelAmt) * 100) : 0;
                  const color = CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
                  return (
                    <span key={ch.method} className="inline-flex items-center gap-1.5 text-slate-700">
                      <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: color }} />
                      <strong className="text-[#0B1528]">{ch.method.replace(/_/g, "/")}</strong>
                      <span className="font-mono">₹{ch.amount.toLocaleString("en-IN")}</span>
                      <span className="text-slate-500">({pct}%)</span>
                    </span>
                  );
                })}
              </div>

              <span className={`font-semibold ${totalChannelAmt === totalCollected ? "text-[#0F766E]" : "text-[#B91C2A]"}`}>
                {totalChannelAmt === totalCollected ? "Reconciled ✓" : "Variance"}
              </span>
            </div>
          </div>
        </div>
      </section>
    </GlassSurface>
  );
};
