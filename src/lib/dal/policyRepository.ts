import prisma from "@/lib/db";
import { Result } from "./types";
import {
  DEFAULT_COMPILATION_POLICY,
  ResultCompilationPolicy,
} from "@/lib/services/resultCompilationService";

export type PolicyCategory =
  | "EXAMINATION_COMPILATION"
  | "ATKT_PROGRESSION"
  | "ATTENDANCE_ELIGIBILITY"
  | "GRADING_SCALE"
  | "GENERAL";

export type PolicyStatus =
  | "DRAFT"
  | "PROPOSED"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "DECISION_RECORDED"
  | "PROVISIONAL"
  | "APPROVED"
  | "REJECTED"
  | "SUPERSEDED";

export interface AcademicPolicyConfig extends ResultCompilationPolicy {
  minTheoryAttendancePct?: number;
  minPracticalAttendancePct?: number;
}

export interface AcademicPolicyAuditDTO {
  id: string;
  policyId: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  notes: string;
  snapshotJson: string | null;
  createdAt: Date;
}

export interface AcademicPolicyDTO {
  id: string;
  code: string;
  title: string;
  category: PolicyCategory;
  version: number;
  status: PolicyStatus;
  isPrototype: boolean;
  academicYearId: string | null;
  academicYearCode: string | null;
  academicYearName: string | null;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  description: string | null;
  config: AcademicPolicyConfig;
  proposedById: string;
  proposedByName: string;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  ratifiedById: string | null;
  ratifiedByName: string | null;
  ratifiedAt: Date | null;
  submittedAt: Date | null;
  underReviewAt: Date | null;
  decisionRecordedAt: Date | null;
  governanceDecisionId: string | null;
  resolutionReference: string | null;
  supersededById: string | null;
  rationale: string | null;
  createdAt: Date;
  updatedAt: Date;
  audits: AcademicPolicyAuditDTO[];
}

export interface CreateAcademicPolicyDTO {
  code: string;
  title: string;
  category: PolicyCategory;
  academicYearId?: string | null;
  effectiveFrom?: Date | string | null;
  effectiveTo?: Date | string | null;
  description?: string | null;
  rationale?: string | null;
  isPrototype?: boolean;
  initialStatus?: "DRAFT" | "PROPOSED" | "PROVISIONAL";
  config: Partial<AcademicPolicyConfig>;
}

export interface UpdateAcademicPolicyDTO {
  title?: string;
  academicYearId?: string | null;
  effectiveFrom?: Date | string | null;
  effectiveTo?: Date | string | null;
  description?: string | null;
  rationale?: string | null;
  config?: Partial<AcademicPolicyConfig>;
}

export interface PolicyActorContext {
  id: string;
  role: string;
  fullName: string;
}

const VALID_CATEGORIES = new Set<string>([
  "EXAMINATION_COMPILATION",
  "ATKT_PROGRESSION",
  "ATTENDANCE_ELIGIBILITY",
  "GRADING_SCALE",
  "GENERAL",
]);

