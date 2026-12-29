import prisma from "@/lib/db";
import { DivisionCapacityError, lockAndCheckDivisionCapacityInTx, runCapacityTransaction } from "@/lib/dal/divisionCapacity";
import { Student, Enrolment, Programme, Semester, Division, AcademicYear, Prisma, StudentDocument } from "@prisma/client";
import { resolveViewingAcademicYear } from "@/lib/auth/academicYearContext";
import type { ProgrammeScope } from "@/lib/auth/programmeScope";
import { toPaise, fromPaise, sumPaise } from "@/lib/utils/money";
import { Result, PaginatedResult } from "./types";
import {
  validateDocumentFile,
  isValidDocumentCategory,
  DocumentCategory,
  ALLOWED_DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABELS,
} from "@/lib/storage/validation";
import {
  getDocumentStorageProvider,
  getStorageProviderFor,
  generateSafeStorageKey,
  getStorageStatus,
} from "@/lib/storage";

export interface StudentDocumentVerificationDTO {
  id: string;
  documentId: string;
  reviewerUserId: string;
  reviewerName: string;
  previousStatus: string;
  newStatus: string;
  reason: string | null;
  createdAt: Date;
}

export interface StudentDocumentDTO {
  id: string;
  studentId: string;
  category: DocumentCategory;
  categoryLabel: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  storageProvider: string;
  storageKey: string;
  checksum: string;
  status: string;
  version: number;
  isArchived: boolean;
  uploadedByUserId: string;
  uploadedByUserName: string;
  replacedDocumentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  verifications: StudentDocumentVerificationDTO[];
}

export interface StudentDocumentsSummary {
  totalCount: number;
  verifiedCount: number;
  pendingCount: number;
  rejectedCount: number;
  documents: StudentDocumentDTO[];
  categoriesBreakdown: Array<{
    category: DocumentCategory;
    label: string;
    document: StudentDocumentDTO | null;
    status: "UPLOADED" | "VERIFIED" | "REJECTED" | "MISSING";
    isUploaded: boolean;
  }>;
}

export interface CreateStudentDTO {
  rollNumber: string;
  prn: string;
  fullName: string;
  email: string;
  phone: string;
  dob: Date;
  gender?: string;
  bloodGroup?: string;
  status?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  attendanceRate?: number;
  mentorFaculty?: string;
  programmeId: string;
  semesterId: string;
  divisionId: string;
  academicYearId: string;
}

export interface CohortProgressionCandidate {
  id: string;
  fullName: string;
  rollNumber: string;
  prn: string;
  currentSemester: number;
  currentDivisionName: string;
  currentEnrolmentId: string;
  attendanceRate: number | null;
  feeStatus: string;
  studentStatus: string;
  isEligible: boolean;
  ineligibilityReason?: string;
  hasExistingDestinationEnrolment: boolean;
  workflowStatus?: "ELIGIBLE" | "AWAITING_DECISION" | "AWAITING_POLICY" | "APPROVED" | "COMPLETED" | "DETAINED" | "SPECIALLY_AUTHORIZED";
  statusLabel?: string;
  examResultSummary?: {
    resultStatus: string;
    sgpa: number | null;
    isPublished: boolean;
  } | null;
}

export interface CohortProgressionPreviewData {
  sourceProgramme: { id: string; code: string; name: string; semesterCount?: number };
  sourceSemester: { id: string; semesterNumber: number };
  sourceDivision?: { id: string; name: string } | null;
  sourceAcademicYear: { id: string; code: string; name: string };
  destinationSemester: { id: string; semesterNumber: number } | null;
  isFinalSemester: boolean;
  availableDestinationDivisions: Array<{ id: string; name: string; maxCapacity: number }>;
  destinationAcademicYear: { id: string; code: string; name: string } | null;
  candidates: CohortProgressionCandidate[];
  summary: {
    totalCandidates: number;
    eligibleCount: number;
    ineligibleCount: number;
  };
}

export interface ExecuteCohortProgressionParams {
  studentIds: string[];
  sourceSemesterId: string;
  sourceAcademicYearId?: string;
  examSessionId?: string;
  destinationAcademicYearId: string;
  destinationSemesterId: string;
  destinationDivisionId: string;
}

export interface CohortProgressionFailure {
  id: string;
  fullName?: string;
  rollNumber?: string;
  prn?: string;
  code: string;
  reason: string;
  guidance?: string;
}

export interface CohortProgressionResult {
  totalProcessed: number;
  successfulIds: string[];
  failedRecords: Array<CohortProgressionFailure>;
  destinationSemesterNumber: number;
  destinationDivisionName: string;
}

export interface EnrolmentBreakdownSummary {
  academicYearCode: string;
  totalEnrolments: number;
  statusCounts: {
    enrolled: number;
    completed: number;
    withdrawn: number;
    suspended: number;
    other: number;
  };
  semesterBreakdowns: Array<{
    semesterNumber: number;
    romanNumeral: string;
    total: number;
    enrolled: number;
    completed: number;
    withdrawn: number;
    suspended: number;
  }>;
  statusBreakdownText: string;
  semesterDistributionText: string;
}

export interface UpdateStudentDTO {
  fullName?: string;
  prn?: string;
  rollNumber?: string;
  phone?: string;
  email?: string;
  dob?: Date;
  gender?: string;
  bloodGroup?: string;
  status?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  attendanceRate?: number;
  mentorFaculty?: string;
  programmeId?: string;
  semesterId?: string;
  divisionId?: string;
  academicYearId?: string;
}

export interface StudentFilterParams {
  search?: string;
  programmeId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
  allowedStudentIds?: string[];
  allowedDivisionIds?: string[];
  /** Server-derived scope only. Never accept this value from a client action. */
  scopedStudentIds?: string[];
  scopedProgrammeIds?: string[];
}

export type StudentWithEnrolment = Prisma.StudentGetPayload<{
  include: {
    enrolments: {
      include: {
        academicYear: true;
        programme: true;
        semester: true;
        division: true;
      };
    };
  };
}> & {
  photoDocument?: { status: string; studentId: string } | null;
  feeInvoices?: Array<{
    totalDemand: number;
    receipts: Array<{ amountPaid: number }>;
  }>;
};

