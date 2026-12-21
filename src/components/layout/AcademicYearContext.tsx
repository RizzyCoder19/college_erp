"use client";

import React, { useContext, useState, useEffect, useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getAcademicYearsAction } from "@/lib/actions/academics";

export interface AcademicYearOption {
  id: string;
  code: string;
  name: string;
  startDate: string | Date;
  endDate: string | Date;
  isCurrent: boolean;
  status: string;
}

interface AcademicYearContextValue {
  academicYears: AcademicYearOption[];
  currentYear: AcademicYearOption | null;
  selectedYear: AcademicYearOption | null;
  selectedYearCode: string;
  isViewingHistorical: boolean;
  isReadOnlyYear: boolean;
  loading: boolean;
  error: string | null;
  setSelectedYearCode: (code: string) => void;
  refreshAcademicYears: () => Promise<void>;
}

const STORAGE_KEY = "rpihm_viewing_academic_year_code";

const AcademicYearContext = React.createContext<AcademicYearContextValue | null>(null);

export function AcademicYearProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadYears = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAcademicYearsAction();
      if (!res.success || !res.data) {
        setError(res.error || "Unable to load academic years.");
        setAcademicYears([]);
        return;
      }

      const rows = (res.data as AcademicYearOption[]).slice().sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
      });
      setAcademicYears(rows);

      const officialCurrent =
        rows.find((y) => y.isCurrent && y.status === "ACTIVE") ||
        rows.find((y) => y.isCurrent) ||
        rows.find((y) => y.status === "ACTIVE") ||
        rows[0] ||
        null;

      let preferredCode = "";
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const urlAy = params.get("ay");
        if (urlAy && rows.some((y) => y.code === urlAy)) {
          preferredCode = urlAy;
          try {
            window.sessionStorage.setItem(STORAGE_KEY, urlAy);
          } catch { /* ignore storage errors */ }
        } else {
          try {
            const stored = window.sessionStorage.getItem(STORAGE_KEY);
            if (stored && rows.some((y) => y.code === stored)) {
              preferredCode = stored;
            }
          } catch { /* ignore storage errors */ }
        }
      }

      const resolvedCode = preferredCode || officialCurrent?.code || "";
      setSelectedCode(resolvedCode);
    } catch {
      setError("Unexpected error loading academic years.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadYears();
  }, [loadYears]);

  const setSelectedYearCode = useCallback((code: string) => {
    setSelectedCode(code);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, code);
      } catch { /* ignore storage errors */ }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("ay", code);
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        if (pathname === "/") {
          router.replace(nextUrl);
        } else {
          window.history.replaceState(null, "", nextUrl);
        }
      } catch { /* ignore history errors */ }
    }
  }, [pathname, router]);

  const currentYear = useMemo(
    () =>
      academicYears.find((y) => y.isCurrent && y.status === "ACTIVE") ||
      academicYears.find((y) => y.isCurrent) ||
      null,
    [academicYears]
  );

  const selectedYear = useMemo(
    () =>
      academicYears.find((y) => y.code === selectedCode) ||
      currentYear ||
      academicYears[0] ||
      null,
    [academicYears, selectedCode, currentYear]
  );

  const isViewingHistorical = Boolean(
    selectedYear && currentYear && selectedYear.id !== currentYear.id
  );
  const isReadOnlyYear = Boolean(
    selectedYear && (selectedYear.status !== "ACTIVE" || isViewingHistorical)
  );

  const value = useMemo<AcademicYearContextValue>(
    () => ({
      academicYears,
      currentYear,
      selectedYear,
      selectedYearCode: selectedYear?.code || "",
      isViewingHistorical,
      isReadOnlyYear,
      loading,
      error,
      setSelectedYearCode,
      refreshAcademicYears: loadYears,
    }),
    [
      academicYears,
      currentYear,
      selectedYear,
      isViewingHistorical,
      isReadOnlyYear,
      loading,
      error,
      setSelectedYearCode,
      loadYears,
    ]
  );

  return (
    <AcademicYearContext.Provider value={value}>
      {children}
    </AcademicYearContext.Provider>
  );
}

export function useAcademicYear(): AcademicYearContextValue {
  const ctx = useContext(AcademicYearContext);
  if (!ctx) {
    throw new Error("useAcademicYear must be used within an AcademicYearProvider.");
  }
  return ctx;
}
