"use client";

import React, { useState, useEffect, useTransition, useMemo } from "react";
import { Icon } from "@/components/common/Icon";
import { ModuleSearchInput } from "@/components/common/ui";
import { StatusPill } from "@/components/common/ui";
import { GlassSurface } from "@/components/ui/glass";
import { TactileButton } from "@/components/ui/tactile";
import { getCurrentUserAction } from "@/lib/actions/auth";
import {
  getSystemHealthAndBackupsAction,
  getSystemAuditLogsAction,
  getAcademicCalendarSettingsAction,
  getUserAccountsAdminAction,
} from "@/lib/actions/settings";
import type {
  SystemHealthAndBackupInfo,
  AuditLogItem,
  AcademicYearItem,
  UserAccountAdminItem,
} from "@/lib/dal/settingsRepository";
import { DeletionRequestsManagementPanel } from "./DeletionRequestsManagementPanel";
import { AcademicPoliciesPanel } from "./AcademicPoliciesPanel";
import { AcademicCouncilGovernancePanel } from "./AcademicCouncilGovernancePanel";

type SettingsTab =
  | "HEALTH"
  | "AUDIT_LOGS"
  | "ACADEMIC_YEARS"
  | "ACADEMIC_POLICIES"
  | "ACADEMIC_COUNCIL"
  | "USERS"
  | "DELETION_REQUESTS";

interface NavItem {
  id: SettingsTab;
  label: string;
  shortLabel: string;
  group: "INFRASTRUCTURE" | "GOVERNANCE" | "APPROVALS";
  mode: "READ_ONLY" | "INTERACTIVE";
  principalOnly?: boolean;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: "HEALTH", label: "System Health", shortLabel: "Health", group: "INFRASTRUCTURE", mode: "READ_ONLY", principalOnly: true, icon: "chart-bar" },
  { id: "AUDIT_LOGS", label: "Audit Log Journal", shortLabel: "Audit Logs", group: "INFRASTRUCTURE", mode: "READ_ONLY", principalOnly: true, icon: "document-text" },
  { id: "USERS", label: "User Roles", shortLabel: "Users", group: "INFRASTRUCTURE", mode: "READ_ONLY", principalOnly: true, icon: "users" },
  { id: "ACADEMIC_YEARS", label: "Academic Calendar", shortLabel: "Academic Years", group: "GOVERNANCE", mode: "READ_ONLY", icon: "calendar" },
  { id: "ACADEMIC_POLICIES", label: "Policies Registry", shortLabel: "Policies", group: "GOVERNANCE", mode: "INTERACTIVE", icon: "check-circle" },
  { id: "ACADEMIC_COUNCIL", label: "Council Meetings", shortLabel: "Council", group: "GOVERNANCE", mode: "INTERACTIVE", icon: "building-storefront" },
  { id: "DELETION_REQUESTS", label: "Deletions", shortLabel: "Deletions", group: "APPROVALS", mode: "INTERACTIVE", icon: "shield-alert" },
];

const GROUP_LABELS: Record<NavItem["group"], string> = {
  INFRASTRUCTURE: "Infrastructure & Security",
  GOVERNANCE: "Academic Governance",
  APPROVALS: "Approvals & Retention",
};

const AUDIT_EVENT_BADGE: Record<string, string> = {
  FINANCE_RECEIPT: "bg-emerald-50 text-emerald-800 border-emerald-200",
  EXAM_PUBLISH: "bg-blue-50 text-[#1657D9] border-blue-200",
  ATTENDANCE_SESSION: "bg-amber-50 text-amber-800 border-amber-200",
  USER_ACCOUNT: "bg-purple-50 text-purple-800 border-purple-200",
};

