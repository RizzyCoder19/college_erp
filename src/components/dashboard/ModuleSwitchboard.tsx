"use client";

import React from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";
import { AnimatedReveal } from "@/components/common/AnimatedReveal";
import { MODULES_LIST } from "@/data/mockData";

export const ModuleSwitchboard: React.FC = () => {
  const featuredModules = [
    MODULES_LIST.find((m) => m.slug === "students"),
    MODULES_LIST.find((m) => m.slug === "academics"),
    MODULES_LIST.find((m) => m.slug === "faculty"),
    MODULES_LIST.find((m) => m.slug === "attendance"),
    MODULES_LIST.find((m) => m.slug === "examinations"),
    MODULES_LIST.find((m) => m.slug === "finance"),
    MODULES_LIST.find((m) => m.slug === "facilities"),
    MODULES_LIST.find((m) => m.slug === "reports"),
  ].filter(Boolean);

  return (
    <AnimatedReveal delay={130}>
      <section id="switchboard" className="space-y-3">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-300/60">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[16px] font-bold tracking-tight text-[#0B1528] font-serif">
              Explore Modules
            </h2>
            <p className="hidden sm:inline text-[12px] text-slate-500">
              Technology &amp; Hospitality ERP subsystems
            </p>
          </div>

          <Link
            href="/modules/academics"
            className="text-[12.5px] font-semibold text-[#1657D9] hover:underline flex items-center space-x-1"
          >
            <span>All Modules</span>
            <Icon name="arrow-right" className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {featuredModules.map((module) => {
            if (!module) return null;
            return (
              <Link
                key={module.slug}
                href={`/modules/${module.slug}`}
                className="rpihm-glass-panel rounded-xl px-4 py-3 flex items-center justify-between group"
              >
                <div className="flex items-center space-x-3 min-w-0 pr-2">
                  <div className="p-2 rounded-lg bg-blue-50 text-[#1657D9] border border-blue-100 group-hover:bg-[#0B1528] group-hover:text-white group-hover:border-[#0B1528] transition-colors shrink-0">
                    <Icon name={module.icon} className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-bold text-[#0B1528] group-hover:text-[#1657D9] transition-colors truncate">
                      {module.title}
                    </h3>
                    <p className="text-[12px] text-slate-500 line-clamp-1">
                      {module.description}
                    </p>
                  </div>
                </div>

                <Icon
                  name="chevron-right"
                  className="h-4 w-4 text-slate-400 group-hover:text-[#1657D9] group-hover:translate-x-0.5 transition-all shrink-0"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </AnimatedReveal>
  );
};
