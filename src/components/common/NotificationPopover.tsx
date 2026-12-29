"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { NoticeDTO } from "@/lib/dal/noticesRepository";

export interface CampusNotification {
  id: string;
  title: string;
  excerpt: string;
  date: string;
  priority: "Normal" | "High" | "Urgent";
  read: boolean;
}

export interface PendingLeaveNotification {
  id: string;
  requestNumber: string;
  requesterName: string;
  applicantType: string;
  totalDays: number;
}

interface NotificationPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  notices?: NoticeDTO[];
  pendingLeaves?: PendingLeaveNotification[];
  userRole?: string;
}

export const NotificationPopover: React.FC<NotificationPopoverProps> = ({
  isOpen,
  onClose,
  notices = [],
  pendingLeaves = [],
  userRole = "STUDENT_VIEWER",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notices.filter((n) => !n.isRead).length;
  const pendingAckCount = notices.filter(
    (n) => n.requiresAcknowledgement && !n.isAcknowledged
  ).length;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Determine role-aware destination URL to avoid 404 for student/faculty
  const getDestinationUrl = (noticeId?: string): string => {
    const noticeQuery = noticeId ? `&noticeId=${encodeURIComponent(noticeId)}` : "";
    if (userRole === "STUDENT_VIEWER") {
      return `/portal/student?tab=notices${noticeQuery}`;
    }
    if (userRole === "FACULTY_MEMBER") {
      return `/portal/faculty?tab=notices${noticeQuery}`;
    }
    // Administrative roles (SYSTEM_ADMIN, ACADEMIC_ADMIN)
    return noticeId
      ? `/modules/notices?noticeId=${encodeURIComponent(noticeId)}`
      : `/modules/notices`;
  };

  return (
    <div
      ref={containerRef}
      className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl rpihm-glass-popover z-50 overflow-hidden text-xs group hover:border-[#1657D9]/40 transition-all"
      role="menu"
      aria-orientation="vertical"
    >
      {/* Subtle campus camouflage backdrop with hover zoom */}
      <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-[0.05] transition-opacity duration-500 overflow-hidden pointer-events-none">
        <Image
          src="/images/campus-illuminated-sign.png"
          alt=""
          fill
          sizes="400px"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
        />
      </div>

      <div className="relative z-10">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/90 backdrop-blur-xs">
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <span className="font-bold text-sm text-slate-900">
              Campus Circulars
            </span>
            {unreadCount > 0 ? (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-red-100 text-[#D92534] border border-red-200">
                {unreadCount} unread
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-100 text-emerald-800">
                All caught up
              </span>
            )}
            {pendingAckCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                {pendingAckCount} ack required
              </span>
            )}
          </div>
        </div>

        {pendingLeaves.length > 0 && (
          <div className="border-b border-amber-200 bg-amber-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                Pending Leave Approvals ({pendingLeaves.length})
              </span>
              <Link
                href="/modules/attendance?tab=leave"
                onClick={onClose}
                className="text-[11px] font-semibold text-[#1657D9] hover:underline"
              >
                Review All →
              </Link>
            </div>
            <div className="space-y-1.5">
              {pendingLeaves.slice(0, 3).map((lv) => (
                <Link
                  key={lv.id}
                  href="/modules/attendance?tab=leave"
                  onClick={onClose}
                  className="flex items-center justify-between rounded-lg border border-amber-200/80 bg-white px-2.5 py-1.5 hover:border-[#0F2447]/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {lv.requesterName} ({lv.applicantType})
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {lv.requestNumber} • {lv.totalDays} day(s)
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    PENDING
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {notices.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="inline-flex p-3 rounded-full bg-slate-100 text-slate-400">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <div className="font-semibold text-slate-700 text-xs">No Active Broadcasts</div>
            <p className="text-[11px] text-slate-500 max-w-[240px] mx-auto leading-relaxed">
              Official notices, exam schedules, and administrative circulars will appear here when issued.
            </p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {notices.slice(0, 10).map((n) => {
              const formattedDate = n.publishedAt
                ? new Date(n.publishedAt).toLocaleDateString()
                : "Active";

              return (
                <Link
                  key={n.id}
                  href={getDestinationUrl(n.id)}
                  onClick={onClose}
                  className={`block p-3.5 transition-colors cursor-pointer hover:bg-slate-50 ${
                    !n.isRead ? "bg-blue-50/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <div className="flex items-center space-x-1.5">
                      <span
                        className={`font-semibold px-2 py-0.5 rounded text-[10px] ${
                          n.priority === "URGENT"
                            ? "bg-red-100 text-[#D92534]"
                            : n.priority === "HIGH"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {n.priority}
                      </span>
                      {n.requiresAcknowledgement && !n.isAcknowledged && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Ack Required
                        </span>
                      )}
                    </div>
                    <span className="text-slate-400 font-mono text-[10px]">{formattedDate}</span>
                  </div>
                  <h4
                    className={`text-xs font-bold leading-snug mt-1 ${
                      !n.isRead ? "text-slate-900" : "text-slate-600"
                    }`}
                  >
                    {n.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {n.content}
                  </p>
                </Link>
              );
            })}
          </div>
        )}

        <div className="p-3 bg-slate-50 text-center border-t border-slate-100">
          <Link
            href={getDestinationUrl()}
            onClick={onClose}
            className="text-xs font-semibold text-[#1657D9] hover:underline"
          >
            View All Official Circulars →
          </Link>
        </div>
      </div>
    </div>
  );
};