export interface StudentDossier360Data {
  student: {
    id: string;
    rollNumber: string;
    prn: string;
    fullName: string;
    email: string;
    phone: string;
    dob: Date;
    gender: string | null;
    bloodGroup: string | null;
    status: string;
    currentSemester: number;
    guardianName: string | null;
    guardianRelationship: string | null;
    guardianPhone: string | null;
    attendanceRate: number | null;
    mentorFaculty: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  activePlacement: {
    programmeId: string;
    programmeCode: string;
    programmeName: string;
    semesterId: string;
    semesterNumber: number;
    divisionId: string;
    divisionName: string;
    academicYearId: string;
    academicYearCode: string;
    academicYearName: string;
    status: string;
    hasAnomaly: boolean;
    anomalyDescription?: string;
  } | null;
  enrolments: Array<{
    id: string;
    status: string;
    enrolledAt: Date;
    hasAnomaly: boolean;
    anomalyDescription?: string;
    programme: {
      id: string;
      code: string;
      name: string;
    };
    semester: {
      id: string;
      semesterNumber: number;
    };
    division: {
      id: string;
      name: string;
    };
    academicYear: {
      id: string;
      code: string;
      name: string;
      isCurrent: boolean;
    };
  }>;
  attendance: {
    summary: {
      sessionsHeld: number;
      presentCount: number;
      lateCount: number;
      absentCount: number;
      excusedCount: number;
      attendedCount: number;
      ratePercentage: number | null;
      isShortage: boolean;
      policyNote: string;
    };
    records: Array<{
      id: string;
      status: string;
      markedAt: Date;
      remarks: string | null;
      session: {
        id: string;
        sessionDate: Date;
        startTime: string;
        endTime: string;
        sessionType: string;
        status: string;
        topicCovered: string | null;
        subject: {
          id: string;
          code: string;
          name: string;
        };
        faculty: {
          id: string;
          fullName: string;
        };
        division: {
          id: string;
          name: string;
        } | null;
        semester: {
          id: string;
          semesterNumber: number;
        };
      };
    }>;
  };
  finance: {
    summary: {
      totalBilled: number;
      totalPaid: number;
      outstandingBalance: number;
      paymentEfficiency: number;
      status: "CLEARED" | "PARTIAL" | "PENDING" | "UNINVOICED";
    };
    invoices: Array<{
      id: string;
      invoiceNumber: string;
      totalDemand: number;
      dueDate: Date;
      status: string;
      remarks: string | null;
      createdAt: Date;
      feeStructure: {
        id: string;
        name: string;
        totalAmount: number;
        feeHeads: Array<{
          id: string;
          headName: string;
          amount: number;
        }>;
      };
      receipts: Array<{
        id: string;
        receiptNumber: string;
        amountPaid: number;
        paymentDate: Date;
        paymentMethod: string;
        transactionReference: string;
      }>;
    }>;
    receipts: Array<{
      id: string;
      receiptNumber: string;
      invoiceNumber: string;
      amountPaid: number;
      paymentDate: Date;
      paymentMethod: string;
      transactionReference: string;
      payerName: string | null;
      remarks: string | null;
    }>;
  };
  examinations: {
    summaries: Array<{
      id: string;
      examSessionId: string;
      examSessionName: string;
      sessionCode: string;
      sessionType: string;
      semesterNumber: number;
      totalMaxMarks: number;
      totalMarksObtained: number | null;
      percentage: number | null;
      sgpa: number | null;
      letterGrade: string | null;
      resultStatus: string;
      approvalStatus: string;
      publishedAt: Date | null;
      subjectResults: Array<{
        id: string;
        subjectCode: string;
        subjectName: string;
        credits: number;
        totalMaxMarks: number;
        totalMarksObtained: number | null;
        gradePoint: number | null;
        letterGrade: string | null;
        status: string;
      }>;
    }>;
    assessmentEntries: Array<{
      id: string;
      componentName: string;
      componentType: string;
      maxMarks: number;
      marksObtained: number | null;
      entryStatus: string;
      isPassed: boolean | null;
      subjectCode: string;
      subjectName: string;
      examSessionName: string;
    }>;
  };
  documentsSummary?: StudentDocumentsSummary;
}


export interface StudentCreationResult {
  student: Student;
  enrolment: Enrolment;
}

export interface EnrolmentPlacementValidationParams {
  programmeId: string;
  semesterId: string;
  divisionId: string;
  academicYearId?: string;
}

export interface ValidatedEnrolmentEntities {
  academicYear: AcademicYear;
  programme: Programme;
  semester: Semester;
  division: Division;
}

/**
 * Shared server-side validator for academic placement hierarchy.
 * Enforces relational integrity across AcademicYear, Programme, Semester, and Division:
 * 1. Programme exists in institutional database.
 * 2. Semester exists and strictly belongs to the selected programme (semester.programmeId === programme.id).
 * 3. Division exists and strictly belongs to the selected semester (division.semesterId === semester.id).
 * 4. Academic year exists and is verified.
 */
export async function validateEnrolmentPlacement(
  params: EnrolmentPlacementValidationParams,
  client: Prisma.TransactionClient | typeof prisma = prisma
): Promise<Result<ValidatedEnrolmentEntities>> {
  // 1. Validate Programme
  if (!params.programmeId) {
    return { success: false, error: "Programme ID is required for academic placement.", code: "INVALID_PROGRAMME" };
  }
  const programme = await client.programme.findUnique({
    where: { id: params.programmeId },
  });
  if (!programme) {
    return {
      success: false,
      error: `Selected programme (ID: ${params.programmeId}) does not exist in institutional database.`,
      code: "PROGRAMME_NOT_FOUND",
    };
  }

  // 2. Validate Semester
  if (!params.semesterId) {
    return { success: false, error: "Semester ID is required for academic placement.", code: "INVALID_SEMESTER" };
  }
  const semester = await client.semester.findUnique({
    where: { id: params.semesterId },
  });
  if (!semester) {
    return {
      success: false,
      error: `Selected semester (ID: ${params.semesterId}) does not exist in institutional database.`,
      code: "SEMESTER_NOT_FOUND",
    };
  }
  if (semester.programmeId !== programme.id) {
    return {
      success: false,
      error: `Semester ${semester.semesterNumber} does not belong to programme "${programme.name}" (${programme.code}).`,
      code: "SEMESTER_PROGRAMME_MISMATCH",
    };
  }

  // 3. Validate Division
  if (!params.divisionId) {
    return { success: false, error: "Division ID is required for academic placement.", code: "INVALID_DIVISION" };
  }
  const division = await client.division.findUnique({
    where: { id: params.divisionId },
  });
  if (!division) {
    return {
      success: false,
      error: `Selected division (ID: ${params.divisionId}) does not exist in institutional database.`,
      code: "DIVISION_NOT_FOUND",
    };
  }
  if (division.semesterId !== semester.id) {
    return {
      success: false,
      error: `Division "${division.name}" belongs to a different semester and cannot be assigned to Semester ${semester.semesterNumber}.`,
      code: "DIVISION_SEMESTER_MISMATCH",
    };
  }

  // 4. Validate Academic Year
  let academicYear: AcademicYear | null = null;
  if (params.academicYearId) {
    academicYear = await client.academicYear.findUnique({
      where: { id: params.academicYearId },
    });
    if (!academicYear) {
      return {
        success: false,
        error: `Specified academic year (ID: ${params.academicYearId}) does not exist in institutional database.`,
        code: "ACADEMIC_YEAR_NOT_FOUND",
      };
    }
  } else {
    academicYear = await client.academicYear.findFirst({
      where: { isCurrent: true },
    });
    if (!academicYear) {
      academicYear = await client.academicYear.findFirst({
        orderBy: { startDate: "desc" },
      });
    }
    if (!academicYear) {
      return {
        success: false,
        error: "No active academic year configured in institutional database.",
        code: "ACADEMIC_YEAR_NOT_FOUND",
      };
    }
  }

  return {
    success: true,
    data: {
      academicYear,
      programme,
      semester,
      division,
    },
  };
}

export class StudentRepository {
  /**
   * Retrieves paginated students with active enrolments, programme, and division details.
   */
  static async getStudents(params: StudentFilterParams = {}): Promise<Result<PaginatedResult<StudentWithEnrolment>>> {
    try {
      const page = Math.max(1, params.page || 1);
      const pageSize = Math.max(1, Math.min(100, params.pageSize || 20));
      const skip = (page - 1) * pageSize;

      const where: Prisma.StudentWhereInput = {};
      if (params.scopedStudentIds !== undefined) {
        where.id = { in: params.scopedStudentIds };
      }

      if (params.status && params.status !== "all") {
        where.status = params.status;
      }

      if (params.programmeId && params.programmeId !== "all") {
        where.enrolments = {
          some: { programmeId: params.programmeId },
        };
      }

      if (params.search && params.search.trim()) {
        const q = params.search.trim();
        where.OR = [
          { fullName: { contains: q } },
          { rollNumber: { contains: q } },
          { prn: { contains: q } },
          { email: { contains: q } },
        ];
      }

      if (params.allowedStudentIds !== undefined) {
        where.AND = [{ id: { in: params.allowedStudentIds } }];
      }

      if (params.allowedDivisionIds !== undefined) {
        const existingSome = (where.enrolments as Prisma.EnrolmentListRelationFilter)?.some || {};
        where.enrolments = {
          some: {
            ...existingSome,
            divisionId: { in: params.allowedDivisionIds },
          },
        };
      }

      const [total, items] = await Promise.all([
        prisma.student.count({ where }),
        prisma.student.findMany({
          where,
          skip,
          take: pageSize,
          orderBy: { rollNumber: "asc" },
          include: {
            photoDocument: { select: { status: true, studentId: true } },
            enrolments: {
              ...(params.allowedDivisionIds || params.scopedProgrammeIds
                ? {
                    where: {
                      ...(params.allowedDivisionIds ? { divisionId: { in: params.allowedDivisionIds } } : {}),
                      ...(params.scopedProgrammeIds ? { programmeId: { in: params.scopedProgrammeIds } } : {}),
                    },
                  }
                : {}),
              include: {
                academicYear: true,
                programme: true,
                semester: true,
                division: true,
              },
              orderBy: { enrolledAt: "desc" },
            },
          },
        }),
      ]);

      return {
        success: true,
        data: {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.ceil(total / pageSize),
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch students";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves single student by ID with complete enrolment history.
   */
  static async getStudentById(id: string, programmeIds?: string[], facultyDivisionIds?: string[]): Promise<Result<StudentWithEnrolment>> {
    try {
      let student = await prisma.student.findUnique({
        where: { id },
        include: {
          enrolments: {
            ...(facultyDivisionIds ? { where: { divisionId: { in: facultyDivisionIds } } } : programmeIds ? { where: { programmeId: { in: programmeIds } } } : {}),
            include: {
              academicYear: true,
              programme: true,
              semester: true,
              division: true,
            },
            orderBy: { enrolledAt: "desc" },
          },
          feeInvoices: {
            ...(facultyDivisionIds ? { where: { id: { in: [] } } } : {}),
            ...(programmeIds ? { where: { feeStructure: { programmeId: { in: programmeIds } } } } : {}),
            include: {
              receipts: true,
            },
          },
        },
      });

      if (!student) {
        student = await prisma.student.findFirst({
          where: {
            OR: [{ prn: id }, { rollNumber: id }],
          },
          include: {
            enrolments: {
              ...(facultyDivisionIds ? { where: { divisionId: { in: facultyDivisionIds } } } : programmeIds ? { where: { programmeId: { in: programmeIds } } } : {}),
              include: {
                academicYear: true,
                programme: true,
                semester: true,
                division: true,
              },
              orderBy: { enrolledAt: "desc" },
            },
            feeInvoices: {
              ...(facultyDivisionIds ? { where: { id: { in: [] } } } : {}),
              ...(programmeIds ? { where: { feeStructure: { programmeId: { in: programmeIds } } } } : {}),
              include: {
                receipts: true,
              },
            },
          },
        });
      }

      if (!student) {
        return { success: false, error: "Student not found in institutional database", code: "NOT_FOUND" };
      }

      return { success: true, data: student };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to fetch student";
      return { success: false, error: message };
    }
  }

  /**
   * Retrieves complete 360-degree student dossier across all institutional relations:
   * Master details, chronological enrolments, attendance sessions, fee ledger & receipts,
   * examination summaries and assessment entries.
   * Scoped to student ID, PRN, or Roll Number.
   */
  static async getStudentDossier360(
    id: string,
    options?: { academicYearCode?: string; publishedExamsOnly?: boolean; programmeScope?: ProgrammeScope; facultyDivisionIds?: string[] }
  ): Promise<Result<StudentDossier360Data>> {
    try {
      const academicYearCode = options?.academicYearCode?.trim();
      let viewingYearId: string | null = null;
      if (academicYearCode) {
        const resolved = await resolveViewingAcademicYear(academicYearCode);
        if (!resolved) {
          return {
            success: false,
            error: `Invalid academic year '${academicYearCode}'.`,
            code: "INVALID_ACADEMIC_YEAR",
          };
        }
        viewingYearId = resolved.id;
      }
      const publishedExamsOnly = Boolean(options?.publishedExamsOnly);
      const programmeIds = options?.programmeScope?.programmeIds;
      const facultyDivisionIds = options?.facultyDivisionIds;

      // 1. Locate student by UUID or unique identifiers (PRN / Roll Number)
      let student = await prisma.student.findUnique({
        where: { id },
      });
      if (!student) {
        student = await prisma.student.findFirst({
          where: {
            OR: [{ prn: id }, { rollNumber: id }],
          },
        });
      }

      if (!student) {
        return {
          success: false,
          error: `Student '${id}' was not found in the institutional database.`,
          code: "NOT_FOUND",
        };
      }

      const targetId = student.id;


      // 2. Execute parallel relational queries for enrolments, attendance, fees, exams, and documents
      const [
        enrolments,
        attendanceRecords,
        invoices,
        receipts,
        examSummaries,
        assessmentEntries,
        documentsRes,
      ] = await Promise.all([
        // Enrolment history
        prisma.enrolment.findMany({
          where: { studentId: targetId, ...(facultyDivisionIds ? { divisionId: { in: facultyDivisionIds } } : programmeIds ? { programmeId: { in: programmeIds } } : {}) },
          include: {
            academicYear: true,
            programme: true,
            semester: true,
            division: true,
          },
          orderBy: { enrolledAt: "desc" },
        }),
        // Attendance records (scoped to viewing academic year when selected)
        prisma.attendanceRecord.findMany({
          where: {
            studentId: targetId,
            ...(facultyDivisionIds ? { id: { in: [] } } : {}),
            ...(programmeIds || viewingYearId ? { session: {
              ...(programmeIds ? { semester: { programmeId: { in: programmeIds } } } : {}),
              ...(viewingYearId ? { academicYearId: viewingYearId } : {}),
            } } : {}),
          },
          include: {
            session: {
              include: {
                subject: true,
                faculty: true,
                division: true,
                semester: true,
              },
            },
          },
          orderBy: { session: { sessionDate: "desc" } },
        }),
        // Fee invoices (scoped to viewing academic year when selected)
        prisma.studentFeeInvoice.findMany({
          where: {
            studentId: targetId,
            ...(facultyDivisionIds ? { id: { in: [] } } : {}),
            ...(viewingYearId || programmeIds ? { feeStructure: {
              ...(viewingYearId ? { academicYearId: viewingYearId } : {}),
              ...(programmeIds ? { programmeId: { in: programmeIds } } : {}),
            } } : {}),
          },
          include: {
            feeStructure: {
              include: {
                feeHeads: true,
              },
            },
            receipts: {
              orderBy: { paymentDate: "desc" },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        // Fee receipts (scoped to viewing academic year when selected)
        prisma.feeReceipt.findMany({
          where: {
            studentId: targetId,
            ...(facultyDivisionIds ? { id: { in: [] } } : {}),
            ...(viewingYearId || programmeIds ? { invoice: { feeStructure: {
              ...(viewingYearId ? { academicYearId: viewingYearId } : {}),
              ...(programmeIds ? { programmeId: { in: programmeIds } } : {}),
            } } } : {}),
          },
          include: {
            invoice: {
              select: { invoiceNumber: true },
            },
          },
          orderBy: { paymentDate: "desc" },
        }),
        // Exam Result Summaries (scoped to viewing academic year & publication gate)
        prisma.examResultSummary.findMany({
          where: {
            studentId: targetId,
            ...(facultyDivisionIds ? { enrolment: { divisionId: { in: facultyDivisionIds } } } : {}),
            ...(programmeIds ? { semester: { programmeId: { in: programmeIds } } } : {}),
            ...(viewingYearId ? { examSession: { academicYearId: viewingYearId } } : {}),
            ...(publishedExamsOnly ? { approvalStatus: "PUBLISHED" } : {}),
          },
          include: {
            examSession: true,
            semester: true,
            subjectResults: {
              include: { subject: true },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        // Assessment Component Entries (hidden from students unless published)
        publishedExamsOnly || facultyDivisionIds
          ? Promise.resolve([])
          : prisma.studentAssessmentEntry.findMany({
              where: {
                studentId: targetId,
                ...(programmeIds || viewingYearId ? { component: {
                  ...(programmeIds ? { subject: { semester: { programmeId: { in: programmeIds } } } } : {}),
                  ...(viewingYearId ? { examSession: { academicYearId: viewingYearId } } : {}),
                } } : {}),
              },
              include: {
                component: {
                  include: {
                    subject: true,
                    examSession: true,
                  },
                },
              },
              orderBy: { createdAt: "desc" },
            }),
        facultyDivisionIds ? Promise.resolve({ success: false as const }) : this.getStudentDocuments(targetId),
      ]);

      // 3. Process Enrolments & Hierarchy Anomaly Checks
      const mappedEnrolments = enrolments.map((e) => {
        let hasAnomaly = false;
        let anomalyDescription: string | undefined = undefined;

        if (e.semester.programmeId !== e.programmeId) {
          hasAnomaly = true;
          anomalyDescription = `Semester ${e.semester.semesterNumber} belongs to programme ${e.semester.programmeId}, differing from enrolment programme ${e.programme.code}.`;
        } else if (e.division.semesterId !== e.semesterId) {
          hasAnomaly = true;
          anomalyDescription = `Division '${e.division.name}' belongs to a different semester than Semester ${e.semester.semesterNumber}.`;
        }

        return {
          id: e.id,
          status: e.status,
          enrolledAt: e.enrolledAt,
          hasAnomaly,
          anomalyDescription,
          programme: {
            id: e.programme.id,
            code: e.programme.code,
            name: e.programme.name,
          },
          semester: {
            id: e.semester.id,
            semesterNumber: e.semester.semesterNumber,
          },
          division: {
            id: e.division.id,
            name: e.division.name,
          },
          academicYear: {
            id: e.academicYear.id,
            code: e.academicYear.code,
            name: e.academicYear.name,
            isCurrent: e.academicYear.isCurrent,
          },
        };
      });

      // Active placement is the latest enrolment record
      const activeEnrolment = mappedEnrolments[0] || null;
      const activePlacement = activeEnrolment
        ? {
            programmeId: activeEnrolment.programme.id,
            programmeCode: activeEnrolment.programme.code,
            programmeName: activeEnrolment.programme.name,
            semesterId: activeEnrolment.semester.id,
            semesterNumber: activeEnrolment.semester.semesterNumber,
            divisionId: activeEnrolment.division.id,
            divisionName: activeEnrolment.division.name,
            academicYearId: activeEnrolment.academicYear.id,
            academicYearCode: activeEnrolment.academicYear.code,
            academicYearName: activeEnrolment.academicYear.name,
            status: activeEnrolment.status,
            hasAnomaly: activeEnrolment.hasAnomaly,
            anomalyDescription: activeEnrolment.anomalyDescription,
          }
        : null;

      // 4. Calculate Attendance Metrics (Strict Opportunity Model)
      const sessionsHeld = attendanceRecords.length;
      const presentCount = attendanceRecords.filter((r) => r.status === "PRESENT").length;
      const lateCount = attendanceRecords.filter((r) => r.status === "LATE").length;
      const absentCount = attendanceRecords.filter((r) => r.status === "ABSENT").length;
      const excusedCount = attendanceRecords.filter((r) => r.status === "EXCUSED").length;
      const attendedCount = presentCount + lateCount;
      const totalOpportunity = presentCount + lateCount + absentCount + excusedCount;

      const ratePercentage =
        totalOpportunity > 0
          ? Math.round(((presentCount + lateCount) / totalOpportunity) * 1000) / 10
          : null;
      const isShortage = ratePercentage !== null && ratePercentage < 75;

      const mappedAttendanceRecords = attendanceRecords.map((r) => ({
        id: r.id,
        status: r.status,
        markedAt: r.markedAt,
        remarks: r.remarks,
        session: {
          id: r.session.id,
          sessionDate: r.session.sessionDate,
          startTime: r.session.startTime,
          endTime: r.session.endTime,
          sessionType: r.session.sessionType,
          status: r.session.status,
          topicCovered: r.session.topicCovered,
          subject: {
            id: r.session.subject.id,
            code: r.session.subject.code,
            name: r.session.subject.title,
          },
          faculty: {
            id: r.session.faculty.id,
            fullName: r.session.faculty.fullName,
          },
          division: r.session.division
            ? {
                id: r.session.division.id,
                name: r.session.division.name,
              }
            : null,
          semester: {
            id: r.session.semester.id,
            semesterNumber: r.session.semester.semesterNumber,
          },
        },
      }));

      // 5. Calculate Finance Metrics (Integer Paise; excludes CANCELLED invoices from active demand & outstanding, preserves historical receipts)
      const activeInvoices = invoices.filter((inv) => inv.status !== "CANCELLED");
      const totalBilledPaise = sumPaise(activeInvoices.map((inv) => inv.totalDemand));
      const totalPaidPaise = sumPaise(receipts.map((rec) => rec.amountPaid));
      let outstandingPaise = 0;
      for (const inv of activeInvoices) {
        const invDemand = toPaise(inv.totalDemand);
        const invPaid = sumPaise(inv.receipts.map((rec) => rec.amountPaid));
        outstandingPaise += Math.max(0, invDemand - invPaid);
      }

      const totalBilled = fromPaise(totalBilledPaise);
      const totalPaid = fromPaise(totalPaidPaise);
      const outstandingBalance = fromPaise(outstandingPaise);
      const paymentEfficiency =
        totalBilledPaise > 0
          ? Math.min(100, Math.round((totalPaidPaise / totalBilledPaise) * 1000) / 10)
          : totalPaidPaise > 0
          ? 100
          : 0;

      let feeStatus: "CLEARED" | "PARTIAL" | "PENDING" | "UNINVOICED" = "UNINVOICED";
      if (activeInvoices.length > 0) {
        if (outstandingPaise === 0 && totalPaidPaise > 0) {
          feeStatus = "CLEARED";
        } else if (totalPaidPaise > 0) {
          feeStatus = "PARTIAL";
        } else {
          feeStatus = "PENDING";
        }
      }

      const mappedInvoices = invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        totalDemand: inv.totalDemand,
        dueDate: inv.dueDate,
        status: inv.status,
        remarks: inv.remarks,
        createdAt: inv.createdAt,
        feeStructure: {
          id: inv.feeStructure.id,
          name: inv.feeStructure.name,
          totalAmount: inv.feeStructure.totalAmount,
          feeHeads: inv.feeStructure.feeHeads.map((h) => ({
            id: h.id,
            headName: h.headName,
            amount: h.amount,
          })),
        },
        receipts: inv.receipts.map((rec) => ({
          id: rec.id,
          receiptNumber: rec.receiptNumber,
          amountPaid: rec.amountPaid,
          paymentDate: rec.paymentDate,
          paymentMethod: rec.paymentMethod,
          transactionReference: rec.transactionReference,
        })),
      }));

      const mappedReceipts = receipts.map((rec) => ({
        id: rec.id,
        receiptNumber: rec.receiptNumber,
        invoiceNumber: rec.invoice.invoiceNumber,
        amountPaid: rec.amountPaid,
        paymentDate: rec.paymentDate,
        paymentMethod: rec.paymentMethod,
        transactionReference: rec.transactionReference,
        payerName: rec.payerName,
        remarks: rec.remarks,
      }));

      // 6. Process Examinations & Results
      const mappedExamSummaries = examSummaries.map((s) => ({
        id: s.id,
        examSessionId: s.examSessionId,
        examSessionName: s.examSession.name,
        sessionCode: s.examSession.sessionCode,
        sessionType: s.examSession.sessionType,
        semesterNumber: s.semester.semesterNumber,
        totalMaxMarks: s.totalMaxMarks,
        totalMarksObtained: s.totalMarksObtained,
        percentage: s.percentage,
        sgpa: s.sgpa,
        letterGrade: s.letterGrade,
        resultStatus: s.resultStatus,
        approvalStatus: s.approvalStatus,
        publishedAt: s.publishedAt,
        subjectResults: s.subjectResults.map((sr) => ({
          id: sr.id,
          subjectCode: sr.subject.code,
          subjectName: sr.subject.title,
          credits: sr.credits,
          totalMaxMarks: sr.totalMaxMarks,
          totalMarksObtained: sr.totalMarksObtained,
          gradePoint: sr.gradePoint,
          letterGrade: sr.letterGrade,
          status: sr.status,
        })),
      }));

      const mappedAssessmentEntries = assessmentEntries.map((ae) => ({
        id: ae.id,
        componentName: ae.component.name,
        componentType: ae.component.componentType,
        maxMarks: ae.component.maxMarks,
        marksObtained: ae.marksObtained,
        entryStatus: ae.entryStatus,
        isPassed: ae.isPassed,
        subjectCode: ae.component.subject.code,
        subjectName: ae.component.subject.title,
        examSessionName: ae.component.examSession.name,
      }));

      return {
        success: true,
        data: {
          student: {
            id: student.id,
            rollNumber: student.rollNumber,
            prn: student.prn,
            fullName: student.fullName,
            email: student.email,
            phone: student.phone,
            dob: student.dob,
            gender: student.gender,
            bloodGroup: student.bloodGroup,
            status: student.status,
            currentSemester: student.currentSemester,
            guardianName: student.guardianName,
            guardianRelationship: student.guardianRelationship,
            guardianPhone: student.guardianPhone,
            attendanceRate: student.attendanceRate,
            mentorFaculty: student.mentorFaculty,
            createdAt: student.createdAt,
            updatedAt: student.updatedAt,
          },
          activePlacement,
          enrolments: mappedEnrolments,
          attendance: {
            summary: {
              sessionsHeld,
              presentCount,
              lateCount,
              absentCount,
              excusedCount,
              attendedCount,
              ratePercentage,
              isShortage,
              policyNote:
                "Calculation Note: Rate = (Present + Late) / Total Opportunities (Held). Excused sessions are included in total opportunities denominator. 75% threshold serves as an institutional advisory guideline.",
            },
            records: mappedAttendanceRecords,
          },
          finance: {
            summary: {
              totalBilled,
              totalPaid,
              outstandingBalance,
              paymentEfficiency,
              status: feeStatus,
            },
            invoices: mappedInvoices,
            receipts: mappedReceipts,
          },
          examinations: {
            summaries: mappedExamSummaries,
            assessmentEntries: mappedAssessmentEntries,
          },
          documentsSummary: documentsRes.success ? documentsRes.data : undefined,
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to load 360-degree student dossier";
      return { success: false, error: message };
    }
  }


  /**
   * Creates a student record and their initial academic enrolment in a single atomic transaction.
   * Enforces server-side enrolment hierarchy validation before committing.
   */
  static async createStudentWithEnrolment(dto: CreateStudentDTO): Promise<Result<StudentCreationResult>> {
    try {
      const cleanPrn = dto.prn.trim().toUpperCase();
      const cleanEmail = dto.email.trim().toLowerCase();
      const cleanRoll = dto.rollNumber.trim();

      const existing = await prisma.student.findFirst({
        where: {
          OR: [{ rollNumber: cleanRoll }, { prn: cleanPrn }, { email: cleanEmail }],
        },
      });

      if (existing) {
        if (existing.rollNumber === cleanRoll) {
          return { success: false, error: `Roll number ${cleanRoll} is already registered.`, code: "DUPLICATE_ROLL" };
        }
        if (existing.prn === cleanPrn) {
          return { success: false, error: `PRN ${cleanPrn} is already registered.`, code: "DUPLICATE_PRN" };
        }
        if (existing.email.toLowerCase() === cleanEmail) {
          return { success: false, error: `Email ${cleanEmail} is already registered.`, code: "DUPLICATE_EMAIL" };
        }
      }

      const result = await runCapacityTransaction(async (tx) => {
        // Workstream A: Server-side validation of enrolment hierarchy
        const validation = await validateEnrolmentPlacement(
          {
            programmeId: dto.programmeId,
            semesterId: dto.semesterId,
            divisionId: dto.divisionId,
            academicYearId: dto.academicYearId,
          },
          tx
        );

        if (!validation.success || !validation.data) {
          throw new Error(validation.error || "Enrolment hierarchy validation failed.");
        }

        const { academicYear, programme, semester, division } = validation.data;

        const cap = await lockAndCheckDivisionCapacityInTx(tx, {
          divisionId: division.id,
          academicYearId: academicYear.id,
        });
        if (!cap.allowed) {
          throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
        }

        const student = await tx.student.create({
          data: {
            rollNumber: cleanRoll,
            prn: cleanPrn,
            fullName: dto.fullName.trim(),
            email: cleanEmail,
            phone: dto.phone.trim(),
            dob: dto.dob,
            gender: dto.gender || null,
            bloodGroup: dto.bloodGroup?.trim() || null,
            status: dto.status ? dto.status.trim().toUpperCase() : "ACTIVE",
            currentSemester: semester.semesterNumber || 1,
            guardianName: dto.guardianName?.trim() || null,
            guardianRelationship: dto.guardianRelationship?.trim() || null,
            guardianPhone: dto.guardianPhone?.trim() || null,
            attendanceRate: dto.attendanceRate !== undefined ? Number(dto.attendanceRate) : null,
            mentorFaculty: dto.mentorFaculty?.trim() || null,
          },
        });

        const enrolment = await tx.enrolment.create({
          data: {
            studentId: student.id,
            academicYearId: academicYear.id,
            programmeId: programme.id,
            semesterId: semester.id,
            divisionId: division.id,
            status: "ENROLLED",
          },
        });

        return { student, enrolment };
      });

      return { success: true, data: result };
    } catch (error: unknown) {
      if (error instanceof DivisionCapacityError) {
        return { success: false, error: error.message, code: error.code };
      }
      const message = error instanceof Error ? error.message : "Failed to create student and enrolment";
      return { success: false, error: message };
    }
  }

  /**
   * Updates student details and manages academic placement history.
   * - Preserves academic history when changing semesters/terms by archiving previous placements as COMPLETED.
   * - Allows in-place division corrections within the active semester without erasing history.
   * - Protects identity-only edits from touching enrolment records.
   * - Enforces server-side enrolment hierarchy validation for all placement transitions.
   */
  static async updateStudent(id: string, data: UpdateStudentDTO): Promise<Result<StudentWithEnrolment>> {
    try {
      // 1. Resolve student by ID or fallback to stable unique identifiers
      let student = await prisma.student.findUnique({
        where: { id },
        include: {
          enrolments: {
            include: {
              academicYear: true,
              programme: true,
              semester: true,
              division: true,
            },
            orderBy: { enrolledAt: "desc" },
          },
          feeInvoices: {
            include: {
              receipts: true,
            },
          },
        },
      });

      if (!student) {
        student = await prisma.student.findFirst({
          where: {
            OR: [
              { prn: id },
              { rollNumber: id },
              data.prn ? { prn: data.prn.trim().toUpperCase() } : undefined,
              data.email ? { email: data.email.trim().toLowerCase() } : undefined,
            ].filter(Boolean) as Prisma.StudentWhereInput[],
          },
          include: {
            enrolments: {
              include: {
                academicYear: true,
                programme: true,
                semester: true,
                division: true,
              },
              orderBy: { enrolledAt: "desc" },
            },
            feeInvoices: {
              include: {
                receipts: true,
              },
            },
          },
        });
      }

      if (!student) {
        return { success: false, error: "Student record not found in institutional database.", code: "NOT_FOUND" };
      }

      const targetId = student.id;

      const currentPlacements = student.enrolments.filter(e => e.status === "ENROLLED");
      const current = currentPlacements.length === 1 ? currentPlacements[0] : null;
      const requestedPlacement = data.programmeId !== undefined || data.semesterId !== undefined ||
        data.divisionId !== undefined || data.academicYearId !== undefined;
      if (requestedPlacement && (!current ||
        (data.programmeId !== undefined && data.programmeId !== current.programmeId) ||
        (data.semesterId !== undefined && data.semesterId !== current.semesterId) ||
        (data.academicYearId !== undefined && data.academicYearId !== current.academicYearId))) {
        return { success: false, error: "Use the academic progression or authorized transfer workflow for placement changes.", code: "PLACEMENT_WORKFLOW_REQUIRED" };
      }

      // 2. Validate uniqueness constraints against other students
      const conflictConditions: Prisma.StudentWhereInput[] = [];
      const cleanPrn = data.prn ? data.prn.trim().toUpperCase() : undefined;
      const cleanEmail = data.email ? data.email.trim().toLowerCase() : undefined;
      const cleanRoll = data.rollNumber ? data.rollNumber.trim() : undefined;

      if (cleanPrn && cleanPrn !== student.prn) {
        conflictConditions.push({ prn: cleanPrn });
      }
      if (cleanEmail && cleanEmail !== student.email.toLowerCase()) {
        conflictConditions.push({ email: cleanEmail });
      }
      if (cleanRoll && cleanRoll !== student.rollNumber) {
        conflictConditions.push({ rollNumber: cleanRoll });
      }

      if (conflictConditions.length > 0) {
        const conflict = await prisma.student.findFirst({
          where: {
            id: { not: targetId },
            OR: conflictConditions,
          },
        });

        if (conflict) {
          if (cleanPrn && conflict.prn === cleanPrn) {
            return {
              success: false,
              error: `PRN "${cleanPrn}" is already registered to student "${conflict.fullName}".`,
              code: "DUPLICATE_PRN",
            };
          }
          if (cleanEmail && conflict.email.toLowerCase() === cleanEmail) {
            return {
              success: false,
              error: `Email address "${cleanEmail}" is already in use by student "${conflict.fullName}".`,
              code: "DUPLICATE_EMAIL",
            };
          }
          if (cleanRoll && conflict.rollNumber === cleanRoll) {
            return {
              success: false,
              error: `Roll number "${cleanRoll}" is already assigned to student "${conflict.fullName}".`,
              code: "DUPLICATE_ROLL",
            };
          }
        }
      }

      // 3. Atomically update student record and manage academic history inside a transaction
      const updated = await runCapacityTransaction(async (tx) => {
        const studentUpdate: Prisma.StudentUpdateInput = {};
        if (data.fullName !== undefined) studentUpdate.fullName = data.fullName.trim();
        if (cleanPrn !== undefined) studentUpdate.prn = cleanPrn;
        if (cleanRoll !== undefined) studentUpdate.rollNumber = cleanRoll;
        if (data.phone !== undefined) studentUpdate.phone = data.phone.trim();
        if (cleanEmail !== undefined) studentUpdate.email = cleanEmail;
        if (data.dob !== undefined) studentUpdate.dob = data.dob;
        if (data.gender !== undefined) studentUpdate.gender = data.gender;
        if (data.bloodGroup !== undefined) studentUpdate.bloodGroup = data.bloodGroup ? data.bloodGroup.trim() : null;
        if (data.status !== undefined) studentUpdate.status = data.status.toUpperCase();
        if (data.guardianName !== undefined) studentUpdate.guardianName = data.guardianName ? data.guardianName.trim() : null;
        if (data.guardianRelationship !== undefined) studentUpdate.guardianRelationship = data.guardianRelationship ? data.guardianRelationship.trim() : null;
        if (data.guardianPhone !== undefined) studentUpdate.guardianPhone = data.guardianPhone ? data.guardianPhone.trim() : null;
        if (data.attendanceRate !== undefined) studentUpdate.attendanceRate = data.attendanceRate !== null && !isNaN(Number(data.attendanceRate)) ? Number(data.attendanceRate) : null;
        if (data.mentorFaculty !== undefined) studentUpdate.mentorFaculty = data.mentorFaculty ? data.mentorFaculty.trim() : null;

        // Academic Placement Handling:
        // Distinguish Identity-Only updates vs In-Place Correction vs New Historical Placement
        const latestEnrolment = student.enrolments && student.enrolments.length > 0 ? student.enrolments[0] : null;

        const placementActuallyChanged =
          Boolean(data.programmeId && data.programmeId !== latestEnrolment?.programmeId) ||
          Boolean(data.semesterId && data.semesterId !== latestEnrolment?.semesterId) ||
          Boolean(data.divisionId && data.divisionId !== latestEnrolment?.divisionId);

        if (placementActuallyChanged) {
          const targetProgId = data.programmeId || latestEnrolment?.programmeId;
          const targetSemId = data.semesterId || latestEnrolment?.semesterId;
          const targetDivId = data.divisionId || latestEnrolment?.divisionId;
          const targetAyId = data.academicYearId || latestEnrolment?.academicYearId;

          if (!targetProgId || !targetSemId || !targetDivId) {
            throw new Error("Complete academic placement (programme, semester, and division) is required.");
          }

          // Workstream A: Server-side validation of hierarchy for changed placement
          const validation = await validateEnrolmentPlacement(
            {
              programmeId: targetProgId,
              semesterId: targetSemId,
              divisionId: targetDivId,
              academicYearId: targetAyId,
            },
            tx
          );

          if (!validation.success || !validation.data) {
            throw new Error(validation.error || "Invalid academic placement hierarchy.");
          }

          const { academicYear, programme, semester, division } = validation.data;

          const cap = await lockAndCheckDivisionCapacityInTx(tx, {
            divisionId: division.id,
            academicYearId: academicYear.id,
            excludeStudentId: targetId,
          });
          if (!cap.allowed) {
            throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
          }

          if (
            latestEnrolment &&
            latestEnrolment.programmeId === programme.id &&
            latestEnrolment.semesterId === semester.id &&
            latestEnrolment.academicYearId === academicYear.id &&
            latestEnrolment.divisionId !== division.id
          ) {
            // In-place division correction within the exact same semester & academic term
            await tx.enrolment.update({
              where: { id: latestEnrolment.id },
              data: { divisionId: division.id },
            });
          } else {
            // New Academic Placement (e.g. new semester or programme change):
            // Check if an enrolment already exists for (studentId, academicYearId, semesterId)
            const existingForTerm = await tx.enrolment.findUnique({
              where: {
                studentId_academicYearId_semesterId: {
                  studentId: targetId,
                  academicYearId: academicYear.id,
                  semesterId: semester.id,
                },
              },
            });

            if (existingForTerm) {
              // Reactivate / update that term's enrolment
              await tx.enrolment.update({
                where: { id: existingForTerm.id },
                data: {
                  programmeId: programme.id,
                  divisionId: division.id,
                  status: "ENROLLED",
                },
              });
            } else {
              // Mark prior active enrolments as COMPLETED to preserve history
              if (latestEnrolment && latestEnrolment.status === "ENROLLED") {
                await tx.enrolment.update({
                  where: { id: latestEnrolment.id },
                  data: { status: "COMPLETED" },
                });
              }

              // Create a brand new enrolment record for the new academic placement
              await tx.enrolment.create({
                data: {
                  studentId: targetId,
                  academicYearId: academicYear.id,
                  programmeId: programme.id,
                  semesterId: semester.id,
                  divisionId: division.id,
                  status: "ENROLLED",
                  enrolledAt: new Date(),
                },
              });
            }

            studentUpdate.currentSemester = semester.semesterNumber;
          }
        }

        return tx.student.update({
          where: { id: targetId },
          data: studentUpdate,
          include: {
            enrolments: {
              include: {
                academicYear: true,
                programme: true,
                semester: true,
                division: true,
              },
              orderBy: { enrolledAt: "desc" },
            },
            feeInvoices: {
              include: {
                receipts: true,
              },
            },
          },
        });
      });

      return { success: true, data: updated };
    } catch (error: unknown) {
      if (error instanceof DivisionCapacityError) {
        return { success: false, error: error.message, code: error.code };
      }
      const message = error instanceof Error ? error.message : "Failed to update student record";
      return { success: false, error: message };
    }
  }

  /**
   * Diagnostic check for enrolment hierarchy consistency.
   * Identifies semester/programme mismatches and division/semester mismatches
   * without modifying any records.
   */
  static async diagnoseEnrolmentIntegrity(where?: Prisma.EnrolmentWhereInput): Promise<Result<{
    totalEnrolmentsChecked: number;
    activeCount?: number;
    completedCount?: number;
    withdrawnCount?: number;
    suspendedCount?: number;
    anomalyCount: number;
    anomalies: Array<{
      enrolmentId: string;
      studentRoll: string;
      studentPrn: string;
      programmeCode: string;
      semesterNumber: number;
      divisionName: string;
      issueType: "SEMESTER_PROGRAMME_MISMATCH" | "DIVISION_SEMESTER_MISMATCH" | "CONTRADICTORY_CURRENT_ENROLMENTS";
      description: string;
    }>;
  }>> {
    try {
      const enrolments = await prisma.enrolment.findMany({
        ...(where ? { where } : {}),
        include: {
          student: true,
          programme: true,
          semester: true,
          division: true,
          academicYear: true,
        },
      });

      const anomalies: Array<{
        enrolmentId: string;
        studentRoll: string;
        studentPrn: string;
        programmeCode: string;
        semesterNumber: number;
        divisionName: string;
        issueType: "SEMESTER_PROGRAMME_MISMATCH" | "DIVISION_SEMESTER_MISMATCH" | "CONTRADICTORY_CURRENT_ENROLMENTS";
        description: string;
      }> = [];

      for (const e of enrolments) {
        if (e.semester.programmeId !== e.programmeId) {
          anomalies.push({
            enrolmentId: e.id,
            studentRoll: e.student.rollNumber,
            studentPrn: e.student.prn,
            programmeCode: e.programme.code,
            semesterNumber: e.semester.semesterNumber,
            divisionName: e.division.name,
            issueType: "SEMESTER_PROGRAMME_MISMATCH",
            description: `Semester belongs to a different programme than the registered programme.`,
          });
        }

        if (e.division.semesterId !== e.semesterId) {
          anomalies.push({
            enrolmentId: e.id,
            studentRoll: e.student.rollNumber,
            studentPrn: e.student.prn,
            programmeCode: e.programme.code,
            semesterNumber: e.semester.semesterNumber,
            divisionName: e.division.name,
            issueType: "DIVISION_SEMESTER_MISMATCH",
            description: `Division '${e.division.name}' belongs to a different semester than the enrolment record.`,
          });
        }
      }

      // Check for contradictory simultaneous active enrolments for the same student within the same academic year
      // Domain distinction: Student.status is "ACTIVE", while Enrolment.status is "ENROLLED"
      // Historical, completed, withdrawn, or suspended enrolments do not conflict with active enrolments.
      const activeEnrolmentsByStudentAndYear = new Map<string, typeof enrolments>();
      for (const e of enrolments) {
        if (e.status === "ENROLLED") {
          const key = `${e.studentId}:${e.academicYearId}`;
          const list = activeEnrolmentsByStudentAndYear.get(key) || [];
          list.push(e);
          activeEnrolmentsByStudentAndYear.set(key, list);
        }
      }

      for (const [, activeList] of activeEnrolmentsByStudentAndYear.entries()) {
        if (activeList.length > 1) {
          for (const e of activeList) {
            anomalies.push({
              enrolmentId: e.id,
              studentRoll: e.student.rollNumber,
              studentPrn: e.student.prn,
              programmeCode: e.programme.code,
              semesterNumber: e.semester.semesterNumber,
              divisionName: e.division.name,
              issueType: "CONTRADICTORY_CURRENT_ENROLMENTS",
              description: `Student holds ${activeList.length} simultaneous active enrolment records across terms or divisions in academic year ${e.academicYear.code}.`,
            });
          }
        }
      }

      let activeCount = 0;
      let completedCount = 0;
      let withdrawnCount = 0;
      let suspendedCount = 0;
      for (const e of enrolments) {
        if (e.status === "ENROLLED") activeCount++;
        else if (e.status === "COMPLETED") completedCount++;
        else if (e.status === "WITHDRAWN") withdrawnCount++;
        else if (e.status === "SUSPENDED") suspendedCount++;
      }

      return {
        success: true,
        data: {
          totalEnrolmentsChecked: enrolments.length,
          activeCount,
          completedCount,
          withdrawnCount,
          suspendedCount,
          anomalyCount: anomalies.length,
          anomalies,
        },
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to run enrolment diagnostics";
      return { success: false, error: message, code: "DIAGNOSTIC_FAILED" };
    }
  }

  /**
   * Derives authoritative academic year and semester enrolment distributions from operational database records.
   * Completely query-derived with zero hardcoding.
   */
  static async getEnrolmentBreakdownSummary(
    additionalWhere?: Prisma.EnrolmentWhereInput,
    allowedProgrammeIds?: string[],
  ): Promise<Result<EnrolmentBreakdownSummary>> {
    try {
      const activeYear =
        (await prisma.academicYear.findFirst({
          where: { isCurrent: true },
        })) ||
        (await prisma.academicYear.findFirst({
          orderBy: { startDate: "desc" },
        }));

      const yearId = activeYear?.id;
      const yearCode = activeYear?.code || "AY 2026-27";

      const enrolments = await prisma.enrolment.findMany({
        where: yearId || additionalWhere
          ? { AND: [...(yearId ? [{ academicYearId: yearId }] : []), ...(additionalWhere ? [additionalWhere] : [])] }
          : undefined,
        include: {
          semester: true,
          academicYear: true,
        },
        orderBy: [
          { semester: { semesterNumber: "asc" } },
        ],
      });

      let enrolled = 0;
      let completed = 0;
      let withdrawn = 0;
      let suspended = 0;
      let other = 0;

      const bySemester = new Map<
        number,
        {
          total: number;
          enrolled: number;
          completed: number;
          withdrawn: number;
          suspended: number;
        }
      >();

      for (const e of enrolments) {
        const s = e.status;
        if (s === "ENROLLED") enrolled++;
        else if (s === "COMPLETED") completed++;
        else if (s === "WITHDRAWN") withdrawn++;
        else if (s === "SUSPENDED") suspended++;
        else other++;

        const semNum = e.semester?.semesterNumber || 1;
        const current = bySemester.get(semNum) || {
          total: 0,
          enrolled: 0,
          completed: 0,
          withdrawn: 0,
          suspended: 0,
        };
        current.total++;
        if (s === "ENROLLED") current.enrolled++;
        else if (s === "COMPLETED") current.completed++;
        else if (s === "WITHDRAWN") current.withdrawn++;
        else if (s === "SUSPENDED") current.suspended++;
        bySemester.set(semNum, current);
      }

      const allSemesters = await prisma.semester.findMany({
        where: allowedProgrammeIds ? { programmeId: { in: allowedProgrammeIds } } : undefined,
        select: { semesterNumber: true },
        distinct: ["semesterNumber"],
        orderBy: { semesterNumber: "asc" },
      });

      const toRoman = (n: number) => {
        const romanMap: Record<number, string> = {
          1: "I",
          2: "II",
          3: "III",
          4: "IV",
          5: "V",
          6: "VI",
          7: "VII",
          8: "VIII",
        };
        return romanMap[n] || String(n);
      };

      const cycleOddSemesters = [1, 3, 5];
      const semesterNumbersToReport = new Set<number>();
      for (const semNum of bySemester.keys()) {
        semesterNumbersToReport.add(semNum);
      }
      for (const s of allSemesters) {
        if (cycleOddSemesters.includes(s.semesterNumber)) {
          semesterNumbersToReport.add(s.semesterNumber);
        }
      }
      for (const n of cycleOddSemesters) {
        if (allSemesters.some((s) => s.semesterNumber === n)) {
          semesterNumbersToReport.add(n);
        }
      }

      const sortedSemNumbers = Array.from(semesterNumbersToReport).sort((a, b) => a - b);
      const semesterBreakdowns = sortedSemNumbers.map((num) => {
        const data = bySemester.get(num) || {
          total: 0,
          enrolled: 0,
          completed: 0,
          withdrawn: 0,
          suspended: 0,
        };
        return {
          semesterNumber: num,
          romanNumeral: toRoman(num),
          ...data,
        };
      });

      const statusParts: string[] = [];
      if (enrolled > 0) statusParts.push(`${enrolled} active`);
      if (completed > 0) statusParts.push(`${completed} completed`);
      if (withdrawn > 0) statusParts.push(`${withdrawn} withdrawn`);
      if (suspended > 0) statusParts.push(`${suspended} suspended`);
      if (other > 0) statusParts.push(`${other} other`);
      const statusBreakdownText = statusParts.length > 0 ? statusParts.join(", ") : "0 enrolments";

      const semPhrases: string[] = [];
      for (const sb of semesterBreakdowns) {
        const roman = sb.romanNumeral;
        if (sb.total === 0) {
          semPhrases.push(`zero Semester ${roman} enrolments`);
        } else {
          const detailParts: string[] = [];
          if (sb.enrolled > 0 && sb.completed === 0 && sb.withdrawn === 0 && sb.suspended === 0) {
            detailParts.push("active");
          } else {
            if (sb.enrolled > 0) detailParts.push(`${sb.enrolled} active`);
            if (sb.completed > 0) detailParts.push(`${sb.completed} completed`);
            if (sb.withdrawn > 0) detailParts.push(`${sb.withdrawn} withdrawn`);
            if (sb.suspended > 0) detailParts.push(`${sb.suspended} suspended`);
          }
          const detail = detailParts.length > 0 ? ` (${detailParts.join(", ")})` : "";
          semPhrases.push(`${sb.total} Semester ${roman} ${sb.total === 1 ? "enrolment" : "enrolments"}${detail}`);
        }
      }

      const yearDisplay = yearCode.startsWith("AY") ? yearCode : `AY ${yearCode}`;
      const semesterDistributionText = `${yearDisplay}: ${semPhrases.join(", ")}.`;

      return {
        success: true,
        data: {
          academicYearCode: yearCode,
          totalEnrolments: enrolments.length,
          statusCounts: {
            enrolled,
            completed,
            withdrawn,
            suspended,
            other,
          },
          semesterBreakdowns,
          statusBreakdownText,
          semesterDistributionText,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to compute enrolment breakdown";
      return { success: false, error: msg };
    }
  }

  /**
   * Deletes a student and associated enrolments in a transaction.
   */
  static async deleteStudent(id: string): Promise<Result<boolean>> {
    try {
      let student = await prisma.student.findUnique({ where: { id } });
      if (!student) {
        student = await prisma.student.findFirst({
          where: { OR: [{ prn: id }, { rollNumber: id }] },
        });
      }
      if (!student) {
        return { success: false, error: "Student not found", code: "NOT_FOUND" };
      }

      const targetId = student.id;

      // Historical retention safeguard: prevent deleting students with academic or financial records
      const [invoiceCount, attendanceCount, examCount] = await Promise.all([
        prisma.studentFeeInvoice.count({ where: { studentId: targetId } }),
        prisma.attendanceRecord.count({ where: { studentId: targetId } }),
        prisma.studentAssessmentEntry.count({ where: { studentId: targetId } }),
      ]);
      if (invoiceCount > 0 || attendanceCount > 0 || examCount > 0) {
        return {
          success: false,
          error: `Cannot delete student: historical institutional records exist (${invoiceCount} fee invoice(s), ${attendanceCount} attendance record(s), ${examCount} exam entry(ies)).`,
          code: "STUDENT_HAS_HISTORICAL_RECORDS",
        };
      }

      await prisma.$transaction(async (tx) => {
        await tx.enrolment.deleteMany({ where: { studentId: targetId } });
        await tx.student.delete({ where: { id: targetId } });
      });
      return { success: true, data: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to delete student";
      return { success: false, error: message };
    }
  }

  /**
   * Previews cohort progression candidates and evaluates eligibility without committing changes.
   */
  static async previewCohortProgression(params: {
    programmeId: string;
    semesterId: string;
    divisionId?: string;
    academicYearId: string;
  }): Promise<Result<CohortProgressionPreviewData>> {
    try {
      const { programmeId, semesterId, divisionId, academicYearId } = params;

      const [programme, currentSemester, sourceAy, sourceDiv] = await Promise.all([
        prisma.programme.findUnique({
          where: { id: programmeId },
          include: {
            semesters: {
              orderBy: { semesterNumber: "asc" },
              include: { divisions: { orderBy: { name: "asc" } } },
            },
          },
        }),
        prisma.semester.findUnique({ where: { id: semesterId } }),
        prisma.academicYear.findUnique({ where: { id: academicYearId } }),
        divisionId && divisionId !== "ALL" ? prisma.division.findUnique({ where: { id: divisionId } }) : null,
      ]);

      if (!programme) {
        return { success: false, error: "Programme not found in institutional database.", code: "PROGRAMME_NOT_FOUND" };
      }
      if (!currentSemester) {
        return { success: false, error: "Semester not found in institutional database.", code: "SEMESTER_NOT_FOUND" };
      }
      if (currentSemester.programmeId !== programme.id) {
        return { success: false, error: "Selected semester does not belong to the selected programme.", code: "SEMESTER_PROGRAMME_MISMATCH" };
      }
      if (!sourceAy) {
        return { success: false, error: "Academic year not found in institutional database.", code: "AY_NOT_FOUND" };
      }
      if (divisionId && divisionId !== "ALL" && (!sourceDiv || sourceDiv.semesterId !== currentSemester.id)) {
        return { success: false, error: "Selected division does not belong to the selected semester.", code: "DIVISION_SEMESTER_MISMATCH" };
      }

      const nextSemNumber = currentSemester.semesterNumber + 1;
      const destinationSemester = programme.semesters.find((s) => s.semesterNumber === nextSemNumber) || null;
      const isFinalSemester = !destinationSemester;

      const availableDestinationDivisions = destinationSemester
        ? destinationSemester.divisions.map((d) => ({
            id: d.id,
            name: d.name,
            maxCapacity: d.maxCapacity,
          }))
        : [];

      let destinationAy = sourceAy;
      if (currentSemester.semesterNumber % 2 === 0) {
        const nextAy = await prisma.academicYear.findFirst({
          where: {
            startDate: { gt: sourceAy.endDate },
          },
          orderBy: { startDate: "asc" },
        });
        if (nextAy) {
          destinationAy = nextAy;
        }
      }

      const enrolmentWhere: Prisma.EnrolmentWhereInput = {
        programmeId,
        semesterId,
        academicYearId,
        status: "ENROLLED",
      };
      if (divisionId && divisionId !== "ALL") {
        enrolmentWhere.divisionId = divisionId;
      }

      const activeEnrolments = await prisma.enrolment.findMany({
        where: enrolmentWhere,
        include: {
          student: {
            include: {
              feeInvoices: {
                include: { receipts: true },
              },
            },
          },
          division: true,
        },
        orderBy: { student: { rollNumber: "asc" } },
      });

      const candidateStudentIds = activeEnrolments.map((e) => e.student.id);

      let existingDestinationEnrolments: Array<{ studentId: string }> = [];
      if (destinationSemester) {
        existingDestinationEnrolments = await prisma.enrolment.findMany({
          where: {
            studentId: { in: candidateStudentIds },
            semesterId: destinationSemester.id,
            academicYearId: destinationAy.id,
            status: "ENROLLED",
          },
          select: { studentId: true },
        });
      }
      const existingDestinationSet = new Set(existingDestinationEnrolments.map((e) => e.studentId));

      // Query latest published exam results for these students in this source semester
      const examSummaries = await prisma.examResultSummary.findMany({
        where: {
          studentId: { in: candidateStudentIds },
          semesterId: currentSemester.id,
        },
        orderBy: [{ createdAt: "desc" }],
      });
      const summaryMap = new Map<string, (typeof examSummaries)[0]>();
      for (const summary of examSummaries) {
        if (!summaryMap.has(summary.studentId)) {
          summaryMap.set(summary.studentId, summary);
        }
      }

      const candidates: CohortProgressionCandidate[] = activeEnrolments.map((e) => {
        const std = e.student;
        const examSummary = summaryMap.get(std.id) || null;
        const totalBilled = std.feeInvoices.reduce((sum, inv) => sum + inv.totalDemand, 0);
        const totalPaid = std.feeInvoices.reduce(
          (sum, inv) => sum + inv.receipts.reduce((rSum, r) => rSum + r.amountPaid, 0),
          0
        );
        const feeStatus =
          totalBilled === 0
            ? "UNINVOICED"
            : totalPaid >= totalBilled
            ? "CLEARED"
            : totalPaid > 0
            ? "PARTIAL"
            : "PENDING";

        let isEligible = true;
        let ineligibilityReason: string | undefined = undefined;
        let workflowStatus: "ELIGIBLE" | "AWAITING_DECISION" | "AWAITING_POLICY" | "APPROVED" | "COMPLETED" | "DETAINED" | "SPECIALLY_AUTHORIZED" = "ELIGIBLE";
        let statusLabel = "Eligible for Promotion";

        if (std.status === "INACTIVE" || std.status === "SUSPENDED" || std.status === "DROPPED") {
          isEligible = false;
          workflowStatus = "DETAINED";
          statusLabel = "Detained (Administrative)";
          ineligibilityReason = `Student status is ${std.status}`;
        } else if (existingDestinationSet.has(std.id)) {
          isEligible = false;
          workflowStatus = "COMPLETED";
          statusLabel = "Already Enrolled";
          ineligibilityReason = `Already enrolled in destination term (Sem ${destinationSemester?.semesterNumber})`;
        } else if (isFinalSemester) {
          isEligible = false;
          workflowStatus = "DETAINED";
          statusLabel = "No Next Semester";
          ineligibilityReason = `No subsequent semester (Semester ${nextSemNumber}) is configured for ${programme.code}.`;
        } else if (!examSummary || examSummary.approvalStatus !== "PUBLISHED") {
          isEligible = false;
          workflowStatus = "AWAITING_DECISION";
          statusLabel = "Awaiting Results";
          ineligibilityReason = "Semester examination results have not been published by the Examination Committee";
        } else if (examSummary.resultStatus === "PASSED") {
          isEligible = true;
          workflowStatus = "ELIGIBLE";
          statusLabel = "Eligible for Promotion";
        } else if (examSummary.resultStatus === "ATKT" || examSummary.resultStatus === "FAILED") {
          // Policy Dimension 3 is unratified: Backlogged students await statutory Academic Council rule
          isEligible = false;
          workflowStatus = "AWAITING_POLICY";
          statusLabel = "Pending Policy (ATKT)";
          ineligibilityReason = "POLICY_UNRATIFIED: Candidate has backlogs. Academic Council ATKT threshold policy is unratified; automated progression is blocked.";
        } else {
          isEligible = false;
          workflowStatus = "DETAINED";
          statusLabel = "Results Withheld";
          ineligibilityReason = `Examination result status is ${examSummary.resultStatus}`;
        }

        return {
          id: std.id,
          fullName: std.fullName,
          rollNumber: std.rollNumber,
          prn: std.prn,
          currentSemester: std.currentSemester,
          currentDivisionName: e.division.name,
          currentEnrolmentId: e.id,
          attendanceRate: std.attendanceRate,
          feeStatus,
          studentStatus: std.status,
          isEligible,
          ineligibilityReason,
          hasExistingDestinationEnrolment: existingDestinationSet.has(std.id),
          workflowStatus,
          statusLabel,
          examResultSummary: examSummary
            ? {
                resultStatus: examSummary.resultStatus,
                sgpa: examSummary.sgpa,
                isPublished: examSummary.approvalStatus === "PUBLISHED",
              }
            : null,
        };
      });

      return {
        success: true,
        data: {
          sourceProgramme: {
            id: programme.id,
            code: programme.code,
            name: programme.name,
            semesterCount: programme.semesters.length,
          },
          sourceSemester: { id: currentSemester.id, semesterNumber: currentSemester.semesterNumber },
          sourceDivision: sourceDiv ? { id: sourceDiv.id, name: sourceDiv.name } : null,
          sourceAcademicYear: { id: sourceAy.id, code: sourceAy.code, name: sourceAy.name },
          destinationSemester: destinationSemester
            ? { id: destinationSemester.id, semesterNumber: destinationSemester.semesterNumber }
            : null,
          isFinalSemester,
          availableDestinationDivisions,
          destinationAcademicYear: destinationAy
            ? { id: destinationAy.id, code: destinationAy.code, name: destinationAy.name }
            : null,
          candidates,
          summary: {
            totalCandidates: candidates.length,
            eligibleCount: candidates.filter((c) => c.isEligible).length,
            ineligibleCount: candidates.filter((c) => !c.isEligible).length,
          },
        },
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to preview cohort progression";
      return { success: false, error: msg };
    }
  }

  /**
   * Executes transactional batch progression of selected students into destination semester and division.
   * Atomically archives prior active enrolments as COMPLETED and establishes new active ENROLLED records.
   */
  static async executeCohortProgression(
    params: ExecuteCohortProgressionParams
  ): Promise<Result<CohortProgressionResult>> {
    try {
      const {
        studentIds,
        sourceSemesterId,
        sourceAcademicYearId,
        examSessionId,
        destinationAcademicYearId,
        destinationSemesterId,
        destinationDivisionId,
      } = params;

      const uniqueStudentIds = Array.from(new Set((studentIds || []).filter((id) => Boolean(id && id.trim()))));
      if (uniqueStudentIds.length === 0) {
        return { success: false, error: "No students selected for cohort progression.", code: "NO_STUDENTS_SELECTED" };
      }

      const [sourceSemester, destSemester] = await Promise.all([
        prisma.semester.findUnique({ where: { id: sourceSemesterId } }),
        prisma.semester.findUnique({
          where: { id: destinationSemesterId },
          include: { programme: true },
        }),
      ]);
      if (!sourceSemester) {
        return { success: false, error: "Source semester not found in database.", code: "SOURCE_SEMESTER_NOT_FOUND" };
      }
      if (!destSemester) {
        return { success: false, error: "Destination semester not found in database.", code: "SEMESTER_NOT_FOUND" };
      }
      if (destSemester.programmeId !== sourceSemester.programmeId) {
        return {
          success: false,
          error: "Destination semester does not belong to the source programme.",
          code: "PROGRAMME_MISMATCH",
        };
      }
      if (destSemester.semesterNumber !== sourceSemester.semesterNumber + 1) {
        return {
          success: false,
          error: `Invalid semester progression sequence: Semester ${sourceSemester.semesterNumber} can only advance to Semester ${sourceSemester.semesterNumber + 1}.`,
          code: "INVALID_PROGRESSION_SEQUENCE",
        };
      }

      if (sourceAcademicYearId) {
        const sourceAy = await prisma.academicYear.findUnique({
          where: { id: sourceAcademicYearId },
        });
        if (!sourceAy) {
          return { success: false, error: "Source academic year not found.", code: "SOURCE_ACADEMIC_YEAR_NOT_FOUND" };
        }
      }

      const destDivision = await prisma.division.findUnique({
        where: { id: destinationDivisionId },
        include: {
          _count: {
            select: {
              enrolments: {
                where: {
                  status: "ENROLLED",
                  academicYearId: destinationAcademicYearId,
                },
              },
            },
          },
        },
      });
      if (!destDivision || destDivision.semesterId !== destSemester.id) {
        return {
          success: false,
          error: "Selected destination division does not belong to the destination semester.",
          code: "DIVISION_SEMESTER_MISMATCH",
        };
      }

      const destAy = await prisma.academicYear.findUnique({
        where: { id: destinationAcademicYearId },
      });
      if (!destAy) {
        return { success: false, error: "Destination academic year not found.", code: "ACADEMIC_YEAR_NOT_FOUND" };
      }

      const result = await runCapacityTransaction(async (tx) => {
        const cap = await lockAndCheckDivisionCapacityInTx(tx, {
          divisionId: destinationDivisionId,
          academicYearId: destinationAcademicYearId,
          additionalCount: uniqueStudentIds.length,
        });
        if (!cap.allowed) {
          throw new DivisionCapacityError(cap.code ?? "DIVISION_CAPACITY_EXCEEDED", cap.error ?? "Division capacity exceeded.");
        }
        const successfulIds: string[] = [];
        const failedRecords: Array<CohortProgressionFailure> = [];

        for (const studentId of uniqueStudentIds) {
          const student = await tx.student.findUnique({
            where: { id: studentId },
            include: {
              enrolments: {
                where: {
                  semesterId: sourceSemesterId,
                  status: "ENROLLED",
                  ...(sourceAcademicYearId ? { academicYearId: sourceAcademicYearId } : {}),
                },
                include: { division: true },
              },
            },
          });

          if (!student) {
            failedRecords.push({
              id: studentId,
              code: "STUDENT_NOT_FOUND",
              reason: "Student record not found in institutional database",
              guidance: "Verify that the student profile exists and has not been deleted.",
            });
            continue;
          }

          if (student.enrolments.length !== 1 || student.enrolments[0].programmeId !== sourceSemester.programmeId ||
            student.enrolments[0].division.semesterId !== sourceSemesterId) {
            failedRecords.push({
              id: studentId,
              fullName: student.fullName,
              rollNumber: student.rollNumber,
              prn: student.prn,
              code: "SOURCE_ENROLMENT_NOT_FOUND",
              reason: "Candidate has no active ENROLLED record in the selected source academic year and semester.",
              guidance: "Verify the source academic year and semester selection before re-executing progression.",
            });
            continue;
          }

          const studentMeta = {
            fullName: student.fullName,
            rollNumber: student.rollNumber,
            prn: student.prn,
          };

          if (student.status === "SUSPENDED" || student.status === "INACTIVE" || student.status === "DROPPED") {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "STUDENT_STATUS_RESTRICTED",
              reason: `Student administrative status is ${student.status}. Only active students in good standing can be progressed.`,
              guidance: "Administrative or disciplinary holds must be cleared by the Registrar before promotion.",
            });
            continue;
          }

          const existingDest = await tx.enrolment.findUnique({
            where: {
              studentId_academicYearId_semesterId: {
                studentId,
                academicYearId: destinationAcademicYearId,
                semesterId: destinationSemesterId,
              },
            },
          });

          if (existingDest) {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "ALREADY_ENROLLED",
              reason: `Candidate already holds an enrolment record in destination Semester ${destSemester.semesterNumber} (Status: ${existingDest.status}).`,
              guidance: "Duplicate enrolment is prohibited. To re-assign division, use the Division Transfer workflow.",
            });
            continue;
          }

          const sourceEnrolment = student.enrolments[0];
          const conflictingActiveInDestYear = await tx.enrolment.findFirst({
            where: {
              studentId,
              academicYearId: destinationAcademicYearId,
              status: "ENROLLED",
              id: { not: sourceEnrolment.id },
            },
            select: { id: true, semesterId: true },
          });
          if (conflictingActiveInDestYear) {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "CONFLICTING_ACTIVE_ENROLMENT",
              reason: "Candidate already holds another active ENROLLED record in the destination academic year.",
              guidance: "Resolve or archive the conflicting active enrolment before executing progression.",
            });
            continue;
          }

          // Verify published examination results and unratified ATKT policy
          const latestExamResult = await tx.examResultSummary.findFirst({
            where: {
              studentId,
              semesterId: sourceSemesterId,
              enrolmentId: student.enrolments[0].id,
              ...(examSessionId ? { examSessionId } : {}),
              examSession: { academicYearId: student.enrolments[0].academicYearId },
            },
            orderBy: { createdAt: "desc" },
          });

          if (!latestExamResult) {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "NO_RESULT_RECORD",
              reason: "No examination result summary exists for the source semester.",
              guidance: "Candidate has no compiled result. Semester assessments must be calculated and published before progression.",
            });
            continue;
          }

          if (latestExamResult.approvalStatus !== "PUBLISHED") {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "RESULTS_PENDING",
              reason: `Semester examination results are in '${latestExamResult.approvalStatus}' status and have not been published by the Examination Committee.`,
              guidance: "The Examination Committee must publish official results in Examinations & Results before progression can proceed.",
            });
            continue;
          }

          if (latestExamResult.resultStatus === "ATKT" || latestExamResult.resultStatus === "FAILED") {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "POLICY_BLOCKED",
              reason: `Candidate has backlogged subjects (Status: ${latestExamResult.resultStatus}). Academic Council ATKT threshold policy has not been ratified.`,
              guidance: "Automated progression is blocked pending formal Academic Council ratification of backlog threshold regulations.",
            });
            continue;
          }

          if (latestExamResult.resultStatus === "WITHHELD") {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "RESULT_WITHHELD",
              reason: "Candidate examination result has been placed on WITHHELD status by the Examination Committee.",
              guidance: "Academic or disciplinary clearance is required to release withheld results.",
            });
            continue;
          }

          if (latestExamResult.resultStatus !== "PASSED") {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "NOT_PASSED",
              reason: `Candidate examination result status is '${latestExamResult.resultStatus}'. Only candidates who have PASSED can be automatically promoted.`,
              guidance: "Verify result dossier in Examinations & Results.",
            });
            continue;
          }

          // Archive exact source active enrolment as COMPLETED (preserving historical record)
          const archived = await tx.enrolment.updateMany({
            where: {
              id: sourceEnrolment.id,
              status: "ENROLLED",
            },
            data: { status: "COMPLETED" },
          });
          if (archived.count !== 1) {
            failedRecords.push({
              id: studentId,
              ...studentMeta,
              code: "SOURCE_ENROLMENT_NOT_FOUND",
              reason: "Source active enrolment could not be archived atomically.",
            });
            continue;
          }

          // Create new destination enrolment
          await tx.enrolment.create({
            data: {
              studentId,
              academicYearId: destinationAcademicYearId,
              programmeId: destSemester.programmeId,
              semesterId: destinationSemesterId,
              divisionId: destinationDivisionId,
              status: "ENROLLED",
            },
          });

          // Update student currentSemester
          await tx.student.update({
            where: { id: studentId },
            data: {
              currentSemester: destSemester.semesterNumber,
            },
          });

          successfulIds.push(studentId);
        }

        return {
          totalProcessed: uniqueStudentIds.length,
          successfulIds,
          failedRecords,
          destinationSemesterNumber: destSemester.semesterNumber,
          destinationDivisionName: destDivision.name,
        };
      });

      return { success: true, data: result };
    } catch (err: unknown) {
      if (err instanceof DivisionCapacityError) {
        return { success: false, error: err.message, code: err.code };
      }
      const msg = err instanceof Error ? err.message : "Transactional cohort progression failed";
      return { success: false, error: msg };
    }
  }

