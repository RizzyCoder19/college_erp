import prisma from "@/lib/db";
import type { ProgrammeScope } from "@/lib/auth/programmeScope";
import { Result } from "@/lib/dal/types";

export interface DivisionRosterItem {
  studentId: string;
  enrolmentId: string;
  rollNumber: string;
  prn: string;
  fullName: string;
  divisionId: string;
  divisionName: string;
  marksObtained: number | null;
  moderatedMarks: number | null;
  entryStatus: string;
  remarks: string | null;
  entryId: string | null;
  revisionAudits?: Array<{
    id: string;
    previousScore: number | null;
    newScore: number | null;
    reason: string;
    revisedAt: string;
    revisedByName: string;
    revisedByRole: string;
  }>;
}

export interface AdministrativeDivisionSubmissionDTO {
  submissionId: string | null;
  componentId: string;
  componentName: string;
  componentType: string;
  maxMarks: number;
  minPassingMarks: number | null;
  examSessionId: string;
  examSessionName: string;
  examSessionCode: string;
  examSessionStatus: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  programmeId: string;
  programmeCode: string;
  programmeName: string;
  semesterId: string;
  semesterNumber: number;
  termType: string;
  divisionId: string;
  divisionName: string;
  responsibleFacultyName: string;
  responsibleFacultyEmail: string | null;
  enrolledCount: number;
  completedMarksCount: number;
  status: "DRAFT" | "SUBMITTED" | "MODERATED" | "APPROVED";
  version: number;
  submittedAt: string | null;
  submittedByName: string | null;
  moderatedAt: string | null;
  moderatedByName: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
  reopenedAt: string | null;
  reopenReason: string | null;
  latestEvent: {
    action: string;
    fromStatus: string | null;
    toStatus: string;
    performedByName: string;
    performedAt: string;
    reason: string | null;
  } | null;
  revisionCount: number;
  isBlockedOrIncomplete: boolean;
}

export interface AdministrativeOverviewStatsDTO {
  totalBatches: number;
  draftCount: number;
  submittedCount: number;
  moderatedCount: number;
  approvedCount: number;
  incompleteCount: number;
  activeSessionsCount: number;
  recentlyModerated: AdministrativeDivisionSubmissionDTO[];
}

export interface AdministrativeOverviewResultDTO {
  stats: AdministrativeOverviewStatsDTO;
  submissions: AdministrativeDivisionSubmissionDTO[];
}

export interface FacultyAssessmentCardDTO {
  componentId: string;
  componentName: string;
  componentType: string;
  maxMarks: number;
  minPassingMarks: number | null;
  examSessionId: string;
  examSessionName: string;
  examSessionStatus: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  programmeName: string;
  semesterNumber: number;
  divisionId: string;
  divisionName: string;
  enrolledCount: number;
  gradedCount: number;
  submissionStatus: "DRAFT" | "SUBMITTED" | "MODERATED" | "APPROVED";
  version: number;
  submittedAt: string | null;
  submittedByName: string | null;
  reopenReason: string | null;
}

export interface DivisionSubmissionDetails {
  id: string;
  componentId: string;
  divisionId: string;
  status: string;
  version: number;
  submittedById: string | null;
  submittedAt: Date | null;
  moderatedById: string | null;
  moderatedAt: Date | null;
  approvedById: string | null;
  approvedAt: Date | null;
  reopenedById: string | null;
  reopenedAt: Date | null;
  reopenReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  component?: {
    id: string;
    name: string;
    maxMarks: number;
    componentType: string;
    subject: {
      id: string;
      code: string;
      title: string;
      semesterId: string;
    };
    examSession: {
      id: string;
      name: string;
      status: string;
      academicYearId: string;
    };
  };
  division?: {
    id: string;
    name: string;
  };
  submittedBy?: { id: string; fullName: string; email: string } | null;
  moderatedBy?: { id: string; fullName: string; email: string } | null;
  approvedBy?: { id: string; fullName: string; email: string } | null;
  reopenedBy?: { id: string; fullName: string; email: string } | null;
  lifecycleAudits?: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    action: string;
    performedById: string;
    performedAt: Date;
    reason: string | null;
    metadata: string | null;
    performedBy: { id: string; fullName: string; role: string };
  }>;
}

