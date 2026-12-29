"use client";

import React, { useState, useEffect, useRef } from "react";
import { Icon } from "@/components/common/Icon";
import { IdentityPhoto } from "@/components/common/IdentityPhoto";
import { formatDisplayName, formatRoleLabel } from "@/lib/utils/displayIdentity";
import { NotificationPopover, PendingLeaveNotification } from "@/components/common/NotificationPopover";
import { ProfileModal } from "@/components/common/ProfileModal";
import { GlobalSearchModal } from "@/components/common/GlobalSearchModal";
import { AnimatedSearchBar } from "@/components/layout/AnimatedSearchBar";
import { useWorkspaceIdentity, useWorkspaceIdentityLoading } from "@/components/layout/WorkspaceIdentityContext";
import { getRecipientNoticesAction } from "@/lib/actions/notices";
import { getApprovablePendingLeaveAction } from "@/lib/actions/leave";
import { NoticeDTO } from "@/lib/dal/noticesRepository";
import { useAcademicYear } from "@/components/layout/AcademicYearContext";

interface TopBarProps {
  onToggleMobileSidebar: () => void;
  theme?: "default" | "command";
}

export const TopBar: React.FC<TopBarProps> = ({ onToggleMobileSidebar, theme = "default" }) => {
  const isCommand = theme === "command";
  const {
    academicYears,
    selectedYearCode,
    isViewingHistorical,
    loading: yearsLoading,
    error: yearsError,
    setSelectedYearCode,
  } = useAcademicYear();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const currentUser = useWorkspaceIdentity();
  const isIdentityLoading = useWorkspaceIdentityLoading();
  const [notices, setNotices] = useState<NoticeDTO[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<PendingLeaveNotification[]>([]);

  const fetchPendingLeaves = React.useCallback(() => {
    if (currentUser?.role !== "SYSTEM_ADMIN" && currentUser?.role !== "ACADEMIC_ADMIN") {
      setPendingLeaves([]);
      return;
    }
    getApprovablePendingLeaveAction()
      .then((res) => {
        if (res.success && res.data) {
          setPendingLeaves(
            res.data.map((lv) => ({
              id: lv.id,
              requestNumber: lv.requestNumber,
              requesterName: lv.requesterName,
              applicantType: lv.applicantType,
              totalDays: lv.totalDays,
            }))
          );
        }
      })
      .catch(() => {});
  }, [currentUser?.role]);

  useEffect(() => {
    fetchPendingLeaves();
    const onLeaveChange = () => fetchPendingLeaves();
    window.addEventListener("campusos:leave-state-changed", onLeaveChange);
    return () => window.removeEventListener("campusos:leave-state-changed", onLeaveChange);
  }, [fetchPendingLeaves]);

  const fetchNotices = React.useCallback(() => {
    getRecipientNoticesAction()
      .then((res) => {
        if (res.success && res.data) {
          setNotices(res.data);
        }
      })
      .catch(() => {
        // Non-critical background fetch gracefully silenced
      });
  }, []);

  useEffect(() => {
    fetchNotices();

    const handleNoticeStateChange = () => {
      fetchNotices();
    };
    window.addEventListener("campusos:notice-state-changed", handleNoticeStateChange);
    return () => {
      window.removeEventListener("campusos:notice-state-changed", handleNoticeStateChange);
    };
  }, [fetchNotices]);

  useEffect(() => {

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is actively typing in another input/textarea
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-30 flex h-[68px] w-full items-center justify-between px-4 sm:px-6 lg:px-10 gap-3 sm:gap-5 border-b ${isCommand ? "rpihm-cmd-header border-white/10" : "surface-glass-chrome border-slate-200/80 text-slate-800"
          }`}
      >
        {/* Left: Mobile hamburger */}
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className={`rounded-lg p-2 lg:hidden cursor-pointer ${isCommand
              ? "text-slate-300 hover:bg-white/10 hover:text-white"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            aria-label="Toggle navigation drawer"
          >
            <Icon name="bars-3" className="h-6 w-6" />
          </button>
        </div>

        {/* Center: Cursor-Reactive Liquid-Glass Search Bar (G.3.5.7) */}
        <div className="flex-1 max-w-xl min-w-0 flex items-center">
          <AnimatedSearchBar
            onOpenSearch={() => setIsSearchOpen(true)}
            isSearchOpen={isSearchOpen}
            triggerRef={searchTriggerRef}
          />
        </div>

        {/* Right: Academic Year, Notifications & Profile */}
        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          {/* Live Database-Driven Viewing Academic-Year Selector */}
          <div
            className={`hidden md:flex items-center space-x-2 rounded-xl px-3 py-1.5 shadow-2xs ${isViewingHistorical
              ? isCommand
                ? "bg-amber-950/60 border border-amber-400/40"
                : "bg-amber-50 border border-amber-300"
              : isCommand
                ? "rpihm-cmd-chip"
                : "bg-slate-50 border border-slate-200"
              }`}
          >
            <Icon
              name="calendar"
              className={`h-4 w-4 ${isViewingHistorical
                ? isCommand ? "text-amber-300" : "text-amber-700"
                : isCommand ? "text-cyan-400" : "text-[#1657D9]"
                }`}
            />
            <div className="text-left leading-none">
              <span className={`text-[12px] font-semibold block ${isCommand ? "text-slate-400" : "text-slate-500"}`}>
                {isViewingHistorical ? "Historical Year" : "Academic Year"}
              </span>
              {yearsLoading ? (
                <span className="text-[13px] font-medium text-slate-400">Loading...</span>
              ) : yearsError || academicYears.length === 0 ? (
                <span className={`text-[13px] font-medium ${isCommand ? "text-slate-400" : "text-slate-500"}`}>
                  {yearsError ? "Unavailable" : "No years configured"}
                </span>
              ) : (
                <select
                  id="academic-year-select"
                  value={selectedYearCode}
                  onChange={(e) => setSelectedYearCode(e.target.value)}
                  className={`text-[13px] font-bold bg-transparent focus:outline-none cursor-pointer rpihm-tabular ${isCommand ? "text-white [&>option]:bg-[#0B1528] [&>option]:text-white" : "text-slate-900"
                    }`}
                  aria-label="Select Viewing Academic Year"
                >
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.code}>
                      {ay.code}
                      {ay.isCurrent
                        ? " (Current)"
                        : ay.status === "ARCHIVED"
                          ? " (Archived)"
                          : ay.status === "INACTIVE"
                            ? " (Inactive)"
                            : " (Historical)"}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className={`relative p-2 rounded-lg transition-colors cursor-pointer ${isCommand
                ? "text-slate-300 hover:bg-white/10 hover:text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              aria-label={`Notifications (${notices.filter((n) => !n.isRead).length + pendingLeaves.length} unread)`}
            >
              <Icon name="bell" className="h-5 w-5" />
              {notices.filter((n) => !n.isRead).length + pendingLeaves.length > 0 ? (
                <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-[#D92534] rounded-full border border-white shadow-xs">
                  {notices.filter((n) => !n.isRead).length + pendingLeaves.length > 99
                    ? "99+"
                    : notices.filter((n) => !n.isRead).length + pendingLeaves.length}
                </span>
              ) : notices.filter((n) => n.requiresAcknowledgement && !n.isAcknowledged).length > 0 ? (
                <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                </span>
              ) : null}
            </button>

            <NotificationPopover
              isOpen={isNotifOpen}
              onClose={() => setIsNotifOpen(false)}
              notices={notices}
              pendingLeaves={pendingLeaves}
              userRole={currentUser?.role}
            />
          </div>

          <div className={`h-6 w-[1px] hidden sm:block ${isCommand ? "bg-white/15" : "bg-slate-200"}`}></div>

          {/* User Profile */}
          <button
            onClick={() => setIsProfileOpen(true)}
            className={`flex items-center space-x-3 p-1.5 rounded-xl transition-colors cursor-pointer text-left ${isCommand ? "hover:bg-white/10" : "hover:bg-slate-100"
              }`}
            aria-label="Open profile modal"
          >
            <IdentityPhoto
              fullName={
                currentUser
                  ? formatDisplayName(currentUser.fullName, currentUser.role)
                  : isIdentityLoading
                  ? "Verifying"
                  : formatDisplayName(undefined, undefined)
              }
              photoUrl={currentUser?.photoUrl ?? null}
              status={currentUser?.photoStatus ?? "NONE"}
              size="sm"
              className="rounded-full overflow-hidden"
            />
            <div className="hidden xl:block">
              <div className={`text-[14px] font-bold leading-tight ${isCommand ? "text-white" : "text-slate-900"}`}>
                {currentUser
                  ? formatDisplayName(currentUser.fullName, currentUser.role)
                  : isIdentityLoading
                  ? "Loading session..."
                  : formatDisplayName(undefined, undefined)}
              </div>
              <div className={`text-[12px] font-medium ${isCommand ? "text-slate-400" : "text-slate-500"}`}>
                {currentUser
                  ? formatRoleLabel(currentUser.role, currentUser.designation)
                  : isIdentityLoading
                  ? "Verifying..."
                  : "Unauthenticated"}
              </div>
            </div>
            <Icon name="chevron-down" className="h-4 w-4 text-slate-400 hidden xl:block" />
          </button>
        </div>
      </header>

      {/* Global Search Command Dialogue */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          window.requestAnimationFrame(() => searchTriggerRef.current?.focus());
        }}
      />

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </>
  );
};
