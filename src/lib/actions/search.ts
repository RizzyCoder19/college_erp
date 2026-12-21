"use server";

import prisma from "@/lib/db";
import { requireAuth } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import { Prisma } from "@prisma/client";

export interface SearchStudentResult {
  id: string;
  fullName: string;
  rollNumber: string;
  prn: string;
  programmeName: string;
  semesterName: string;
  status: string;
}

export interface SearchFacultyResult {
  id: string;
  fullName: string;
  employeeId: string;
  designation: string;
  departmentName: string;
  status: string;
}

export interface SearchProgrammeResult {
  id: string;
  name: string;
  code: string;
  departmentName: string;
}

export interface UnifiedSearchResults {
  students: SearchStudentResult[];
  faculty: SearchFacultyResult[];
  programmes: SearchProgrammeResult[];
}

/**
 * Unified Global Search Server Action
 *
 * Enforces strict server-side institutional authority hierarchy:
 * 1. System Admin (Principal - SYSTEM_ADMIN): Full institution-wide search across all students,
 *    faculty, programmes, and departments.
 * 2. Head of Department (HOD - ACADEMIC_ADMIN): Immediate subordinate to the Principal; retains
 *    unrestricted institution-wide visibility across all departments and programmes (NOT restricted to their own department).
 * 3. Faculty Member (FACULTY_MEMBER): Student search is strictly restricted to students within their
 *    authorized instructional cohorts (assigned divisions via TeachingAssignment) or mentees.
 * 4. Student Viewer (STUDENT_VIEWER): Strictly prohibited from enumerating peer students. May only retrieve
 *    their own authenticated student record.
 * 5. Public Catalogs: Active faculty directory and academic programmes catalog remain accessible to all authenticated roles.
 */