export class AssessmentDivisionRepository {
  /**
   * Retrieves or initializes a division submission record.
   */
  static async findOrCreateSubmission(
    componentId: string,
    divisionId: string,
    actorUserId: string
  ): Promise<Result<DivisionSubmissionDetails>> {
    try {
      const submission = await prisma.assessmentDivisionSubmission.findUnique({
        where: { componentId_divisionId: { componentId, divisionId } },
        include: {
          component: {
            include: {
              subject: true,
              examSession: true,
            },
          },
          division: true,
          submittedBy: { select: { id: true, fullName: true, email: true } },
          moderatedBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
          reopenedBy: { select: { id: true, fullName: true, email: true } },
          lifecycleAudits: {
            include: {
              performedBy: { select: { id: true, fullName: true, role: true } },
            },
            orderBy: { performedAt: "desc" },
          },
        },
      });

      if (!submission) {
        // Atomic first-time initialization with race handling
        try {
          await prisma.$transaction(async (tx) => {
            const sub = await tx.assessmentDivisionSubmission.create({
              data: {
                componentId,
                divisionId,
                status: "DRAFT",
                version: 1,
              },
            });

            await tx.assessmentDivisionLifecycleAudit.create({
              data: {
                submissionId: sub.id,
                componentId,
                divisionId,
                fromStatus: null,
                toStatus: "DRAFT",
                action: "INIT_BATCH",
                performedById: actorUserId,
                reason: "Initial draft batch creation",
              },
            });

            return sub;
          });

          return AssessmentDivisionRepository.findOrCreateSubmission(componentId, divisionId, actorUserId);
        } catch (err: unknown) {
          if (typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "P2002") {
            // Concurrent creator won the race; re-read
            return AssessmentDivisionRepository.findOrCreateSubmission(componentId, divisionId, actorUserId);
          }
          throw err;
        }
      }

      return { success: true, data: submission as unknown as DivisionSubmissionDetails };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.findOrCreateSubmission]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }

  /**
   * Retrieves submission by componentId and divisionId.
   */
  static async getSubmission(
    componentId: string,
    divisionId: string
  ): Promise<Result<DivisionSubmissionDetails | null>> {
    try {
      const submission = await prisma.assessmentDivisionSubmission.findUnique({
        where: { componentId_divisionId: { componentId, divisionId } },
        include: {
          component: {
            include: {
              subject: true,
              examSession: true,
            },
          },
          division: true,
          submittedBy: { select: { id: true, fullName: true, email: true } },
          moderatedBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
          reopenedBy: { select: { id: true, fullName: true, email: true } },
          lifecycleAudits: {
            include: {
              performedBy: { select: { id: true, fullName: true, role: true } },
            },
            orderBy: { performedAt: "desc" },
          },
        },
      });

      return { success: true, data: submission as unknown as DivisionSubmissionDetails | null };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.getSubmission]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }

  /**
   * Derives authoritative roster for division and assessment component.
   */
  static async getDivisionRoster(
    componentId: string,
    divisionId: string
  ): Promise<Result<{ component: unknown; division: unknown; roster: DivisionRosterItem[] }>> {
    try {
      const component = await prisma.assessmentComponent.findUnique({
        where: { id: componentId },
        include: {
          subject: true,
          examSession: true,
        },
      });

      if (!component) {
        return { success: false, error: "Assessment component not found", code: "NOT_FOUND" };
      }

      const division = await prisma.division.findUnique({
        where: { id: divisionId },
      });

      if (!division) {
        return { success: false, error: "Division not found", code: "NOT_FOUND" };
      }

      // Query authoritative enrolments
      const enrolments = await prisma.enrolment.findMany({
        where: {
          divisionId,
          academicYearId: component.examSession.academicYearId,
          semesterId: component.subject.semesterId,
          status: "ENROLLED",
          student: { status: "ACTIVE" },
        },
        include: {
          student: true,
        },
        orderBy: {
          student: { rollNumber: "asc" },
        },
      });

      // Query any existing marks for this component
      const entries = await prisma.studentAssessmentEntry.findMany({
        where: { componentId },
        include: {
          revisionAudits: {
            include: {
              revisedBy: { select: { fullName: true, role: true } },
            },
            orderBy: { revisedAt: "desc" },
          },
        },
      });
      const entryMap = new Map(entries.map((e) => [e.studentId, e]));

      const roster: DivisionRosterItem[] = enrolments.map((enr) => {
        const entry = entryMap.get(enr.studentId);
        return {
          studentId: enr.studentId,
          enrolmentId: enr.id,
          rollNumber: enr.student.rollNumber,
          prn: enr.student.prn,
          fullName: enr.student.fullName,
          divisionId: enr.divisionId,
          divisionName: division.name,
          marksObtained: entry?.marksObtained ?? null,
          moderatedMarks: entry?.moderatedMarks ?? null,
          entryStatus: entry?.entryStatus ?? "PENDING",
          remarks: entry?.remarks ?? null,
          entryId: entry?.id ?? null,
          revisionAudits: entry?.revisionAudits?.map((ra) => ({
            id: ra.id,
            previousScore: ra.previousScore,
            newScore: ra.newScore,
            reason: ra.reason,
            revisedAt: ra.revisedAt.toISOString(),
            revisedByName: ra.revisedBy.fullName,
            revisedByRole: ra.revisedBy.role,
          })) ?? [],
        };
      });

      return {
        success: true,
        data: {
          component,
          division,
          roster,
        },
      };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.getDivisionRoster]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }

