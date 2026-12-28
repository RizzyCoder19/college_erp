"use client";

import React, { useState } from "react";
import type { ProfilePhotoStatus } from "@/lib/dal/profilePhotoRepository";
import { getDemoPortrait } from "@/lib/utils/demoPortraits";

export interface IdentityPhotoProps {
  fullName: string;
  photoUrl?: string | null;
  status?: ProfilePhotoStatus;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "timetable" | "compact";
  showStatusPill?: boolean;
  className?: string;
  identityKind?: "faculty" | "students";
  identityId?: string;
}

const SIZE_CLASSES: Record<NonNullable<IdentityPhotoProps["size"]>, { box: string; text: string }> = {
  xs: { box: "h-7 w-7 rounded-md", text: "text-[11px]" },
  timetable: { box: "h-[58px] w-[46px] rounded-md", text: "text-sm" },
  compact: { box: "h-[46px] w-[36px] rounded-md", text: "text-xs" },
  sm: { box: "h-9 w-9 rounded-lg", text: "text-xs" },
  md: { box: "h-12 w-12 rounded-xl", text: "text-sm" },
  lg: { box: "h-20 w-20 rounded-2xl", text: "text-xl" },
  xl: { box: "h-24 w-24 rounded-2xl", text: "text-2xl" },
};

function getInitials(fullName: string): string {
  const cleaned = fullName
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(Dr|Prof|Mr|Mrs|Ms|Chef)\.?\s+/gi, "")
    .replace(/[^A-Za-z\s]/g, " ")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "RP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const IdentityPhoto: React.FC<IdentityPhotoProps> = ({
  fullName,
  photoUrl,
  status = "NONE",
  size = "md",
  showStatusPill = false,
  identityKind,
  identityId,
  className = "",
}) => {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);

  const { box, text } = SIZE_CLASSES[size];
  const initials = getInitials(fullName);

  const demo = identityKind ? getDemoPortrait(identityKind, identityId) : undefined;
  const isVerified = status === "VERIFIED" && Boolean(photoUrl);
  const resolvedUrl = isVerified ? photoUrl : size === "xs" || size === "sm" || size === "md" ? demo?.thumbnailUrl : demo?.url;
  const imageError = Boolean(resolvedUrl) && failedPhotoUrl === resolvedUrl;
  const canRenderPhoto = Boolean(resolvedUrl) && !imageError;

  const statusMeta =
    status === "VERIFIED"
      ? { label: "Verified", className: "bg-emerald-50 text-emerald-700 border-emerald-200" }
      : status === "PENDING_VERIFICATION"
        ? { label: "Pending Review", className: "bg-amber-50 text-amber-700 border-amber-200" }
        : status === "REJECTED"
          ? { label: "Rejected", className: "bg-rose-50 text-rose-700 border-rose-200" }
          : status === "UNAVAILABLE"
            ? { label: "Unavailable", className: "bg-slate-100 text-slate-600 border-slate-200" }
            : null;

  return (
    <div title={canRenderPhoto && !isVerified ? "Licensed stock illustration. Does not depict the named individual." : undefined} className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
      {canRenderPhoto ? (
        <span className={`relative inline-flex shrink-0 overflow-hidden bg-slate-200 ${box}`}>
          {loadedPhotoUrl !== resolvedUrl && <span aria-hidden="true" className="absolute inset-0 bg-slate-200 animate-pulse" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
          src={resolvedUrl!}
          alt={isVerified ? `Verified institutional photograph of ${fullName}` : "Illustrative stock portrait; not a photograph of the named individual"}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedPhotoUrl(resolvedUrl ?? null)}
          onError={() => setFailedPhotoUrl(resolvedUrl ?? null)}
          className={`${box} shrink-0 border border-slate-200 bg-slate-100 object-cover object-top shadow-2xs`}
          />
        </span>
      ) : (
        <div
          role="img"
          aria-label={`Identity initials for ${fullName}`}
          className={`${box} shrink-0 flex items-center justify-center border border-[#0F2447]/15 bg-[#0F2447] font-semibold tracking-wide text-white select-none shadow-2xs`}
        >
          <span className={text}>{initials}</span>
        </div>
      )}

      {showStatusPill && statusMeta && (
        <span
          role="status"
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${statusMeta.className}`}
        >
          {statusMeta.label}
        </span>
      )}
    </div>
  );
};
