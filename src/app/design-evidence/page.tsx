import React from "react";
import fs from "fs";
import path from "path";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader, StatusPill } from "@/components/common/ui";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs", "design-audit-g34", "screenshots");

export default function DesignEvidenceGalleryPage() {
  let files: string[] = [];
  try {
    if (fs.existsSync(SCREENSHOT_DIR)) {
      files = fs
        .readdirSync(SCREENSHOT_DIR)
        .filter((f) => /^g36[01]_[a-z0-9_]+\.png$/i.test(f))
        .sort();
    }
  } catch {
    files = [];
  }

  return (
    <AppShell>
      <div className="space-y-6 rpihm-reveal">
        <PageHeader
          title="G.3.6 Design & UX Evidence Gallery"
          description="Authenticated local verification gallery rendering actual browser-captured PNG screenshots from docs/design-audit-g34/screenshots/."
          icon="photo"
          status={<StatusPill label={`${files.length} Verified Captures`} tone="info" />}
        />

        {files.length === 0 ? (
          <div className="rpihm-card-tactile p-8 text-center text-[14px] text-slate-600">
            No G.3.6 verification screenshots found in the screenshots directory.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {files.map((file) => (
              <figure key={file} className="rpihm-card-tactile overflow-hidden">
                <figcaption className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/80 flex items-center justify-between gap-2">
                  <span className="font-mono text-[13px] font-semibold text-slate-900 truncate">
                    {file}
                  </span>
                  <span className="text-[12px] text-slate-500 shrink-0">
                    {file.startsWith("g360_") ? "G.3.6.0 Students" : "G.3.6.1 Academics"}
                  </span>
                </figcaption>
                <div className="p-3 bg-slate-100/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/design-evidence/${encodeURIComponent(file)}`}
                    alt={file}
                    className="w-full h-auto rounded-lg border border-slate-200 shadow-2xs"
                    loading="lazy"
                  />
                </div>
              </figure>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