  /**
   * Retrieves idempotency record by key.
   */
  static async getIdempotencyRecord(idempotencyKey: string) {
    return prisma.assessmentSubmissionIdempotency.findUnique({
      where: { idempotencyKey },
    });
  }

  /**
   * Retrieves all assessment component & division cards assigned to a faculty member.
   */
  static async getFacultyAssessmentCards(staffId: string): Promise<Result<FacultyAssessmentCardDTO[]>> {
    try {
      const assignments = await prisma.teachingAssignment.findMany({
        where: { staffId },
        include: {
          subject: {
            include: {
              semester: {
                include: {
                  programme: true,
                  divisions: true,
                },
              },
              assessmentComponents: {
                include: {
                  examSession: true,
                },
              },
            },
          },
          division: true,
        },
      });

      const componentIds = [...new Set(assignments.flatMap((a) =>
        a.subject.assessmentComponents.filter((c) => c.examSession.status !== "ARCHIVED").map((c) => c.id)
      ))];
      const divisionIds = [...new Set(assignments.flatMap((a) =>
        (a.division ? [a.division] : a.subject.semester.divisions).map((d) => d.id)
      ))];
      const [submissions, enrolmentCounts, gradedEntries] = componentIds.length && divisionIds.length
        ? await Promise.all([
            prisma.assessmentDivisionSubmission.findMany({
              where: { componentId: { in: componentIds }, divisionId: { in: divisionIds } },
              include: { submittedBy: { select: { fullName: true } } },
            }),
            prisma.enrolment.groupBy({
              by: ["divisionId", "semesterId"],
              where: { divisionId: { in: divisionIds }, status: "ENROLLED", student: { status: "ACTIVE" } },
              _count: { id: true },
            }),
            prisma.studentAssessmentEntry.findMany({
              where: { componentId: { in: componentIds }, enrolment: { divisionId: { in: divisionIds } }, marksObtained: { not: null } },
              select: { componentId: true, enrolment: { select: { divisionId: true } } },
            }),
          ])
        : [[], [], []];
      const submissionsByPair = new Map(submissions.map((s) => [JSON.stringify([s.componentId, s.divisionId]), s]));
      const enrolledByPair = new Map(enrolmentCounts.map((e) => [JSON.stringify([e.semesterId, e.divisionId]), e._count.id]));
      const gradedByPair = new Map<string, number>();
      for (const entry of gradedEntries) {
        const key = JSON.stringify([entry.componentId, entry.enrolment.divisionId]);
        gradedByPair.set(key, (gradedByPair.get(key) ?? 0) + 1);
      }
      const cards: FacultyAssessmentCardDTO[] = [];

      for (const a of assignments) {
        const divisions = a.division
          ? [a.division]
          : a.subject.semester.divisions;

        for (const comp of a.subject.assessmentComponents) {
          if (comp.examSession.status === "ARCHIVED") continue;

          for (const div of divisions) {
            const sub = submissionsByPair.get(JSON.stringify([comp.id, div.id]));
            const enrolledCount = enrolledByPair.get(JSON.stringify([a.subject.semesterId, div.id])) ?? 0;
            const gradedCount = gradedByPair.get(JSON.stringify([comp.id, div.id])) ?? 0;

            cards.push({
              componentId: comp.id,
              componentName: comp.name,
              componentType: comp.componentType,
              maxMarks: comp.maxMarks,
              minPassingMarks: comp.minPassingMarks ?? null,
              examSessionId: comp.examSession.id,
              examSessionName: comp.examSession.name,
              examSessionStatus: comp.examSession.status,
              subjectId: a.subject.id,
              subjectCode: a.subject.code,
              subjectTitle: a.subject.title,
              programmeName: a.subject.semester.programme.name,
              semesterNumber: a.subject.semester.semesterNumber,
              divisionId: div.id,
              divisionName: div.name,
              enrolledCount,
              gradedCount,
              submissionStatus: ((sub?.status || "DRAFT") as "DRAFT" | "SUBMITTED" | "MODERATED" | "APPROVED"),
              version: sub?.version || 1,
              submittedAt: sub?.submittedAt ? sub.submittedAt.toISOString() : null,
              submittedByName: sub?.submittedBy?.fullName || null,
              reopenReason: sub?.reopenReason || null,
            });
          }
        }
      }

      return { success: true, data: cards };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.getFacultyAssessmentCards]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }

