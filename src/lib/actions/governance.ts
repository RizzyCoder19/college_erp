"use server";

import { requireAuth } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import {
  AttendanceStatus,
  CouncilRole,
  DecisionOutcome,
  GovernanceAuditLogDTO,
  GovernanceCouncilDTO,
  GovernanceDecisionDTO,
  GovernanceMeetingDTO,
  GovernanceRepository,
  MeetingStatus,
  VotingRule,
} from "@/lib/dal/governanceRepository";

export type {
  GovernanceCouncilDTO,
  GovernanceMeetingDTO,
  GovernanceDecisionDTO,
  GovernanceAuditLogDTO,
  VotingRule,
  CouncilRole,
  MeetingStatus,
  AttendanceStatus,
  DecisionOutcome,
};

async function requireGovernanceAccess(): Promise<
  Result<{ id: string; role: string; fullName: string; staffId?: string | null }>
> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return auth as Result<never>;

  const user = auth.data;
  if (user.role === "SYSTEM_ADMIN" || user.role === "ACADEMIC_ADMIN") {
    return {
      success: true,
      data: {
        id: user.id,
        role: user.role,
        fullName: user.fullName,
        staffId: user.staffId ?? null,
      },
    };
  }

  // Faculty may only access if explicitly appointed as an active council member
  if (user.role === "FACULTY_MEMBER") {
    const isMember = await GovernanceRepository.isAuthorizedCouncilMember(user.staffId);
    if (isMember) {
      return {
        success: true,
        data: {
          id: user.id,
          role: user.role,
          fullName: user.fullName,
          staffId: user.staffId ?? null,
        },
      };
    }
  }

  return {
    success: false,
    error: "Access denied. Confidential Academic Council governance records are restricted to authorized governance roles.",
    code: "FORBIDDEN",
  };
}

export async function getGovernanceWorkspaceAction(): Promise<
  Result<{
    councils: GovernanceCouncilDTO[];
    meetings: GovernanceMeetingDTO[];
    decisions: GovernanceDecisionDTO[];
    audits: GovernanceAuditLogDTO[];
  }>
> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;

  if (guard.data.role === "SYSTEM_ADMIN" || guard.data.role === "ACADEMIC_ADMIN") {
    await GovernanceRepository.ensurePrototypeCouncilSeeded(guard.data);
  }

  const [councilsRes, meetingsRes, decisionsRes, auditsRes] = await Promise.all([
    GovernanceRepository.listCouncils(),
    GovernanceRepository.listMeetings(),
    GovernanceRepository.listDecisions(),
    GovernanceRepository.listGovernanceAudits(40),
  ]);

  if (!councilsRes.success) return councilsRes as Result<never>;
  if (!meetingsRes.success) return meetingsRes as Result<never>;
  if (!decisionsRes.success) return decisionsRes as Result<never>;
  if (!auditsRes.success) return auditsRes as Result<never>;

  return {
    success: true,
    data: {
      councils: councilsRes.data ?? [],
      meetings: meetingsRes.data ?? [],
      decisions: decisionsRes.data ?? [],
      audits: auditsRes.data ?? [],
    },
  };
}

export async function updateCouncilConfigAction(
  councilId: string,
  dto: {
    name?: string;
    description?: string | null;
    quorumRequired?: number | null;
    votingRule?: VotingRule;
    allowPrincipalRatification?: boolean;
    isVerifiedCharter?: boolean;
    justification: string;
  }
): Promise<Result<void>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.updateCouncilConfig(councilId, dto, guard.data);
}

export async function addCouncilMemberAction(dto: {
  councilId: string;
  staffId?: string | null;
  memberName: string;
  designation: string;
  councilRole: CouncilRole;
  responsibilities?: string;
  canVote?: boolean;
  justification: string;
}): Promise<Result<string>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.addCouncilMember(dto, guard.data);
}

export async function scheduleGovernanceMeetingAction(dto: {
  councilId: string;
  meetingCode: string;
  title: string;
  academicYearId?: string | null;
  scheduledAt: Date | string;
  location?: string;
}): Promise<Result<string>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.scheduleMeeting(dto, guard.data);
}

export async function addGovernanceAgendaItemAction(dto: {
  meetingId: string;
  title: string;
  description?: string;
  paperReference?: string;
  policyId?: string | null;
  presenterName?: string;
}): Promise<Result<string>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.addAgendaItem(dto, guard.data);
}

export async function recordMeetingAttendanceAndMinutesAction(dto: {
  meetingId: string;
  attendances: Array<{ memberId: string; status: AttendanceStatus }>;
  minutesSummary?: string;
  status?: MeetingStatus;
}): Promise<Result<void>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.recordMeetingAttendanceAndMinutes(dto, guard.data);
}

export async function recordGovernanceDecisionAction(dto: {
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
}): Promise<Result<GovernanceDecisionDTO>> {
  const guard = await requireGovernanceAccess();
  if (!guard.success || !guard.data) return guard as Result<never>;
  return GovernanceRepository.recordDecision(dto, guard.data);
}
