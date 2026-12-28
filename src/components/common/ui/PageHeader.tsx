"use client";

import React from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: string;
  breadcrumbs?: BreadcrumbItem[];
  status?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  icon,
  breadcrumbs,
  status,
  actions,
  className = "",
}) => {
  return (
    <div className={`space-y-3 ${className}`}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-[13px] text-slate-500"
        >
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && <span aria-hidden="true" className="text-slate-300">/</span>}
              {crumb.href ? (
                <Link
                  href={crumb.href}
                  className="font-medium text-slate-600 hover:text-[#1657D9] transition-colors"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-semibold text-slate-900">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          {icon && (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F2447] text-white shadow-xs">
              <Icon name={icon} className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[26px] sm:text-[30px] leading-tight font-extrabold tracking-tight text-[#0F172A] font-serif">
                {title}
              </h1>
              {status}
            </div>
            {description && (
              <p className="mt-1.5 text-[14px] sm:text-[15px] leading-relaxed text-slate-600 max-w-3xl">
                {description}
              </p>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};
