import prisma from "@/lib/db";
import { cache } from "react";
import type { Result } from "@/lib/dal/types";

export interface AcademicYearRecord {
  id: string;
  code: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  status: string;
}

export interface UnmappedLegacyEntitySummary {
  entityType: "TeachingAssignment" | "TimetableEntry" | "AttendanceSession";
  unmappedCount: number;
  totalCount: number;
  sampleIds: string[];
}

export interface UnmappedLegacyAcademicYearAudit {
  totalUnmapped: number;
  entities: UnmappedLegacyEntitySummary[];
  note: string;
}

/**
 * Returns the institution's officially designated current AcademicYear from the database.
 * Never derives the official year from client state or URL parameters.
 */
export const getOfficialCurrentAcademicYear = cache(async (): Promise<AcademicYearRecord | null> => {
  return prisma.academicYear.findFirst({
    where: { isCurrent: true, status: "ACTIVE" },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      endDate: true,
      isCurrent: true,
      status: true,
    },
  });
});

/**
 * Safely resolves a user-supplied viewing academic year (by code or id).
 * Returns null if the identifier does not match any persisted AcademicYear.
 * Never modifies AcademicYear.isCurrent.
 */
export async function resolveViewingAcademicYear(
  codeOrId?: string | null
): Promise<AcademicYearRecord | null> {
  const clean = (codeOrId || "").trim();
  if (!clean) {
    return getOfficialCurrentAcademicYear();
  }
  return prisma.academicYear.findFirst({
    where: { OR: [{ code: clean }, { id: clean }] },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      endDate: true,
      isCurrent: true,
      status: true,
    },
  });
}

/**
 * Enforces that year-dependent operational writes target the official current active year.
 * - If requestedAcademicYearId is omitted, resolves and returns the official current year.
 * - If requestedAcademicYearId targets a historical, INACTIVE, or ARCHIVED year, rejects it.
 */
export async function assertWritableAcademicYear(
  requestedAcademicYearId?: string | null
): Promise<Result<AcademicYearRecord>> {
  const current = await getOfficialCurrentAcademicYear();
  if (!current) {
    return {
      success: false,
      error: "No official active current academic year is configured.",
      code: "NO_CURRENT_ACADEMIC_YEAR",
    };
  }

  const reqId = (requestedAcademicYearId || "").trim();
  if (!reqId) {
    return { success: true, data: current };
  }

  if (reqId !== current.id) {
    const target = await prisma.academicYear.findUnique({
      where: { id: reqId },
      select: { code: true, status: true, isCurrent: true },
    });
    if (!target) {
      return {
        success: false,
        error: "Referenced academic year does not exist.",
        code: "INVALID_ACADEMIC_YEAR",
      };
    }
    return {
      success: false,
      error: `Historical or non-current academic year (${target.code}, status: ${target.status}) is read-only for operational writes. Switch to Official Current Academic Year (${current.code}).`,
      code: "HISTORICAL_YEAR_READ_ONLY",
    };
  }

  return { success: true, data: current };
}

/**
 * Read-only diagnostic reporting legacy records whose academicYearId remains NULL.
 * Never infers or writes academic-year mappings.
 */
export async function getUnmappedLegacyAcademicYearSummary(): Promise<
  Result<UnmappedLegacyAcademicYearAudit>
> {
  try {
    const [
      taTotal,
      taNullCount,
      taSamples,
      ttTotal,
      ttNullCount,
      ttSamples,
      attTotal,
      attNullCount,
      attSamples,
    ] = await Promise.all([
      prisma.teachingAssignment.count(),
      prisma.teachingAssignment.count({ where: { academicYearId: null } }),
      prisma.teachingAssignment.findMany({
        where: { academicYearId: null },
        select: { id: true },
        take: 10,
      }),
      prisma.timetableEntry.count(),
      prisma.timetableEntry.count({ where: { academicYearId: null } }),
      prisma.timetableEntry.findMany({
        where: { academicYearId: null },
        select: { id: true },
        take: 10,
      }),
      prisma.attendanceSession.count(),
      prisma.attendanceSession.count({ where: { academicYearId: null } }),
      prisma.attendanceSession.findMany({
        where: { academicYearId: null },
        select: { id: true },
        take: 10,
      }),
    ]);

    const entities: UnmappedLegacyEntitySummary[] = [
      {
        entityType: "TeachingAssignment",
        unmappedCount: taNullCount,
        totalCount: taTotal,
        sampleIds: taSamples.map((r) => r.id),
      },
      {
        entityType: "TimetableEntry",
        unmappedCount: ttNullCount,
        totalCount: ttTotal,
        sampleIds: ttSamples.map((r) => r.id),
      },
      {
        entityType: "AttendanceSession",
        unmappedCount: attNullCount,
        totalCount: attTotal,
        sampleIds: attSamples.map((r) => r.id),
      },
    ];

    const totalUnmapped = taNullCount + ttNullCount + attNullCount;

    return {
      success: true,
      data: {
        totalUnmapped,
        entities,
        note: "Ambiguous legacy records are intentionally preserved with academicYearId = NULL and are never automatically assigned to the current academic year.",
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to inspect legacy academic-year mappings.",
      code: "LEGACY_AUDIT_ERROR",
    };
  }
}