export default function SettingsView() {
  const [userRole, setUserRole] = useState<string>("");
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("ACADEMIC_YEARS");
  const [isPending, startTransition] = useTransition();

  const [healthInfo, setHealthInfo] = useState<SystemHealthAndBackupInfo | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYearItem[]>([]);
  const [userAccounts, setUserAccounts] = useState<UserAccountAdminItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Client-side filters (no invented server mutations)
  const [tableSearch, setTableSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditCategory, setAuditCategory] = useState<string>("ALL");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<string>("ALL");

  const isPrincipal = roleLoaded && userRole === "SYSTEM_ADMIN";

  useEffect(() => {
    getCurrentUserAction().then((res) => {
      if (res.success && res.data) {
        setUserRole(res.data.role);
        if (res.data.role === "SYSTEM_ADMIN") {
          setActiveTab("HEALTH");
        } else {
          setActiveTab("ACADEMIC_YEARS");
        }
      }
      setRoleLoaded(true);
    });
  }, []);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !item.principalOnly || isPrincipal),
    [isPrincipal]
  );

  const groupedNav = useMemo(() => {
    const groups: Array<{ key: NavItem["group"]; label: string; items: NavItem[] }> = [];
    for (const key of ["INFRASTRUCTURE", "GOVERNANCE", "APPROVALS"] as const) {
      const items = visibleNavItems.filter((i) => i.group === key);
      if (items.length > 0) {
        groups.push({ key, label: GROUP_LABELS[key], items });
      }
    }
    return groups;
  }, [visibleNavItems]);

  const fetchTabData = React.useCallback(() => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        if (activeTab === "HEALTH") {
          const res = await getSystemHealthAndBackupsAction();
          if (res.success && res.data) setHealthInfo(res.data);
          else setErrorMessage(res.error || "Failed to load health metrics.");
        } else if (activeTab === "ACADEMIC_YEARS") {
          const res = await getAcademicCalendarSettingsAction();
          if (res.success && res.data) setAcademicYears(res.data);
          else setErrorMessage(res.error || "Failed to load academic calendar settings.");
        } else if (activeTab === "USERS") {
          const res = await getUserAccountsAdminAction();
          if (res.success && res.data) setUserAccounts(res.data);
          else setErrorMessage(res.error || "Failed to load user accounts.");
        } else if (activeTab === "AUDIT_LOGS") {
          const res = await getSystemAuditLogsAction();
          if (res.success && res.data) setAuditLogs(res.data);
          else setErrorMessage(res.error || "Failed to load audit logs.");
        }
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to load settings data.");
      }
    });
  }, [activeTab]);

  useEffect(() => {
    if (!roleLoaded) return;
    if (
      !isPrincipal &&
      (activeTab === "HEALTH" || activeTab === "AUDIT_LOGS" || activeTab === "USERS")
    ) {
      return;
    }
    fetchTabData();
  }, [fetchTabData, roleLoaded, isPrincipal, activeTab]);

  const totalSystemRecords = useMemo(() => {
    if (!healthInfo) return 0;
    return healthInfo.tableCounts.reduce((acc, t) => acc + t.rowCount, 0);
  }, [healthInfo]);

  const filteredTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return (healthInfo?.tableCounts ?? []).filter(
      (t) => !q || t.tableName.toLowerCase().includes(q)
    );
  }, [healthInfo?.tableCounts, tableSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditCategory !== "ALL" && log.eventType !== auditCategory) return false;
      if (!q) return true;
      return (
        log.title.toLowerCase().includes(q) ||
        log.description.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditCategory, auditSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return userAccounts.filter((u) => {
      if (userRoleFilter !== "ALL" && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.linkedIdentifier || "").toLowerCase().includes(q)
      );
    });
  }, [userAccounts, userRoleFilter, userSearch]);

  const activeItem = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];
  const isRefreshable =
    activeTab === "HEALTH" ||
    activeTab === "AUDIT_LOGS" ||
    activeTab === "ACADEMIC_YEARS" ||
    activeTab === "USERS";

  return (
    <div className="space-y-5 rpihm-reveal">
      {/* Studio Header */}
      <div className="relative overflow-hidden rounded-2xl rpihm-glass-panel">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1528] via-[#1657D9] to-[#D92534]" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#0B1528] text-white">
                Institutional Configuration Studio
              </span>
              <StatusPill
                label={!roleLoaded ? "Verifying Access" : isPrincipal ? "Principal Access" : "HOD Operational Scope"}
                tone={!roleLoaded ? "neutral" : isPrincipal ? "info" : "warning"}
                dot
              />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#0B1528]">
              System Administration, Governance &amp; Security
            </h1>
            <p className="text-[13px] text-slate-600 max-w-2xl">
              R.P. Institute of Hospitality &amp; Management — read-only infrastructure telemetry, identity visibility, academic cycles, policies, council resolutions, and deletion authorizations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassSurface className="rounded-xl border border-slate-200/80 hidden sm:block">
              <div className="flex items-center gap-3 px-3.5 py-2 text-[12px] rpihm-tabular">
                {isPrincipal && healthInfo ? (
                  <>
                    <span className="text-slate-600">
                      Tables: <strong className="text-[#0B1528]">{healthInfo.tableCounts.length}</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="text-slate-600">
                      Sessions: <strong className="text-emerald-700">{healthInfo.totalActiveSessions}</strong>
                    </span>
                  </>
                ) : (
                  <span className="text-slate-600">
                    Academic Cycles: <strong className="text-[#0B1528]">{academicYears.length || "—"}</strong>
                  </span>
                )}
              </div>
            </GlassSurface>

            {isRefreshable && (
              <TactileButton
                variant="secondary"
                size="md"
                onClick={fetchTabData}
                disabled={isPending}
              >
                {isPending ? "Refreshing..." : "Refresh Status"}
              </TactileButton>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Horizontal Navigation */}
      <div className="lg:hidden bg-white rounded-2xl border border-slate-200 p-2 shadow-xs">
        <div role="tablist" aria-label="Settings sections" className="flex items-center gap-1.5 overflow-x-auto">
          {visibleNavItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`settings-mobile-tab-${item.id.toLowerCase()}`}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] transition-colors ${active ? "bg-[#0B1528] text-white" : "bg-slate-100/80 text-slate-700 hover:bg-slate-200/80"
                  }`}
              >
                {item.id === "DELETION_REQUESTS" && !isPrincipal ? "My Requests" : item.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Configuration Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Grouped Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-5 sticky top-20">
          {groupedNav.map((group) => (
            <div key={group.key} className="space-y-1.5">
              <div className="px-2.5 text-[12px] font-bold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
              <nav aria-label={group.label} className="space-y-1">
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  const label =
                    item.id === "DELETION_REQUESTS" && !isPrincipal
                      ? "My Deletion Requests"
                      : item.label;
                  return (
                    <button
                      key={item.id}
                      id={`settings-tab-${item.id.toLowerCase()}`}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-left transition-all cursor-pointer ${active
                        ? "bg-[#0B1528] text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon name={item.icon} className={`w-4 h-4 shrink-0 ${active ? "text-blue-300" : "text-slate-500"}`} />
                        <span className="truncate">{label}</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${active
                          ? "bg-white/15 text-white"
                          : item.mode === "READ_ONLY"
                            ? "bg-slate-100 text-slate-500"
                            : "bg-blue-50 text-[#1657D9]"
                          }`}
                      >
                        {item.mode === "READ_ONLY" ? "RO" : "RW"}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}

          {!isPrincipal && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[12px] text-slate-600 leading-relaxed">
              <strong className="text-[#0B1528] block mb-0.5">Restricted Sections</strong>
              System Health, Audit Logs, and User Roles require Principal (<span className="font-mono">SYSTEM_ADMIN</span>) authority.
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 px-2 text-[12px] text-slate-500 space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold text-[10px]">RO</span>
              <span>Read-only diagnostics</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#1657D9] font-bold text-[10px]">RW</span>
              <span>Persisted workflows</span>
            </div>
          </div>
        </aside>

        {/* Active Configuration Content */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {/* Section Context Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[#0B1528] shrink-0">
                <Icon name={activeItem.icon} className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-[#0B1528]">
                  {activeItem.id === "DELETION_REQUESTS" && !isPrincipal
                    ? "My Deletion Requests"
                    : activeItem.label}
                </h2>
                <p className="text-[12px] text-slate-500">
                  {activeItem.mode === "READ_ONLY"
                    ? "Read-only view backed directly by live institutional records."
                    : "Changes persist through authorized server-side workflows."}
                </p>
              </div>
            </div>
            <StatusPill
              label={activeItem.mode === "READ_ONLY" ? "Read-Only" : "Editable Workflow"}
              tone={activeItem.mode === "READ_ONLY" ? "neutral" : "success"}
              dot
            />
          </div>

          {/* HOD Scope Notice */}
          {userRole === "ACADEMIC_ADMIN" && (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-blue-950 text-[13px] flex items-start gap-2.5">
              <Icon name="shield-alert" className="w-4 h-4 text-[#1657D9] shrink-0 mt-0.5" />
              <span>
                <strong>Operational Scope:</strong> HOD accounts can view academic cycles and manage permitted governance or deletion-request workflows. System telemetry, audit journals, and user accounts are Principal-only.
              </span>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[13px] font-medium flex items-center justify-between gap-3">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={fetchTabData}
                className="text-[12px] font-bold text-[#D92534] hover:underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Loading State */}
          {isPending && (
            <div className="flex items-center justify-center py-10">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-600 text-[13px] font-medium shadow-2xs">
                <Icon name="arrow-path" className="w-4 h-4 animate-spin text-[#1657D9]" />
                <span>Loading configuration...</span>
              </div>
            </div>
          )}

          {/* 1. HEALTH TAB (Principal Read-Only) */}
          {activeTab === "HEALTH" && isPrincipal && healthInfo && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Integrity</div>
                  <div className="mt-2 flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${healthInfo.integrityCheck === "ok" || healthInfo.integrityCheck === "connected"
                        ? "bg-emerald-500"
                        : "bg-[#D92534]"
                        }`}
                    />
                    <span className="text-lg font-bold text-[#0B1528] uppercase">{healthInfo.integrityCheck}</span>
                  </div>
                  <div className="text-[12px] text-slate-500 mt-1 font-mono">
                    {healthInfo.provider === "postgresql"
                      ? "PostgreSQL"
                      : `FK Violations: ${healthInfo.foreignKeyViolations}`}
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs rpihm-tabular">
                  <div className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Total Records</div>
                  <div className="mt-2 text-2xl font-bold font-serif text-[#0B1528]">
                    {totalSystemRecords.toLocaleString("en-IN")}
                  </div>
                  <div className="text-[12px] text-slate-500 mt-1">
                    {healthInfo.tableCounts.length} domain tables
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200 shadow-2xs rpihm-tabular">
                  <div className="text-[12px] font-bold text-[#1657D9] uppercase tracking-wider">Storage</div>
                  <div className="mt-2 text-2xl font-bold font-serif text-[#1657D9]">
                    {(healthInfo.fileSizeBytes / 1024).toFixed(1)} KB
                  </div>
                  <div className="text-[12px] text-slate-500 mt-1 font-mono">
                    {healthInfo.journalMode.toUpperCase()} • {healthInfo.pageSize}B
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-200 shadow-2xs rpihm-tabular">
                  <div className="text-[12px] font-bold text-emerald-700 uppercase tracking-wider">Active Sessions</div>
                  <div className="mt-2 text-2xl font-bold font-serif text-emerald-700">
                    {healthInfo.totalActiveSessions}
                  </div>
                  <div className="text-[12px] text-slate-500 mt-1">Authenticated tokens</div>
                </div>
              </div>

              {/* SHA-256 Baseline */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-2.5">
                <h3 className="text-[14px] font-bold text-[#0B1528]">Operational Baseline Checksum (SHA-256)</h3>
                <p className="text-[12px] text-slate-500">
                  Cryptographic hash computed from <code className="text-[#1657D9] font-mono font-semibold">{healthInfo.databasePath}</code>. No secrets or connection strings are exposed.
                </p>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-[12px] text-slate-800 break-all select-all">
                  {healthInfo.sha256Hash}
                </div>
              </div>

              {/* Table Row Counts */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#0B1528]">
                      Domain Tables ({filteredTables.length} of {healthInfo.tableCounts.length})
                    </h3>
                    <p className="text-[12px] text-slate-500">Live read-only row counts per table</p>
                  </div>
                  <div className="relative">
                    <Icon name="search" className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter tables..."
                      aria-label="Filter domain tables"
                      className="pl-9 pr-3 py-1.5 text-[13px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1657D9]/20 w-full sm:w-52 min-h-[38px]"
                    />
                  </div>
                </div>

                {healthInfo.diagnosticsNote && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[12px] text-slate-600">
                    {healthInfo.diagnosticsNote}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 rpihm-tabular">
                  {filteredTables.map((t) => (
                    <div key={t.tableName} className="p-3 bg-slate-50/80 rounded-xl border border-slate-200">
                      <div className="text-[12px] text-slate-600 font-medium truncate" title={t.tableName}>
                        {t.tableName}
                      </div>
                      <div className="text-base font-bold text-[#0B1528] mt-0.5">
                        {t.rowCount.toLocaleString("en-IN")}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verified Snapshots */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
                <h3 className="text-[14px] font-bold text-[#0B1528]">Verified Backup Snapshots</h3>
                {healthInfo.backupSnapshots.length === 0 ? (
                  <div className="p-5 bg-slate-50 text-center text-[13px] text-slate-500 rounded-xl border border-dashed border-slate-200">
                    No backup snapshot files detected in the database directory.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                          <th className="py-2.5 px-3">Snapshot File</th>
                          <th className="py-2.5 px-3">Size</th>
                          <th className="py-2.5 px-3">Last Modified</th>
                          <th className="py-2.5 px-3 font-mono">SHA-256</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 rpihm-tabular">
                        {healthInfo.backupSnapshots.map((snap) => (
                          <tr key={snap.filename} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-[#1657D9]">{snap.filename}</td>
                            <td className="py-2.5 px-3">{(snap.sizeBytes / 1024).toFixed(1)} KB</td>
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {new Date(snap.modifiedAt).toLocaleString("en-IN")}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[12px] text-slate-600 truncate max-w-xs" title={snap.sha256Hash}>
                              {snap.sha256Hash || "N/A"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. AUDIT LOGS TAB (Principal Read-Only) */}
          {activeTab === "AUDIT_LOGS" && isPrincipal && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#0B1528] text-[15px]">Aggregated Activity Journal</h3>
                    <p className="text-[12px] text-slate-500">
                      Showing {filteredAuditLogs.length} of {auditLogs.length} recent events across Finance, Exams, Attendance &amp; Identity.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "ALL", label: "All" },
                      { id: "FINANCE_RECEIPT", label: "Finance" },
                      { id: "EXAM_PUBLISH", label: "Exams" },
                      { id: "ATTENDANCE_SESSION", label: "Attendance" },
                      { id: "USER_ACCOUNT", label: "Identity" },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setAuditCategory(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer min-h-[34px] ${auditCategory === cat.id
                          ? "bg-[#0B1528] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  <ModuleSearchInput
                    value={auditSearch}
                    onChange={setAuditSearch}
                    placeholder="Search activity..."
                    ariaLabel="Search audit log journal"
                    className="w-full sm:w-60"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Event Details</th>
                      <th className="py-3 px-4">Actor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-500">
                          No matching audit events found.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-[12px] text-slate-500 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${AUDIT_EVENT_BADGE[log.eventType] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                              {log.eventType.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0B1528]">{log.title}</div>
                            <div className="text-slate-600 text-[12px] mt-0.5">{log.description}</div>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">{log.actorName}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. ACADEMIC YEARS TAB (Read-Only for Principal & HOD) */}
          {activeTab === "ACADEMIC_YEARS" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0B1528] text-[15px]">Academic Cycles &amp; Institutional Terms</h3>
                  <p className="text-[12px] text-slate-500">Active and historical cycles configured in the database.</p>
                </div>
                <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 rpihm-tabular">
                  {academicYears.length} Cycles
                </span>
              </div>

              <div className="p-5 space-y-4">
                {academicYears.length === 0 ? (
                  <div className="py-10 text-center text-[13px] text-slate-500">No academic cycles configured yet.</div>
                ) : (
                  academicYears.map((y) => (
                    <div key={y.id} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#1657D9] text-[14px]">{y.code}</span>
                            <span className="font-bold text-[#0B1528] text-[14px]">— {y.name}</span>
                          </div>
                          <div className="text-[12px] text-slate-500 mt-0.5 rpihm-tabular">
                            {new Date(y.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            {" "}to{" "}
                            {new Date(y.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        </div>
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[12px] font-bold border self-start sm:self-center ${y.isCurrent
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                        >
                          {y.isCurrent ? "Current Cycle" : "Historical"}
                        </span>
                      </div>

                      <div className="p-4">
                        <div className="text-[12px] font-bold text-slate-600 uppercase tracking-wider mb-2.5">
                          Configured Terms ({y.terms.length})
                        </div>
                        {y.terms.length === 0 ? (
                          <div className="text-[13px] text-slate-500 py-2">No term periods defined for this cycle.</div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {y.terms.map((term) => (
                              <div key={term.id} className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-[#0B1528] text-[13px]">{term.name}</div>
                                  <div className="text-[12px] text-slate-500 mt-0.5 rpihm-tabular">
                                    {term.termType} • {new Date(term.startDate).toLocaleDateString("en-IN")} to {new Date(term.endDate).toLocaleDateString("en-IN")}
                                  </div>
                                </div>
                                {term.isCurrent && (
                                  <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-blue-50 text-[#1657D9] border border-blue-200 shrink-0">
                                    Active
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 4. USER ACCOUNTS TAB (Principal Read-Only) */}
          {activeTab === "USERS" && isPrincipal && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#0B1528] text-[15px]">Provisioned User Accounts</h3>
                    <p className="text-[12px] text-slate-500">
                      Showing {filteredUsers.length} of {userAccounts.length} accounts. Passwords and session tokens are never displayed.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "ALL", label: "All Roles" },
                      { id: "SYSTEM_ADMIN", label: "Principal" },
                      { id: "ACADEMIC_ADMIN", label: "HOD" },
                      { id: "FACULTY_MEMBER", label: "Faculty" },
                      { id: "STUDENT_VIEWER", label: "Student" },
                    ].map((rf) => (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => setUserRoleFilter(rf.id)}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer min-h-[34px] ${userRoleFilter === rf.id
                          ? "bg-[#0B1528] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                      >
                        {rf.label}
                      </button>
                    ))}
                  </div>
                  <ModuleSearchInput
                    value={userSearch}
                    onChange={setUserSearch}
                    placeholder="Search users..."
                    ariaLabel="Search provisioned user accounts"
                    className="w-full sm:w-60"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase text-[12px] font-semibold border-y border-slate-200">
                      <th className="py-3 px-4">User &amp; Profile</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4 text-center">Sessions</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Last Login</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 rpihm-tabular">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#0B1528]">{u.fullName}</div>
                          {u.linkedType === "STAFF" && (
                            <div className="text-[12px] text-slate-500">
                              ID: <span className="font-mono font-semibold">{u.linkedIdentifier}</span>
                              {u.departmentName ? ` • ${u.departmentName}` : ""}
                            </div>
                          )}
                          {u.linkedType === "STUDENT" && (
                            <div className="text-[12px] text-slate-500">
                              Roll: <span className="font-mono font-semibold">{u.linkedIdentifier}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px] text-slate-600">{u.email}</td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-blue-50 text-[#1657D9] border border-blue-200">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-[#0B1528]">{u.activeSessionCount}</td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[12px] font-bold border ${u.isActive
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-rose-50 text-[#D92534] border-rose-200"
                              }`}
                          >
                            {u.isActive ? "ACTIVE" : "SUSPENDED"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[12px] text-slate-500 whitespace-nowrap">
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("en-IN") : "Never"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. ACADEMIC POLICIES TAB (Existing Persisted Workflow) */}
          {activeTab === "ACADEMIC_POLICIES" && (
            <AcademicPoliciesPanel userRole={userRole} />
          )}

          {/* 6. COUNCIL MEETINGS & RESOLUTIONS TAB (Existing Persisted Workflow) */}
          {activeTab === "ACADEMIC_COUNCIL" && (
            <AcademicCouncilGovernancePanel userRole={userRole} />
          )}

          {/* 7. DELETION REQUESTS TAB (Existing Persisted Workflow) */}
          {activeTab === "DELETION_REQUESTS" && (
            <DeletionRequestsManagementPanel userRole={userRole} />
          )}
        </div>
      </div>
    </div>
  );
}
