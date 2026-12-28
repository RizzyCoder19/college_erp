"use server";

import {
  FeeRepository,
  CreateFeeStructureDTO,
  UpdateFeeStructureDTO,
  GenerateInvoiceDTO,
  RecordPaymentDTO,
  StudentFeeLedgerSummary,
  DefaulterItem,
  FeeStructureItem,
  StudentFeeInvoiceItem,
  PaymentReceiptResult,
  FeeStudentSearchResult,
  StructureEligibleStudent,
  ApplicableFeeStructureOption,
  FinanceOverviewSummary,
  InvoiceDirectoryItem,
  ReceiptDirectoryItem,
  PrintableReceiptData,
} from "@/lib/dal/feeRepository";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import { Result } from "@/lib/dal/types";
import prisma from "@/lib/db";
import { getProgrammeScope, requireScopedStudent, requireScopedProgramme, requireScopedInvoice, scopeDenied } from "@/lib/auth/programmeScope";

export type FeeStructureActionItem = FeeStructureItem;
export type {
  DefaulterItem,
  FeeStudentSearchResult,
  StructureEligibleStudent,
  ApplicableFeeStructureOption,
  UpdateFeeStructureDTO,
  InvoiceDirectoryItem,
  ReceiptDirectoryItem,
  PrintableReceiptData,
};

export type FinanceOverviewResult = FinanceOverviewSummary;

export async function getFinanceOverviewAction(): Promise<Result<FinanceOverviewResult>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return FeeRepository.getFinanceOverview(scope.data ?? undefined);
}

export async function getFeeStructuresAction(
  academicYearId?: string,
  programmeId?: string
): Promise<Result<FeeStructureItem[]>> {
  const guard = await requirePermission("VIEW_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  if (scope.data) {
    if (programmeId && !scope.data.programmeIds.includes(programmeId)) return scopeDenied();
    return FeeRepository.getFeeStructures(academicYearId, programmeId, scope.data.programmeIds) as Promise<Result<FeeStructureItem[]>>;
  }
  return FeeRepository.getFeeStructures(academicYearId, programmeId) as Promise<Result<FeeStructureItem[]>>;
}

export async function createFeeStructureAction(dto: CreateFeeStructureDTO): Promise<Result<FeeStructureItem>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedProgramme(guard.data, dto.programmeId)).success) return scopeDenied();
  return FeeRepository.createFeeStructure(dto, {
    id: guard.data.id,
    role: guard.data.role,
  }) as Promise<Result<FeeStructureItem>>;
}

export async function updateFeeStructureAction(
  id: string,
  dto: UpdateFeeStructureDTO
): Promise<Result<FeeStructureItem>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const existing = await prisma.feeStructure.findUnique({ where: { id }, select: { programmeId: true } });
  if (!existing || !(await requireScopedProgramme(guard.data, existing.programmeId)).success) return scopeDenied();
  return FeeRepository.updateFeeStructure(id, dto, {
    id: guard.data.id,
    role: guard.data.role,
  });
}

export async function getStructureEligibleStudentsAction(
  structureId: string
): Promise<Result<{ structure: FeeStructureItem; eligibleStudents: StructureEligibleStudent[] }>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  if (scope.data) {
    const structure = await prisma.feeStructure.findUnique({ where: { id: structureId }, select: { programmeId: true } });
    if (!structure || !scope.data.programmeIds.includes(structure.programmeId)) return scopeDenied();
  }
  return FeeRepository.getStructureEligibleStudents(structureId, scope.data ?? undefined);
}

export async function searchFeeStudentsAction(
  query: string
): Promise<Result<FeeStudentSearchResult[]>> {
  const guard = await requirePermission("COLLECT_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return FeeRepository.searchStudentsForFees(query, 12, scope.data ?? undefined);
}

export async function generateStudentInvoiceAction(
  dto: Omit<GenerateInvoiceDTO, "generatedById">
): Promise<Result<StudentFeeInvoiceItem>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedStudent(guard.data, dto.studentId)).success) return scopeDenied();
  if (!(await requireStructureScope(guard.data, dto.feeStructureId)).success) return scopeDenied();
  const enrolment = await prisma.enrolment.findUnique({ where: { id: dto.enrolmentId }, select: { studentId: true, programmeId: true } });
  if (guard.data.role === "ACADEMIC_ADMIN" && (!enrolment || enrolment.studentId !== dto.studentId ||
    !(await requireScopedProgramme(guard.data, enrolment.programmeId)).success)) return scopeDenied();
  return FeeRepository.generateStudentInvoice(
    {
      ...dto,
      generatedById: guard.data.id,
    },
    { id: guard.data.id, role: guard.data.role }
  );
}

