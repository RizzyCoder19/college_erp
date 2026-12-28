export type AdmissionStage =
  | "ENQUIRY"
  | "CONTACTED"
  | "APPLICATION_STARTED"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "DECISION_PENDING"
  | "OFFERED"
  | "REJECTED"
  | "WITHDRAWN";

/** Strategic validation priorities. Programme eligibility is resolved from persisted status. */
export const PRIORITY_PROGRAMME_CODES = ["BSCIT", "BSCDS-AI", "BSCCS"] as const;

const ALLOWED_STAGE_TRANSITIONS: Record<AdmissionStage, AdmissionStage[]> = {
  ENQUIRY: ["CONTACTED", "APPLICATION_STARTED", "WITHDRAWN"],
  CONTACTED: ["APPLICATION_STARTED", "SUBMITTED", "WITHDRAWN"],
  APPLICATION_STARTED: ["SUBMITTED", "WITHDRAWN"],
  SUBMITTED: ["UNDER_REVIEW", "WITHDRAWN"],
  UNDER_REVIEW: ["DECISION_PENDING", "OFFERED", "REJECTED", "WITHDRAWN"],
  DECISION_PENDING: ["OFFERED", "REJECTED", "WITHDRAWN"],
  OFFERED: ["WITHDRAWN"],
  REJECTED: [],
  WITHDRAWN: [],
};


export function validateAdmissionStageTransition(
  fromStage: AdmissionStage,
  toStage: AdmissionStage
): { allowed: boolean; reason?: string } {
  if (fromStage === toStage) {
    return { allowed: false, reason: `Application is already in ${fromStage} stage.` };
  }
  const allowedNext = ALLOWED_STAGE_TRANSITIONS[fromStage] ?? [];
  if (!allowedNext.includes(toStage)) {
    return {
      allowed: false,
      reason: `Stage transition from ${fromStage} to ${toStage} is not permitted.`,
    };
  }
  return { allowed: true };
}

export interface DuplicateApplicantCandidate {
  id: string;
  fullName: string;
  normalizedEmail?: string | null;
  normalizedPhone?: string | null;
}

/**
 * Normalizes contact details and detects existing applicant matches before creating duplicates.
 */
export function normalizeContactEmail(email?: string | null): string | null {
  const cleaned = email?.trim().toLowerCase() ?? "";
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizeContactPhone(phone?: string | null): string | null {
  const digits = (phone ?? "").replace(/\D+/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits.length > 0 ? digits : null;
}

export function detectDuplicateAdmissionApplicant(
  input: { email?: string | null; phone?: string | null },
  existing: DuplicateApplicantCandidate[]
): { duplicate: boolean; matchedApplicantId?: string; matchedBy?: "EMAIL" | "PHONE" } {
  const normEmail = normalizeContactEmail(input.email);
  const normPhone = normalizeContactPhone(input.phone);

  for (const candidate of existing) {
    if (normEmail && candidate.normalizedEmail && normEmail === candidate.normalizedEmail) {
      return { duplicate: true, matchedApplicantId: candidate.id, matchedBy: "EMAIL" };
    }
    if (normPhone && candidate.normalizedPhone && normPhone === candidate.normalizedPhone) {
      return { duplicate: true, matchedApplicantId: candidate.id, matchedBy: "PHONE" };
    }
  }
  return { duplicate: false };
}

export interface ConversionReadinessInput {
  stage: AdmissionStage;
  programmeCode: string;
  documentsVerified: boolean;
  existingConvertedStudentId?: string | null;
  matchingActiveStudentId?: string | null;
}

/** Controlled conversion gate for an existing programme and application. */
export function validateAdmissionConversionReadiness(
  input: ConversionReadinessInput
): { ready: boolean; reason?: string; autoCreateFeeInvoice: false } {
  if (!input.programmeCode.trim()) {
    return {
      ready: false,
      reason: "A valid programme code is required for conversion.",
      autoCreateFeeInvoice: false,
    };
  }
  if (input.stage !== "OFFERED") {
    return {
      ready: false,
      reason: `Only OFFERED applications may be converted to Student/Enrolment (current stage: ${input.stage}).`,
      autoCreateFeeInvoice: false,
    };
  }
  if (!input.documentsVerified) {
    return {
      ready: false,
      reason: "Required admission documents must be verified before Student/Enrolment conversion.",
      autoCreateFeeInvoice: false,
    };
  }
  if (input.existingConvertedStudentId || input.matchingActiveStudentId) {
    return {
      ready: false,
      reason: "A converted or matching Student record already exists; duplicate student creation is blocked.",
      autoCreateFeeInvoice: false,
    };
  }
  return { ready: true, autoCreateFeeInvoice: false };
}