export async function unifiedGlobalSearchAction(
  query: string
): Promise<Result<UnifiedSearchResults>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) {
    return {
      success: false,
      error: "Authentication required to search institutional records.",
      code: "UNAUTHORIZED",
    };
  }

  const user = guard.data;
  const q = (query || "").trim();
  if (!q) {
    return {
      success: true,
      data: {
        students: [],
        faculty: [],
        programmes: [],
      },
    };
  }

  try {
    // --------------------------------------------------------------------------
    // 1. Role-Based Scoping for Students Directory
    // --------------------------------------------------------------------------
    interface RawStudentQueryResult {
      id: string;
      fullName: string;
      rollNumber: string;
      prn: string;
      status: string;
      enrolments?: Array<{
        programme?: { name?: string | null } | null;
        semester?: { semesterNumber?: number | null } | null;
      }>;
    }

    let studentPromise: Promise<RawStudentQueryResult[]> = Promise.resolve([]);

    if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN") {
      // System Admin (Principal) and HOD: Full institution-wide search across all departments & programmes
      studentPromise = prisma.student.findMany({
        where: {
          OR: [
            { fullName: { contains: q } },
            { rollNumber: { contains: q } },
            { prn: { contains: q } },
            { email: { contains: q } },
          ],
        },
        take: 6,
        include: {
          enrolments: {
            include: {
              programme: true,
              semester: true,
            },
            take: 1,
            orderBy: { enrolledAt: "desc" },
          },
        },
        orderBy: { fullName: "asc" },
      });
    } else if (user.role === "FACULTY_MEMBER") {
      // Faculty: Strictly restricted to students within legitimate teaching cohorts (divisions) or mentees
      if (user.staffId) {
        const [staffRecord, assignments] = await Promise.all([
          prisma.staff.findUnique({
            where: { id: user.staffId },
            select: { fullName: true },
          }),
          prisma.teachingAssignment.findMany({
            where: { staffId: user.staffId },
            select: { divisionId: true },
          }),
        ]);
        const assignedDivisionIds = assignments
          .map((a) => a.divisionId)
          .filter((id): id is string => Boolean(id));

        const scopeOrConditions: Prisma.StudentWhereInput[] = [];
        if (assignedDivisionIds.length > 0) {
          scopeOrConditions.push({
            enrolments: {
              some: {
                divisionId: { in: assignedDivisionIds },
              },
            },
          });
        }
        // Match either official staff master name or user account display name
        if (staffRecord?.fullName) {
          scopeOrConditions.push({ mentorFaculty: staffRecord.fullName });
        }
        if (user.fullName && user.fullName !== staffRecord?.fullName) {
          scopeOrConditions.push({ mentorFaculty: user.fullName });
        }

        if (scopeOrConditions.length > 0) {
          studentPromise = prisma.student.findMany({
            where: {
              AND: [
                {
                  OR: [
                    { fullName: { contains: q } },
                    { rollNumber: { contains: q } },
                    { prn: { contains: q } },
                  ],
                },
                {
                  OR: scopeOrConditions,
                },
              ],
            },
            take: 6,
            include: {
              enrolments: {
                include: {
                  programme: true,
                  semester: true,
                },
                take: 1,
                orderBy: { enrolledAt: "desc" },
              },
            },
            orderBy: { fullName: "asc" },
          });
        }
      }
    } else if (user.role === "STUDENT_VIEWER") {
      // Student: NEVER enumerate peer records. Only match own student profile if query matches
      if (user.studentId) {
        studentPromise = prisma.student.findMany({
          where: {
            id: user.studentId,
            OR: [
              { fullName: { contains: q } },
              { rollNumber: { contains: q } },
              { prn: { contains: q } },
            ],
          },
          take: 1,
          include: {
            enrolments: {
              include: {
                programme: true,
                semester: true,
              },
              take: 1,
              orderBy: { enrolledAt: "desc" },
            },
          },
        });
      }
    }

    // --------------------------------------------------------------------------
    // 2. Role-Based Scoping for Faculty & Staff Directory
    // --------------------------------------------------------------------------
    interface RawFacultyQueryResult {
      id: string;
      fullName: string;
      employeeId: string;
      designation: string;
      status: string;
      department?: { name?: string | null } | null;
    }

    let facultyPromise: Promise<RawFacultyQueryResult[]> = Promise.resolve([]);

    if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN" || user.role === "FACULTY_MEMBER") {
      facultyPromise = prisma.staff.findMany({
        where: {
          OR: [
            { fullName: { contains: q } },
            { employeeId: { contains: q } },
            { designation: { contains: q } },
            { email: { contains: q } },
          ],
        },
        take: 6,
        include: {
          department: true,
        },
        orderBy: { fullName: "asc" },
      });
    } else if (user.role === "STUDENT_VIEWER") {
      facultyPromise = prisma.staff.findMany({
        where: {
          status: "ACTIVE",
          OR: [
            { fullName: { contains: q } },
            { designation: { contains: q } },
            { department: { name: { contains: q } } },
          ],
        },
        take: 6,
        include: {
          department: true,
        },
        orderBy: { fullName: "asc" },
      });
    }

    // --------------------------------------------------------------------------
    // 3. Programmes Directory (Academic Catalog)
    // --------------------------------------------------------------------------
    const programmesPromise = prisma.programme.findMany({
      where: {
        OR: [
          { name: { contains: q } },
          { code: { contains: q } },
        ],
      },
      take: 6,
      include: {
        department: true,
      },
      orderBy: { name: "asc" },
    });

    const [students, faculty, programmes] = await Promise.all([
      studentPromise,
      facultyPromise,
      programmesPromise,
    ]);

    const formattedStudents: SearchStudentResult[] = students.map((s) => {
      const activeEnrolment = s.enrolments?.[0];
      const semNumber = activeEnrolment?.semester?.semesterNumber;
      return {
        id: s.id,
        fullName: s.fullName,
        rollNumber: s.rollNumber,
        prn: s.prn,
        programmeName: activeEnrolment?.programme?.name || "Unassigned Programme",
        semesterName: semNumber ? `Semester ${semNumber}` : "Semester 1",
        status: s.status,
      };
    });

    const formattedFaculty: SearchFacultyResult[] = faculty.map((f) => ({
      id: f.id,
      fullName: f.fullName,
      employeeId: f.employeeId,
      designation: f.designation,
      departmentName: f.department?.name || "General Department",
      status: f.status,
    }));

    const formattedProgrammes: SearchProgrammeResult[] = programmes.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      departmentName: p.department?.name || "Academic Department",
    }));

    return {
      success: true,
      data: {
        students: formattedStudents,
        faculty: formattedFaculty,
        programmes: formattedProgrammes,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search query failed";
    return { success: false, error: message };
  }
}
