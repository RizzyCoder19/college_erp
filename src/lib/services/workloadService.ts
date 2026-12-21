/**
 * Workstream 4 Stage 4A — Institutional Faculty Workload Service
 *
 * Implements authoritative faculty workload aggregation, staff classification,
 * defensive relational validation, division-null handling, and timetable completeness guards.
 *
 * Grounded in physical schema:
 * - Staff (category, departmentId, status)
 * - TeachingAssignment (staffId, subjectId, divisionId, weeklyHours)
 * - TimetableEntry (semesterId, divisionId, subjectId, teachingAssignmentId, dayOfWeek, startTime, endTime, status)
 */

import prisma from "@/lib/db";
import { Result } from "@/lib/dal/types";

// ============================================================================
// 1. CLASSIFICATION DATA TYPES & OUTCOMES (CAT-01 to CAT-07)
// ============================================================================

export type StaffParentCategory = "TEACHING" | "ADMINISTRATIVE" | "TECHNICAL" | "UNKNOWN";

export type StaffClassificationOutcome =
  | "CONFIRMED_TEACHING"
  | "CONFIRMED_TEACHING_UNASSIGNED"
  | "CONFIRMED_NON_TEACHING"
  | "CATEGORY_ASSIGNMENT_CONTRADICTION"
  | "UNCONFIRMED_TECHNICAL_STAFF"
  | "UNCONFIRMED_TECHNICAL_WITH_ASSIGNMENT"
  | "UNKNOWN_CATEGORY";

export type ClassificationCode =
  | "CAT-01"
  | "CAT-02"
  | "CAT-03"
  | "CAT-04"
  | "CAT-05"
  | "CAT-06"
  | "CAT-07";

export interface StaffClassificationResult {
  code: ClassificationCode;
  classification: StaffClassificationOutcome;
  parentCategory: StaffParentCategory;
  isTeachingEligible: boolean;
  isAnomaly: boolean;
  notes: string;
}

// ============================================================================
// 2. TIMETABLE COMPLETENESS & REPORT OUTCOME TYPES
// ============================================================================

export type WorkloadReportStatus =
  | "COMPLETE"
  | "PARTIAL_ANOMALIES_DETECTED"
  | "INSUFFICIENT_DATA";

export type AllocationStatus =
  | "FULLY_SCHEDULED"
  | "PENDING_TIMETABLE_COMPLETENESS"
  | "UNDER_ALLOCATED"
  | "OVER_SCHEDULED"
  | "NO_ASSIGNMENTS";

export interface RelationalAnomaly {
  type:
    | "SUBJECT_MISMATCH"
    | "SEMESTER_MISMATCH"
    | "DIVISION_MISMATCH"
    | "COHORT_SLOT_ON_DIVISION_ASSIGNMENT"
    | "DIVISION_SLOT_ON_COHORT_ASSIGNMENT"
    | "STAFF_MISMATCH"
    | "DEPARTMENT_MISMATCH"
    | "INVALID_TIME_DURATION";
  timetableEntryId?: string;
  assignmentId?: string;
  staffId?: string;
  expected: string;
  actual: string;
  details: string;
}

export interface AssignmentWorkloadDetail {
  assignmentId: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  divisionId: string | null;
  divisionName: string | null;
  assignedWeeklyHours: number;
  scheduledWeeklyHours: number;
  scheduleVariance: number | null;
  allocationStatus: AllocationStatus;
  timetableEntriesCount: number;
}

export interface StaffWorkloadSummary {
  staffId: string;
  employeeId: string;
  fullName: string;
  designation: string | null;
  category: string;
  classification: StaffClassificationResult;
  departmentId: string;
  departmentName?: string | null;
  activeAssignmentsCount: number;
  assignedWeeklyHours: number;
  scheduledWeeklyHours: number;
  scheduleVariance: number | null;
  allocationStatus: AllocationStatus;
  assignmentDetails: AssignmentWorkloadDetail[];
}

export interface DepartmentWorkloadDTO {
  reportStatus: WorkloadReportStatus;
  generatedAt: string;
  departmentId: string | null;
  departmentName: string | null;
  semesterId: string;
  semesterNumber?: number | null;
  timetablePublished: boolean;
  totalActiveStaffCount: number;
  teachingFacultyCount: number;
  totalAssignedHours: number;
  totalScheduledHours: number;
  facultyWorkloads: StaffWorkloadSummary[];
  anomalies: RelationalAnomaly[];
  statusMessage?: string;
}

