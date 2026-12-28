"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/common/Icon";
import { ModuleData } from "@/types/campus";
import dynamic from "next/dynamic";

// Each module is loaded when selected, keeping unrelated consoles out of the
// initial client bundle. Keep server rendering enabled for the selected view.
const loading = () => (
  <div role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
    Loading module workspace…
  </div>
);
const AcademicsView = dynamic(() => import("@/components/modules/AcademicsView").then(m => m.AcademicsView), { loading });
const StudentsView = dynamic(() => import("@/components/modules/students/StudentsView").then(m => m.StudentsView), { loading });
const FacultyView = dynamic(() => import("@/components/modules/faculty/FacultyView").then(m => m.FacultyView), { loading });
const AttendanceView = dynamic(() => import("@/components/modules/attendance/AttendanceView").then(m => m.AttendanceView), { loading });
const TimetableView = dynamic(() => import("@/components/modules/timetable/TimetableView").then(m => m.TimetableView), { loading });
const ExaminationsView = dynamic(() => import("@/components/modules/examinations/ExaminationsView").then(m => m.ExaminationsView), { loading });
const FinanceView = dynamic(() => import("@/components/modules/finance/FinanceView").then(m => m.FinanceView), { loading });
const ReportsView = dynamic(() => import("@/components/modules/reports/ReportsView"), { loading });
const SettingsView = dynamic(() => import("@/components/modules/settings/SettingsView"), { loading });
const NoticesView = dynamic(() => import("@/components/modules/notices/NoticesView").then(m => m.NoticesView), { loading });
const CalendarView = dynamic(() => import("@/components/modules/calendar/CalendarView").then(m => m.CalendarView), { loading });
const HelpSupportView = dynamic(() => import("@/components/modules/help/HelpSupportView").then(m => m.HelpSupportView), { loading });
const PlacementsView = dynamic(() => import("@/components/modules/placements/PlacementsView").then(m => m.PlacementsView), { loading });
const FacilitiesView = dynamic(() => import("@/components/modules/facilities/FacilitiesView").then(m => m.FacilitiesView), { loading });

