"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type { CategoryDatum } from "@/lib/viz/types";
import { selectCategoryVisualization } from "@/lib/viz/autoSelect";
import { useInViewGrow } from "@/lib/viz/useInViewGrow";

interface ProgrammeTreemapChartProps {
  items: CategoryDatum[];
  academicYearCode: string;
  variant?: "light" | "command";
}

interface TreeNodeData {
  name: string;
  children?: CategoryDatum[];
  item?: CategoryDatum;
}

export const ProgrammeTreemapChart: React.FC<ProgrammeTreemapChartProps> = ({
  items,
  academicYearCode,
  variant = "light",
}) => {
  const isDark = variant === "command";
  const [view, setView] = useState<"TREEMAP" | "BARS">("TREEMAP");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { ref: containerRef, active: grown } = useInViewGrow<HTMLDivElement>(0.12);

  const groups = useMemo(
    () => Array.from(new Set(items.map((i) => i.group))).filter(Boolean),
    [items]
  );

  const filtered = useMemo(
    () =>
      items
        .filter((i) => i.value > 0 && (groupFilter === "ALL" || i.group === groupFilter))
        .sort((a, b) => b.value - a.value),
    [items, groupFilter]
  );

  const rec = useMemo(() => selectCategoryVisualization(filtered), [filtered]);
  const total = filtered.reduce((s, i) => s + i.value, 0);
  const maxVal = Math.max(1, ...filtered.map((i) => i.value));

  const effectiveView = rec.kind === "RANKED_BAR" ? "BARS" : view;

  // D3 Squarified Treemap geometry
  const mapW = 720;
  const mapH = 310;
  const leaves = useMemo(() => {
    if (filtered.length === 0) return [];
    const rootData: TreeNodeData = { name: "root", children: filtered };
    const root = hierarchy<TreeNodeData | CategoryDatum>(rootData)
      .sum((d) => ("value" in d ? d.value : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

    const layout = treemap<TreeNodeData | CategoryDatum>()
      .size([mapW, mapH])
      .paddingInner(6)
      .round(true)
      .tile(treemapSquarify);

    const rectRoot = layout(root);
    return rectRoot.leaves().map((leaf) => ({
      x0: leaf.x0,
      y0: leaf.y0,
      x1: leaf.x1,
      y1: leaf.y1,
      item: leaf.data as CategoryDatum,
    }));
  }, [filtered]);

  return (
    <div ref={containerRef} className={`rounded-2xl p-4 sm:p-5 space-y-4 ${isDark ? "rpihm-cmd-panel" : "rpihm-glass-panel"}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className={`text-lg font-bold font-serif ${isDark ? "text-white" : "text-[#0B1528]"}`}>
            Programme Enrolment Intelligence
          </h2>
          <p className={`text-[13px] ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            {total} active students across {filtered.length} programmes in AY {academicYearCode}. Area equals exact student share.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start shrink-0">
          {rec.kind === "PROGRAMME_TREEMAP" && (
            <div className={`inline-flex p-0.5 rounded-lg border ${isDark ? "bg-[#071121] border-white/12" : "bg-slate-100 border-slate-200"}`}>
              {(["TREEMAP", "BARS"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={`px-2.5 py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${view === mode ? (isDark ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/30" : "bg-[#0B1528] text-white") : (isDark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-[#0B1528]")}`}
                >
                  {mode === "TREEMAP" ? "Treemap" : "Ranked Bars"}
                </button>
              ))}
            </div>
          )}
          <Link
            href="/modules/students"
            className={`text-[12.5px] font-semibold hover:underline px-1 ${isDark ? "text-cyan-300" : "text-[#1657D9]"}`}
          >
            Directory →
          </Link>
        </div>
      </div>

      {/* Wing Filter Pills */}
      {groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGroupFilter("ALL")}
            className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${groupFilter === "ALL" ? (isDark ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/30" : "bg-[#0B1528] text-white") : (isDark ? "bg-white/[0.05] text-slate-300 hover:bg-white/10 border border-white/10" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}`}
          >
            All Wings ({items.reduce((s, i) => s + i.value, 0)})
          </button>
          {groups.map((g) => {
            const sum = items.filter((i) => i.group === g).reduce((s, i) => s + i.value, 0);
            const swatch = g === "Hospitality" ? "#D92534" : g === "Technology" ? "#1657D9" : "#0B1528";
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${groupFilter === g ? (isDark ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/30" : "bg-[#0B1528] text-white") : (isDark ? "bg-white/[0.05] text-slate-300 hover:bg-white/10 border border-white/10" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}`}
              >
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: groupFilter === g ? "#FFFFFF" : swatch }} />
                {g} ({sum})
              </button>
            );
          })}
        </div>
      )}

      {rec.kind === "EMPTY" ? (
        <div className={`rounded-xl border border-dashed py-10 text-center text-[14px] ${isDark ? "border-slate-700 bg-slate-900/50 text-slate-400" : "border-slate-300 bg-slate-50 text-slate-500"}`}>
          {rec.rationale}
        </div>
      ) : effectiveView === "TREEMAP" ? (
        /* Responsive Proportional Treemap (desktop SVG + clean mobile stacked grid) */
        <>
          <div className="hidden sm:block w-full overflow-hidden rounded-xl">
            <svg
              viewBox={`0 0 ${mapW} ${mapH}`}
              className="w-full h-auto block"
              role="img"
              aria-label="Proportional squarified treemap of active programme enrolments"
              onMouseLeave={() => setHoveredId(null)}
            >
              <defs>
                {leaves.map(({ x0, y0, x1, y1, item }) => {
                  const clipId = `tm-clip-${item.id.replace(/[^a-zA-Z0-9]/g, "")}`;
                  return (
                    <clipPath key={clipId} id={clipId}>
                      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={10} />
                    </clipPath>
                  );
                })}
              </defs>
              {leaves.map(({ x0, y0, x1, y1, item }, idx) => {
                const w = x1 - x0;
                const h = y1 - y0;
                const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                const isHovered = hoveredId === item.id;
                const dimmed = hoveredId !== null && !isHovered;
                const showFullName = w >= 220 && h >= 95;
                const isMedium = w >= 115 && h >= 70;
                const clipId = `tm-clip-${item.id.replace(/[^a-zA-Z0-9]/g, "")}`;
                return (
                  <Link key={item.id} href={item.href || "/modules/students"}>
                    <g clipPath={`url(#${clipId})`}>
                      <g
                        onMouseEnter={() => setHoveredId(item.id)}
                        className="cursor-pointer rpihm-tile-pop"
                        style={{
                          opacity: grown ? (dimmed ? 0.5 : 1) : 0,
                          transform: grown ? "scale(1)" : "scale(0.92)",
                          transitionDelay: `${idx * 130}ms`,
                        }}
                      >
                      <rect
                        x={x0}
                        y={y0}
                        width={w}
                        height={h}
                        rx={10}
                        fill={item.color}
                      />
                      <rect
                        x={x0}
                        y={y0}
                        width={w}
                        height={h}
                        rx={10}
                        fill="#FFFFFF"
                        opacity={isHovered ? 0.1 : 0}
                      />
                      <text
                        x={x0 + 12}
                        y={y0 + 26}
                        fill="#FFFFFF"
                        fontSize={showFullName ? "16" : "14"}
                        fontWeight="800"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {item.value}{" "}
                        <tspan fontWeight="500" fontSize="13" fill="rgba(255,255,255,0.9)">
                          ({pct}%)
                        </tspan>
                      </text>
                      <text
                        x={x0 + 12}
                        y={y0 + 48}
                        fill="#FFFFFF"
                        fontSize="14"
                        fontWeight="700"
                      >
                        {showFullName ? item.label : item.code}
                      </text>
                      {showFullName && (
                        <text
                          x={x0 + 12}
                          y={y0 + 68}
                          fill="rgba(255,255,255,0.88)"
                          fontSize="13"
                          fontWeight="500"
                        >
                          {item.code} • {item.group}
                        </text>
                      )}
                      {!showFullName && isMedium && (
                        <text
                          x={x0 + 12}
                          y={y0 + 68}
                          fill="rgba(255,255,255,0.88)"
                          fontSize="13"
                        >
                          {item.group}
                        </text>
                      )}
                      <title>{`${item.label} (${item.code}): ${item.value} students (${pct}%)`}</title>
                      </g>
                    </g>
                  </Link>
                );
              })}
            </svg>
          </div>

          {/* Mobile Friendly Exact-Readable Tile Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:hidden rpihm-tabular">
            {filtered.map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <Link
                  key={item.id}
                  href={item.href || "/modules/students"}
                  className="rounded-xl p-3.5 text-white flex items-center justify-between gap-3"
                  style={{ backgroundColor: item.color }}
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold truncate">{item.label}</div>
                    <div className="text-[13px] text-white/85">{item.code} • {item.group}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-extrabold">{item.value}</div>
                    <div className="text-[13px] text-white/90">{pct}%</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      ) : (
        /* Ranked Linear Comparison View */
        <div className="space-y-3.5 rpihm-tabular">
          {filtered.map((item, idx) => {
            const widthPct = Math.max(5, Math.round((item.value / maxVal) * 100));
            const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            return (
              <Link
                key={item.id}
                href={item.href || "/modules/students"}
                className={`block space-y-1.5 rounded-xl p-2 -mx-2 transition-colors ${isDark ? "hover:bg-white/[0.05]" : "hover:bg-slate-50"}`}
              >
                <div className="flex items-center justify-between gap-3 text-[13.5px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-bold text-slate-400 w-5 shrink-0">{idx + 1}.</span>
                    <span className="h-3 w-3 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                    <span className={`font-bold truncate ${isDark ? "text-white" : "text-[#0B1528]"}`}>{item.label}</span>
                    <span className="hidden sm:inline font-mono text-[12px] text-slate-400">{item.code}</span>
                  </div>
                  <span className={`shrink-0 whitespace-nowrap ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                    <strong className={isDark ? "text-white" : "text-[#0B1528]"}>{item.value}</strong> students ({sharePct}%)
                  </span>
                </div>
                <div className={`h-2.5 w-full rounded-full overflow-hidden ${isDark ? "bg-white/10" : "bg-slate-100"}`}>
                  <div
                    className="h-full rounded-full rpihm-grow-x"
                    style={{
                      width: grown ? `${widthPct}%` : "0%",
                      backgroundColor: item.color,
                      transitionDelay: `${idx * 120}ms`,
                    }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Always-visible compact legend */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[12.5px] ${isDark ? "border-white/10 text-slate-400" : "border-slate-100 text-slate-600"}`}>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-xs bg-[#1657D9]" />
            <span>Technology &amp; Computing</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-xs bg-[#D92534]" />
            <span>Hospitality &amp; Culinary Arts</span>
          </span>
        </div>
        <span className="text-slate-500">Click any programme tile to open Students</span>
      </div>
    </div>
  );
};