export interface WorkloadCalculationOptions {
  authoritativeCompleteness?: boolean;
  academicYearId?: string | null;
}

// ============================================================================
// 3. TIME PARSING & DURATION HELPERS
// ============================================================================

/**
 * Parses "HH:mm" 24-hour string into total minutes from midnight.
 * Strictly validates format and integer ranges.
 */
export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr || typeof timeStr !== "string") return null;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  return hours * 60 + minutes;
}

/**
 * Calculates raw session duration in decimal hours (e.g., 09:00 to 10:30 => 1.5).
 * Enforces startTime < endTime. Returns null for zero, negative, or invalid intervals.
 */
export function calculateDurationHours(
  startTime: string | null | undefined,
  endTime: string | null | undefined
): number | null {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null) return null;
  const diff = endMin - startMin;
  if (diff <= 0) return null;
  return Math.round((diff / 60) * 100) / 100;
}

// ============================================================================
// 4. CLASSIFICATION ENGINE (4 Parent Categories -> 7 Explicit Outcomes)
// ============================================================================

/**
 * Deterministically resolves staff category and teaching assignments into
 * one of seven explicit classification outcomes.
 */
export function classifyStaffMember(
  rawCategory: string | null | undefined,
  assignmentCount: number
): StaffClassificationResult {
  const normalizedCategory = (rawCategory || "").trim().toUpperCase();

  if (normalizedCategory === "TEACHING") {
    if (assignmentCount >= 1) {
      return {
        code: "CAT-01",
        classification: "CONFIRMED_TEACHING",
        parentCategory: "TEACHING",
        isTeachingEligible: true,
        isAnomaly: false,
        notes: "Confirmed teaching faculty with active curricular teaching assignments.",
      };
    } else {
      return {
        code: "CAT-02",
        classification: "CONFIRMED_TEACHING_UNASSIGNED",
        parentCategory: "TEACHING",
        isTeachingEligible: true,
        isAnomaly: false,
        notes: "Confirmed teaching faculty currently without active teaching assignments (unallocated capacity / sabbatical / administration).",
      };
    }
  }

  if (normalizedCategory === "ADMINISTRATIVE") {
    if (assignmentCount === 0) {
      return {
        code: "CAT-03",
        classification: "CONFIRMED_NON_TEACHING",
        parentCategory: "ADMINISTRATIVE",
        isTeachingEligible: false,
        isAnomaly: false,
        notes: "Confirmed administrative non-teaching staff with zero teaching assignments.",
      };
    } else {
      return {
        code: "CAT-04",
        classification: "CATEGORY_ASSIGNMENT_CONTRADICTION",
        parentCategory: "ADMINISTRATIVE",
        isTeachingEligible: false,
        isAnomaly: true,
        notes: "Administrative non-teaching employee holding active teaching load. Institutional anomaly requiring administrative audit.",
      };
    }
  }

  if (normalizedCategory === "TECHNICAL") {
    if (assignmentCount === 0) {
      return {
        code: "CAT-05",
        classification: "UNCONFIRMED_TECHNICAL_STAFF",
        parentCategory: "TECHNICAL",
        isTeachingEligible: false,
        isAnomaly: false,
        notes: "Technical staff with zero teaching assignments. Teaching eligibility remains unconfirmed by institutional policy.",
      };
    } else {
      return {
        code: "CAT-06",
        classification: "UNCONFIRMED_TECHNICAL_WITH_ASSIGNMENT",
        parentCategory: "TECHNICAL",
        isTeachingEligible: false,
        isAnomaly: true,
        notes: "Technical staff member holding active teaching assignments (e.g. practical lab demonstrator). Surfaced for policy review.",
      };
    }
  }

  // CAT-07: Null, empty, or unrecognized category
  return {
    code: "CAT-07",
    classification: "UNKNOWN_CATEGORY",
    parentCategory: "UNKNOWN",
    isTeachingEligible: false,
    isAnomaly: true,
    notes: `Staff record contains missing or unstandardized category value '${rawCategory || "null"}'. Requires HR data quality remediation.`,
  };
}

// ============================================================================
// 5. CORE WORKLOAD CALCULATION SERVICE
// ============================================================================

