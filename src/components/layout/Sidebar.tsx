"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon } from "@/components/common/Icon";
import { MODULES_LIST } from "@/data/mockData";
import { useWorkspaceIdentity } from "@/components/layout/WorkspaceIdentityContext";
import { hasPermission } from "@/lib/auth/roles";

interface SidebarProps {
  onNavigate?: () => void;
}

export const SidebarInner: React.FC<SidebarProps> = ({ onNavigate }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams ? (searchParams.get("tab") || "overview") : "overview";
  const currentUser = useWorkspaceIdentity();

  const isDashboard = pathname === "/";
  const isStudent = currentUser?.role === "STUDENT_VIEWER" || pathname.startsWith("/portal/student");
  const isFaculty = currentUser?.role === "FACULTY_MEMBER" || pathname.startsWith("/portal/faculty");
  const isPortalUser = isStudent || isFaculty;

  // Filter modules into main navigation and system navigation
  const mainModules = MODULES_LIST.filter((m) => m.category === "main");
  const systemModules = MODULES_LIST.filter((m) => m.category === "system");

  return (
    <div className="flex h-full w-full flex-col bg-transparent text-slate-300 select-none text-[15px]">
      {/* Brand & Official Logo Header with Crimson Institutional Accent */}
      <div className="relative overflow-hidden px-5 py-5 border-b border-white/10 bg-[#070E1C]/80 backdrop-blur-sm group">
        <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-[#D92534] via-[#B91C1C] to-[#1657D9]" />
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none opacity-15 group-hover:opacity-28 transition-opacity duration-500">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt=""
            fill
            sizes="300px"
            className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#070E1C]/70 via-[#070E1C]/85 to-[#070E1C]"></div>
        </div>

        <Link
          href="/"
          onClick={onNavigate}
          className="relative z-10 flex flex-col gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
        >
          {/* Official Logo without white box */}
          <div className="py-1 px-0.5 transition-all">
            <Image
              src="/images/rpihm-logo-transparent.webp"
              alt="R. P. Institute of Hospitality & Management"
              width={210}
              height={52}
              className="h-auto w-full object-contain filter drop-shadow-xs"
              priority
            />
          </div>

          <div className="mt-1">
            <div className="flex items-center space-x-2">
              <span className="text-[16px] font-bold text-white tracking-tight">
                CampusOS
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#D92534]/20 text-rose-200 border border-[#D92534]/40 tracking-wide">
                ERP
              </span>
            </div>
            <p className="text-[12px] text-slate-400 font-medium mt-0.5">
              Institutional ERP • Vasai
            </p>
          </div>
        </Link>
      </div>

      {/* Navigation Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {isStudent ? (
          /* Student Self-Service Navigation */
          <nav className="space-y-1">
            <div className="px-3.5 text-xs font-bold uppercase tracking-wider text-blue-400 mb-2 flex items-center justify-between">
              <span>STUDENT WORKSPACE</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 font-mono">PORTAL</span>
            </div>

            {[
              { id: "overview", href: "/portal/student?tab=overview", label: "Profile & Overview", icon: "user" },
              { id: "academics", href: "/portal/student?tab=academics", label: "Academics & Curriculum", icon: "academic-cap" },
              { id: "timetable", href: "/portal/student?tab=timetable", label: "Class Schedule", icon: "calendar" },
              { id: "attendance", href: "/portal/student?tab=attendance", label: "Attendance Ledger", icon: "clipboard-check" },
              { id: "examinations", href: "/portal/student?tab=examinations", label: "Examinations", icon: "award" },
              { id: "fees", href: "/portal/student?tab=fees", label: "Fee Ledger", icon: "currency-rupee" },
              { id: "documents", href: "/portal/student?tab=documents", label: "Compliance Documents", icon: "document-duplicate" },
              { id: "calendar", href: "/portal/student?tab=calendar", label: "Events & Calendar", icon: "calendar" },
            ].map((item) => {
              const isActive = pathname.startsWith("/portal/student") && currentTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={onNavigate}
                  className={`magic-nav-item flex items-center justify-between rounded-xl px-3.5 py-2.5 transition-all text-[14px] font-medium ${
                    isActive
                      ? "magic-nav-active bg-gradient-to-r from-[#1657D9] to-[#2563EB] text-white font-semibold shadow-md border-l-4 border-blue-300 pl-2.5"
                      : "text-slate-300 hover:bg-[#13223E] hover:text-white border-l-4 border-transparent pl-2.5"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon
                      name={item.icon}
                      className={`h-4.5 w-4.5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.id === "academics" && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${isActive ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"}`}>
                      5
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        ) : isFaculty ? (
          /* Faculty Self-Service Navigation */
          <nav className="space-y-1">
            <div className="px-3.5 text-xs font-bold uppercase tracking-wider text-blue-400 mb-2 flex items-center justify-between">
              <span>FACULTY WORKSPACE</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-mono">STAFF</span>
            </div>

            {[
              { id: "overview", href: "/portal/faculty?tab=overview", label: "Overview & Workload", icon: "dashboard" },
              { id: "classes", href: "/portal/faculty?tab=classes", label: "Assigned Classes", icon: "book-open" },
              { id: "timetable", href: "/portal/faculty?tab=timetable", label: "Weekly Schedule", icon: "calendar" },
              { id: "roster", href: "/portal/faculty?tab=roster", label: "Class Rosters", icon: "user-group" },
              { id: "attendance", href: "/portal/faculty?tab=attendance", label: "Attendance History", icon: "clipboard-check" },
              { id: "curriculum", href: "/portal/faculty?tab=curriculum", label: "Course Curriculum", icon: "academic-cap" },
              { id: "calendar", href: "/portal/faculty?tab=calendar", label: "Events & Calendar", icon: "calendar" },
            ].map((item) => {
              const isActive = pathname.startsWith("/portal/faculty") && currentTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={onNavigate}
                  className={`magic-nav-item flex items-center justify-between rounded-xl px-3.5 py-2.5 transition-all text-[14px] font-medium ${
                    isActive
                      ? "magic-nav-active bg-gradient-to-r from-[#1657D9] to-[#2563EB] text-white font-semibold shadow-md border-l-4 border-blue-300 pl-2.5"
                      : "text-slate-300 hover:bg-[#13223E] hover:text-white border-l-4 border-transparent pl-2.5"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon
                      name={item.icon}
                      className={`h-4.5 w-4.5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.id === "classes" && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${isActive ? "bg-white/20 text-white" : "bg-slate-800 text-slate-400"}`}>
                      1
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        ) : (
          <>
            {/* Dashboard Link with Editorial Crimson Rail Active Indicator */}
            <nav className="space-y-1">
              <div className="px-3 text-[11.5px] font-bold uppercase tracking-[0.12em] text-slate-400/80 mb-2">
                Overview
              </div>
              <Link
                href="/"
                onClick={onNavigate}
                className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3 py-2.5 text-[14px] transition-all border-l-[3px] ${
                  isDashboard
                    ? "magic-nav-active bg-white/[0.11] text-white font-semibold border-[#D92534] shadow-xs"
                    : "text-slate-300 hover:bg-white/[0.06] hover:text-white border-transparent"
                }`}
              >
                <Icon
                  name="dashboard"
                  className={`h-5 w-5 shrink-0 ${
                    isDashboard ? "text-rose-300" : "text-slate-400"
                  }`}
                />
                <span>Dashboard</span>
              </Link>
            </nav>

            {/* Core Academic & Administrative Modules */}
            <nav className="space-y-1">
              <div className="px-3 text-[11.5px] font-bold uppercase tracking-[0.12em] text-slate-400/80 mb-2">
                Institutional Modules
              </div>
              {mainModules.map((module) => {
                const isActive = pathname === `/modules/${module.slug}`;
                return (
                  <Link
                    key={module.slug}
                    href={`/modules/${module.slug}`}
                    title={module.title}
                    onClick={onNavigate}
                    className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3 py-2.5 text-[14px] leading-snug transition-all border-l-[3px] ${
                      isActive
                        ? "magic-nav-active bg-white/[0.11] text-white font-semibold border-[#D92534] shadow-xs"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white border-transparent"
                    }`}
                  >
                    <Icon
                      name={module.icon}
                      className={`h-[18px] w-[18px] shrink-0 ${
                        isActive ? "text-rose-300" : "text-slate-400"
                      }`}
                    />
                    <span className="leading-snug">{module.title}</span>
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        {/* System Group: Only for Administrators; Support group for portal users */}
        {isPortalUser ? (
          <div>
            <div className="px-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              SUPPORT
            </div>
            <nav className="space-y-1">
              <Link
                href="/modules/help"
                onClick={onNavigate}
                className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3.5 py-2 transition-all ${
                  pathname === "/modules/help"
                    ? "magic-nav-active bg-[#1657D9] text-white font-semibold shadow-md"
                    : "text-slate-300 hover:bg-[#13223E] hover:text-white"
                }`}
              >
                <Icon
                  name="question-mark-circle"
                  className={`h-5 w-5 shrink-0 ${
                    pathname === "/modules/help" ? "text-white" : "text-slate-400"
                  }`}
                />
                <span>Help & Support</span>
              </Link>
            </nav>
          </div>
        ) : (
          <div>
            <div className="px-3 text-[11.5px] font-bold uppercase tracking-[0.12em] text-slate-400/80 mb-2">
              System &amp; Support
            </div>
            <nav className="space-y-1">
              {(currentUser?.role === "SYSTEM_ADMIN" || hasPermission(currentUser?.role ?? "", "MANAGE_ACADEMICS")) && (
                <Link
                  href="/modules/imports"
                  onClick={onNavigate}
                  className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3 py-2.5 text-[14px] transition-all border-l-[3px] ${pathname === "/modules/imports" ? "magic-nav-active bg-white/[0.11] text-white font-semibold border-[#D92534] shadow-xs" : "text-slate-300 hover:bg-white/[0.06] hover:text-white border-transparent"}`}
                >
                  <Icon name="document-text" className={`h-[18px] w-[18px] shrink-0 ${pathname === "/modules/imports" ? "text-rose-300" : "text-slate-400"}`} />
                  <span>Bulk Imports</span>
                </Link>
              )}
              {systemModules.map((module) => {
                const isActive = pathname === `/modules/${module.slug}`;
                return (
                  <Link
                    key={module.slug}
                    href={`/modules/${module.slug}`}
                    onClick={onNavigate}
                    className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3 py-2.5 text-[14px] transition-all border-l-[3px] ${
                      isActive
                        ? "magic-nav-active bg-white/[0.11] text-white font-semibold border-[#D92534] shadow-xs"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white border-transparent"
                    }`}
                  >
                    <Icon
                      name={module.icon}
                      className={`h-[18px] w-[18px] shrink-0 ${
                        isActive ? "text-rose-300" : "text-slate-400"
                      }`}
                    />
                    <span>{module.title}</span>
                  </Link>
                );
              })}

              <Link
                href="/modules/help"
                onClick={onNavigate}
                className={`magic-nav-item flex items-center space-x-3 rounded-lg px-3 py-2.5 text-[14px] transition-all border-l-[3px] ${
                  pathname === "/modules/help"
                    ? "magic-nav-active bg-white/[0.11] text-white font-semibold border-[#D92534] shadow-xs"
                    : "text-slate-300 hover:bg-white/[0.06] hover:text-white border-transparent"
                }`}
              >
                <Icon
                  name="question-mark-circle"
                  className={`h-[18px] w-[18px] shrink-0 ${
                    pathname === "/modules/help" ? "text-rose-300" : "text-slate-400"
                  }`}
                />
                <span>Help &amp; Support</span>
              </Link>
            </nav>
          </div>
        )}
      </div>

      {/* Institutional System Footer with Camouflage Backdrop & Hover Zoom */}
      <div className="relative overflow-hidden p-3.5 border-t border-white/10 bg-[#070E1C]/60 backdrop-blur-sm group">
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none opacity-0 group-hover:opacity-20 transition-opacity duration-500">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt=""
            fill
            sizes="300px"
            className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-115"
          />
          <div className="absolute inset-0 bg-[#070E1C]/80 backdrop-blur-[1px]"></div>
        </div>

        <div className="relative z-10">
          <div className="flex items-center space-x-2 text-xs font-medium text-slate-300">
            <span className="font-semibold text-white">RPIHM CampusOS</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400">v0.1.0</span>
          </div>
          <p className="text-[12px] text-slate-400 mt-1 leading-snug">
            Vasai, Maharashtra • Affiliated to Univ. of Mumbai
          </p>
        </div>
      </div>
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = (props) => (
  <React.Suspense fallback={<div className="flex h-full w-full bg-[#0B1528]" />}>
    <SidebarInner {...props} />
  </React.Suspense>
);
