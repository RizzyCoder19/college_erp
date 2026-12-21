import prisma from "@/lib/db";
import { Result } from "./types";

export type VotingRule = "MAJORITY" | "CONSENSUS" | "UNCONFIGURED";
export type CouncilRole = "CHAIRPERSON" | "SECRETARY" | "MEMBER" | "EX_OFFICIO" | "INVITEE";
export type MeetingStatus = "SCHEDULED" | "IN_SESSION" | "MINUTES_RECORDED" | "CLOSED" | "CANCELLED";
export type AttendanceStatus = "PRESENT" | "ABSENT" | "EXCUSED";
export type AgendaItemStatus = "PENDING" | "DISCUSSED" | "DECISION_RECORDED" | "DEFERRED";
export type DecisionOutcome = "APPROVED" | "REJECTED" | "DEFERRED" | "REVISED_AND_RESUBMIT";

export interface GovernanceActorContext {
  id: string;
  role: string;
  fullName: string;
  staffId?: string | null;
}

export interface GovernanceCouncilDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  chairpersonStaffId: string | null;
  secretaryStaffId: string | null;
  quorumRequired: number | null;
  votingRule: VotingRule;
  allowPrincipalRatification: boolean;
  isVerifiedCharter: boolean;
  isActive: boolean;
  members: Array<{
    id: string;
    councilId: string;
    staffId: string | null;
    memberName: string;
    designation: string;
    councilRole: CouncilRole;
    responsibilities: string | null;
    canVote: boolean;
    isActive: boolean;
    appointedAt: Date;
  }>;
  meetingCount: number;
  decisionCount: number;
}

export interface GovernanceMeetingDTO {
  id: string;
  councilId: string;
  councilCode: string;
  councilName: string;
  meetingCode: string;
  title: string;
  academicYearId: string | null;
  academicYearCode: string | null;
  scheduledAt: Date;
  location: string | null;
  status: MeetingStatus;
  quorumMet: boolean;
  minutesSummary: string | null;
  convenedByName: string;
  attendances: Array<{
    id: string;
    memberId: string;
    memberName: string;
    councilRole: string;
    status: AttendanceStatus;
    recordedAt: Date;
  }>;
  agendaItems: Array<{
    id: string;
    itemOrder: number;
    title: string;
    description: string | null;
    paperReference: string | null;
    policyId: string | null;
    policyCode: string | null;
    policyVersion: number | null;
    policyStatus: string | null;
    presenterName: string | null;
    status: AgendaItemStatus;
  }>;
  decisions: GovernanceDecisionDTO[];
}

export interface GovernanceDecisionDTO {
  id: string;
  councilId: string;
  councilName: string;
  meetingId: string;
  meetingCode: string;
  agendaItemId: string | null;
  policyId: string | null;
  policyCode: string | null;
  policyVersion: number | null;
  resolutionNumber: string;
  title: string;
  decisionSummary: string;
  outcome: DecisionOutcome;
  decisionDate: Date;
  effectiveDate: Date | null;
  votesFor: number | null;
  votesAgainst: number | null;
  votesAbstain: number | null;
  recordedByName: string;
  authorizedByName: string | null;
  isLocked: boolean;
  createdAt: Date;
}

export interface GovernanceAuditLogDTO {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  fromState: string | null;
  toState: string | null;
  actorName: string;
  actorRole: string;
  justification: string;
  policyVersion: number | null;
  meetingCode: string | null;
  resolutionReference: string | null;
  createdAt: Date;
}

const COUNCIL_INCLUDE = {
  members: {
    where: { isActive: true },
    orderBy: [{ councilRole: "asc" as const }, { memberName: "asc" as const }],
  },
  _count: {
    select: { meetings: true, decisions: true },
  },
};

