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
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getFinanceOverview();
}

export async function getFeeStructuresAction(
  academicYearId?: string,
  programmeId?: string
): Promise<Result<FeeStructureItem[]>> {
  const guard = await requirePermission("VIEW_FEES");
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getFeeStructures(academicYearId, programmeId) as Promise<Result<FeeStructureItem[]>>;
}

export async function createFeeStructureAction(dto: CreateFeeStructureDTO): Promise<Result<FeeStructureItem>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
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
  return FeeRepository.updateFeeStructure(id, dto, {
    id: guard.data.id,
    role: guard.data.role,
  });
}

export async function getStructureEligibleStudentsAction(
  structureId: string
): Promise<Result<{ structure: FeeStructureItem; eligibleStudents: StructureEligibleStudent[] }>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getStructureEligibleStudents(structureId);
}

export async function searchFeeStudentsAction(
  query: string
): Promise<Result<FeeStudentSearchResult[]>> {
  const guard = await requirePermission("COLLECT_FEES");
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.searchStudentsForFees(query, 12);
}

export async function generateStudentInvoiceAction(
  dto: Omit<GenerateInvoiceDTO, "generatedById">
): Promise<Result<StudentFeeInvoiceItem>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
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
  return FeeRepository.generateBatchInvoices(
    {
      ...dto,
      generatedById: guard.data.id,
    },
    { id: guard.data.id, role: guard.data.role }
  );
}

export async function cancelStudentInvoiceAction(
  invoiceId: string,
  reason: string
): Promise<Result<{ invoiceId: string; invoiceNumber: string; status: string }>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success || !guard.data) return guard as Result<never>;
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
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getDefaulterList(filters);
}

export async function getFinanceInvoicesAction(filters?: {
  search?: string;
  academicYearId?: string;
  status?: string;
}): Promise<Result<InvoiceDirectoryItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getInvoicesDirectory(filters);
}

export async function getFinanceReceiptsAction(filters?: {
  search?: string;
  paymentMethod?: string;
}): Promise<Result<ReceiptDirectoryItem[]>> {
  const guard = await requirePermission("MANAGE_FEES");
  if (!guard.success) return guard as Result<never>;
  return FeeRepository.getReceiptsDirectory(filters);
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