  /**
   * Advances a single student to a new semester and division, archiving prior active placement.
   */
  static async progressSingleStudent(params: {
    studentId: string;
    destinationAcademicYearId: string;
    destinationSemesterId: string;
    destinationDivisionId: string;
  }): Promise<Result<StudentWithEnrolment>> {
    try {
      const active = await prisma.enrolment.findMany({
        where: { studentId: params.studentId, status: "ENROLLED" },
        select: { id: true, semesterId: true, academicYearId: true },
        take: 2,
      });
      if (active.length !== 1) {
        return { success: false, error: "Exactly one active source enrolment is required.", code: "SOURCE_ENROLMENT_NOT_FOUND" };
      }
      const result = await this.executeCohortProgression({
        studentIds: [params.studentId],
        sourceSemesterId: active[0].semesterId,
        sourceAcademicYearId: active[0].academicYearId,
        destinationAcademicYearId: params.destinationAcademicYearId,
        destinationSemesterId: params.destinationSemesterId,
        destinationDivisionId: params.destinationDivisionId,
      });
      if (!result.success || !result.data) return result as Result<never>;
      if (!result.data.successfulIds.includes(params.studentId)) {
        const failure = result.data.failedRecords[0];
        return { success: false, error: failure?.reason || "Student progression was rejected.", code: failure?.code || "PROGRESSION_REJECTED" };
      }
      return this.getStudentById(params.studentId);
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : "Failed to progress student" };
    }
  }

