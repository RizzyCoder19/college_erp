"use server";

import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import {
  AcademicPolicyConfig,
  AcademicPolicyDTO,
  CreateAcademicPolicyDTO,
  PolicyCategory,
  PolicyRepository,
  PolicyStatus,
  UpdateAcademicPolicyDTO,
} from "@/lib/dal/policyRepository";
import { ExamRepository } from "@/lib/dal/examRepository";

export type {
  AcademicPolicyDTO,
  AcademicPolicyConfig,
  CreateAcademicPolicyDTO,
  UpdateAcademicPolicyDTO,
  PolicyCategory,
  PolicyStatus,
};

export async function listAcademicPoliciesAction(filters?: {
  category?: string;
  status?: string;
  academicYearId?: string;
  search?: string;
}): Promise<Result<AcademicPolicyDTO[]>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return auth as Result<never>;

  const role = auth.data.role;
  if (role === "STUDENT_VIEWER") {
    return {
      success: false,
      error: "Access denied. Internal Academic Council policy drafts are restricted to institutional staff.",
      code: "FORBIDDEN",
    };
  }

  // Bootstrap the unratified prototype template if registry is empty and caller is admin
  if (role === "SYSTEM_ADMIN" || role === "ACADEMIC_ADMIN") {
    await PolicyRepository.ensurePrototypeTemplateSeeded(auth.data.id);
  }

  const res = await PolicyRepository.listPolicies(filters);
  if (!res.success || !res.data) return res;

  // Faculty may only view PROVISIONAL or APPROVED policies (read-only reference)
  if (role === "FACULTY_MEMBER") {
    return {
      success: true,
      data: res.data.filter((p) => p.status === "APPROVED" || p.status === "PROVISIONAL"),
    };
  }

  return res;
}

export async function getAcademicPolicyByIdAction(
  id: string
): Promise<Result<AcademicPolicyDTO>> {
  const auth = await requireAuth();
  if (!auth.success || !auth.data) return auth as Result<never>;
  if (auth.data.role === "STUDENT_VIEWER") {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }
  const res = await PolicyRepository.getPolicyById(id);
  if (
    res.success &&
    res.data &&
    auth.data.role === "FACULTY_MEMBER" &&
    res.data.status !== "APPROVED" &&
    res.data.status !== "PROVISIONAL"
  ) {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }
  return res;
}

export async function createAcademicPolicyAction(
  dto: CreateAcademicPolicyDTO
): Promise<Result<AcademicPolicyDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;

  if (guard.data.role !== "SYSTEM_ADMIN" && guard.data.role !== "ACADEMIC_ADMIN") {
    return { success: false, error: "Only Principal or HOD may author academic policies.", code: "FORBIDDEN" };
  }

  return PolicyRepository.createPolicy(dto, {
    id: guard.data.id,
    role: guard.data.role,
    fullName: guard.data.fullName,
  });
}

export async function updateAcademicPolicyAction(
  id: string,
  dto: UpdateAcademicPolicyDTO
): Promise<Result<AcademicPolicyDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;

  if (guard.data.role !== "SYSTEM_ADMIN" && guard.data.role !== "ACADEMIC_ADMIN") {
    return { success: false, error: "Only Principal or HOD may edit draft academic policies.", code: "FORBIDDEN" };
  }

  return PolicyRepository.updateDraftPolicy(id, dto, {
    id: guard.data.id,
    role: guard.data.role,
    fullName: guard.data.fullName,
  });
}

export async function transitionAcademicPolicyStatusAction(
  id: string,
  targetStatus: PolicyStatus,
  notes: string,
  options?: {
    ratifyAsOfficial?: boolean;
    governanceDecisionId?: string;
    effectiveFrom?: Date | string;
  }
): Promise<Result<AcademicPolicyDTO>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;

  return PolicyRepository.transitionPolicyStatus(
    id,
    targetStatus,
    notes,
    {
      id: guard.data.id,
      role: guard.data.role,
      fullName: guard.data.fullName,
    },
    options
  );
}

export async function simulatePolicyAgainstSessionAction(params: {
  policyId: string;
  examSessionId: string;
  semesterId: string;
}): Promise<
  Result<{
    policyCode: string;
    policyVersion: string;
    isPrototype: boolean;
    policyStatus: PolicyStatus;
    totalStudents: number;
    passedCount: number;
    atktCount: number;
    failedCount: number;
    withheldCount: number;
    averageSgpa: number;
    sampleResults: Array<{
      studentId: string;
      percentage: number;
      sgpa: number;
      letterGrade: string;
      resultStatus: string;
    }>;
  }>
> {
  const guard = await requirePermission("MANAGE_EXAMS");
  if (!guard.success || !guard.data) return guard as Result<never>;

  if (guard.data.role !== "SYSTEM_ADMIN" && guard.data.role !== "ACADEMIC_ADMIN") {
    return { success: false, error: "Access denied.", code: "FORBIDDEN" };
  }

  const policyRes = await PolicyRepository.getPolicyById(params.policyId);
  if (!policyRes.success || !policyRes.data) {
    return {
      success: false,
      error: policyRes.error || "Selected policy not found.",
      code: policyRes.code || "NOT_FOUND",
    };
  }

  const policy = policyRes.data;
  const simRes = await ExamRepository.calculateSessionResults(
    params.examSessionId,
    params.semesterId,
    policy.config,
    guard.data.id,
    true
  );

  if (!simRes.success || !simRes.data) {
    return {
      success: false,
      error: simRes.error || "Simulation failed.",
      code: simRes.code || "SIMULATION_ERROR",
    };
  }

  const results = simRes.data.summaries;
  const passedCount = results.filter((r) => r.resultStatus === "PASSED").length;
  const atktCount = results.filter((r) => r.resultStatus === "ATKT").length;
  const failedCount = results.filter((r) => r.resultStatus === "FAILED").length;
  const withheldCount = results.filter((r) => r.resultStatus === "WITHHELD").length;
  const averageSgpa =
    results.length > 0
      ? Number((results.reduce((sum, r) => sum + r.sgpa, 0) / results.length).toFixed(2))
      : 0;

  await PolicyRepository.logSimulationAudit(
    policy.id,
    `Simulated ${policy.code} v${policy.version} against exam session ${params.examSessionId} / semester ${params.semesterId}: ${results.length} students (${passedCount} PASSED, ${atktCount} ATKT, ${failedCount} FAILED, avg SGPA ${averageSgpa}).`,
    {
      id: guard.data.id,
      role: guard.data.role,
      fullName: guard.data.fullName,
    }
  );

  return {
    success: true,
    data: {
      policyCode: policy.code,
      policyVersion: policy.config.policyVersion || `${policy.code}-V${policy.version}`,
      isPrototype: policy.isPrototype,
      policyStatus: policy.status,
      totalStudents: results.length,
      passedCount,
      atktCount,
      failedCount,
      withheldCount,
      averageSgpa,
      sampleResults: results.slice(0, 15).map((r) => ({
        studentId: r.studentId,
        percentage: r.percentage,
        sgpa: r.sgpa,
        letterGrade: r.letterGrade,
        resultStatus: r.resultStatus,
      })),
    },
  };
}
