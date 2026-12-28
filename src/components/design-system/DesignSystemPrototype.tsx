"use client";

import React, { useState } from "react";
import Image from "next/image";
import { GlassSurface } from "@/components/ui/glass";
import { TactileButton, RecessedInput, TactileToggle } from "@/components/ui/tactile";
import { PageHeader, StatusPill } from "@/components/common/ui";
import { Icon } from "@/components/common/Icon";

export const DesignSystemPrototype: React.FC = () => {
  const [sampleText, setSampleText] = useState("");
  const [errorText, setErrorText] = useState("invalid-input");
  const [togglePrimary, setTogglePrimary] = useState(true);
  const [toggleSecondary, setToggleSecondary] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedScope, setSelectedScope] = useState("All Academic Terms");

  return (
    <div className="space-y-6 rpihm-reveal">
      <PageHeader
        title="CampusOS Design System Prototype"
        description="G.3.5.8 Foundation — Liquid Glass, Neo-Skeuomorphic Controls & Motion Tokens (Component Specimens Only)"
        icon="sparkles"
        status={<StatusPill label="G.3.5.8 Prototype" tone="info" />}
      />

      {/* 1. Three-Tier Liquid Glass Comparison over Real Campus Photography */}
      <section className="rpihm-card-tactile p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-bold text-slate-900">
              1. Three-Tier Liquid Glass Architecture
            </h2>
            <p className="text-[13px] text-slate-600">
              Chromium SVG Snell&apos;s-law refraction (&quot;liquid&quot;) with automatic CSS frosted-glass and solid accessible fallbacks.
            </p>
          </div>
          <StatusPill label="Bounded LRU Filter Cache" tone="neutral" />
        </div>

        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-6 border border-slate-200 min-h-[230px]">
          <Image
            src="/images/campus-illuminated-sign.png"
            alt=""
            fill
            sizes="1200px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-[#070E1C]/45" aria-hidden="true" />

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4">
            <GlassSurface
              intensity="medium"
              refraction={true}
              interactiveLight={true}
              fallbackMode="auto"
              radius={16}
              className="p-4"
            >
              <div className="text-[12px] font-bold uppercase tracking-wider text-[#1657D9]">
                Tier 1 • Auto (Liquid / Frosted)
              </div>
              <div className="text-[15px] font-bold text-slate-900 mt-1">
                SVG Bezel Refraction
              </div>
              <p className="text-[13px] text-slate-700 mt-1">
                Uses Chromium SVG displacement + pointer specular light; falls back to CSS blur on Safari/Firefox/mobile.
              </p>
            </GlassSurface>

            <GlassSurface
              intensity="medium"
              refraction={false}
              fallbackMode="frosted"
              radius={16}
              className="p-4"
            >
              <div className="text-[12px] font-bold uppercase tracking-wider text-[#402fb5]">
                Tier 2 • Frosted Fallback
              </div>
              <div className="text-[15px] font-bold text-slate-900 mt-1">
                CSS Backdrop Blur
              </div>
              <p className="text-[13px] text-slate-700 mt-1">
                Lightweight frosted blur + masked specular rim without SVG filter baking.
              </p>
            </GlassSurface>

            <GlassSurface
              fallbackMode="solid"
              radius={16}
              className="p-4"
            >
              <div className="text-[12px] font-bold uppercase tracking-wider text-[#0B1528]">
                Tier 3 • Solid Fallback
              </div>
              <div className="text-[15px] font-bold text-slate-900 mt-1">
                High-Contrast Solid
              </div>
              <p className="text-[13px] text-slate-700 mt-1">
                Accessible solid surface with crisp border for low-GPU or reduced-transparency contexts.
              </p>
            </GlassSurface>
          </div>
        </div>
      </section>

      {/* 2. Representative Dashboard Card + Floating Glass Dropdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rpihm-card-tactile p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                2. Representative Dashboard Card
              </span>
              <h3 className="text-[17px] font-bold text-slate-900 mt-0.5">
                Selective Surface Hierarchy
              </h3>
            </div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1657D9] border border-blue-100">
              <Icon name="academic-cap" className="h-5 w-5" />
            </span>
          </div>
          <div className="text-[28px] font-extrabold text-slate-900 rpihm-tabular leading-none">
            Specimen Layout
          </div>
          <p className="text-[13px] text-slate-600">
            Solid readable card body with crisp 1px border, subtle raised depth, and tabular numeral alignment — no fake institutional figures.
          </p>
        </section>

        <section className="rpihm-card-tactile p-5 space-y-4 relative">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[12px] font-bold uppercase tracking-wider text-slate-500">
                3. Floating Glass Panel / Dropdown
              </span>
              <h3 className="text-[17px] font-bold text-slate-900 mt-0.5">
                Controlled Popover Depth
              </h3>
            </div>
            <TactileButton
              variant="secondary"
              size="sm"
              onClick={() => setDropdownOpen((v) => !v)}
              aria-expanded={dropdownOpen}
            >
              <span>{selectedScope}</span>
              <Icon name="chevron-down" className="h-4 w-4" />
            </TactileButton>
          </div>

          <p className="text-[13px] text-slate-600">
            Floating overlays use strong frosted glass and elevated shadow depth without turning the entire workspace transparent.
          </p>

          {dropdownOpen && (
            <GlassSurface
              intensity="strong"
              refraction={false}
              fallbackMode="frosted"
              radius={14}
              className="p-2 shadow-[var(--rpihm-depth-floating)] border border-slate-200/80"
            >
              {["All Academic Terms", "Current Academic Year", "Archived Records"].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setSelectedScope(opt);
                    setDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    selectedScope === opt
                      ? "bg-[#0B1528] text-white"
                      : "text-slate-800 hover:bg-slate-100/80"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </GlassSurface>
          )}
        </section>
      </div>

      {/* 3. Neo-Skeuomorphic Tactile Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Buttons */}
        <section className="rpihm-card-tactile p-5 space-y-4">
          <h3 className="text-[16px] font-bold text-slate-900">
            4. Tactile Buttons
          </h3>
          <div className="flex flex-wrap gap-2.5">
            <TactileButton variant="primary">Primary Action</TactileButton>
            <TactileButton variant="secondary">Secondary</TactileButton>
            <TactileButton variant="glass">Glass Surface</TactileButton>
            <TactileButton variant="destructive">Destructive</TactileButton>
            <TactileButton variant="primary" disabled>Disabled</TactileButton>
          </div>
          <p className="text-[12px] text-slate-500">
            Raised top highlight, crisp border, and subtle 1px pressed travel on click.
          </p>
        </section>

        {/* Recessed Inputs */}
        <section className="rpihm-card-tactile p-5 space-y-3.5">
          <h3 className="text-[16px] font-bold text-slate-900">
            5. Recessed Inputs
          </h3>
          <RecessedInput
            label="Standard Recessed Input"
            placeholder="Enter specimen value…"
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
          />
          <RecessedInput
            label="Validation Error State"
            value={errorText}
            onChange={(e) => setErrorText(e.target.value)}
            error="Example validation message"
          />
          <RecessedInput
            label="Disabled Input"
            value="Read-only specimen"
            disabled
            readOnly
          />
        </section>

        {/* Tactile Toggles */}
        <section className="rpihm-card-tactile p-5 space-y-4">
          <h3 className="text-[16px] font-bold text-slate-900">
            6. Tactile Toggles
          </h3>
          <div className="space-y-4 pt-1">
            <TactileToggle
              label="Active Setting"
              description="Recessed track with raised thumb"
              checked={togglePrimary}
              onChange={setTogglePrimary}
            />
            <TactileToggle
              label="Inactive Setting"
              description="Keyboard Space/Enter accessible"
              checked={toggleSecondary}
              onChange={setToggleSecondary}
            />
            <TactileToggle
              label="Locked Setting"
              description="Disabled state"
              checked={true}
              onChange={() => {}}
              disabled
            />
          </div>
        </section>
      </div>
    </div>
  );
};