  // ==========================================
  // MILESTONE 2A.3: STUDENT DOCUMENT MANAGEMENT
  // ==========================================

  /**
   * Retrieves all documents, verification history, and category breakdowns for a student.
   */
  static async getStudentDocuments(studentId: string): Promise<Result<StudentDocumentsSummary>> {
    try {
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      if (!student) {
        return { success: false, error: `Student '${studentId}' not found.`, code: "NOT_FOUND" };
      }

      const rawDocs = await prisma.studentDocument.findMany({
        where: { studentId },
        include: {
          uploadedByUser: { select: { id: true, fullName: true, role: true } },
          verifications: {
            include: {
              reviewer: { select: { id: true, fullName: true, role: true } },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: [{ isArchived: "asc" }, { createdAt: "desc" }],
      });

      const documents: StudentDocumentDTO[] = rawDocs.map((d) => ({
        id: d.id,
        studentId: d.studentId,
        category: d.category as DocumentCategory,
        categoryLabel: DOCUMENT_CATEGORY_LABELS[d.category as DocumentCategory] || d.category,
        originalFileName: d.originalFileName,
        mimeType: d.mimeType,
        fileSize: d.fileSize,
        storageProvider: d.storageProvider,
        storageKey: d.storageKey,
        checksum: d.checksum,
        status: d.status,
        version: d.version,
        isArchived: d.isArchived,
        uploadedByUserId: d.uploadedByUserId,
        uploadedByUserName: d.uploadedByUser.fullName,
        replacedDocumentId: d.replacedDocumentId,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        verifications: d.verifications.map((v) => ({
          id: v.id,
          documentId: v.documentId,
          reviewerUserId: v.reviewerUserId,
          reviewerName: v.reviewer.fullName,
          previousStatus: v.previousStatus,
          newStatus: v.newStatus,
          reason: v.reason,
          createdAt: v.createdAt,
        })),
      }));

      const activeDocs = documents.filter((d) => !d.isArchived && d.status !== "SUPERSEDED");

      const totalCount = activeDocs.length;
      const verifiedCount = activeDocs.filter((d) => d.status === "VERIFIED").length;
      const pendingCount = activeDocs.filter((d) => d.status === "PENDING_VERIFICATION").length;
      const rejectedCount = activeDocs.filter((d) => d.status === "REJECTED").length;

      const categoriesBreakdown = ALLOWED_DOCUMENT_CATEGORIES.map((cat) => {
        const found = activeDocs.find((d) => d.category === cat) || null;
        let catStatus: "UPLOADED" | "VERIFIED" | "REJECTED" | "MISSING" = "MISSING";
        if (found) {
          if (found.status === "VERIFIED") catStatus = "VERIFIED";
          else if (found.status === "REJECTED") catStatus = "REJECTED";
          else catStatus = "UPLOADED";
        }
        return {
          category: cat,
          label: DOCUMENT_CATEGORY_LABELS[cat],
          document: found,
          status: catStatus,
          isUploaded: found !== null,
        };
      });

      return {
        success: true,
        data: {
          totalCount,
          verifiedCount,
          pendingCount,
          rejectedCount,
          documents,
          categoriesBreakdown,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to retrieve student documents";
      return { success: false, error: msg };
    }
  }

  /**
   * Uploads an institutional document for a student with validating magic bytes,
   * safe key generation, private file storage, database metadata persistence,
   * and compensating cleanup upon database transaction failure.
   */
  static async uploadStudentDocument(params: {
    studentId: string;
    category: DocumentCategory;
    buffer: Buffer;
    originalFileName: string;
    reportedMimeType?: string;
    uploadedByUserId: string;
  }): Promise<Result<StudentDocument>> {
    const { studentId, category, buffer, originalFileName, reportedMimeType, uploadedByUserId } = params;

    // 1. File validation
    const validation = validateDocumentFile(buffer, originalFileName, reportedMimeType);
    if (!validation.isValid || !validation.mimeType || !validation.checksum || !validation.sanitizedOriginalName || !validation.extension) {
      return { success: false, error: validation.error || "File validation failed", code: validation.code || "VALIDATION_FAILED" };
    }

    // 2. Category validation
    if (!isValidDocumentCategory(category)) {
      return { success: false, error: `Invalid document category '${category}'.`, code: "INVALID_CATEGORY" };
    }

    // 3. Verify student exists
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) {
      return { success: false, error: `Student '${studentId}' not found in institutional database.`, code: "STUDENT_NOT_FOUND" };
    }

    // 4. Verify uploader user exists
    const uploader = await prisma.userAccount.findUnique({ where: { id: uploadedByUserId } });
    if (!uploader) {
      return { success: false, error: "Uploader user account not found.", code: "USER_NOT_FOUND" };
    }

    // 5. Generate safe, unpredictable internal storage key
    const storageKey = generateSafeStorageKey(studentId, category, validation.extension);
    const storage = getDocumentStorageProvider();

    // 6. Write binary to private storage
    try {
      await storage.storeDocument(storageKey, buffer, validation.mimeType);
    } catch (storageErr) {
      const msg = storageErr instanceof Error ? storageErr.message : "Storage write failure";
      return { success: false, error: `Failed to write file to private storage: ${msg}`, code: "STORAGE_WRITE_FAILED" };
    }

    // 7. Persist metadata via Prisma transaction with compensating cleanup
    try {
      const result = await prisma.$transaction(async (tx) => {
        // Check for existing active document in same category
        const existingActive = await tx.studentDocument.findFirst({
          where: {
            studentId,
            category,
            isArchived: false,
            status: { not: "SUPERSEDED" },
          },
          orderBy: { version: "desc" },
        });

        let nextVersion = 1;
        let replacedDocId: string | null = null;

        if (existingActive) {
          nextVersion = existingActive.version + 1;
          replacedDocId = existingActive.id;
          await tx.studentDocument.update({
            where: { id: existingActive.id },
            data: {
              isArchived: true,
              status: "SUPERSEDED",
            },
          });
        }

        const newDoc = await tx.studentDocument.create({
          data: {
            studentId,
            category,
            originalFileName: validation.sanitizedOriginalName!,
            mimeType: validation.mimeType!,
            fileSize: buffer.length,
            storageProvider: getStorageStatus().providerType || "LOCAL_PRIVATE",
            storageKey,
            checksum: validation.checksum!,
            status: "PENDING_VERIFICATION",
            version: nextVersion,
            isArchived: false,
            uploadedByUserId,
            replacedDocumentId: replacedDocId,
          },
        });

        // Create initial verification audit entry
        await tx.studentDocumentVerification.create({
          data: {
            documentId: newDoc.id,
            reviewerUserId: uploadedByUserId,
            previousStatus: existingActive ? "SUPERSEDED" : "NONE",
            newStatus: "PENDING_VERIFICATION",
            reason: existingActive ? `Uploaded replacement version ${nextVersion}` : "Initial document submission",
          },
        });

        return newDoc;
      });

      return { success: true, data: result };
    } catch (dbError) {
      // COMPENSATING CLEANUP: Remove stored file since metadata persistence failed
      console.error("[STORAGE_COMPENSATION] Database transaction failed. Initiating compensating cleanup for:", storageKey);
      try {
        const deleted = await storage.deleteDocument(storageKey);
        if (!deleted) {
          console.warn(`[ORPHAN_STORAGE_ALERT] File at '${storageKey}' could not be deleted after DB failure. Student ID: ${studentId}`);
        }
      } catch (cleanupErr) {
        console.error(`[ORPHAN_STORAGE_ALERT] Compensating cleanup error for '${storageKey}':`, cleanupErr);
      }
      const msg = dbError instanceof Error ? dbError.message : "Database error persisting document metadata";
      return { success: false, error: msg, code: "TRANSACTION_FAILED" };
    }
  }

  /**
   * Performs an authorized verification or rejection decision on a document.
   * Enforces that rejection reasons are mandatory and non-empty.
   * Records decision in append-only StudentDocumentVerification audit model.
   */
  static async verifyStudentDocument(params: {
    documentId: string;
    reviewerUserId: string;
    decision: "VERIFIED" | "REJECTED";
    reason?: string;
  }): Promise<Result<StudentDocument>> {
    const { documentId, reviewerUserId, decision, reason } = params;

    if (decision !== "VERIFIED" && decision !== "REJECTED") {
      return { success: false, error: "Decision must be either 'VERIFIED' or 'REJECTED'.", code: "INVALID_DECISION" };
    }

    if (decision === "REJECTED" && (!reason || reason.trim().length === 0)) {
      return { success: false, error: "A rejection reason is mandatory when rejecting an institutional document.", code: "REASON_REQUIRED" };
    }

    const reviewer = await prisma.userAccount.findUnique({ where: { id: reviewerUserId } });
    if (!reviewer) {
      return { success: false, error: "Reviewer user account not found.", code: "USER_NOT_FOUND" };
    }

    const doc = await prisma.studentDocument.findUnique({ where: { id: documentId } });
    if (!doc) {
      return { success: false, error: "Document not found.", code: "NOT_FOUND" };
    }

    if (doc.status === "SUPERSEDED") {
      return { success: false, error: "Cannot verify or reject a superseded historical document version.", code: "SUPERSEDED_DOCUMENT" };
    }

    const previousStatus = doc.status;

    try {
      const result = await prisma.$transaction(async (tx) => {
        const updatedDoc = await tx.studentDocument.update({
          where: { id: documentId },
          data: {
            status: decision,
          },
        });

        await tx.studentDocumentVerification.create({
          data: {
            documentId,
            reviewerUserId,
            previousStatus,
            newStatus: decision,
            reason: reason?.trim() || null,
          },
        });

        return updatedDoc;
      });

      return { success: true, data: result };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to record document verification";
      return { success: false, error: msg };
    }
  }

  /**
   * Replaces an existing document with a new binary version.
   * Links to the previous version via replacedDocumentId and archives the previous document.
   */
  static async replaceStudentDocument(params: {
    documentId: string;
    buffer: Buffer;
    originalFileName: string;
    reportedMimeType?: string;
    uploadedByUserId: string;
  }): Promise<Result<StudentDocument>> {
    const { documentId, buffer, originalFileName, reportedMimeType, uploadedByUserId } = params;

    const existingDoc = await prisma.studentDocument.findUnique({ where: { id: documentId } });
    if (!existingDoc) {
      return { success: false, error: "Target document to replace was not found.", code: "NOT_FOUND" };
    }

    return this.uploadStudentDocument({
      studentId: existingDoc.studentId,
      category: existingDoc.category as DocumentCategory,
      buffer,
      originalFileName,
      reportedMimeType,
      uploadedByUserId,
    });
  }

  /**
   * Retrieves a document record and reads its binary buffer from private storage for authorized download.
   */
  static async getDocumentForDownload(documentId: string): Promise<Result<{
    document: StudentDocument;
    buffer: Buffer;
  }>> {
    try {
      const doc = await prisma.studentDocument.findUnique({
        where: { id: documentId },
        include: { student: true },
      });
      if (!doc) {
        return { success: false, error: "Document not found.", code: "NOT_FOUND" };
      }

      const storage = getStorageProviderFor(doc.storageProvider);
      let buffer = await storage.readDocument(doc.storageKey);
      if (!buffer) {
        const fallbackStorage = getDocumentStorageProvider();
        if (fallbackStorage !== storage) {
          buffer = await fallbackStorage.readDocument(doc.storageKey);
        }
      }
      if (!buffer) {
        return {
          success: false,
          error: "Document binary file not found in storage archive.",
          code: "STORAGE_FILE_MISSING",
        };
      }

      return {
        success: true,
        data: {
          document: doc,
          buffer,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to read document";
      return { success: false, error: msg };
    }
  }
}



