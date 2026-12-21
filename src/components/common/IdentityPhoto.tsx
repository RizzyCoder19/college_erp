"use client";

import React, { useState } from "react";
import type { ProfilePhotoStatus } from "@/lib/dal/profilePhotoRepository";

export interface IdentityPhotoProps {
  fullName: string;
  photoUrl?: string | null;
  status?: ProfilePhotoStatus;
  size?: "sm" | "md" | "lg" | "xl";
  showStatusPill?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<IdentityPhotoProps["size"]>, { box: string; text: string }> = {
  sm: { box: "h-9 w-9 rounded-lg", text: "text-xs" },
  md: { box: "h-12 w-12 rounded-xl", text: "text-sm" },
  lg: { box: "h-20 w-20 rounded-2xl", text: "text-xl" },
  xl: { box: "h-24 w-24 rounded-2xl", text: "text-2xl" },
};

function getInitials(fullName: string): string {
  const cleaned = fullName
    .replace(/\b(Dr|Prof|Mr|Mrs|Ms|Chef)\.?\s+/gi, "")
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
  className = "",
}) => {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const { box, text } = SIZE_CLASSES[size];
  const initials = getInitials(fullName);

  const imageError = Boolean(photoUrl) && failedPhotoUrl === photoUrl;
  const canRenderPhoto = status === "VERIFIED" && Boolean(photoUrl) && !imageError;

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
    <div className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
      {canRenderPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl!}
          alt={`Verified institutional photograph of ${fullName}`}
          loading="lazy"
          onError={() => setFailedPhotoUrl(photoUrl ?? null)}
          className={`${box} shrink-0 border border-slate-200 bg-slate-100 object-cover object-top shadow-2xs`}
        />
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
