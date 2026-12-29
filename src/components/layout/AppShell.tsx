"use client";

import React, { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { LeaveDecisionPopup } from "@/components/layout/LeaveDecisionPopup";
import { Icon } from "@/components/common/Icon";
import { WorkspaceIdentityProvider } from "@/components/layout/WorkspaceIdentityContext";
import {
  AcademicYearProvider,
  useAcademicYear,
} from "@/components/layout/AcademicYearContext";

interface AppShellProps {
  children: React.ReactNode;
}

const AppShellInner: React.FC<AppShellProps> = ({ children }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {
    currentYear,
    selectedYear,
    isViewingHistorical,
    setSelectedYearCode,
  } = useAcademicYear();

  const sessionLabel = selectedYear?.code || currentYear?.code || "—";

  return (
    <div className="min-h-screen w-full bg-workspace text-slate-800 flex flex-col relative overflow-x-hidden">
      {/* 1. Desktop Persistent Dark Navy Optical Glass Sidebar */}
      <aside
        className="hidden lg:flex flex-col fixed top-0 bottom-0 left-0 w-64 h-screen z-40 rpihm-glass-sidebar border-r border-white/10 overflow-y-auto"
        aria-label="Institutional Sidebar"
      >
        <Sidebar />
      </aside>

      {/* 2. Mobile Responsive Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/60 backdrop-blur-md transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative flex w-72 max-w-xs flex-1 flex-col rpihm-glass-sidebar border-r border-white/15 shadow-2xl h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-3 right-3 z-10">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#13223E] cursor-pointer"
                aria-label="Close navigation drawer"
              >
                <Icon name="x-mark" className="h-5 w-5" />
              </button>
            </div>

            <Sidebar
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* 3. Main Workspace Column (Padded by 16rem / 256px on desktop to clear sidebar) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 w-full overflow-x-hidden">
        {/* Institutional Top Bar */}
        <TopBar onToggleMobileSidebar={() => setMobileMenuOpen(true)} />
        <LeaveDecisionPopup />

        {/* Historical Viewing-Year Notice Banner */}
        {isViewingHistorical && selectedYear && currentYear && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 sm:px-6 lg:px-8 text-[13px] text-amber-950 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <Icon name="calendar" className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                <strong>Viewing Academic Year: {selectedYear.code}</strong>
                {selectedYear.status !== "ACTIVE" ? ` (${selectedYear.status})` : " (Historical — Read-Only for Operational Writes)"}. Official Current Academic Year:{" "}
                <strong className="font-mono">{currentYear.code}</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedYearCode(currentYear.code)}
              className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              Return to {currentYear.code}
            </button>
          </div>
        )}

        {/* Dashboard / Module Content */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Institutional Footer */}
        <footer className="mt-auto border-t border-slate-200/80 bg-white/80 backdrop-blur-md px-4 py-4 text-[13px] text-slate-600 sm:px-6 lg:px-10">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-left">
            <div>
              <p className="font-semibold text-slate-800">
                R. P. Institute of Hospitality &amp; Management, Vasai
              </p>
              <p className="text-[12px] text-slate-500 mt-0.5">
                Affiliated to University of Mumbai • Approved by Govt. of Maharashtra • CampusOS ERP
              </p>
            </div>

            <div className="flex items-center space-x-3 text-[12px] text-slate-500">
              <span title="This environment contains synthetic records. Licensed stock portraits are illustrative and do not depict the named individuals.">Demonstration Environment</span>
              <span className="text-slate-300">|</span>
              <span>
                Viewing Session: <strong className="text-slate-800 rpihm-tabular">{sessionLabel}</strong>
                {currentYear && selectedYear?.id !== currentYear.id && (
                  <span className="ml-1.5 text-amber-800 font-medium">(Active: {currentYear.code})</span>
                )}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export const AppShell: React.FC<AppShellProps> = ({ children }) => (
  <WorkspaceIdentityProvider>
    <AcademicYearProvider>
      <AppShellInner>{children}</AppShellInner>
    </AcademicYearProvider>
  </WorkspaceIdentityProvider>
);