export class WorkloadService {
  /**
   * Calculates institutional faculty workload for a specific department and semester.
   * Enforces defensive relational integrity, division-null checks, and timetable completeness guards.
   */
  static async calculateDepartmentWorkload(
    departmentId: string | null,
    semesterId: string,
    options: WorkloadCalculationOptions = {}
  ): Promise<Result<DepartmentWorkloadDTO>> {
    try {
      if (!semesterId || typeof semesterId !== "string") {
        return {
          success: false,
          error: "semesterId is required for workload reporting.",
          code: "INVALID_SEMESTER_ID",
        };
      }

      // 1. Validate Semester existence
      const semester = await prisma.semester.findUnique({
        where: { id: semesterId },
        include: { programme: { include: { department: true } } },
      });

      if (!semester) {
        return {
          success: false,
          error: `Semester with ID '${semesterId}' was not found.`,
          code: "SEMESTER_NOT_FOUND",
        };
      }

      // 2. Validate Department existence if departmentId is provided
      let departmentRecord: { id: string; name: string; code: string } | null = null;
      if (departmentId) {
        departmentRecord = await prisma.department.findUnique({
          where: { id: departmentId },
          select: { id: true, name: true, code: true },
        });

        if (!departmentRecord) {
          return {
            success: false,
            error: `Department with ID '${departmentId}' was not found.`,
            code: "DEPARTMENT_NOT_FOUND",
          };
        }
      }

      // 3. Check Timetable Completeness State for Semester
      const activeTimetableEntriesCount = await prisma.timetableEntry.count({
        where: {
          ...(options.academicYearId ? { academicYearId: options.academicYearId } : {}),
          semesterId,
          status: { not: "CANCELLED" },
        },
      });

      const isTimetablePublished = activeTimetableEntriesCount > 0;

      // 4. Query Active Staff in Scope
      const staffWhere: { status: string; departmentId?: string } = { status: "ACTIVE" };
      if (departmentId) {
        staffWhere.departmentId = departmentId;
      }

      const staffList = await prisma.staff.findMany({
        where: staffWhere,
        include: {
          department: true,
          teachingAssignments: {
            ...(options.academicYearId ? { where: { academicYearId: options.academicYearId } } : {}),
            include: {
              subject: {
                include: {
                  semester: {
                    include: {
                      programme: true,
                    },
                  },
                },
              },
              division: true,
              TimetableEntry: options.academicYearId
                ? { where: { academicYearId: options.academicYearId } }
                : true,
            },
          },
        },
        orderBy: [{ employeeId: "asc" }],
      });

      const anomalies: RelationalAnomaly[] = [];
      const facultyWorkloads: StaffWorkloadSummary[] = [];

      let departmentTotalAssigned = 0;
      let departmentTotalScheduled = 0;
      let teachingFacultyCount = 0;

      // 5. Process each staff member
      for (const staff of staffList) {
        // Filter teaching assignments strictly belonging to the requested semester
        const semesterAssignments = staff.teachingAssignments.filter(
          (ta) => ta.subject.semesterId === semesterId
        );

        const assignmentCount = semesterAssignments.length;
        const classification = classifyStaffMember(staff.category, assignmentCount);

        if (classification.isTeachingEligible) {
          teachingFacultyCount++;
        }

        if (classification.isAnomaly) {
          anomalies.push({
            type: "STAFF_MISMATCH",
            staffId: staff.id,
            expected: "CONFIRMED_TEACHING",
            actual: classification.classification,
            details: `Staff member ${staff.fullName} (${staff.employeeId}) classified as ${classification.classification}: ${classification.notes}`,
          });
        }

        // Calculate assigned hours and evaluate each assignment
        let staffAssignedHours = 0;
        let staffScheduledHours = 0;
        const assignmentDetails: AssignmentWorkloadDetail[] = [];

        for (const ta of semesterAssignments) {
          const assignedHours = ta.weeklyHours || 0;
          staffAssignedHours += assignedHours;

          // Department consistency: check whether subject belongs to staff department
          if (
            staff.departmentId &&
            ta.subject.semester.programme.departmentId &&
            ta.subject.semester.programme.departmentId !== staff.departmentId
          ) {
            anomalies.push({
              type: "DEPARTMENT_MISMATCH",
              assignmentId: ta.id,
              staffId: staff.id,
              expected: `Department ${staff.departmentId}`,
              actual: `Programme Department ${ta.subject.semester.programme.departmentId}`,
              details: `Teaching assignment for subject ${ta.subject.title} (${ta.subject.code}) belongs to a different department than faculty member ${staff.fullName}.`,
            });
          }

          // Defensive validation on each timetable entry for this assignment
          let assignmentScheduledHours = 0;
          let validEntriesCount = 0;

          for (const te of ta.TimetableEntry) {
            // Check cancellation status
            if (te.status === "CANCELLED") {
              // Soft-cancelled slots are excluded from scheduled contact hours
              continue;
            }

            // Invariant 1: teachingAssignmentId must match
            if (te.teachingAssignmentId !== ta.id) {
              anomalies.push({
                type: "SUBJECT_MISMATCH",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: ta.id,
                actual: te.teachingAssignmentId,
                details: "Timetable entry references an inconsistent teachingAssignmentId.",
              });
              continue;
            }

            // Invariant 2: subjectId match
            if (te.subjectId !== ta.subjectId) {
              anomalies.push({
                type: "SUBJECT_MISMATCH",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: ta.subjectId,
                actual: te.subjectId,
                details: `Timetable entry subjectId '${te.subjectId}' does not match assignment subjectId '${ta.subjectId}'.`,
              });
              continue;
            }

            // Invariant 3: semesterId match
            if (te.semesterId !== semesterId) {
              anomalies.push({
                type: "SEMESTER_MISMATCH",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: semesterId,
                actual: te.semesterId,
                details: `Timetable entry semesterId '${te.semesterId}' differs from assignment target semester '${semesterId}'.`,
              });
              continue;
            }

            // Invariant 4: Division-null handling
            // Case A: Assignment has division, timetable slot has null division
            if (ta.divisionId !== null && te.divisionId === null) {
              anomalies.push({
                type: "COHORT_SLOT_ON_DIVISION_ASSIGNMENT",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: `Division ${ta.divisionId}`,
                actual: "null (Cohort-Wide)",
                details: `Cohort-wide timetable slot cannot be automatically attributed to division-restricted assignment '${ta.id}'.`,
              });
              continue;
            }

            // Case B: Assignment has null division (cohort-wide), timetable slot has specific division
            if (ta.divisionId === null && te.divisionId !== null) {
              anomalies.push({
                type: "DIVISION_SLOT_ON_COHORT_ASSIGNMENT",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: "null (Cohort-Wide)",
                actual: `Division ${te.divisionId}`,
                details: `Division-specific timetable slot cannot be assumed an authorized split for cohort-wide assignment '${ta.id}'.`,
              });
              continue;
            }

            // Case C: Both specific divisions must match exactly
            if (ta.divisionId !== null && te.divisionId !== null && ta.divisionId !== te.divisionId) {
              anomalies.push({
                type: "DIVISION_MISMATCH",
                timetableEntryId: te.id,
                assignmentId: ta.id,
                expected: ta.divisionId,
                actual: te.divisionId,
                details: `Timetable entry division '${te.divisionId}' does not match assignment division '${ta.divisionId}'.`,
              });
              continue;
            }

            // Duration calculation
            const duration = calculateDurationHours(te.startTime, te.endTime);
            if (duration === null) {
              anomalies.push({
                type: "INVALID_TIME_DURATION",
                timetableEntryId: te.id,
                expected: "Valid chronological interval (startTime < endTime)",
                actual: `${te.startTime} to ${te.endTime}`,
                details: `Invalid timetable duration for entry on ${te.dayOfWeek}.`,
              });
              continue;
            }

            assignmentScheduledHours += duration;
            validEntriesCount++;
          }

          assignmentScheduledHours = Math.round(assignmentScheduledHours * 100) / 100;
          staffScheduledHours += assignmentScheduledHours;

          // Determine assignment allocation status based on timetable completeness
          let assignmentAllocationStatus: AllocationStatus;
          let assignmentVariance: number | null = null;

          if (!isTimetablePublished) {
            assignmentAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
            assignmentVariance = null;
          } else if (assignmentScheduledHours === 0) {
            if (options.authoritativeCompleteness) {
              assignmentAllocationStatus = "UNDER_ALLOCATED";
              assignmentVariance = -assignedHours;
            } else {
              assignmentAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
              assignmentVariance = null;
            }
          } else if (assignmentScheduledHours === assignedHours) {
            assignmentAllocationStatus = "FULLY_SCHEDULED";
            assignmentVariance = 0;
          } else if (assignmentScheduledHours > assignedHours) {
            assignmentAllocationStatus = "OVER_SCHEDULED";
            assignmentVariance = Math.round((assignmentScheduledHours - assignedHours) * 100) / 100;
          } else {
            // assignmentScheduledHours < assignedHours
            if (options.authoritativeCompleteness) {
              assignmentAllocationStatus = "UNDER_ALLOCATED";
              assignmentVariance = Math.round((assignmentScheduledHours - assignedHours) * 100) / 100;
            } else {
              assignmentAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
              assignmentVariance = null;
            }
          }

          assignmentDetails.push({
            assignmentId: ta.id,
            subjectId: ta.subjectId,
            subjectCode: ta.subject.code,
            subjectTitle: ta.subject.title,
            divisionId: ta.divisionId,
            divisionName: ta.division ? ta.division.name : null,
            assignedWeeklyHours: assignedHours,
            scheduledWeeklyHours: assignmentScheduledHours,
            scheduleVariance: assignmentVariance,
            allocationStatus: assignmentAllocationStatus,
            timetableEntriesCount: validEntriesCount,
          });
        }

        staffScheduledHours = Math.round(staffScheduledHours * 100) / 100;
        departmentTotalAssigned += staffAssignedHours;
        departmentTotalScheduled += staffScheduledHours;

        // Overall staff allocation status
        let staffAllocationStatus: AllocationStatus;
        let staffVariance: number | null = null;

        if (assignmentCount === 0) {
          staffAllocationStatus = "NO_ASSIGNMENTS";
          staffVariance = null;
        } else if (!isTimetablePublished) {
          staffAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
          staffVariance = null;
        } else if (staffScheduledHours === 0) {
          if (options.authoritativeCompleteness) {
            staffAllocationStatus = "UNDER_ALLOCATED";
            staffVariance = -staffAssignedHours;
          } else {
            staffAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
            staffVariance = null;
          }
        } else if (staffScheduledHours === staffAssignedHours) {
          staffAllocationStatus = "FULLY_SCHEDULED";
          staffVariance = 0;
        } else if (staffScheduledHours > staffAssignedHours) {
          staffAllocationStatus = "OVER_SCHEDULED";
          staffVariance = Math.round((staffScheduledHours - staffAssignedHours) * 100) / 100;
        } else {
          if (options.authoritativeCompleteness) {
            staffAllocationStatus = "UNDER_ALLOCATED";
            staffVariance = Math.round((staffScheduledHours - staffAssignedHours) * 100) / 100;
          } else {
            staffAllocationStatus = "PENDING_TIMETABLE_COMPLETENESS";
            staffVariance = null;
          }
        }

        facultyWorkloads.push({
          staffId: staff.id,
          employeeId: staff.employeeId,
          fullName: staff.fullName,
          designation: staff.designation || null,
          category: staff.category,
          classification,
          departmentId: staff.departmentId,
          departmentName: staff.department ? staff.department.name : null,
          activeAssignmentsCount: assignmentCount,
          assignedWeeklyHours: staffAssignedHours,
          scheduledWeeklyHours: staffScheduledHours,
          scheduleVariance: staffVariance,
          allocationStatus: staffAllocationStatus,
          assignmentDetails,
        });
      }

      // 6. Top-level report status
      let reportStatus: WorkloadReportStatus;
      let statusMessage: string | undefined;

      if (!isTimetablePublished) {
        reportStatus = "INSUFFICIENT_DATA";
        statusMessage = `Timetable for Semester ${semester.semesterNumber} is unpublished (zero active slots). Workload variance calculation suspended.`;
      } else if (anomalies.length > 0) {
        reportStatus = "PARTIAL_ANOMALIES_DETECTED";
        statusMessage = `Workload calculated with ${anomalies.length} relational anomaly(ies) or staff classification alert(s) detected.`;
      } else {
        reportStatus = "COMPLETE";
        statusMessage = "Workload calculation completed with zero relational anomalies.";
      }

      const dto: DepartmentWorkloadDTO = {
        reportStatus,
        generatedAt: new Date().toISOString(),
        departmentId: departmentRecord ? departmentRecord.id : null,
        departmentName: departmentRecord ? departmentRecord.name : null,
        semesterId,
        semesterNumber: semester.semesterNumber,
        timetablePublished: isTimetablePublished,
        totalActiveStaffCount: staffList.length,
        teachingFacultyCount,
        totalAssignedHours: Math.round(departmentTotalAssigned * 100) / 100,
        totalScheduledHours: Math.round(departmentTotalScheduled * 100) / 100,
        facultyWorkloads,
        anomalies,
        statusMessage,
      };

      return { success: true, data: dto };
    } catch (err: unknown) {
      return {
        success: false,
        error: `Internal error during workload calculation: ${err instanceof Error ? err.message : String(err)}`,
        code: "INTERNAL_WORKLOAD_ERROR",
      };
    }
  }
}
