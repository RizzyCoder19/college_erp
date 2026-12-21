"use server";

/**
 * Workstream 4 Stage 4A — Institutional Faculty Workload Server Actions
 *
 * Implements secure, departmentally scoped access control for workload reporting.
 * Strictly adheres to CampusOS authentication guards, tenancy boundaries, and Result<T> envelopes.
 */

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/guards";
import { AuthenticatedUser } from "@/lib/auth/session";
import { Result } from "@/lib/dal/types";
import {
  WorkloadService,
  DepartmentWorkloadDTO,
  WorkloadCalculationOptions,
} from "@/lib/services/workloadService";

export interface GetWorkloadReportActionParams {
  semesterId: string;
  requestedDepartmentId?: string;
  academicYearId?: string;
}

/**
 * Retrieves the faculty workload report for a semester.
 *
 * Security & Tenancy Rules:
 * - Unauthenticated: Returns UNAUTHORIZED (401).
 * - Non-admin roles (FACULTY_MEMBER, STUDENT_VIEWER): Returns FORBIDDEN (403).
 * - ACADEMIC_ADMIN (HOD):
 *     1. Validates that user.staffId exists; fails closed with STAFF_LINK_MISSING if absent.
 *     2. Validates staff.departmentId exists; fails closed with DEPARTMENT_UNASSIGNED if absent.
 *     3. Constrains reporting strictly to their own departmentId. If client provides a conflicting
 *        requestedDepartmentId, it is rejected with FORBIDDEN.
 * - SYSTEM_ADMIN:
 *     Has institution-wide authority. May query any requested departmentId or all departments if omitted.
 *
 * Completeness Trust Invariant:
 * - Authoritative completeness CANNOT be supplied or manipulated by the client.
 * - In the absence of trusted server-side completeness state in schema, authoritativeCompleteness
 *   is strictly locked to false for all server-action invocations, guaranteeing that unscheduled
 *   assignments remain in neutral PENDING_TIMETABLE_COMPLETENESS status without negative penalties.
 *
 * Errors:
 * - Sanitized external messages; raw stack traces and database errors are kept server-side only.
 */
export async function getFacultyWorkloadReportAction(
  params: GetWorkloadReportActionParams,
  _userOverride?: AuthenticatedUser | null
): Promise<Result<DepartmentWorkloadDTO>> {
  try {
    const { semesterId, requestedDepartmentId, academicYearId } = params || {};

    if (!semesterId || typeof semesterId !== "string") {
      return {
        success: false,
        error: "A valid semesterId is required to generate a workload report.",
        code: "INVALID_ARGUMENT",
      };
    }

    // 1. Session Authentication (supports test isolation mock if provided)
    const user = _userOverride !== undefined ? _userOverride : await getCurrentUser();
    if (!user) {
      return {
        success: false,
        error: "Authentication required. Please sign in to access institutional resources.",
        code: "UNAUTHORIZED",
      };
    }

    // 2. Role-Based Access Control
    if (user.role !== "SYSTEM_ADMIN" && user.role !== "ACADEMIC_ADMIN") {
      return {
        success: false,
        error: "Access denied. Administrative authorization required for faculty workload reports.",
        code: "FORBIDDEN",
      };
    }

    // 3. Departmental Scoping & Tenancy Enforcement
    let targetDepartmentId: string | null = null;

    if (user.role === "ACADEMIC_ADMIN") {
      if (!user.staffId) {
        return {
          success: false,
          error: "Academic Administrator account lacks linked staff profile.",
          code: "STAFF_LINK_MISSING",
        };
      }

      const staff = await prisma.staff.findUnique({
        where: { id: user.staffId },
        select: {
          id: true,
          fullName: true,
          departmentId: true,
          department: {
            select: { id: true, code: true, name: true },
          },
        },
      });

      if (!staff || !staff.departmentId) {
        return {
          success: false,
          error: "Administrator staff profile has no assigned department.",
          code: "DEPARTMENT_UNASSIGNED",
        };
      }

      // Mandatory Security Rule: Client-supplied departmentId can never bypass HOD department
      if (requestedDepartmentId && requestedDepartmentId !== staff.departmentId) {
        return {
          success: false,
          error: "Access denied. Cross-departmental workload reporting is prohibited for Academic Administrators.",
          code: "FORBIDDEN",
        };
      }

      targetDepartmentId = staff.departmentId;
    } else if (user.role === "SYSTEM_ADMIN") {
      // SYSTEM_ADMIN may query specific department or all if omitted
      targetDepartmentId = requestedDepartmentId || null;
    }

    // 4. Execute Service Calculation
    // Critical Trust Invariant: Client CANNOT dictate authoritative completeness.
    // Locked to false so untrusted callers cannot falsely trigger under-allocation penalties.
    const options: WorkloadCalculationOptions = {
      authoritativeCompleteness: false,
      ...(academicYearId && academicYearId.trim() ? { academicYearId: academicYearId.trim() } : {}),
    };

    return await WorkloadService.calculateDepartmentWorkload(
      targetDepartmentId,
      semesterId,
      options
    );
  } catch (err: unknown) {
    // Sanitize error: log internally, return opaque message to client
    console.error("Critical error in getFacultyWorkloadReportAction:", err);
    return {
      success: false,
      error: "An unexpected internal error occurred while processing the workload report.",
      code: "INTERNAL_ERROR",
    };
  }
}