  /**
   * Lists division submissions for an exam session.
   */
  static async getSubmissionsForSession(examSessionId: string, divisionId?: string) {
    try {
      const submissions = await prisma.assessmentDivisionSubmission.findMany({
        where: {
          component: { examSessionId },
          ...(divisionId ? { divisionId } : {}),
        },
        include: {
          component: {
            include: {
              subject: true,
            },
          },
          division: true,
          submittedBy: { select: { id: true, fullName: true } },
          moderatedBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
        },
        orderBy: [
          { component: { subject: { code: "asc" } } },
          { division: { name: "asc" } },
        ],
      });

      return { success: true, data: submissions };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.getSubmissionsForSession]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }

  /**
   * Retrieves comprehensive administrative overview across all assessment components and divisions.
   */
  static async getAdministrativeSubmissionsOverview(filters?: {
    examSessionId?: string;
    programmeId?: string;
    semesterId?: string;
    subjectId?: string;
    divisionId?: string;
    status?: string;
  }, scope?: ProgrammeScope): Promise<Result<AdministrativeOverviewResultDTO>> {
    try {
      const components = await prisma.assessmentComponent.findMany({
        where: {
          ...(scope ? { AND: [{ subject: { semester: { programmeId: { in: scope.programmeIds } } } }] } : {}),
          ...(filters?.examSessionId ? { examSessionId: filters.examSessionId } : {}),
          ...(filters?.subjectId ? { subjectId: filters.subjectId } : {}),
          subject: {
            ...(filters?.semesterId ? { semesterId: filters.semesterId } : {}),
            ...(filters?.programmeId
              ? { semester: { programmeId: filters.programmeId } }
              : {}),
          },
        },
        include: {
          examSession: true,
          subject: {
            include: {
              semester: { include: { programme: true } },
              teachingAssignments: {
                include: { staff: true, division: true },
              },
            },
          },
          divisionSubmissions: {
            include: {
              division: true,
              submittedBy: true,
              moderatedBy: true,
              approvedBy: true,
              reopenedBy: true,
              lifecycleAudits: {
                orderBy: { performedAt: "desc" },
                take: 1,
                include: { performedBy: true },
              },
            },
          },
        },
        orderBy: [
          { examSession: { startDate: "desc" } },
          { subject: { code: "asc" } },
        ],
      });

      const activeSessionsCount = await prisma.examSession.count({
        where: { status: "ACTIVE" },
      });

      const submissions: AdministrativeDivisionSubmissionDTO[] = [];
      let draftCount = 0;
      let submittedCount = 0;
      let moderatedCount = 0;
      let approvedCount = 0;
      let incompleteCount = 0;

      for (const comp of components) {
        const enrolments = await prisma.enrolment.findMany({
          where: {
            semesterId: comp.subject.semesterId,
            academicYearId: comp.examSession.academicYearId,
            status: "ENROLLED",
          },
          include: { division: true },
        });

        const divisionMap = new Map<string, { id: string; name: string; enrolled: number }>();
        for (const enr of enrolments) {
          if (enr.divisionId && enr.division) {
            if (!divisionMap.has(enr.divisionId)) {
              divisionMap.set(enr.divisionId, {
                id: enr.divisionId,
                name: enr.division.name,
                enrolled: 0,
              });
            }
            divisionMap.get(enr.divisionId)!.enrolled++;
          }
        }

        for (const [divId, divInfo] of divisionMap.entries()) {
          if (filters?.divisionId && filters.divisionId !== divId) continue;

          const sub = comp.divisionSubmissions.find((s) => s.divisionId === divId);
          const subStatus = ((sub?.status || "DRAFT") as "DRAFT" | "SUBMITTED" | "MODERATED" | "APPROVED");

          if (filters?.status && filters.status !== subStatus) continue;

          const studentEntriesCount = await prisma.studentAssessmentEntry.count({
            where: {
              componentId: comp.id,
              enrolment: { divisionId: divId },
              marksObtained: { not: null },
            },
          });

          const revisionCount = await prisma.assessmentRevisionAudit.count({
            where: {
              entry: {
                componentId: comp.id,
                enrolment: { divisionId: divId },
              },
            },
          });

          const assignedFaculty = comp.subject.teachingAssignments.find(
            (ta) => ta.divisionId === divId || !ta.divisionId
          );
          const responsibleFacultyName =
            sub?.submittedBy?.fullName ||
            assignedFaculty?.staff.fullName ||
            "Unassigned Faculty";
          const responsibleFacultyEmail =
            assignedFaculty?.staff.email || null;

          const isBlocked = subStatus !== "APPROVED" && divInfo.enrolled > studentEntriesCount;

          if (subStatus === "DRAFT") draftCount++;
          else if (subStatus === "SUBMITTED") submittedCount++;
          else if (subStatus === "MODERATED") moderatedCount++;
          else if (subStatus === "APPROVED") approvedCount++;
          if (isBlocked) incompleteCount++;

          const latestAudit = sub?.lifecycleAudits?.[0];
          const latestEvent = latestAudit
            ? {
                action: latestAudit.action,
                fromStatus: latestAudit.fromStatus,
                toStatus: latestAudit.toStatus,
                performedByName: latestAudit.performedBy.fullName,
                performedAt: latestAudit.performedAt.toISOString(),
                reason: latestAudit.reason,
              }
            : null;

          submissions.push({
            submissionId: sub?.id || null,
            componentId: comp.id,
            componentName: comp.name,
            componentType: comp.componentType,
            maxMarks: comp.maxMarks,
            minPassingMarks: comp.minPassingMarks ?? null,
            examSessionId: comp.examSession.id,
            examSessionName: comp.examSession.name,
            examSessionCode: comp.examSession.sessionCode,
            examSessionStatus: comp.examSession.status,
            subjectId: comp.subject.id,
            subjectCode: comp.subject.code,
            subjectTitle: comp.subject.title,
            programmeId: comp.subject.semester.programme.id,
            programmeCode: comp.subject.semester.programme.code,
            programmeName: comp.subject.semester.programme.name,
            semesterId: comp.subject.semester.id,
            semesterNumber: comp.subject.semester.semesterNumber,
            termType: comp.subject.semester.termType,
            divisionId: divId,
            divisionName: divInfo.name,
            responsibleFacultyName,
            responsibleFacultyEmail,
            enrolledCount: divInfo.enrolled,
            completedMarksCount: studentEntriesCount,
            status: subStatus,
            version: sub?.version || 1,
            submittedAt: sub?.submittedAt ? sub.submittedAt.toISOString() : null,
            submittedByName: sub?.submittedBy?.fullName || null,
            moderatedAt: sub?.moderatedAt ? sub.moderatedAt.toISOString() : null,
            moderatedByName: sub?.moderatedBy?.fullName || null,
            approvedAt: sub?.approvedAt ? sub.approvedAt.toISOString() : null,
            approvedByName: sub?.approvedBy?.fullName || null,
            reopenedAt: sub?.reopenedAt ? sub.reopenedAt.toISOString() : null,
            reopenReason: sub?.reopenReason || null,
            latestEvent,
            revisionCount,
            isBlockedOrIncomplete: isBlocked,
          });
        }
      }

      const recentlyModerated = submissions
        .filter((s) => s.status === "MODERATED" || s.status === "APPROVED")
        .sort((a, b) => ((b.moderatedAt || b.approvedAt || "") > (a.moderatedAt || a.approvedAt || "") ? 1 : -1))
        .slice(0, 5);

      return {
        success: true,
        data: {
          stats: {
            totalBatches: submissions.length,
            draftCount,
            submittedCount,
            moderatedCount,
            approvedCount,
            incompleteCount,
            activeSessionsCount,
            recentlyModerated,
          },
          submissions,
        },
      };
    } catch (error: unknown) {
      console.error("[AssessmentDivisionRepository.getAdministrativeSubmissionsOverview]", error);
      const msg = error instanceof Error ? error.message : "Repository error";
      return { success: false, error: msg, code: "REPOSITORY_ERROR" };
    }
  }
}