function parsePolicyConfig(raw: string, fallbackVersion: string): AcademicPolicyConfig {
  try {
    const parsed = JSON.parse(raw) as Partial<AcademicPolicyConfig>;
    return {
      separatePassingHeads: Boolean(parsed.separatePassingHeads ?? DEFAULT_COMPILATION_POLICY.separatePassingHeads),
      componentWeightsEnabled: Boolean(parsed.componentWeightsEnabled ?? DEFAULT_COMPILATION_POLICY.componentWeightsEnabled),
      atktMaxFailedSubjects:
        typeof parsed.atktMaxFailedSubjects === "number" && Number.isFinite(parsed.atktMaxFailedSubjects)
          ? Math.max(0, Math.floor(parsed.atktMaxFailedSubjects))
          : DEFAULT_COMPILATION_POLICY.atktMaxFailedSubjects,
      publicationAuthorityRole:
        parsed.publicationAuthorityRole === "SYSTEM_ADMIN" ||
        parsed.publicationAuthorityRole === "SYSTEM_ADMIN_ONLY" ||
        parsed.publicationAuthorityRole === "ACADEMIC_ADMIN" ||
        parsed.publicationAuthorityRole === "ALL_AUTHORIZED"
          ? parsed.publicationAuthorityRole
          : DEFAULT_COMPILATION_POLICY.publicationAuthorityRole,
      cumulativeCgpaEnabled: Boolean(parsed.cumulativeCgpaEnabled ?? DEFAULT_COMPILATION_POLICY.cumulativeCgpaEnabled),
      graceMarksRule:
        parsed.graceMarksRule === "ORDINANCE_5042" || parsed.graceMarksRule === "POLICY_MANUAL" || parsed.graceMarksRule === "NONE"
          ? parsed.graceMarksRule
          : "NONE",
      graceMarksParam:
        typeof parsed.graceMarksParam === "number" && Number.isFinite(parsed.graceMarksParam)
          ? Math.max(0, Math.min(25, parsed.graceMarksParam))
          : 0,
      minTheoryAttendancePct:
        typeof parsed.minTheoryAttendancePct === "number" && Number.isFinite(parsed.minTheoryAttendancePct)
          ? Math.max(0, Math.min(100, parsed.minTheoryAttendancePct))
          : 75,
      minPracticalAttendancePct:
        typeof parsed.minPracticalAttendancePct === "number" && Number.isFinite(parsed.minPracticalAttendancePct)
          ? Math.max(0, Math.min(100, parsed.minPracticalAttendancePct))
          : 85,
      policyVersion: parsed.policyVersion?.trim() || fallbackVersion,
      ...(Array.isArray(parsed.gradeScale) ? { gradeScale: parsed.gradeScale } : {}),
    };
  } catch {
    return {
      ...DEFAULT_COMPILATION_POLICY,
      minTheoryAttendancePct: 75,
      minPracticalAttendancePct: 85,
      policyVersion: fallbackVersion,
    };
  }
}