const MEETING_INCLUDE = {
  council: { select: { id: true, code: true, name: true } },
  academicYear: { select: { id: true, code: true } },
  convenedBy: { select: { id: true, fullName: true } },
  attendances: {
    include: {
      member: { select: { id: true, memberName: true, councilRole: true } },
    },
  },
  agendaItems: {
    orderBy: { itemOrder: "asc" as const },
    include: {
      policy: { select: { id: true, code: true, version: true, status: true } },
    },
  },
  decisions: {
    orderBy: { decisionDate: "desc" as const },
    include: {
      council: { select: { id: true, name: true } },
      meeting: { select: { id: true, meetingCode: true } },
      policy: { select: { id: true, code: true, version: true } },
      recordedBy: { select: { id: true, fullName: true } },
      authorizedBy: { select: { id: true, fullName: true } },
    },
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDecision(d: any): GovernanceDecisionDTO {
  return {
    id: d.id,
    councilId: d.councilId,
    councilName: d.council?.name ?? "",
    meetingId: d.meetingId,
    meetingCode: d.meeting?.meetingCode ?? "",
    agendaItemId: d.agendaItemId ?? null,
    policyId: d.policyId ?? null,
    policyCode: d.policy?.code ?? null,
    policyVersion: d.policy?.version ?? null,
    resolutionNumber: d.resolutionNumber,
    title: d.title,
    decisionSummary: d.decisionSummary,
    outcome: d.outcome as DecisionOutcome,
    decisionDate: d.decisionDate,
    effectiveDate: d.effectiveDate ?? null,
    votesFor: d.votesFor ?? null,
    votesAgainst: d.votesAgainst ?? null,
    votesAbstain: d.votesAbstain ?? null,
    recordedByName: d.recordedBy?.fullName ?? "System",
    authorizedByName: d.authorizedBy?.fullName ?? null,
    isLocked: Boolean(d.isLocked),
    createdAt: d.createdAt,
  };
}

export const GovernanceRepository = {
  async isAuthorizedCouncilMember(staffId: string | null | undefined): Promise<boolean> {
    if (!staffId) return false;
    const count = await prisma.governanceMember.count({
      where: { staffId, isActive: true },
    });
    return count > 0;
  },

  async ensurePrototypeCouncilSeeded(actor: GovernanceActorContext): Promise<void> {
    const existing = await prisma.governanceCouncil.count();
    if (existing > 0) return;

    await prisma.$transaction(async (tx) => {
      const council = await tx.governanceCouncil.create({
        data: {
          code: "AC-PROTOTYPE",
          name: "Academic Council (Prototype — Awaiting Institutional Verification)",
          description:
            "Configurable prototype governance council. Composition, quorum, voting rules, and statutory powers are explicitly unverified until formal institutional governing documents are supplied.",
          quorumRequired: null,
          votingRule: "UNCONFIGURED",
          allowPrincipalRatification: false,
          isVerifiedCharter: false,
          isActive: true,
        },
      });

      await tx.governanceAuditLog.create({
        data: {
          entityType: "COUNCIL",
          entityId: council.id,
          action: "CREATED_PROTOTYPE_COUNCIL",
          fromState: null,
          toState: "UNVERIFIED_PROTOTYPE",
          actorId: actor.id,
          actorRole: actor.role,
          justification:
            "Initialized unverified prototype Academic Council container; awaiting institutional charter verification.",
        },
      });
    });
  },

  async listCouncils(): Promise<Result<GovernanceCouncilDTO[]>> {
    try {
      const rows = await prisma.governanceCouncil.findMany({
        include: COUNCIL_INCLUDE,
        orderBy: { createdAt: "asc" },
      });

      return {
        success: true,
        data: rows.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description ?? null,
          chairpersonStaffId: c.chairpersonStaffId ?? null,
          secretaryStaffId: c.secretaryStaffId ?? null,
          quorumRequired: c.quorumRequired ?? null,
          votingRule: c.votingRule as VotingRule,
          allowPrincipalRatification: c.allowPrincipalRatification,
          isVerifiedCharter: c.isVerifiedCharter,
          isActive: c.isActive,
          members: c.members.map((m) => ({
            id: m.id,
            councilId: m.councilId,
            staffId: m.staffId ?? null,
            memberName: m.memberName,
            designation: m.designation,
            councilRole: m.councilRole as CouncilRole,
            responsibilities: m.responsibilities ?? null,
            canVote: m.canVote,
            isActive: m.isActive,
            appointedAt: m.appointedAt,
          })),
          meetingCount: c._count.meetings,
          decisionCount: c._count.decisions,
        })),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load governance councils.",
        code: "GOVERNANCE_READ_ERROR",
      };
    }
  },

  async updateCouncilConfig(
    councilId: string,
    dto: {
      name?: string;
      description?: string | null;
      quorumRequired?: number | null;
      votingRule?: VotingRule;
      allowPrincipalRatification?: boolean;
      isVerifiedCharter?: boolean;
      justification: string;
    },
    actor: GovernanceActorContext
  ): Promise<Result<void>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Only the Principal (SYSTEM_ADMIN) may modify council charter and statutory configuration.",
          code: "FORBIDDEN",
        };
      }
      if (!dto.justification || dto.justification.trim().length < 5) {
        return {
          success: false,
          error: "Governance charter updates require a justification of at least 5 characters.",
          code: "VALIDATION_ERROR",
        };
      }

      const existing = await prisma.governanceCouncil.findUnique({ where: { id: councilId } });
      if (!existing) {
        return { success: false, error: "Council not found.", code: "NOT_FOUND" };
      }

      await prisma.$transaction(async (tx) => {
        await tx.governanceCouncil.update({
          where: { id: councilId },
          data: {
            name: dto.name !== undefined ? dto.name.trim() : existing.name,
            description: dto.description !== undefined ? dto.description : existing.description,
            quorumRequired: dto.quorumRequired !== undefined ? dto.quorumRequired : existing.quorumRequired,
            votingRule: dto.votingRule !== undefined ? dto.votingRule : existing.votingRule,
            allowPrincipalRatification:
              dto.allowPrincipalRatification !== undefined
                ? dto.allowPrincipalRatification
                : existing.allowPrincipalRatification,
            isVerifiedCharter:
              dto.isVerifiedCharter !== undefined ? dto.isVerifiedCharter : existing.isVerifiedCharter,
          },
        });

        await tx.governanceAuditLog.create({
          data: {
            entityType: "COUNCIL",
            entityId: councilId,
            action: "UPDATED_CHARTER_CONFIG",
            fromState: existing.isVerifiedCharter ? "VERIFIED_CHARTER" : "UNVERIFIED_PROTOTYPE",
            toState:
              (dto.isVerifiedCharter ?? existing.isVerifiedCharter)
                ? "VERIFIED_CHARTER"
                : "UNVERIFIED_PROTOTYPE",
            actorId: actor.id,
            actorRole: actor.role,
            justification: dto.justification.trim(),
          },
        });
      });

      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to update council configuration.",
        code: "GOVERNANCE_UPDATE_ERROR",
      };
    }
  },

  async addCouncilMember(
    dto: {
      councilId: string;
      staffId?: string | null;
      memberName: string;
      designation: string;
      councilRole: CouncilRole;
      responsibilities?: string;
      canVote?: boolean;
      justification: string;
    },
    actor: GovernanceActorContext
  ): Promise<Result<string>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN") {
        return {
          success: false,
          error: "Only the Principal (SYSTEM_ADMIN) may appoint council members.",
          code: "FORBIDDEN",
        };
      }
      if (!dto.memberName.trim() || !dto.designation.trim() || dto.justification.trim().length < 5) {
        return {
          success: false,
          error: "Member name, designation, and appointment justification (min 5 chars) are required.",
          code: "VALIDATION_ERROR",
        };
      }

      const memberId = await prisma.$transaction(async (tx) => {
        const created = await tx.governanceMember.create({
          data: {
            councilId: dto.councilId,
            staffId: dto.staffId || null,
            memberName: dto.memberName.trim(),
            designation: dto.designation.trim(),
            councilRole: dto.councilRole,
            responsibilities: dto.responsibilities?.trim() || null,
            canVote: Boolean(dto.canVote),
          },
        });

        if (dto.councilRole === "CHAIRPERSON" && dto.staffId) {
          await tx.governanceCouncil.update({
            where: { id: dto.councilId },
            data: { chairpersonStaffId: dto.staffId },
          });
        } else if (dto.councilRole === "SECRETARY" && dto.staffId) {
          await tx.governanceCouncil.update({
            where: { id: dto.councilId },
            data: { secretaryStaffId: dto.staffId },
          });
        }

        await tx.governanceAuditLog.create({
          data: {
            entityType: "MEMBER",
            entityId: created.id,
            action: "APPOINTED_COUNCIL_MEMBER",
            fromState: null,
            toState: `${dto.councilRole}:${created.memberName}`,
            actorId: actor.id,
            actorRole: actor.role,
            justification: dto.justification.trim(),
          },
        });

        return created.id;
      });

      return { success: true, data: memberId };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to appoint council member.",
        code: "MEMBER_CREATE_ERROR",
      };
    }
  },

  async listMeetings(councilId?: string): Promise<Result<GovernanceMeetingDTO[]>> {
    try {
      const rows = await prisma.governanceMeeting.findMany({
        where: councilId ? { councilId } : undefined,
        include: MEETING_INCLUDE,
        orderBy: { scheduledAt: "desc" },
      });

      return {
        success: true,
        data: rows.map((m) => ({
          id: m.id,
          councilId: m.councilId,
          councilCode: m.council.code,
          councilName: m.council.name,
          meetingCode: m.meetingCode,
          title: m.title,
          academicYearId: m.academicYearId ?? null,
          academicYearCode: m.academicYear?.code ?? null,
          scheduledAt: m.scheduledAt,
          location: m.location ?? null,
          status: m.status as MeetingStatus,
          quorumMet: m.quorumMet,
          minutesSummary: m.minutesSummary ?? null,
          convenedByName: m.convenedBy.fullName,
          attendances: m.attendances.map((a) => ({
            id: a.id,
            memberId: a.memberId,
            memberName: a.member.memberName,
            councilRole: a.member.councilRole,
            status: a.status as AttendanceStatus,
            recordedAt: a.recordedAt,
          })),
          agendaItems: m.agendaItems.map((ag) => ({
            id: ag.id,
            itemOrder: ag.itemOrder,
            title: ag.title,
            description: ag.description ?? null,
            paperReference: ag.paperReference ?? null,
            policyId: ag.policyId ?? null,
            policyCode: ag.policy?.code ?? null,
            policyVersion: ag.policy?.version ?? null,
            policyStatus: ag.policy?.status ?? null,
            presenterName: ag.presenterName ?? null,
            status: ag.status as AgendaItemStatus,
          })),
          decisions: m.decisions.map(mapDecision),
        })),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to list governance meetings.",
        code: "MEETING_LIST_ERROR",
      };
    }
  },

  async scheduleMeeting(
    dto: {
      councilId: string;
      meetingCode: string;
      title: string;
      academicYearId?: string | null;
      scheduledAt: Date | string;
      location?: string;
    },
    actor: GovernanceActorContext
  ): Promise<Result<string>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return { success: false, error: "Only Principal or HOD may schedule council meetings.", code: "FORBIDDEN" };
      }
      const code = dto.meetingCode.trim().toUpperCase();
      if (code.length < 3 || dto.title.trim().length < 3) {
        return { success: false, error: "Meeting code and title are required.", code: "VALIDATION_ERROR" };
      }

      const meetingId = await prisma.$transaction(async (tx) => {
        const created = await tx.governanceMeeting.create({
          data: {
            councilId: dto.councilId,
            meetingCode: code,
            title: dto.title.trim(),
            academicYearId: dto.academicYearId || null,
            scheduledAt: new Date(dto.scheduledAt),
            location: dto.location?.trim() || null,
            status: "SCHEDULED",
            convenedById: actor.id,
          },
        });

        await tx.governanceAuditLog.create({
          data: {
            entityType: "MEETING",
            entityId: created.id,
            action: "SCHEDULED_MEETING",
            fromState: null,
            toState: "SCHEDULED",
            actorId: actor.id,
            actorRole: actor.role,
            justification: `Scheduled governance meeting ${code}: ${created.title}.`,
            meetingCode: code,
          },
        });

        return created.id;
      });

      return { success: true, data: meetingId };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to schedule meeting.",
        code: "MEETING_CREATE_ERROR",
      };
    }
  },

  async addAgendaItem(
    dto: {
      meetingId: string;
      title: string;
      description?: string;
      paperReference?: string;
      policyId?: string | null;
      presenterName?: string;
    },
    actor: GovernanceActorContext
  ): Promise<Result<string>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return { success: false, error: "Only Principal or HOD may add agenda items.", code: "FORBIDDEN" };
      }
      if (dto.title.trim().length < 3) {
        return { success: false, error: "Agenda item title is required.", code: "VALIDATION_ERROR" };
      }

      const itemId = await prisma.$transaction(async (tx) => {
        const meeting = await tx.governanceMeeting.findUniqueOrThrow({ where: { id: dto.meetingId } });
        const maxOrder = await tx.governanceAgendaItem.aggregate({
          where: { meetingId: dto.meetingId },
          _max: { itemOrder: true },
        });
        const nextOrder = (maxOrder._max.itemOrder ?? 0) + 1;

        const item = await tx.governanceAgendaItem.create({
          data: {
            meetingId: dto.meetingId,
            itemOrder: nextOrder,
            title: dto.title.trim(),
            description: dto.description?.trim() || null,
            paperReference: dto.paperReference?.trim() || null,
            policyId: dto.policyId || null,
            presenterName: dto.presenterName?.trim() || actor.fullName,
            status: "PENDING",
          },
        });

        // If a policy is attached and currently DRAFT or PROPOSED, advance it to UNDER_REVIEW
        if (dto.policyId) {
          const policy = await tx.academicPolicy.findUnique({ where: { id: dto.policyId } });
          if (policy && (policy.status === "DRAFT" || policy.status === "PROPOSED" || policy.status === "SUBMITTED")) {
            await tx.academicPolicy.update({
              where: { id: policy.id },
              data: {
                status: "UNDER_REVIEW",
                underReviewAt: new Date(),
                reviewedById: actor.id,
                reviewedAt: new Date(),
              },
            });
            await tx.academicPolicyAudit.create({
              data: {
                policyId: policy.id,
                action: "UNDER_REVIEW",
                fromStatus: policy.status,
                toStatus: "UNDER_REVIEW",
                actorId: actor.id,
                actorRole: actor.role,
                notes: `Placed on agenda of meeting ${meeting.meetingCode} (Item #${nextOrder}).`,
              },
            });
          }
        }

        await tx.governanceAuditLog.create({
          data: {
            entityType: "AGENDA_ITEM",
            entityId: item.id,
            action: "ADDED_AGENDA_ITEM",
            fromState: null,
            toState: "PENDING",
            actorId: actor.id,
            actorRole: actor.role,
            justification: `Added agenda item #${nextOrder} to ${meeting.meetingCode}: ${item.title}.`,
            meetingCode: meeting.meetingCode,
          },
        });

        return item.id;
      });

      return { success: true, data: itemId };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to add agenda item.",
        code: "AGENDA_CREATE_ERROR",
      };
    }
  },

  async recordMeetingAttendanceAndMinutes(
    dto: {
      meetingId: string;
      attendances: Array<{ memberId: string; status: AttendanceStatus }>;
      minutesSummary?: string;
      status?: MeetingStatus;
    },
    actor: GovernanceActorContext
  ): Promise<Result<void>> {
    try {
      if (actor.role !== "SYSTEM_ADMIN" && actor.role !== "ACADEMIC_ADMIN") {
        return { success: false, error: "Access denied.", code: "FORBIDDEN" };
      }

      await prisma.$transaction(async (tx) => {
        const meeting = await tx.governanceMeeting.findUniqueOrThrow({
          where: { id: dto.meetingId },
          include: { council: true },
        });

        for (const att of dto.attendances) {
          await tx.governanceMeetingAttendance.upsert({
            where: {
              meetingId_memberId: {
                meetingId: dto.meetingId,
                memberId: att.memberId,
              },
            },
            update: { status: att.status, recordedAt: new Date() },
            create: {
              meetingId: dto.meetingId,
              memberId: att.memberId,
              status: att.status,
            },
          });
        }

        const presentCount = await tx.governanceMeetingAttendance.count({
          where: { meetingId: dto.meetingId, status: "PRESENT" },
        });
        const quorumMet =
          meeting.council.quorumRequired !== null
            ? presentCount >= meeting.council.quorumRequired
            : presentCount > 0;

        await tx.governanceMeeting.update({
          where: { id: dto.meetingId },
          data: {
            quorumMet,
            minutesSummary:
              dto.minutesSummary !== undefined ? dto.minutesSummary.trim() : meeting.minutesSummary,
            status: dto.status ?? meeting.status,
          },
        });

        await tx.governanceAuditLog.create({
          data: {
            entityType: "MEETING",
            entityId: dto.meetingId,
            action: "RECORDED_ATTENDANCE_AND_MINUTES",
            fromState: meeting.status,
            toState: dto.status ?? meeting.status,
            actorId: actor.id,
            actorRole: actor.role,
            justification: `Recorded attendance (${presentCount} present, quorumMet=${quorumMet}) for ${meeting.meetingCode}.`,
            meetingCode: meeting.meetingCode,
          },
        });
      });

      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to record attendance and minutes.",
        code: "MEETING_UPDATE_ERROR",
      };
    }
  },

  async recordDecision(
    dto: {
      meetingId: string;
      agendaItemId?: string | null;
      policyId?: string | null;
      resolutionNumber: string;
      title: string;
      decisionSummary: string;
      outcome: DecisionOutcome;
      effectiveDate?: Date | string | null;
      votesFor?: number | null;
      votesAgainst?: number | null;
      votesAbstain?: number | null;
    },
    actor: GovernanceActorContext
  ): Promise<Result<GovernanceDecisionDTO>> {
    try {
      const resNo = dto.resolutionNumber.trim().toUpperCase();
      if (resNo.length < 4 || dto.title.trim().length < 3 || dto.decisionSummary.trim().length < 5) {
        return {
          success: false,
          error: "Resolution number, title, and decision summary (min 5 chars) are required.",
          code: "VALIDATION_ERROR",
        };
      }

      const meeting = await prisma.governanceMeeting.findUnique({
        where: { id: dto.meetingId },
        include: {
          council: { include: { members: { where: { isActive: true } } } },
          attendances: true,
        },
      });
      if (!meeting) {
        return { success: false, error: "Governance meeting not found.", code: "NOT_FOUND" };
      }

      // Authority check: Principal (SYSTEM_ADMIN) or designated Chairperson/Secretary of this council
      const isOfficer =
        actor.staffId &&
        meeting.council.members.some(
          (m) =>
            m.staffId === actor.staffId &&
            (m.councilRole === "CHAIRPERSON" || m.councilRole === "SECRETARY")
        );
      if (actor.role !== "SYSTEM_ADMIN" && !(actor.role === "ACADEMIC_ADMIN" && isOfficer)) {
        return {
          success: false,
          error:
            "Only the Principal (SYSTEM_ADMIN) or a designated Council Chairperson/Secretary may record formal governance decisions.",
          code: "FORBIDDEN",
        };
      }

      // Charter verification gate: Unverified prototype councils cannot produce official resolutions.
      // Principal authority must not silently bypass an unverified charter.
      if (!meeting.council.isVerifiedCharter) {
        return {
          success: false,
          error:
            "CHARTER_UNVERIFIED: Formal Academic Council decisions and official resolutions cannot be recorded while the council charter is unverified (isVerifiedCharter = false). Use provisional policy simulations for demo/testing, or verify the institutional charter first.",
          code: "CHARTER_UNVERIFIED",
        };
      }

      // Validate verified governance configuration (quorum & voting rule)
      if (meeting.council.votingRule === "UNCONFIGURED") {
        return {
          success: false,
          error:
            "GOVERNANCE_CONFIG_INCOMPLETE: Council votingRule must be configured (not UNCONFIGURED) before recording formal decisions.",
          code: "GOVERNANCE_CONFIG_INCOMPLETE",
        };
      }

      if (meeting.council.quorumRequired !== null && meeting.council.quorumRequired > 0) {
        const presentCount = meeting.attendances.filter((a) => a.status === "PRESENT").length;
        if (presentCount < meeting.council.quorumRequired) {
          return {
            success: false,
            error: `QUORUM_NOT_MET: Recorded PRESENT attendance (${presentCount}) is below the council quorum requirement (${meeting.council.quorumRequired}).`,
            code: "QUORUM_NOT_MET",
          };
        }
      }

      const decision = await prisma.$transaction(async (tx) => {
        const now = new Date();
        const created = await tx.governanceDecision.create({
          data: {
            councilId: meeting.councilId,
            meetingId: meeting.id,
            agendaItemId: dto.agendaItemId || null,
            policyId: dto.policyId || null,
            resolutionNumber: resNo,
            title: dto.title.trim(),
            decisionSummary: dto.decisionSummary.trim(),
            outcome: dto.outcome,
            decisionDate: now,
            effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
            votesFor: dto.votesFor ?? null,
            votesAgainst: dto.votesAgainst ?? null,
            votesAbstain: dto.votesAbstain ?? null,
            recordedById: actor.id,
            authorizedById: actor.role === "SYSTEM_ADMIN" ? actor.id : null,
            isLocked: true,
          },
          include: {
            council: { select: { id: true, name: true } },
            meeting: { select: { id: true, meetingCode: true } },
            policy: { select: { id: true, code: true, version: true } },
            recordedBy: { select: { id: true, fullName: true } },
            authorizedBy: { select: { id: true, fullName: true } },
          },
        });

        if (dto.agendaItemId) {
          await tx.governanceAgendaItem.update({
            where: { id: dto.agendaItemId },
            data: { status: "DECISION_RECORDED" },
          });
        }

        let linkedPolicyVersion: number | null = null;
        if (dto.policyId) {
          const policy = await tx.academicPolicy.findUnique({ where: { id: dto.policyId } });
          if (policy) {
            linkedPolicyVersion = policy.version;
            await tx.academicPolicy.update({
              where: { id: policy.id },
              data: {
                status: "DECISION_RECORDED",
                decisionRecordedAt: now,
                governanceDecisionId: created.id,
                resolutionReference: resNo,
              },
            });
            await tx.academicPolicyAudit.create({
              data: {
                policyId: policy.id,
                action: "DECISION_RECORDED",
                fromStatus: policy.status,
                toStatus: "DECISION_RECORDED",
                actorId: actor.id,
                actorRole: actor.role,
                notes: `Governance decision ${resNo} (${dto.outcome}) recorded in meeting ${meeting.meetingCode}: ${dto.decisionSummary.trim()}`,
              },
            });
          }
        }

        await tx.governanceAuditLog.create({
          data: {
            entityType: "DECISION",
            entityId: created.id,
            action: "RECORDED_DECISION",
            fromState: null,
            toState: dto.outcome,
            actorId: actor.id,
            actorRole: actor.role,
            justification: dto.decisionSummary.trim(),
            policyVersion: linkedPolicyVersion,
            meetingCode: meeting.meetingCode,
            resolutionReference: resNo,
          },
        });

        return created;
      });

      return { success: true, data: mapDecision(decision) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to record governance decision.",
        code: "DECISION_CREATE_ERROR",
      };
    }
  },

  async listDecisions(): Promise<Result<GovernanceDecisionDTO[]>> {
    try {
      const rows = await prisma.governanceDecision.findMany({
        orderBy: { decisionDate: "desc" },
        include: {
          council: { select: { id: true, name: true } },
          meeting: { select: { id: true, meetingCode: true } },
          policy: { select: { id: true, code: true, version: true } },
          recordedBy: { select: { id: true, fullName: true } },
          authorizedBy: { select: { id: true, fullName: true } },
        },
      });
      return { success: true, data: rows.map(mapDecision) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load resolution register.",
        code: "DECISION_LIST_ERROR",
      };
    }
  },

  async listGovernanceAudits(limit = 50): Promise<Result<GovernanceAuditLogDTO[]>> {
    try {
      const rows = await prisma.governanceAuditLog.findMany({
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          actor: { select: { id: true, fullName: true } },
        },
      });
      return {
        success: true,
        data: rows.map((r) => ({
          id: r.id,
          entityType: r.entityType,
          entityId: r.entityId,
          action: r.action,
          fromState: r.fromState ?? null,
          toState: r.toState ?? null,
          actorName: r.actor.fullName,
          actorRole: r.actorRole,
          justification: r.justification,
          policyVersion: r.policyVersion ?? null,
          meetingCode: r.meetingCode ?? null,
          resolutionReference: r.resolutionReference ?? null,
          createdAt: r.createdAt,
        })),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load governance audit log.",
        code: "AUDIT_LIST_ERROR",
      };
    }
  },
};