interface ModulePlaceholderProps {
  module: ModuleData;
}

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({ module }) => {
  if (module.slug === "students") {
    return <StudentsView />;
  }

  if (module.slug === "academics") {
    return <AcademicsView />;
  }

  if (module.slug === "faculty") {
    return <FacultyView />;
  }

  if (module.slug === "attendance") {
    return <AttendanceView initialTab="mark" />;
  }

  if (module.slug === "timetable") {
    return <TimetableView />;
  }

  if (module.slug === "examinations") {
    return <ExaminationsView />;
  }

  if (module.slug === "finance" || module.slug === "fees") {
    return <FinanceView />;
  }

  if (module.slug === "reports") {
    return <ReportsView />;
  }

  if (module.slug === "settings") {
    return <SettingsView />;
  }

  if (module.slug === "notices") {
    return <NoticesView />;
  }

  if (module.slug === "calendar") {
    return <CalendarView />;
  }

  if (module.slug === "help") {
    return <HelpSupportView />;
  }

  if (module.slug === "placements") {
    return <PlacementsView />;
  }

  if (module.slug === "facilities") {
    return <FacilitiesView />;
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link
          href="/"
          className="hover:text-[#1657D9] flex items-center space-x-1 font-medium"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="text-slate-400">Modules</span>
        <span>/</span>
        <span className="font-bold text-slate-900">
          {module.title}
        </span>
      </nav>

      {/* Module Banner Header with Camouflage Background and Hover Zoom */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 shadow-xs group bg-[#071322]">
        {/* Full-box background camouflage image with smooth cursor hover zoom */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt="R. P. Institute of Hospitality & Management Campus Signage"
            fill
            sizes="100vw"
            className="object-cover object-right opacity-80 transition-transform duration-700 ease-out group-hover:scale-108"
            priority
          />
          {/* Frosted white camouflage overlay */}
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/70 z-10 backdrop-blur-[1.5px]"></div>
        </div>

        <div className="relative z-10 p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start space-x-4">
              <div className="p-3.5 rounded-2xl bg-blue-50 text-[#1657D9] border border-blue-100 shrink-0">
                <Icon name={module.icon} className="h-8 w-8" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1657D9]">
                    {module.department}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    Roadmapped Module
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-serif mt-1">
                  {module.title}
                </h1>
                <p className="text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
                  {module.description}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center space-x-2">
              <Link
                href="/"
                className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-white/90 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all border border-slate-200 shadow-2xs backdrop-blur-xs"
              >
                <Icon name="arrow-left" className="h-4 w-4" />
                <span>Back to Dashboard</span>
              </Link>
            </div>
          </div>

          {/* Institutional Metadata Strip */}
          <div className="mt-6 pt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/80 backdrop-blur-xs p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                Academic Jurisdiction
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">
                University of Mumbai Scheme
              </div>
            </div>
            <div className="bg-white/80 backdrop-blur-xs p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                Operational Session
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">
                Academic Year 2026 – 2027
              </div>
            </div>
            <div className="bg-white/80 backdrop-blur-xs p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                Engineering Status
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">
                Scheduled in Canonical Roadmap
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Campus Infrastructure Showcase (Featured for Hospitality Labs & Facilities) */}
      {module.slug === "facilities" && (
        <div className="rounded-2xl bg-white p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-serif">
                Campus Infrastructure & Academic Facilities
              </h3>
              <p className="text-xs text-slate-500">
                On-site facilities at R. P. Institute of Hospitality & Management, Vasai (West)
              </p>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#1657D9] border border-blue-100">
              Vasai West Campus
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            {/* Facility Card 1: Multi-Level Academic Block */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group shadow-2xs">
              <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                <Image
                  src="/images/campus-staircase.png"
                  alt="Multi-Level Academic Block & Laboratory Access"
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
                <span className="absolute bottom-2.5 left-3 text-xs font-bold text-white drop-shadow-sm">
                  Academic Block & Lab Staircase
                </span>
              </div>
              <div className="p-3 text-xs text-slate-600">
                Multi-level vertical circulation connecting basic training kitchens, advanced bakery units, and IT laboratories.
              </div>
            </div>

            {/* Facility Card 2: Student Walkway & Academic Corridors */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group shadow-2xs">
              <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                <Image
                  src="/images/campus-walkway.png"
                  alt="Student Academic Walkway & Inspiration Corridors"
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
                <span className="absolute bottom-2.5 left-3 text-xs font-bold text-white drop-shadow-sm">
                  Student Walkway & Inspiration Hall
                </span>
              </div>
              <div className="p-3 text-xs text-slate-600">
                Covered daylight thoroughfare lined with lush greenery and inspirational memorials of Dr. APJ Abdul Kalam and Albert Einstein.
              </div>
            </div>

            {/* Facility Card 3: Main Entrance & Admissions Portal */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group shadow-2xs">
              <div className="relative h-44 w-full bg-slate-900 overflow-hidden">
                <Image
                  src="/images/campus-front-gate.jpg"
                  alt="Campus Main Entrance & Affiliation Board"
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
                <span className="absolute bottom-2.5 left-3 text-xs font-bold text-white drop-shadow-sm">
                  Campus Gate & Degree Center
                </span>
              </div>
              <div className="p-3 text-xs text-slate-600">
                Official institutional gateway hosting admissions counseling for Hospitality Studies, Computer Science, and Data Science.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Planned Architecture & Feature Specifications */}
      <div className="relative overflow-hidden rounded-2xl bg-white p-6 border border-slate-200 shadow-xs space-y-4 group hover:border-[#1657D9]/40 hover:shadow-md transition-all">
        {/* Subtle campus camouflage backdrop with hover zoom */}
        <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-[0.05] transition-opacity duration-500 overflow-hidden pointer-events-none">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt=""
            fill
            sizes="100vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-108"
          />
        </div>

        <div className="relative z-10 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Planned Architecture & Capability Specifications
            </h3>
            <p className="text-xs text-slate-500">
              Capabilities scheduled for full transactional implementation under University of Mumbai guidelines
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {module.plannedFeatures.map((feat, idx) => (
              <div
                key={idx}
                className="relative overflow-hidden p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start space-x-3 group/item hover:border-[#1657D9]/40 hover:shadow-2xs transition-all"
              >
                <div className="p-1 rounded-full bg-blue-100 text-[#1657D9] shrink-0 mt-0.5 relative z-10">
                  <Icon name="check-circle" className="h-4 w-4" />
                </div>
                <div className="relative z-10">
                  <h4 className="text-xs font-bold text-slate-900">
                    {feat}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Scheduled for dedicated transactional data modeling and role authorization enforcement.
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <Icon name="information-circle" className="h-4 w-4 text-[#1657D9] shrink-0" />
              <span>
                Mock operational records have been removed to preserve genuine data integrity. Active ERP records reside in SQLite for fully implemented modules.
              </span>
            </div>
            <Link
              href="/modules/students"
              className="text-[#1657D9] hover:underline font-semibold text-xs shrink-0"
            >
              Inspect Active Roster →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