function normalizeConfigInput(
  input: Partial<AcademicPolicyConfig>,
  code: string,
  version: number,
  isPrototype: boolean
): AcademicPolicyConfig {
  const defaultVer = isPrototype ? `UNRATIFIED-${code}-V${version}` : `${code}-V${version}`;
  return {
    separatePassingHeads: Boolean(input.separatePassingHeads ?? false),
    componentWeightsEnabled: Boolean(input.componentWeightsEnabled ?? false),
    atktMaxFailedSubjects:
      typeof input.atktMaxFailedSubjects === "number" && Number.isFinite(input.atktMaxFailedSubjects)
        ? Math.max(0, Math.min(10, Math.floor(input.atktMaxFailedSubjects)))
        : 2,
    publicationAuthorityRole:
      input.publicationAuthorityRole === "SYSTEM_ADMIN" ||
      input.publicationAuthorityRole === "SYSTEM_ADMIN_ONLY" ||
      input.publicationAuthorityRole === "ACADEMIC_ADMIN"
        ? input.publicationAuthorityRole
        : "ALL_AUTHORIZED",
    cumulativeCgpaEnabled: Boolean(input.cumulativeCgpaEnabled ?? true),
    graceMarksRule:
      input.graceMarksRule === "ORDINANCE_5042" || input.graceMarksRule === "POLICY_MANUAL"
        ? input.graceMarksRule
        : "NONE",
    graceMarksParam:
      typeof input.graceMarksParam === "number" && Number.isFinite(input.graceMarksParam)
        ? Math.max(0, Math.min(25, input.graceMarksParam))
        : 0,
    minTheoryAttendancePct:
      typeof input.minTheoryAttendancePct === "number" && Number.isFinite(input.minTheoryAttendancePct)
        ? Math.max(0, Math.min(100, input.minTheoryAttendancePct))
        : 75,
    minPracticalAttendancePct:
      typeof input.minPracticalAttendancePct === "number" && Number.isFinite(input.minPracticalAttendancePct)
        ? Math.max(0, Math.min(100, input.minPracticalAttendancePct))
        : 85,
    policyVersion: input.policyVersion?.trim() || defaultVer,
    ...(Array.isArray(input.gradeScale) ? { gradeScale: input.gradeScale } : {}),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPolicyRecord(row: any): AcademicPolicyDTO {
  const fallbackVer = row.isPrototype ? `UNRATIFIED-${row.code}-V${row.version}` : `${row.code}-V${row.version}`;
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    category: row.category as PolicyCategory,
    version: row.version,
    status: row.status as PolicyStatus,
    isPrototype: Boolean(row.isPrototype),
    academicYearId: row.academicYearId ?? null,
    academicYearCode: row.academicYear?.code ?? null,
    academicYearName: row.academicYear?.name ?? null,
    effectiveFrom: row.effectiveFrom ?? null,
    effectiveTo: row.effectiveTo ?? null,
    description: row.description ?? null,
    config: parsePolicyConfig(row.configJson, fallbackVer),
    proposedById: row.proposedById,
    proposedByName: row.proposedBy?.fullName ?? "Unknown",
    reviewedById: row.reviewedById ?? null,
    reviewedByName: row.reviewedBy?.fullName ?? null,
    reviewedAt: row.reviewedAt ?? null,
    ratifiedById: row.ratifiedById ?? null,
    ratifiedByName: row.ratifiedBy?.fullName ?? null,
    ratifiedAt: row.ratifiedAt ?? null,
    submittedAt: row.submittedAt ?? null,
    underReviewAt: row.underReviewAt ?? null,
    decisionRecordedAt: row.decisionRecordedAt ?? null,
    governanceDecisionId: row.governanceDecisionId ?? null,
    resolutionReference: row.resolutionReference ?? null,
    supersededById: row.supersededById ?? null,
    rationale: row.rationale ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    audits: Array.isArray(row.audits)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
      row.audits.map((a: any) => ({
        id: a.id,
        policyId: a.policyId,
        action: a.action,
        fromStatus: a.fromStatus ?? null,
        toStatus: a.toStatus,
        actorId: a.actorId,
        actorName: a.actor?.fullName ?? "System",
        actorEmail: a.actor?.email ?? "",
        actorRole: a.actorRole,
        notes: a.notes,
        snapshotJson: a.snapshotJson ?? null,
        createdAt: a.createdAt,
      }))
      : [],
  };
}

const POLICY_INCLUDE = {
  academicYear: { select: { id: true, code: true, name: true } },
  proposedBy: { select: { id: true, fullName: true } },
  reviewedBy: { select: { id: true, fullName: true } },
  ratifiedBy: { select: { id: true, fullName: true } },
  audits: {
    orderBy: { createdAt: "desc" as const },
    include: {
      actor: { select: { id: true, fullName: true, email: true } },
    },
  },
};

export const PolicyRepository = {
  async listPolicies(filters?: {
    category?: string;
    status?: string;
    academicYearId?: string;
    search?: string;
  }): Promise<Result<AcademicPolicyDTO[]>> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const where: any = {};
      if (filters?.category && filters.category !== "ALL") {
        where.category = filters.category;
      }
      if (filters?.status && filters.status !== "ALL") {
        where.status = filters.status;
      }
      if (filters?.academicYearId && filters.academicYearId !== "ALL") {
        where.academicYearId = filters.academicYearId;
      }
      if (filters?.search && filters.search.trim().length > 0) {
        const q = filters.search.trim();
        where.OR = [
          { code: { contains: q } },
          { title: { contains: q } },
          { description: { contains: q } },
        ];
      }

      const rows = await prisma.academicPolicy.findMany({
        where,
        include: POLICY_INCLUDE,
        orderBy: [{ updatedAt: "desc" }, { version: "desc" }],
      });

      return { success: true, data: rows.map(mapPolicyRecord) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to list academic policies.",
        code: "POLICY_LIST_ERROR",
      };
    }
  },

  async getPolicyById(id: string): Promise<Result<AcademicPolicyDTO>> {
    try {
      const row = await prisma.academicPolicy.findUnique({
        where: { id },
        include: POLICY_INCLUDE,
      });
      if (!row) {
        return { success: false, error: "Academic policy not found.", code: "NOT_FOUND" };
      }
      return { success: true, data: mapPolicyRecord(row) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to fetch academic policy.",
        code: "POLICY_READ_ERROR",
      };
    }
  },

  /**
   * Returns a formally ratified (APPROVED, isPrototype === false) policy for the given category
   * and optional academic year. Returns null if no ratified policy is active.
   */
  async getActiveOfficialPolicy(
    category: PolicyCategory,
    academicYearId?: string | null
  ): Promise<AcademicPolicyDTO | null> {
    const now = new Date();
    const candidates = await prisma.academicPolicy.findMany({
      where: {
        category,
        status: "APPROVED",
        isPrototype: false,
        OR: academicYearId
          ? [{ academicYearId }, { academicYearId: null }]
          : [{ academicYearId: null }],
      },
      include: POLICY_INCLUDE,
      orderBy: [{ ratifiedAt: "desc" }, { version: "desc" }],
    });

    const valid = candidates.filter((p) => {
      if (p.effectiveFrom && p.effectiveFrom > now) return false;
      if (p.effectiveTo && p.effectiveTo < now) return false;
      return true;
    });

    if (valid.length === 0) return null;
    // Prefer academicYearId-specific policy over institution-wide null
    const exactMatch = academicYearId ? valid.find((p) => p.academicYearId === academicYearId) : null;
    return mapPolicyRecord(exactMatch ?? valid[0]);
  },

  /**
   * Returns an official policy if ratified, otherwise the latest PROVISIONAL prototype policy
   * for simulation/preview purposes ONLY.
   */
  async getSimulationPolicy(
    category: PolicyCategory,
    academicYearId?: string | null
  ): Promise<AcademicPolicyDTO | null> {
    const official = await this.getActiveOfficialPolicy(category, academicYearId);
    if (official) return official;

    const provisional = await prisma.academicPolicy.findFirst({
      where: {
        category,
        status: "PROVISIONAL",
        OR: academicYearId
          ? [{ academicYearId }, { academicYearId: null }]
          : undefined,
      },
      include: POLICY_INCLUDE,
      orderBy: [{ updatedAt: "desc" }, { version: "desc" }],
    });

    return provisional ? mapPolicyRecord(provisional) : null;
  },

  async createPolicy(
    dto: CreateAcademicPolicyDTO,
    actor: PolicyActorContext
  ): Promise<Result<AcademicPolicyDTO>> {
    try {
      const code = dto.code.trim().toUpperCase().replace(/\s+/g, "-");
      const title = dto.title.trim();
      if (code.length < 3 || title.length < 3) {
        return {
          success: false,
          error: "Policy code and title must each be at least 3 characters.",
          code: "VALIDATION_ERROR",
        };
      }
      if (!VALID_CATEGORIES.has(dto.category)) {
        return {
          success: false,
          error: `Invalid policy category '${dto.category}'.`,
          code: "VALIDATION_ERROR",
        };
      }

      const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : null;
      const effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
      if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
        return {
          success: false,
          error: "Effective end date cannot be earlier than effective start date.",
          code: "VALIDATION_ERROR",
        };
      }

      const isPrototype = dto.isPrototype ?? true;
      const initialStatus: PolicyStatus =
        isPrototype && dto.initialStatus === "PROVISIONAL"
          ? "PROVISIONAL"
          : dto.initialStatus === "DRAFT"
            ? "DRAFT"
            : "PROPOSED";

      const created = await prisma.$transaction(async (tx) => {
        const latest = await tx.academicPolicy.findFirst({
          where: { code },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        const nextVersion = (latest?.version ?? 0) + 1;
        const normalizedConfig = normalizeConfigInput(dto.config, code, nextVersion, isPrototype);

        const policy = await tx.academicPolicy.create({
          data: {
            code,
            title,
            category: dto.category,
            version: nextVersion,
            status: initialStatus,
            isPrototype,
            academicYearId: dto.academicYearId || null,
            effectiveFrom,
            effectiveTo,
            description: dto.description?.trim() || null,
            rationale: dto.rationale?.trim() || null,
            configJson: JSON.stringify(normalizedConfig),
            proposedById: actor.id,
          },
        });

        await tx.academicPolicyAudit.create({
          data: {
            policyId: policy.id,
            action: "CREATED",
            fromStatus: null,
            toStatus: initialStatus,
            actorId: actor.id,
            actorRole: actor.role,
            notes: `Created ${isPrototype ? "UNRATIFIED-PROTOTYPE " : ""}policy ${code} v${nextVersion} (${initialStatus}).`,
            snapshotJson: JSON.stringify(normalizedConfig),
          },
        });

        return tx.academicPolicy.findUniqueOrThrow({
          where: { id: policy.id },
          include: POLICY_INCLUDE,
        });
      });

      return { success: true, data: mapPolicyRecord(created) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to create academic policy.",
        code: "POLICY_CREATE_ERROR",
      };
    }
  },

  async updateDraftPolicy(
    id: string,
    dto: UpdateAcademicPolicyDTO,
    actor: PolicyActorContext
  ): Promise<Result<AcademicPolicyDTO>> {
    try {
      const existing = await prisma.academicPolicy.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Academic policy not found.", code: "NOT_FOUND" };
      }
      if (
        existing.status !== "DRAFT" &&
        existing.status !== "PROPOSED" &&
        existing.status !== "PROVISIONAL"
      ) {
        return {
          success: false,
          error: `Policy in status '${existing.status}' is immutable. Create a new version instead.`,
          code: "POLICY_IMMUTABLE",
        };
      }

      const effectiveFrom =
        dto.effectiveFrom !== undefined
          ? dto.effectiveFrom
            ? new Date(dto.effectiveFrom)
            : null
          : existing.effectiveFrom;
      const effectiveTo =
        dto.effectiveTo !== undefined
          ? dto.effectiveTo
            ? new Date(dto.effectiveTo)
            : null
          : existing.effectiveTo;

      if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
        return {
          success: false,
          error: "Effective end date cannot be earlier than effective start date.",
          code: "VALIDATION_ERROR",
        };
      }

      const currentConfig = parsePolicyConfig(existing.configJson, existing.code);
      const mergedConfig = dto.config
        ? normalizeConfigInput(
          { ...currentConfig, ...dto.config },
          existing.code,
          existing.version,
          existing.isPrototype
        )
        : currentConfig;

      const updated = await prisma.$transaction(async (tx) => {
        await tx.academicPolicy.update({
          where: { id },
          data: {
            title: dto.title !== undefined ? dto.title.trim() : existing.title,
            academicYearId:
              dto.academicYearId !== undefined ? dto.academicYearId || null : existing.academicYearId,
            effectiveFrom,
            effectiveTo,
            description:
              dto.description !== undefined ? dto.description?.trim() || null : existing.description,
            rationale: dto.rationale !== undefined ? dto.rationale?.trim() || null : existing.rationale,
            configJson: JSON.stringify(mergedConfig),
          },
        });

        await tx.academicPolicyAudit.create({
          data: {
            policyId: id,
            action: "UPDATED",
            fromStatus: existing.status,
            toStatus: existing.status,
            actorId: actor.id,
            actorRole: actor.role,
            notes: `Updated draft configuration for ${existing.code} v${existing.version}.`,
            snapshotJson: JSON.stringify(mergedConfig),
          },
        });

        return tx.academicPolicy.findUniqueOrThrow({
          where: { id },
          include: POLICY_INCLUDE,
        });
      });

      return { success: true, data: mapPolicyRecord(updated) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to update academic policy.",
        code: "POLICY_UPDATE_ERROR",
      };
    }
  },

  async transitionPolicyStatus(
    id: string,
    targetStatus: PolicyStatus,
    notes: string,
    actor: PolicyActorContext,
    options?: {
      ratifyAsOfficial?: boolean;
      governanceDecisionId?: string;
      effectiveFrom?: Date | string;
    }
  ): Promise<Result<AcademicPolicyDTO>> {
    try {
      const cleanNotes = notes.trim();
      if (cleanNotes.length < 5) {
        return {
          success: false,
          error: "Governance transition requires a rationale/notes entry of at least 5 characters.",
          code: "VALIDATION_ERROR",
        };
      }

      const existing = await prisma.academicPolicy.findUnique({ where: { id } });
      if (!existing) {
        return { success: false, error: "Academic policy not found.", code: "NOT_FOUND" };
      }

      const fromStatus = existing.status as PolicyStatus;
      if (fromStatus === targetStatus) {
        return {
          success: false,
          error: `Policy is already in '${targetStatus}' state.`,
          code: "INVALID_TRANSITION",
        };
      }

      // Authority check: Only SYSTEM_ADMIN (Principal) may ratify (APPROVED), REJECT, or SUPERSEDE
      if (
        (targetStatus === "APPROVED" || targetStatus === "REJECTED" || targetStatus === "SUPERSEDED") &&
        actor.role !== "SYSTEM_ADMIN"
      ) {
        return {
          success: false,
          error: "Only the Principal (SYSTEM_ADMIN) may formally ratify, reject, or supersede institutional policies.",
          code: "FORBIDDEN",
        };
      }

      // Transition validation supporting full institutional review lifecycle
      const allowedTransitions: Record<PolicyStatus, PolicyStatus[]> = {
        DRAFT: ["SUBMITTED", "PROPOSED", "PROVISIONAL"],
        PROPOSED: ["SUBMITTED", "UNDER_REVIEW", "PROVISIONAL", "REJECTED"],
        SUBMITTED: ["UNDER_REVIEW", "PROVISIONAL", "REJECTED"],
        UNDER_REVIEW: ["DECISION_RECORDED", "PROVISIONAL", "REJECTED"],
        DECISION_RECORDED: ["APPROVED", "REJECTED"],
        PROVISIONAL: ["SUBMITTED", "UNDER_REVIEW", "DECISION_RECORDED", "REJECTED", "SUPERSEDED"],
        APPROVED: ["SUPERSEDED"],
        REJECTED: [],
        SUPERSEDED: [],
      };

      if (!allowedTransitions[fromStatus].includes(targetStatus)) {
        return {
          success: false,
          error: `Invalid policy lifecycle transition: ${fromStatus} -> ${targetStatus}.`,
          code: "INVALID_TRANSITION",
        };
      }

      // CRITICAL GOVERNANCE GATE: Official ratification requires:
      // 1. Explicit ratifyAsOfficial confirmation
      // 2. Valid GovernanceDecision (outcome === "APPROVED", resolutionNumber, decisionDate)
      // 3. Valid effectiveFrom date
      const linkedDecisionId = options?.governanceDecisionId || existing.governanceDecisionId;
      let linkedResolutionRef = existing.resolutionReference;
      let effectiveFromDate = options?.effectiveFrom
        ? new Date(options.effectiveFrom)
        : existing.effectiveFrom;

      if (targetStatus === "APPROVED") {
        if (options?.ratifyAsOfficial !== true) {
          return {
            success: false,
            error: "Formal Academic Council ratification must be explicitly confirmed (ratifyAsOfficial: true).",
            code: "RATIFICATION_CONFIRMATION_REQUIRED",
          };
        }

        if (!linkedDecisionId) {
          return {
            success: false,
            error:
              "GOVERNANCE_DECISION_REQUIRED: A policy cannot be officially ratified without a recorded Academic Council GovernanceDecision.",
            code: "GOVERNANCE_DECISION_REQUIRED",
          };
        }

        const decision = await prisma.governanceDecision.findUnique({
          where: { id: linkedDecisionId },
          include: { council: true, meeting: true },
        });

        if (!decision || decision.outcome !== "APPROVED") {
          return {
            success: false,
            error:
              "GOVERNANCE_DECISION_REQUIRED: Linked GovernanceDecision must exist and carry outcome 'APPROVED'.",
            code: "GOVERNANCE_DECISION_REQUIRED",
          };
        }

        if (!decision.council?.isVerifiedCharter) {
          return {
            success: false,
            error:
              "CHARTER_UNVERIFIED: Official policy ratification is blocked because the linked governance council charter is unverified (isVerifiedCharter = false).",
            code: "CHARTER_UNVERIFIED",
          };
        }

        if (!effectiveFromDate) {
          effectiveFromDate = decision.effectiveDate ?? null;
        }
        if (!effectiveFromDate) {
          return {
            success: false,
            error:
              "EFFECTIVE_DATE_REQUIRED: Official policy ratification requires a valid effectiveFrom date.",
            code: "EFFECTIVE_DATE_REQUIRED",
          };
        }

        linkedResolutionRef = decision.resolutionNumber;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const now = new Date();
        let nextIsPrototype = existing.isPrototype;
        let nextConfigJson = existing.configJson;

        if (targetStatus === "APPROVED") {
          nextIsPrototype = false;
          const parsedCfg = parsePolicyConfig(existing.configJson, `${existing.code}-V${existing.version}`);
          if (parsedCfg.policyVersion?.startsWith("UNRATIFIED")) {
            parsedCfg.policyVersion = `${existing.code}-V${existing.version}-RATIFIED`;
          }
          nextConfigJson = JSON.stringify(parsedCfg);

          // Supersede any previously APPROVED policy in the same category & academicYearId scope
          const priorApproved = await tx.academicPolicy.findMany({
            where: {
              id: { not: id },
              category: existing.category,
              status: "APPROVED",
              academicYearId: existing.academicYearId,
            },
          });

          for (const prior of priorApproved) {
            await tx.academicPolicy.update({
              where: { id: prior.id },
              data: {
                status: "SUPERSEDED",
                supersededById: id,
              },
            });
            await tx.academicPolicyAudit.create({
              data: {
                policyId: prior.id,
                action: "SUPERSEDED",
                fromStatus: "APPROVED",
                toStatus: "SUPERSEDED",
                actorId: actor.id,
                actorRole: actor.role,
                notes: `Automatically superseded by ratified policy ${existing.code} v${existing.version} (Resolution ${linkedResolutionRef}).`,
              },
            });
          }
        }

        await tx.academicPolicy.update({
          where: { id },
          data: {
            status: targetStatus,
            isPrototype: nextIsPrototype,
            configJson: nextConfigJson,
            effectiveFrom: effectiveFromDate,
            governanceDecisionId: linkedDecisionId,
            resolutionReference: linkedResolutionRef,
            submittedAt: targetStatus === "SUBMITTED" ? now : existing.submittedAt,
            underReviewAt: targetStatus === "UNDER_REVIEW" ? now : existing.underReviewAt,
            decisionRecordedAt: targetStatus === "DECISION_RECORDED" ? now : existing.decisionRecordedAt,
            reviewedById:
              targetStatus === "PROVISIONAL" || targetStatus === "UNDER_REVIEW"
                ? actor.id
                : existing.reviewedById,
            reviewedAt:
              targetStatus === "PROVISIONAL" || targetStatus === "UNDER_REVIEW" ? now : existing.reviewedAt,
            ratifiedById: targetStatus === "APPROVED" ? actor.id : existing.ratifiedById,
            ratifiedAt: targetStatus === "APPROVED" ? now : existing.ratifiedAt,
          },
        });

        const auditAction =
          targetStatus === "PROVISIONAL"
            ? "MARKED_PROVISIONAL"
            : targetStatus === "APPROVED"
              ? "RATIFIED"
              : targetStatus;

        await tx.academicPolicyAudit.create({
          data: {
            policyId: id,
            action: auditAction,
            fromStatus,
            toStatus: targetStatus,
            actorId: actor.id,
            actorRole: actor.role,
            notes: linkedResolutionRef ? `${cleanNotes} [Resolution: ${linkedResolutionRef}]` : cleanNotes,
            snapshotJson: nextConfigJson,
          },
        });

        await tx.governanceAuditLog.create({
          data: {
            entityType: "POLICY",
            entityId: id,
            action: auditAction,
            fromState: fromStatus,
            toState: targetStatus,
            actorId: actor.id,
            actorRole: actor.role,
            justification: cleanNotes,
            policyVersion: existing.version,
            resolutionReference: linkedResolutionRef,
          },
        });

        return tx.academicPolicy.findUniqueOrThrow({
          where: { id },
          include: POLICY_INCLUDE,
        });
      });

      return { success: true, data: mapPolicyRecord(updated) };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to transition policy status.",
        code: "POLICY_TRANSITION_ERROR",
      };
    }
  },

  async logSimulationAudit(
    policyId: string,
    notes: string,
    actor: PolicyActorContext
  ): Promise<Result<void>> {
    try {
      const policy = await prisma.academicPolicy.findUnique({ where: { id: policyId } });
      if (!policy) {
        return { success: false, error: "Policy not found.", code: "NOT_FOUND" };
      }
      await prisma.academicPolicyAudit.create({
        data: {
          policyId,
          action: "SIMULATED",
          fromStatus: policy.status,
          toStatus: policy.status,
          actorId: actor.id,
          actorRole: actor.role,
          notes: notes.trim() || "Ran provisional policy simulation.",
          snapshotJson: policy.configJson,
        },
      });
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to log simulation audit.",
        code: "POLICY_AUDIT_ERROR",
      };
    }
  },

  async ensurePrototypeTemplateSeeded(actorId: string): Promise<void> {
    const count = await prisma.academicPolicy.count();
    if (count > 0) return;

    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true },
      select: { id: true },
    });

    await this.createPolicy(
      {
        code: "EXAM-COMP-PROTOTYPE",
        title: "UNRATIFIED-PROTOTYPE Examination & ATKT Policy Profile",
        category: "EXAMINATION_COMPILATION",
        academicYearId: currentYear?.id ?? null,
        description:
          "Explicitly unratified prototype regulation template for demonstrating grading, SGPA, ATKT progression, and simulation workflows pending formal Academic Council approval.",
        rationale:
          "Initial prototype baseline seeded for institutional ERP demonstration; cannot authorize official result publication until ratified.",
        isPrototype: true,
        initialStatus: "PROVISIONAL",
        config: {
          ...DEFAULT_COMPILATION_POLICY,
          minTheoryAttendancePct: 75,
          minPracticalAttendancePct: 85,
          policyVersion: "UNRATIFIED-PROTOTYPE-V1",
        },
      },
      { id: actorId, role: "SYSTEM_ADMIN", fullName: "System Bootstrap" }
    );
  },
};