export async function generateBatchInvoicesAction(dto: {
  feeStructureId: string;
  dueDate: Date;
}): Promise<Result<{ generatedCount: number; skippedCount: number }>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success || !(await requireStructureScope(guard.data, dto.feeStructureId)).success) return scopeDenied();
  return FeeRepository.generateBatchInvoices(
    {
      ...dto,
      generatedById: guard.data.id,
    },
    { id: guard.data.id, role: guard.data.role },
    scope.data ?? undefined
  );
}

export async function cancelStudentInvoiceAction(
  invoiceId: string,
  reason: string
): Promise<Result<{ invoiceId: string; invoiceNumber: string; status: string }>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedInvoice(guard.data, invoiceId)).success) return scopeDenied();
  return FeeRepository.cancelStudentInvoice(invoiceId, reason, {
    id: guard.data.id,
    role: guard.data.role,
  });
}

export async function recordFeePaymentAction(
  dto: Omit<RecordPaymentDTO, "collectedById">
): Promise<Result<PaymentReceiptResult>> {
  const guard = await requirePermission("COLLECT_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  if (!(await requireScopedInvoice(guard.data, dto.invoiceId)).success) return scopeDenied();
  return FeeRepository.recordFeePayment(
    {
      ...dto,
      collectedById: guard.data.id,
    },
    { id: guard.data.id, role: guard.data.role }
  );
}

export async function getStudentFeeLedgerAction(
  studentId: string
): Promise<Result<StudentFeeLedgerSummary>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  // Enforce record-level isolation:
  if (user.role === "FACULTY_MEMBER") {
    return {
      success: false,
      error: "Access denied. Faculty members do not hold fee administration authorization.",
      code: "FORBIDDEN",
    };
  }

  let targetStudentId = studentId;
  if (user.role === "ACADEMIC_ADMIN") {
    const target = await requireScopedStudent(user, studentId);
    const scope = await getProgrammeScope(user);
    if (!target.success || !target.data || !scope.success || !scope.data) return scopeDenied();
    return FeeRepository.getStudentFeeLedger(target.data, undefined, scope.data);
  }
  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) {
      return {
        success: false,
        error: "Your user account is not linked to a student record.",
        code: "UNLINKED_STUDENT",
      };
    }
    if (studentId && studentId !== user.studentId) {
      return {
        success: false,
        error: "Access denied. You may only view your own student fee ledger.",
        code: "FORBIDDEN",
      };
    }
    targetStudentId = user.studentId;
  }

  return FeeRepository.getStudentFeeLedger(targetStudentId);
}

export async function getDefaulterListAction(filters?: {
  programmeId?: string;
}): Promise<Result<DefaulterItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return FeeRepository.getDefaulterList(filters, scope.data ?? undefined);
}

export async function getFinanceInvoicesAction(filters?: {
  search?: string;
  academicYearId?: string;
  status?: string;
}): Promise<Result<InvoiceDirectoryItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return FeeRepository.getInvoicesDirectory(filters, scope.data ?? undefined);
}

export async function getFinanceReceiptsAction(filters?: {
  search?: string;
  paymentMethod?: string;
}): Promise<Result<ReceiptDirectoryItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const scope = await getProgrammeScope(guard.data);
  if (!scope.success) return scopeDenied();
  return FeeRepository.getReceiptsDirectory(filters, scope.data ?? undefined);
}

export async function getPrintableReceiptAction(
  receiptId: string
): Promise<Result<PrintableReceiptData>> {
  const guard = await requireAuth();
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role === "FACULTY_MEMBER") {
    return {
      success: false,
      error: "Access denied. Faculty members do not hold fee receipt authorization.",
      code: "FORBIDDEN",
    };
  }

  if (user.role === "ACADEMIC_ADMIN") {
    const receipt = await prisma.feeReceipt.findUnique({ where: { id: receiptId }, select: { invoiceId: true } });
    if (!receipt || !(await requireScopedInvoice(user, receipt.invoiceId)).success) return scopeDenied();
  }
  const res = await FeeRepository.getReceiptById(receiptId);
  if (!res.success || !res.data) {
    return res;
  }

  if (user.role === "STUDENT_VIEWER") {
    if (!user.studentId) {
      return {
        success: false,
        error: "Your user account is not linked to a student record.",
        code: "UNLINKED_STUDENT",
      };
    }
    if (res.data.student.id !== user.studentId) {
      return {
        success: false,
        error: "Access denied. You may only view your own fee payment receipts.",
        code: "FORBIDDEN",
      };
    }
  }

  return res;
}

async function requireStructureScope(user: { role: string }, id: string) {
  if (user.role !== "ACADEMIC_ADMIN") return { success: true };
  const structure = await prisma.feeStructure.findUnique({ where: { id }, select: { programmeId: true } });
  return structure ? requireScopedProgramme(user, structure.programmeId) : scopeDenied();
}
