import prisma from "@/lib/db";
import { scopedInvoiceWhere, type ProgrammeScope } from "@/lib/auth/programmeScope";
import { Prisma } from "@prisma/client";
import { Result } from "./types";
import {
  toPaise,
  fromPaise,
  sumPaise,
  isValidPositiveMoney,
} from "@/lib/utils/money";

export interface FinanceAuditActor {
  id: string;
  role: string;
}

class FinanceValidationError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function isTransientDbConcurrencyError(err: unknown): boolean {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : String(err);

  const isFinanceSeqInitRace =
    (code === "P2002" || msg.includes("P2002")) &&
    (msg.includes("FinanceSequence") || msg.includes("docType_academicYearCode"));

  return (
    code === "P2034" ||
    code === "40001" ||
    code === "40P01" ||
    msg.includes("SQLITE_BUSY") ||
    msg.includes("database is locked") ||
    msg.includes("Transaction failed due to a write conflict") ||
    msg.includes("P2034") ||
    msg.includes("40001") ||
    msg.includes("40P01") ||
    msg.includes("deadlock detected") ||
    msg.includes("could not serialize access") ||
    isFinanceSeqInitRace
  );
}

export async function withDatabaseRetry<T>(fn: () => Promise<T>, maxRetries = 6): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: unknown) {
      if (isTransientDbConcurrencyError(err) && attempt < maxRetries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 35)));
        continue;
      }
      throw err;
    }
  }
}

async function withSqliteRetry<T>(fn: () => Promise<T>, maxRetries = 6): Promise<T> {
  return withDatabaseRetry(fn, maxRetries);
}

function extractTrailingSequenceNumber(docNumber: string, prefix: string): number {
  if (!docNumber.startsWith(prefix)) return 0;
  const suffix = docNumber.slice(prefix.length);
  if (!/^\d+$/.test(suffix)) return 0;
  const parsed = Number.parseInt(suffix, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

async function allocateFinanceNumberTx(
  tx: Prisma.TransactionClient,
  docType: "INVOICE" | "RECEIPT",
  academicYearCode: string
): Promise<string> {
  const cleanAy = (academicYearCode || String(new Date().getFullYear())).trim().toUpperCase();
  const prefix = docType === "INVOICE" ? `INV-${cleanAy}-` : `REC-${cleanAy}-`;

  const existingSeq = await tx.financeSequence.findUnique({
    where: { docType_academicYearCode: { docType, academicYearCode: cleanAy } },
  });

  let nextSeq: number;
  if (existingSeq) {
    const updated = await tx.financeSequence.update({
      where: { docType_academicYearCode: { docType, academicYearCode: cleanAy } },
      data: { lastSequence: { increment: 1 } },
    });
    nextSeq = updated.lastSequence;
  } else {
    let maxExisting = 0;
    if (docType === "INVOICE") {
      const existingRows = await tx.studentFeeInvoice.findMany({
        where: { invoiceNumber: { startsWith: prefix } },
        select: { invoiceNumber: true },
      });
      for (const row of existingRows) {
        const n = extractTrailingSequenceNumber(row.invoiceNumber, prefix);
        if (n > maxExisting) maxExisting = n;
      }
    } else {
      const existingRows = await tx.feeReceipt.findMany({
        where: { receiptNumber: { startsWith: prefix } },
        select: { receiptNumber: true },
      });
      for (const row of existingRows) {
        const n = extractTrailingSequenceNumber(row.receiptNumber, prefix);
        if (n > maxExisting) maxExisting = n;
      }
    }

    const created = await tx.financeSequence.create({
      data: { docType, academicYearCode: cleanAy, lastSequence: maxExisting + 1 },
    });
    nextSeq = created.lastSequence;
  }

  if (docType === "INVOICE") {
    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
  }
  return `${prefix}${String(nextSeq).padStart(6, "0")}`;
}

async function recordFinanceAuditTx(
  tx: Prisma.TransactionClient,
  params: {
    entityType: "FEE_STRUCTURE" | "INVOICE" | "RECEIPT";
    entityId: string;
    action: string;
    actor: FinanceAuditActor;
    justification?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  }
) {
  return tx.financeAuditLog.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      actorId: params.actor.id,
      actorRole: params.actor.role,
      justification: params.justification ?? null,
      beforeJson: params.before ? JSON.stringify(params.before) : null,
      afterJson: params.after ? JSON.stringify(params.after) : null,
    },
  });
}

export interface CreateFeeHeadDTO {
  headName: string;
  amount: number;
  isOptional?: boolean;
}

export interface CreateFeeStructureDTO {
  academicYearId: string;
  programmeId: string;
  semesterNumber: number;
  name: string;
  feeHeads: CreateFeeHeadDTO[];
}

export interface GenerateInvoiceDTO {
  studentId: string;
  enrolmentId: string;
  feeStructureId: string;
  dueDate: Date;
  remarks?: string;
  generatedById?: string;
}

export interface RecordPaymentDTO {
  invoiceId: string;
  amountPaid: number;
  paymentMethod: "UPI" | "NEFT_RTGS" | "CHEQUE" | "CASH" | "CARD" | "DEMAND_DRAFT";
  transactionReference: string;
  payerName?: string;
  remarks?: string;
  collectedById: string;
}

export interface StudentFeeLedgerItem {
  invoiceId: string;
  invoiceNumber: string;
  structureId?: string;
  structureName: string;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  dueDate: Date;
  createdAt: Date;
  feeHeads: Array<{ headName: string; amount: number }>;
  receipts: Array<{
    id: string;
    receiptNumber: string;
    amountPaid: number;
    paymentDate: Date;
    paymentMethod: string;
    transactionReference: string;
    payerName?: string | null;
    collectedByName?: string | null;
    remarks?: string | null;
  }>;
}

export interface StudentFeeLedgerSummary {
  studentId: string;
  rollNumber: string;
  prn: string;
  fullName: string;
  programmeName: string;
  semesterNumber?: number;
  divisionName?: string;
  activeEnrolmentId?: string;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  feeClearanceStatus: "CLEARED" | "PARTIALLY_CLEARED" | "PENDING_DUES" | "NOT_INVOICED";
  invoices: StudentFeeLedgerItem[];
  applicableStructures?: ApplicableFeeStructureOption[];
}


export interface FeeStudentSearchResult {
  id: string;
  fullName: string;
  prn: string;
  rollNumber: string;
  email: string;
  programmeName: string;
  programmeCode: string;
  semesterNumber: number;
  divisionName: string;
  activeEnrolmentId?: string;
  feeClearanceStatus: "CLEARED" | "PARTIALLY_CLEARED" | "PENDING_DUES" | "NOT_INVOICED";
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
}

export interface ApplicableFeeStructureOption {
  id: string;
  name: string;
  totalAmount: number;
  semesterNumber: number;
  academicYearName: string;
  feeHeads: Array<{ headName: string; amount: number }>;
}

export interface UpdateFeeStructureDTO {
  name?: string;
  isActive?: boolean;
  feeHeads?: CreateFeeHeadDTO[];
}

export interface StructureEligibleStudent {
  studentId: string;
  enrolmentId: string;
  fullName: string;
  prn: string;
  rollNumber: string;
  divisionName: string;
  isInvoiced: boolean;
  invoiceId?: string;
  invoiceNumber?: string;
  totalDemand?: number;
  totalPaid?: number;
  outstandingBalance?: number;
  invoiceStatus?: string;
}

export interface DefaulterItem {
  studentId: string;
  rollNumber: string;
  prn: string;
  fullName: string;
  programmeCode: string;
  programmeName: string;
  semesterNumber: number;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  overdueSince?: Date;
  status: string;
}


export interface FeeStructureItem {
  id: string;
  name: string;
  programmeId?: string;
  academicYearId?: string;
  semesterNumber: number;
  totalAmount: number;
  isActive?: boolean;
  programme?: { name: string; code: string };
  academicYear?: { name: string; code: string };
  feeHeads?: Array<{ id: string; headName: string; amount: number; isOptional: boolean }>;
  _count?: { invoices: number };
}

export interface StudentFeeInvoiceItem {
  id: string;
  invoiceNumber: string;
  studentId: string;
  enrolmentId: string;
  feeStructureId: string;
  totalDemand: number;
  status: string;
  dueDate: Date;
  remarks?: string | null;
  feeStructure?: unknown;
  student?: unknown;
  enrolment?: unknown;
}

export interface PaymentReceiptResult {
  receipt: {
    id: string;
    receiptNumber: string;
    invoiceId: string;
    studentId: string;
    amountPaid: number;
    paymentMethod: string;
    transactionReference: string;
    paymentDate: Date;
    collectedById: string;
    payerName?: string | null;
    remarks?: string | null;
  };
  invoiceId: string;
  invoiceNumber: string;
  amountPaid: number;
  previousOutstanding: number;
  newOutstanding: number;
  invoiceStatus: string;
}

export interface FinanceOverviewSummary {
  totalDemand: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
  totalInvoices: number;
  totalInvoicesAll: number;
  pendingInvoices: number;
  partiallyPaidInvoices: number;
  paidInvoices: number;
  overdueInvoices: number;
  cancelledInvoices: number;
  totalReceipts: number;
  totalStructures: number;
}

export interface InvoiceDirectoryItem {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  prn: string;
  rollNumber: string;
  academicYearId: string;
  academicYearCode: string;
  academicYearName: string;
  programmeCode: string;
  programmeName: string;
  semesterNumber: number | null;
  structureId: string;
  structureName: string;
  feeHeads: Array<{ headName: string; amount: number; isOptional: boolean }>;
  totalDemand: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  dueDate: Date;
  remarks: string | null;
  createdAt: Date;
  receiptCount: number;
  receipts: Array<{
    id: string;
    receiptNumber: string;
    amountPaid: number;
    paymentDate: Date;
    paymentMethod: string;
    transactionReference: string;
    payerName: string | null;
    collectedByName: string | null;
    remarks: string | null;
  }>;
}

export interface ReceiptDirectoryItem {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: string;
  studentId: string;
  studentName: string;
  prn: string;
  rollNumber: string;
  academicYearCode: string;
  academicYearName: string;
  programmeCode: string;
  amountPaid: number;
  paymentDate: Date;
  paymentMethod: string;
  transactionReference: string;
  payerName: string | null;
  collectedByName: string | null;
  remarks: string | null;
}

export interface PrintableReceiptData {
  id: string;
  receiptNumber: string;
  paymentDate: Date;
  amountPaid: number;
  paymentMethod: string;
  transactionReference: string;
  payerName: string | null;
  remarks: string | null;
  collectedByName: string | null;
  student: {
    id: string;
    fullName: string;
    prn: string;
    rollNumber: string;
    programmeName: string;
    programmeCode: string;
    semesterNumber: number | null;
  };
  invoice: {
    id: string;
    invoiceNumber: string;
    status: string;
    totalDemand: number;
    totalPaidOnInvoice: number;
    remainingBalance: number;
    dueDate: Date;
    structureName: string;
    academicYearCode: string;
    academicYearName: string;
    feeHeads: Array<{ headName: string; amount: number; isOptional: boolean }>;
  };
}

export class FeeRepository {
  /**
   * Creates a durable fee structure for a specific programme, academic year, and semester cohort.
   */

  /**
   * Fast, authoritative student search for cashier and ledger inspection.
   * Searches persisted Student records by fullName, PRN, rollNumber, or email.
   * Returns useful student identification with live fee clearance status.
   */
  static async searchStudentsForFees(
    query: string,
    limit = 10,
    scope?: ProgrammeScope
  ): Promise<Result<FeeStudentSearchResult[]>> {
    try {
      const trimmed = query.trim();
      const where: Prisma.StudentWhereInput = trimmed
        ? {
          OR: [
            { fullName: { contains: trimmed } },
            { prn: { contains: trimmed } },
            { rollNumber: { contains: trimmed } },
            { email: { contains: trimmed } },
          ],
        }
        : {};

      const students = await prisma.student.findMany({
        where: scope ? { AND: [where, { id: { in: scope.studentIds } }] } : where,
        take: Math.max(1, Math.min(25, limit)),
        orderBy: { fullName: "asc" },
        include: {
          enrolments: {
            include: {
              programme: true,
              semester: true,
              division: true,
            },
            orderBy: { enrolledAt: "desc" },
            take: 1,
          },
          feeInvoices: {
            ...(scope ? { where: scopedInvoiceWhere(scope) } : {}),
            include: {
              receipts: true,
            },
          },
        },
      });

      const results: FeeStudentSearchResult[] = students.map((s) => {
        const activeEnrolment = s.enrolments[0];
        let demandPaise = 0;
        let paidPaise = 0;

        for (const inv of s.feeInvoices) {
          if (inv.status !== "CANCELLED") {
            demandPaise += toPaise(inv.totalDemand);
          }
          paidPaise += sumPaise(inv.receipts.map((r) => r.amountPaid));
        }

        const totalDemand = fromPaise(demandPaise);
        const totalPaid = fromPaise(paidPaise);
        const outstandingBalance = fromPaise(Math.max(0, demandPaise - paidPaise));
        let feeClearanceStatus: "CLEARED" | "PARTIALLY_CLEARED" | "PENDING_DUES" | "NOT_INVOICED" = "NOT_INVOICED";

        const activeInvoices = s.feeInvoices.filter((i) => i.status !== "CANCELLED");
        if (activeInvoices.length === 0) {
          feeClearanceStatus = "NOT_INVOICED";
        } else if (outstandingBalance === 0 && demandPaise > 0) {
          feeClearanceStatus = "CLEARED";
        } else if (paidPaise > 0) {
          feeClearanceStatus = "PARTIALLY_CLEARED";
        } else {
          feeClearanceStatus = "PENDING_DUES";
        }

        return {
          id: s.id,
          fullName: s.fullName,
          prn: s.prn,
          rollNumber: s.rollNumber,
          email: s.email,
          programmeName: activeEnrolment?.programme?.name || "Unassigned",
          programmeCode: activeEnrolment?.programme?.code || "N/A",
          semesterNumber: activeEnrolment?.semester?.semesterNumber || 1,
          divisionName: activeEnrolment?.division?.name || "Unassigned",
          activeEnrolmentId: activeEnrolment?.id,
          feeClearanceStatus,
          totalDemand,
          totalPaid,
          outstandingBalance,
        };
      });

      return { success: true, data: results };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to search students for fees.",
        code: "SEARCH_STUDENTS_ERROR",
      };
    }
  }

  /**
   * Updates an existing fee structure.
   * Preserves historical issued invoices by leaving existing invoice demands untouched.
   */
  static async updateFeeStructure(
    id: string,
    dto: UpdateFeeStructureDTO,
    actor?: FinanceAuditActor
  ): Promise<Result<FeeStructureItem>> {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.feeStructure.findUnique({
          where: { id },
          include: { feeHeads: true, _count: { select: { invoices: true } } },
        });
        if (!existing) {
          throw new FinanceValidationError("NOT_FOUND", "Fee structure not found.");
        }

        const hasExistingInvoices = existing._count.invoices > 0;
        const isModifyingHeads = Array.isArray(dto.feeHeads) && dto.feeHeads.length > 0;
        if (hasExistingInvoices && isModifyingHeads) {
          throw new FinanceValidationError(
            "FEE_STRUCTURE_LOCKED",
            `Cannot modify fee heads or total amount for "${existing.name}" because ${existing._count.invoices} student invoice(s) have already been generated against it.`
          );
        }

        let newTotalPaise = toPaise(existing.totalAmount);
        if (isModifyingHeads && dto.feeHeads) {
          for (const h of dto.feeHeads) {
            if (!isValidPositiveMoney(h.amount)) {
              throw new FinanceValidationError(
                "INVALID_HEAD_AMOUNT",
                `Fee head '${h.headName}' must specify a finite positive amount.`
              );
            }
          }
          newTotalPaise = sumPaise(dto.feeHeads.map((h) => h.amount));
          await tx.feeHead.deleteMany({ where: { feeStructureId: id } });
          await tx.feeHead.createMany({
            data: dto.feeHeads.map((h) => ({
              feeStructureId: id,
              headName: h.headName.trim(),
              amount: fromPaise(toPaise(h.amount)),
              isOptional: h.isOptional || false,
            })),
          });
        }

        const newTotal = fromPaise(newTotalPaise);
        const row = await tx.feeStructure.update({
          where: { id },
          data: {
            ...(dto.name ? { name: dto.name.trim() } : {}),
            ...(typeof dto.isActive === "boolean" ? { isActive: dto.isActive } : {}),
            totalAmount: newTotal,
          },
          include: {
            feeHeads: true,
            programme: true,
            academicYear: true,
          },
        });

        if (actor) {
          await recordFinanceAuditTx(tx, {
            entityType: "FEE_STRUCTURE",
            entityId: row.id,
            action: "UPDATE",
            actor,
            before: { name: existing.name, totalAmount: existing.totalAmount, isActive: existing.isActive },
            after: { name: row.name, totalAmount: row.totalAmount, isActive: row.isActive },
          });
        }

        return row;
      });

      return { success: true, data: updated as FeeStructureItem };
    } catch (err: unknown) {
      if (err instanceof FinanceValidationError) {
        return { success: false, error: err.message, code: err.code };
      }
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to update fee structure.",
        code: "UPDATE_STRUCTURE_ERROR",
      };
    }
  }

  /**
   * Retrieves all students eligible for a specific fee structure cohort.
   * Shows which students are already invoiced vs pending invoice.
   */
  static async getStructureEligibleStudents(
    structureId: string,
    scope?: ProgrammeScope
  ): Promise<Result<{ structure: FeeStructureItem; eligibleStudents: StructureEligibleStudent[] }>> {
    try {
      const structure = await prisma.feeStructure.findUnique({
        where: { id: structureId },
        include: { feeHeads: true, programme: true, academicYear: true },
      });
      if (!structure) {
        return { success: false, error: "Fee structure not found.", code: "NOT_FOUND" };
      }

      const enrolments = await prisma.enrolment.findMany({
        where: {
          programmeId: structure.programmeId,
          semester: { semesterNumber: structure.semesterNumber },
          academicYearId: structure.academicYearId,
          ...(scope ? { studentId: { in: scope.studentIds } } : {}),
        },
        include: {
          student: {
            include: {
              feeInvoices: {
                where: { feeStructureId: structure.id },
                include: { receipts: true },
              },
            },
          },
          division: true,
        },
        orderBy: { student: { fullName: "asc" } },
      });

      const eligibleStudents: StructureEligibleStudent[] = enrolments.map((e) => {
        const inv = e.student.feeInvoices[0];
        const paidPaise = inv ? sumPaise(inv.receipts.map((r) => r.amountPaid)) : 0;
        const invPaid = fromPaise(paidPaise);
        return {
          studentId: e.student.id,
          enrolmentId: e.id,
          fullName: e.student.fullName,
          prn: e.student.prn,
          rollNumber: e.student.rollNumber,
          divisionName: e.division?.name || "Unassigned",
          isInvoiced: !!inv,
          invoiceId: inv?.id,
          invoiceNumber: inv?.invoiceNumber,
          totalDemand: inv?.totalDemand,
          totalPaid: invPaid,
          outstandingBalance: inv ? fromPaise(toPaise(inv.totalDemand) - paidPaise) : undefined,
          invoiceStatus: inv?.status,
        };
      });

      return {
        success: true,
        data: {
          structure: structure as FeeStructureItem,
          eligibleStudents,
        },
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load eligible students.",
        code: "ELIGIBLE_STUDENTS_ERROR",
      };
    }
  }

  static async createFeeStructure(
    dto: CreateFeeStructureDTO,
    actor?: FinanceAuditActor
  ): Promise<Result<FeeStructureItem>> {
    try {
      if (!dto.feeHeads || dto.feeHeads.length === 0) {
        return {
          success: false,
          error: "At least one fee head component is required to establish a fee structure.",
          code: "EMPTY_FEE_HEADS",
        };
      }

      for (const head of dto.feeHeads) {
        if (!isValidPositiveMoney(head.amount)) {
          return {
            success: false,
            error: `Fee head '${head.headName}' must specify a finite positive amount. Received: ${head.amount}`,
            code: "INVALID_HEAD_AMOUNT",
          };
        }
      }

      const existing = await prisma.feeStructure.findUnique({
        where: {
          academicYearId_programmeId_semesterNumber: {
            academicYearId: dto.academicYearId,
            programmeId: dto.programmeId,
            semesterNumber: dto.semesterNumber,
          },
        },
      });

      if (existing) {
        return {
          success: false,
          error: `A fee structure already exists for this programme, semester ${dto.semesterNumber}, and academic year.`,
          code: "DUPLICATE_FEE_STRUCTURE",
        };
      }

      const totalAmount = fromPaise(sumPaise(dto.feeHeads.map((h) => h.amount)));

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.feeStructure.create({
          data: {
            academicYearId: dto.academicYearId,
            programmeId: dto.programmeId,
            semesterNumber: dto.semesterNumber,
            name: dto.name.trim(),
            totalAmount,
            feeHeads: {
              create: dto.feeHeads.map((h) => ({
                headName: h.headName.trim(),
                amount: fromPaise(toPaise(h.amount)),
                isOptional: h.isOptional || false,
              })),
            },
          },
          include: {
            feeHeads: true,
            programme: true,
            academicYear: true,
          },
        });

        if (actor) {
          await recordFinanceAuditTx(tx, {
            entityType: "FEE_STRUCTURE",
            entityId: row.id,
            action: "CREATE",
            actor,
            after: { name: row.name, totalAmount: row.totalAmount, semesterNumber: row.semesterNumber },
          });
        }

        return row;
      });

      return { success: true, data: created };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to create fee structure.",
        code: "CREATE_STRUCTURE_ERROR",
      };
    }
  }

  /**
   * Retrieves active fee structures with component heads.
   */
  static async getFeeStructures(academicYearId?: string, programmeId?: string, programmeIds?: string[]): Promise<Result<unknown[]>> {
    try {
      const where: Prisma.FeeStructureWhereInput = { isActive: true };
      if (academicYearId) where.academicYearId = academicYearId;
      if (programmeId) where.programmeId = programmeId;
      if (programmeIds) where.AND = [{ programmeId: { in: programmeIds } }];

      const structures = await prisma.feeStructure.findMany({
        where,
        include: {
          feeHeads: true,
          programme: true,
          academicYear: true,
          _count: {
            select: { invoices: true },
          },
        },
        orderBy: [{ programme: { name: "asc" } }, { semesterNumber: "asc" }],
      });

      return { success: true, data: structures };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to retrieve fee structures.",
        code: "GET_STRUCTURES_ERROR",
      };
    }
  }

  /**
   * Generates a formal student fee invoice based on their enrolment and configured fee structure.
   */
  static async generateStudentInvoice(
    dto: GenerateInvoiceDTO,
    actor?: FinanceAuditActor
  ): Promise<Result<StudentFeeInvoiceItem>> {
    try {
      const invoice = await withSqliteRetry(() =>
        prisma.$transaction(async (tx) => {
          const enrolment = await tx.enrolment.findUnique({
            where: { id: dto.enrolmentId },
            include: { semester: true, programme: true, student: true, division: true },
          });

          if (!enrolment || enrolment.studentId !== dto.studentId) {
            throw new FinanceValidationError(
              "INVALID_ENROLMENT",
              "Specified enrolment record does not belong to the target student."
            );
          }

          const structure = await tx.feeStructure.findUnique({
            where: { id: dto.feeStructureId },
            include: { academicYear: true },
          });

          if (!structure) {
            throw new FinanceValidationError(
              "STRUCTURE_NOT_FOUND",
              "Referenced fee structure does not exist."
            );
          }

          if (structure.academicYearId !== enrolment.academicYearId) {
            throw new FinanceValidationError(
              "STRUCTURE_ACADEMIC_YEAR_MISMATCH",
              "The fee structure must belong to the enrolment's academic year."
            );
          }

          if (enrolment.semester.programmeId !== enrolment.programmeId ||
              enrolment.division.semesterId !== enrolment.semesterId) {
            throw new FinanceValidationError("INVALID_ENROLMENT", "The enrolment's academic relationships are inconsistent.");
          }
          const matchingPlacements = await tx.enrolment.count({
            where: { studentId: enrolment.studentId, academicYearId: enrolment.academicYearId, status: "ENROLLED" },
          });
          if (enrolment.status !== "ENROLLED" || matchingPlacements !== 1) {
            throw new FinanceValidationError("INVALID_ENROLMENT", "A single active enrolment is required for the billed academic year.");
          }

          if (
            structure.programmeId !== enrolment.programmeId ||
            structure.semesterNumber !== enrolment.semester.semesterNumber
          ) {
            throw new FinanceValidationError(
              "STRUCTURE_MISMATCH",
              `Fee structure mismatch: Structure applies to ${structure.semesterNumber} but enrolment is semester ${enrolment.semester.semesterNumber}.`
            );
          }

          const existingInvoice = await tx.studentFeeInvoice.findUnique({
            where: {
              studentId_feeStructureId: {
                studentId: dto.studentId,
                feeStructureId: dto.feeStructureId,
              },
            },
          });

          if (existingInvoice) {
            throw new FinanceValidationError(
              "DUPLICATE_INVOICE",
              `An invoice has already been issued to this student for this fee structure (${existingInvoice.invoiceNumber}).`
            );
          }

          const ayCode = structure.academicYear?.code || String(new Date().getFullYear());
          const invoiceNumber = await allocateFinanceNumberTx(tx, "INVOICE", ayCode);
          const demandAmount = fromPaise(toPaise(structure.totalAmount));

          const created = await tx.studentFeeInvoice.create({
            data: {
              invoiceNumber,
              studentId: dto.studentId,
              enrolmentId: dto.enrolmentId,
              feeStructureId: dto.feeStructureId,
              totalDemand: demandAmount,
              dueDate: dto.dueDate,
              remarks: dto.remarks?.trim() || null,
              generatedById: dto.generatedById || actor?.id || null,
              status: "PENDING",
            },
            include: {
              feeStructure: { include: { feeHeads: true } },
              student: true,
              enrolment: true,
            },
          });

          const auditActor = actor || (dto.generatedById ? { id: dto.generatedById, role: "SYSTEM_ADMIN" } : null);
          if (auditActor) {
            await recordFinanceAuditTx(tx, {
              entityType: "INVOICE",
              entityId: created.id,
              action: "GENERATE_INVOICE",
              actor: auditActor,
              after: {
                invoiceNumber: created.invoiceNumber,
                studentId: created.studentId,
                totalDemand: created.totalDemand,
                status: created.status,
              },
            });
          }

          return created;
        })
      );

      return { success: true, data: invoice };
    } catch (err: unknown) {
      if (err instanceof FinanceValidationError) {
        return { success: false, error: err.message, code: err.code };
      }
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to generate student fee invoice.",
        code: "GENERATE_INVOICE_ERROR",
      };
    }
  }

  /**
   * Generates invoices in bulk for all actively enrolled students matching a fee structure.
   */
  static async generateBatchInvoices(
    dto: {
      feeStructureId: string;
      dueDate: Date;
      generatedById?: string;
    },
    actor?: FinanceAuditActor,
    scope?: ProgrammeScope
  ): Promise<Result<{ generatedCount: number; skippedCount: number }>> {
    try {
      const structure = await prisma.feeStructure.findUnique({
        where: { id: dto.feeStructureId },
      });

      if (!structure) {
        return { success: false, error: "Fee structure not found.", code: "NOT_FOUND" };
      }

      const enrolments = await prisma.enrolment.findMany({
        where: {
          programmeId: structure.programmeId,
          academicYearId: structure.academicYearId,
          semester: { semesterNumber: structure.semesterNumber },
          status: "ENROLLED",
          ...(scope ? { studentId: { in: scope.studentIds } } : {}),
        },
      });

      let generatedCount = 0;
      let skippedCount = 0;

      for (const enr of enrolments) {
        const res = await this.generateStudentInvoice(
          {
            studentId: enr.studentId,
            enrolmentId: enr.id,
            feeStructureId: structure.id,
            dueDate: dto.dueDate,
            generatedById: dto.generatedById,
          },
          actor
        );

        if (res.success) {
          generatedCount++;
        } else if (res.code === "DUPLICATE_INVOICE") {
          skippedCount++;
        } else {
          return {
            success: false,
            error: res.error || "Batch invoice generation halted due to an unexpected error.",
            code: res.code || "BATCH_INVOICE_ERROR",
          };
        }
      }

      return { success: true, data: { generatedCount, skippedCount } };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed during batch invoice generation.",
        code: "BATCH_INVOICE_ERROR",
      };
    }
  }

  /**
   * Cancels a PENDING or OVERDUE invoice that has zero recorded receipts.
   */
  static async cancelStudentInvoice(
    invoiceId: string,
    reason: string,
    actor: FinanceAuditActor
  ): Promise<Result<{ invoiceId: string; invoiceNumber: string; status: string }>> {
    try {
      const cleanReason = reason.trim();
      if (cleanReason.length < 5) {
        return {
          success: false,
          error: "Invoice cancellation requires a justification of at least 5 characters.",
          code: "VALIDATION_ERROR",
        };
      }

      const result = await prisma.$transaction(async (tx) => {
        const invoice = await tx.studentFeeInvoice.findUnique({
          where: { id: invoiceId },
          include: { receipts: true },
        });
        if (!invoice) {
          throw new FinanceValidationError("NOT_FOUND", "Invoice not found.");
        }
        if (invoice.status === "CANCELLED") {
          throw new FinanceValidationError("INVOICE_ALREADY_CANCELLED", "Invoice is already cancelled.");
        }
        if (invoice.status === "PAID" || invoice.receipts.length > 0) {
          throw new FinanceValidationError(
            "CANNOT_CANCEL_PAID_INVOICE",
            "Cannot cancel an invoice that has recorded payment receipts."
          );
        }

        const updatedRows = await tx.studentFeeInvoice.updateMany({
          where: { id: invoiceId, status: { in: ["PENDING", "OVERDUE"] } },
          data: {
            status: "CANCELLED",
            remarks: invoice.remarks ? `${invoice.remarks} | Cancelled: ${cleanReason}` : `Cancelled: ${cleanReason}`,
          },
        });
        if (updatedRows.count === 0) {
          throw new FinanceValidationError(
            "INVOICE_STATE_CHANGED",
            "Invoice status changed concurrently and can no longer be cancelled."
          );
        }
        const updated = await tx.studentFeeInvoice.findUniqueOrThrow({ where: { id: invoiceId } });

        await recordFinanceAuditTx(tx, {
          entityType: "INVOICE",
          entityId: updated.id,
          action: "CANCEL_INVOICE",
          actor,
          justification: cleanReason,
          before: { status: invoice.status, totalDemand: invoice.totalDemand },
          after: { status: updated.status, totalDemand: updated.totalDemand },
        });

        return {
          invoiceId: updated.id,
          invoiceNumber: updated.invoiceNumber,
          status: updated.status,
        };
      });

      return { success: true, data: result };
    } catch (err: unknown) {
      if (err instanceof FinanceValidationError) {
        return { success: false, error: err.message, code: err.code };
      }
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to cancel invoice.",
        code: "CANCEL_INVOICE_ERROR",
      };
    }
  }

  /**
   * Records a fee payment receipt transactionally, calculates the remaining balance
   * using integer-paise arithmetic, blocks CANCELLED and PAID invoices, prevents
   * double-counting, and writes immutable FinanceAuditLog entries.
   */
  static async recordFeePayment(
    dto: RecordPaymentDTO,
    actor?: FinanceAuditActor
  ): Promise<Result<PaymentReceiptResult>> {
    try {
      if (!isValidPositiveMoney(dto.amountPaid)) {
        return {
          success: false,
          error: "Payment amount must be a finite number strictly greater than zero (at least ₹0.01).",
          code: "INVALID_AMOUNT",
        };
      }

      if (!dto.transactionReference || !dto.transactionReference.trim()) {
        return {
          success: false,
          error: "A valid transaction reference (UTR, Cheque Number, or Receipt ID) is mandatory.",
          code: "MISSING_TRANSACTION_REF",
        };
      }

      const trimmedRef = dto.transactionReference.trim();
      const paymentPaise = toPaise(dto.amountPaid);

      const transactionResult = await withSqliteRetry(() =>
        prisma.$transaction(async (tx) => {
          const invoice = await tx.studentFeeInvoice.findUnique({
            where: { id: dto.invoiceId },
            include: {
              receipts: true,
              student: true,
              feeStructure: { include: { academicYear: true } },
            },
          });

          if (!invoice) {
            throw new FinanceValidationError("NOT_FOUND", "Target invoice does not exist.");
          }

          if (invoice.status === "CANCELLED") {
            throw new FinanceValidationError(
              "INVOICE_CANCELLED",
              `Cannot record payment against cancelled invoice ${invoice.invoiceNumber}.`
            );
          }

          if (invoice.status === "PAID") {
            throw new FinanceValidationError(
              "INVOICE_ALREADY_PAID",
              "This invoice is already fully cleared. No outstanding balance remains."
            );
          }

          const duplicateRef = await tx.feeReceipt.findUnique({
            where: { transactionReference: trimmedRef },
          });

          if (duplicateRef) {
            throw new FinanceValidationError(
              "DUPLICATE_TRANSACTION_REF",
              `Transaction reference '${trimmedRef}' has already been processed (Receipt: ${duplicateRef.receiptNumber}).`
            );
          }

          const demandPaise = toPaise(invoice.totalDemand);
          const alreadyPaidPaise = sumPaise(invoice.receipts.map((r) => r.amountPaid));
          const outstandingPaise = demandPaise - alreadyPaidPaise;

          if (outstandingPaise <= 0) {
            throw new FinanceValidationError(
              "INVOICE_ALREADY_PAID",
              "No outstanding balance remains on this invoice."
            );
          }

          if (paymentPaise > outstandingPaise) {
            throw new FinanceValidationError(
              "OVERPAYMENT_REJECTED",
              `Payment amount (₹${fromPaise(paymentPaise)}) exceeds remaining outstanding balance (₹${fromPaise(outstandingPaise)}). Overpayments are rejected.`
            );
          }

          const ayCode = invoice.feeStructure?.academicYear?.code || String(new Date().getFullYear());
          const receiptNumber = await allocateFinanceNumberTx(tx, "RECEIPT", ayCode);
          const amountPaidClean = fromPaise(paymentPaise);

          const createdReceipt = await tx.feeReceipt.create({
            data: {
              receiptNumber,
              invoiceId: invoice.id,
              studentId: invoice.studentId,
              amountPaid: amountPaidClean,
              paymentMethod: dto.paymentMethod,
              transactionReference: trimmedRef,
              payerName: dto.payerName?.trim() || invoice.student.fullName,
              remarks: dto.remarks?.trim() || null,
              collectedById: dto.collectedById,
            },
          });

          const newBalancePaise = outstandingPaise - paymentPaise;
          const newStatus = newBalancePaise <= 0 ? "PAID" : "PARTIALLY_PAID";

          await tx.studentFeeInvoice.update({
            where: { id: invoice.id },
            data: { status: newStatus },
          });

          const auditActor = actor || { id: dto.collectedById, role: "SYSTEM_ADMIN" };
          await recordFinanceAuditTx(tx, {
            entityType: "RECEIPT",
            entityId: createdReceipt.id,
            action: "ISSUE_RECEIPT",
            actor: auditActor,
            after: {
              receiptNumber: createdReceipt.receiptNumber,
              invoiceNumber: invoice.invoiceNumber,
              amountPaid: amountPaidClean,
              paymentMethod: dto.paymentMethod,
              transactionReference: trimmedRef,
            },
          });
          await recordFinanceAuditTx(tx, {
            entityType: "INVOICE",
            entityId: invoice.id,
            action: "RECORD_PAYMENT",
            actor: auditActor,
            before: { status: invoice.status, outstandingBalance: fromPaise(outstandingPaise) },
            after: { status: newStatus, outstandingBalance: fromPaise(newBalancePaise) },
          });

          return {
            receipt: createdReceipt,
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            amountPaid: amountPaidClean,
            previousOutstanding: fromPaise(outstandingPaise),
            newOutstanding: fromPaise(newBalancePaise),
            invoiceStatus: newStatus,
          };
        })
      );

      return { success: true, data: transactionResult };
    } catch (err: unknown) {
      if (err instanceof FinanceValidationError) {
        return { success: false, error: err.message, code: err.code };
      }
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to record fee payment.",
        code: "RECORD_PAYMENT_ERROR",
      };
    }
  }

  /**
   * Retrieves the comprehensive double-entry financial ledger for a specific student.
   */
  static async getStudentFeeLedger(
    identifier: string,
    options?: { academicYearId?: string },
    scope?: ProgrammeScope
  ): Promise<Result<StudentFeeLedgerSummary>> {
    try {
      const trimmed = identifier.trim();
      const invoiceWhere: Prisma.StudentFeeInvoiceWhereInput = {
        ...(options?.academicYearId ? { feeStructure: { academicYearId: options.academicYearId } } : {}),
        ...(scope ? { AND: [scopedInvoiceWhere(scope)] } : {}),
      };
      let student = await prisma.student.findUnique({
        where: { id: trimmed },
        include: {
          enrolments: {
            include: { programme: true, semester: true, division: true },
            take: 1,
            orderBy: { enrolledAt: "desc" },
          },
          feeInvoices: {
            ...(invoiceWhere ? { where: invoiceWhere } : {}),
            include: {
              feeStructure: { include: { feeHeads: true } },
              receipts: {
                include: { collectedBy: true },
                orderBy: { paymentDate: "desc" },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!student) {
        student = await prisma.student.findFirst({
          where: {
            OR: [
              { prn: trimmed },
              { rollNumber: trimmed },
              { email: trimmed },
            ],
          },
          include: {
            enrolments: {
              include: { programme: true, semester: true, division: true },
              take: 1,
              orderBy: { enrolledAt: "desc" },
            },
            feeInvoices: {
              ...(invoiceWhere ? { where: invoiceWhere } : {}),
              include: {
                feeStructure: { include: { feeHeads: true } },
                receipts: {
                  include: { collectedBy: true },
                  orderBy: { paymentDate: "desc" },
                },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        });
      }

      if (!student) {
        return { success: false, error: "Student not found.", code: "NOT_FOUND" };
      }

      const activeEnrolment = student.enrolments[0];

      // Retrieve applicable active fee structures for this student's cohort
      let applicableStructures: ApplicableFeeStructureOption[] = [];
      if (activeEnrolment?.programmeId) {
        const matchingStructures = await prisma.feeStructure.findMany({
          where: {
            programmeId: activeEnrolment.programmeId,
            semesterNumber: activeEnrolment.semester?.semesterNumber || 1,
            isActive: true,
          },
          include: {
            academicYear: true,
            feeHeads: true,
          },
        });

        applicableStructures = matchingStructures.map((st) => ({
          id: st.id,
          name: st.name,
          totalAmount: st.totalAmount,
          semesterNumber: st.semesterNumber,
          academicYearName: st.academicYear?.name || "Active Session",
          feeHeads: st.feeHeads.map((h) => ({
            headName: h.headName,
            amount: h.amount,
          })),
        }));
      }

      let demandPaise = 0;
      let paidPaise = 0;
      let activePaidPaise = 0;
      let outstandingPaise = 0;

      const items: StudentFeeLedgerItem[] = student.feeInvoices.map((inv) => {
        const invPaidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        const invDemandPaise = inv.status === "CANCELLED" ? 0 : toPaise(inv.totalDemand);
        const invOutstandingPaise = Math.max(0, invDemandPaise - invPaidPaise);

        demandPaise += invDemandPaise;
        paidPaise += invPaidPaise;
        if (inv.status !== "CANCELLED") {
          activePaidPaise += invPaidPaise;
        }
        outstandingPaise += invOutstandingPaise;

        return {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          structureId: inv.feeStructureId,
          structureName: inv.feeStructure.name,
          totalDemand: fromPaise(toPaise(inv.totalDemand)),
          totalPaid: fromPaise(invPaidPaise),
          outstandingBalance: fromPaise(invOutstandingPaise),
          status: inv.status,
          dueDate: inv.dueDate,
          createdAt: inv.createdAt,
          feeHeads: inv.feeStructure.feeHeads.map((h) => ({
            headName: h.headName,
            amount: h.amount,
          })),
          receipts: inv.receipts.map((r) => ({
            id: r.id,
            receiptNumber: r.receiptNumber,
            amountPaid: r.amountPaid,
            paymentDate: r.paymentDate,
            paymentMethod: r.paymentMethod,
            transactionReference: r.transactionReference,
            payerName: r.payerName,
            collectedByName: r.collectedBy?.fullName || "Cashier Desk",
            remarks: r.remarks,
          })),
        };
      });

      const totalDemand = fromPaise(demandPaise);
      const totalPaid = fromPaise(paidPaise);
      const outstandingBalance = fromPaise(outstandingPaise);

      let feeClearanceStatus: "CLEARED" | "PARTIALLY_CLEARED" | "PENDING_DUES" | "NOT_INVOICED" = "PENDING_DUES";

      const activeInvoices = student.feeInvoices.filter((i) => i.status !== "CANCELLED");
      if (activeInvoices.length === 0) {
        feeClearanceStatus = "NOT_INVOICED";
      } else if (outstandingBalance === 0 && demandPaise > 0) {
        feeClearanceStatus = "CLEARED";
      } else if (activePaidPaise > 0) {
        feeClearanceStatus = "PARTIALLY_CLEARED";
      } else {
        feeClearanceStatus = "PENDING_DUES";
      }

      return {
        success: true,
        data: {
          studentId: student.id,
          rollNumber: student.rollNumber,
          prn: student.prn,
          fullName: student.fullName,
          programmeName: activeEnrolment?.programme?.name || "Unenrolled",
          semesterNumber: activeEnrolment?.semester?.semesterNumber || 1,
          divisionName: activeEnrolment?.division?.name || "Unassigned",
          activeEnrolmentId: activeEnrolment?.id,
          totalDemand: activeInvoices.length === 0 ? 0 : totalDemand,
          totalPaid,
          outstandingBalance: activeInvoices.length === 0 ? 0 : outstandingBalance,
          feeClearanceStatus,
          invoices: items,
          applicableStructures,
        },
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to retrieve student fee ledger.",
        code: "GET_LEDGER_ERROR",
      };
    }
  }

  /**
   * Retrieves the institutional defaulter list (students with outstanding balances).
   */
  static async getDefaulterList(filters?: { programmeId?: string }, scope?: ProgrammeScope): Promise<Result<DefaulterItem[]>> {
    try {
      const invoices = await prisma.studentFeeInvoice.findMany({
        where: {
          ...(scope ? { AND: [scopedInvoiceWhere(scope)] } : {}),
          status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
          ...(filters?.programmeId ? { feeStructure: { programmeId: filters.programmeId } } : {}),
        },
        include: {
          student: {
            include: {
              enrolments: {
                include: { programme: true, semester: true },
                take: 1,
                orderBy: { enrolledAt: "desc" },
              },
            },
          },
          feeStructure: { include: { programme: true } },
          receipts: true,
        },
      });

      // Group by student
      const studentMap = new Map<string, DefaulterItem>();

      for (const inv of invoices) {
        const paidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        const demandPaise = toPaise(inv.totalDemand);
        const balancePaise = Math.max(0, demandPaise - paidPaise);

        if (balancePaise > 0) {
          const paid = fromPaise(paidPaise);
          const balance = fromPaise(balancePaise);
          const s = inv.student;
          const current = studentMap.get(s.id);
          if (current) {
            current.totalDemand = fromPaise(toPaise(current.totalDemand) + demandPaise);
            current.totalPaid = fromPaise(toPaise(current.totalPaid) + paidPaise);
            current.outstandingBalance = fromPaise(toPaise(current.outstandingBalance) + balancePaise);
          } else {
            studentMap.set(s.id, {
              studentId: s.id,
              rollNumber: s.rollNumber,
              prn: s.prn,
              fullName: s.fullName,
              programmeCode: inv.feeStructure.programme.code,
              programmeName: inv.feeStructure.programme.name,
              semesterNumber: inv.feeStructure.semesterNumber,
              totalDemand: fromPaise(demandPaise),
              totalPaid: paid,
              outstandingBalance: balance,
              overdueSince: inv.dueDate,
              status: inv.status,
            });
          }
        }
      }

      return { success: true, data: Array.from(studentMap.values()) };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to retrieve defaulter list.",
        code: "GET_DEFAULTERS_ERROR",
      };
    }
  }

  /**
   * Retrieves institutional finance overview metrics.
   */
  static async getFinanceOverview(scope?: ProgrammeScope): Promise<Result<FinanceOverviewSummary>> {
    try {
      const invoices = await prisma.studentFeeInvoice.findMany({
        ...(scope ? { where: scopedInvoiceWhere(scope) } : {}),
        include: { receipts: true },
      });

      let demandPaise = 0;
      let collectedPaise = 0;
      let outstandingPaise = 0;
      let activeInvoiceCount = 0;
      let pendingInvoices = 0;
      let partiallyPaidInvoices = 0;
      let paidInvoices = 0;
      let overdueInvoices = 0;
      let cancelledInvoices = 0;

      for (const inv of invoices) {
        const invPaidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        collectedPaise += invPaidPaise;
        if (inv.status === "CANCELLED") {
          cancelledInvoices += 1;
        } else {
          const invDemandPaise = toPaise(inv.totalDemand);
          demandPaise += invDemandPaise;
          outstandingPaise += Math.max(0, invDemandPaise - invPaidPaise);
          activeInvoiceCount += 1;
          if (inv.status === "PENDING") pendingInvoices += 1;
          else if (inv.status === "PARTIALLY_PAID") partiallyPaidInvoices += 1;
          else if (inv.status === "PAID") paidInvoices += 1;
          else if (inv.status === "OVERDUE") overdueInvoices += 1;
        }
      }

      const totalDemand = fromPaise(demandPaise);
      const totalCollected = fromPaise(collectedPaise);
      const totalOutstanding = fromPaise(outstandingPaise);
      const collectionRate = demandPaise > 0 ? (collectedPaise / demandPaise) * 100 : 0;

      const totalStructures = await prisma.feeStructure.count({
        where: {
          isActive: true,
          ...(scope ? { programmeId: { in: scope.programmeIds } } : {}),
        },
      });
      const totalReceipts = await prisma.feeReceipt.count({
        where: scope
          ? { studentId: { in: scope.studentIds }, invoice: scopedInvoiceWhere(scope) }
          : undefined,
      });

      return {
        success: true,
        data: {
          totalDemand,
          totalCollected,
          totalOutstanding,
          collectionRate: Math.round(collectionRate * 10) / 10,
          totalInvoices: activeInvoiceCount,
          totalInvoicesAll: invoices.length,
          pendingInvoices,
          partiallyPaidInvoices,
          paidInvoices,
          overdueInvoices,
          cancelledInvoices,
          totalReceipts,
          totalStructures,
        },
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to retrieve finance overview.",
        code: "GET_OVERVIEW_ERROR",
      };
    }
  }

  /**
   * Retrieves the institutional Student Invoices directory with optional search and filters.
   * Read-only; calculates paid/outstanding strictly in integer paise.
   */
  static async getInvoicesDirectory(filters?: {
    search?: string;
    academicYearId?: string;
    status?: string;
  }, scope?: ProgrammeScope): Promise<Result<InvoiceDirectoryItem[]>> {
    try {
      const where: Prisma.StudentFeeInvoiceWhereInput = {};
      if (scope) where.AND = [scopedInvoiceWhere(scope)];
      if (filters?.status && filters.status !== "ALL") {
        where.status = filters.status;
      }
      if (filters?.academicYearId && filters.academicYearId !== "ALL") {
        where.feeStructure = { academicYearId: filters.academicYearId };
      }

      const rows = await prisma.studentFeeInvoice.findMany({
        where,
        include: {
          student: true,
          enrolment: {
            include: {
              academicYear: true,
              programme: true,
              semester: true,
            },
          },
          feeStructure: {
            include: {
              academicYear: true,
              feeHeads: { orderBy: { headName: "asc" } },
            },
          },
          receipts: {
            include: { collectedBy: { select: { fullName: true } } },
            orderBy: { paymentDate: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const q = (filters?.search || "").trim().toLowerCase();
      const mapped: InvoiceDirectoryItem[] = [];

      for (const inv of rows) {
        if (q) {
          const matches =
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.student.fullName.toLowerCase().includes(q) ||
            inv.student.prn.toLowerCase().includes(q) ||
            inv.student.rollNumber.toLowerCase().includes(q);
          if (!matches) continue;
        }

        const demandPaise = toPaise(inv.totalDemand);
        const paidPaise = sumPaise(inv.receipts.map((r) => r.amountPaid));
        const outstandingPaise =
          inv.status === "CANCELLED" ? 0 : Math.max(0, demandPaise - paidPaise);

        const ay = inv.feeStructure?.academicYear ?? inv.enrolment?.academicYear;

        mapped.push({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          studentId: inv.studentId,
          studentName: inv.student.fullName,
          prn: inv.student.prn,
          rollNumber: inv.student.rollNumber,
          academicYearId: ay?.id ?? "",
          academicYearCode: ay?.code ?? "",
          academicYearName: ay?.name ?? "",
          programmeCode: inv.enrolment?.programme?.code ?? "",
          programmeName: inv.enrolment?.programme?.name ?? "",
          semesterNumber: inv.enrolment?.semester?.semesterNumber ?? null,
          structureId: inv.feeStructureId,
          structureName: inv.feeStructure?.name ?? "",
          feeHeads: (inv.feeStructure?.feeHeads ?? []).map((h) => ({
            headName: h.headName,
            amount: fromPaise(toPaise(h.amount)),
            isOptional: h.isOptional,
          })),
          totalDemand: fromPaise(demandPaise),
          totalPaid: fromPaise(paidPaise),
          outstandingBalance: fromPaise(outstandingPaise),
          status: inv.status,
          dueDate: inv.dueDate,
          remarks: inv.remarks,
          createdAt: inv.createdAt,
          receiptCount: inv.receipts.length,
          receipts: inv.receipts.map((r) => ({
            id: r.id,
            receiptNumber: r.receiptNumber,
            amountPaid: fromPaise(toPaise(r.amountPaid)),
            paymentDate: r.paymentDate,
            paymentMethod: r.paymentMethod,
            transactionReference: r.transactionReference,
            payerName: r.payerName,
            collectedByName: r.collectedBy?.fullName ?? null,
            remarks: r.remarks,
          })),
        });
      }

      return { success: true, data: mapped };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load invoices directory.",
        code: "GET_INVOICES_ERROR",
      };
    }
  }

  /**
   * Retrieves the institutional Payments & Receipts register.
   * Read-only; preserves all historical receipts including those linked to cancelled invoices.
   */
  static async getReceiptsDirectory(filters?: {
    search?: string;
    paymentMethod?: string;
  }, scope?: ProgrammeScope): Promise<Result<ReceiptDirectoryItem[]>> {
    try {
      const where: Prisma.FeeReceiptWhereInput = {};
      if (scope) {
        where.studentId = { in: scope.studentIds };
        where.invoice = scopedInvoiceWhere(scope);
      }
      if (filters?.paymentMethod && filters.paymentMethod !== "ALL") {
        where.paymentMethod = filters.paymentMethod;
      }

      const rows = await prisma.feeReceipt.findMany({
        where,
        include: {
          student: true,
          collectedBy: { select: { fullName: true } },
          invoice: {
            include: {
              enrolment: { include: { programme: true, academicYear: true } },
              feeStructure: { include: { academicYear: true } },
            },
          },
        },
        orderBy: { paymentDate: "desc" },
      });

      const q = (filters?.search || "").trim().toLowerCase();
      const mapped: ReceiptDirectoryItem[] = [];

      for (const r of rows) {
        if (q) {
          const matches =
            r.receiptNumber.toLowerCase().includes(q) ||
            r.invoice.invoiceNumber.toLowerCase().includes(q) ||
            r.student.fullName.toLowerCase().includes(q) ||
            r.student.prn.toLowerCase().includes(q) ||
            r.student.rollNumber.toLowerCase().includes(q) ||
            r.transactionReference.toLowerCase().includes(q);
          if (!matches) continue;
        }

        const ay = r.invoice.feeStructure?.academicYear ?? r.invoice.enrolment?.academicYear;

        mapped.push({
          id: r.id,
          receiptNumber: r.receiptNumber,
          invoiceId: r.invoiceId,
          invoiceNumber: r.invoice.invoiceNumber,
          invoiceStatus: r.invoice.status,
          studentId: r.studentId,
          studentName: r.student.fullName,
          prn: r.student.prn,
          rollNumber: r.student.rollNumber,
          academicYearCode: ay?.code ?? "",
          academicYearName: ay?.name ?? "",
          programmeCode: r.invoice.enrolment?.programme?.code ?? "",
          amountPaid: fromPaise(toPaise(r.amountPaid)),
          paymentDate: r.paymentDate,
          paymentMethod: r.paymentMethod,
          transactionReference: r.transactionReference,
          payerName: r.payerName,
          collectedByName: r.collectedBy?.fullName ?? null,
          remarks: r.remarks,
        });
      }

      return { success: true, data: mapped };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load receipts directory.",
        code: "GET_RECEIPTS_ERROR",
      };
    }
  }

  /**
   * Read-only lookup of a single persisted FeeReceipt for printable A4 receipt rendering.
   * Never creates or mutates any database record.
   */
  static async getReceiptById(receiptId: string): Promise<Result<PrintableReceiptData>> {
    try {
      const cleanId = (receiptId || "").trim();
      if (!cleanId) {
        return { success: false, error: "Invalid receipt identifier.", code: "INVALID_RECEIPT_ID" };
      }

      const receipt = await prisma.feeReceipt.findFirst({
        where: { OR: [{ id: cleanId }, { receiptNumber: cleanId }] },
        include: {
          student: true,
          collectedBy: { select: { fullName: true } },
          invoice: {
            include: {
              receipts: true,
              enrolment: {
                include: {
                  programme: true,
                  semester: true,
                  academicYear: true,
                },
              },
              feeStructure: {
                include: {
                  academicYear: true,
                  feeHeads: { orderBy: { headName: "asc" } },
                },
              },
            },
          },
        },
      });

      if (!receipt) {
        return { success: false, error: "Receipt not found.", code: "NOT_FOUND" };
      }

      const demandPaise = toPaise(receipt.invoice.totalDemand);
      const totalPaidPaise = sumPaise(receipt.invoice.receipts.map((r) => r.amountPaid));
      const remainingPaise =
        receipt.invoice.status === "CANCELLED" ? 0 : Math.max(0, demandPaise - totalPaidPaise);
      const ay = receipt.invoice.feeStructure?.academicYear ?? receipt.invoice.enrolment?.academicYear;

      return {
        success: true,
        data: {
          id: receipt.id,
          receiptNumber: receipt.receiptNumber,
          paymentDate: receipt.paymentDate,
          amountPaid: fromPaise(toPaise(receipt.amountPaid)),
          paymentMethod: receipt.paymentMethod,
          transactionReference: receipt.transactionReference,
          payerName: receipt.payerName,
          remarks: receipt.remarks,
          collectedByName: receipt.collectedBy?.fullName ?? null,
          student: {
            id: receipt.student.id,
            fullName: receipt.student.fullName,
            prn: receipt.student.prn,
            rollNumber: receipt.student.rollNumber,
            programmeName: receipt.invoice.enrolment?.programme?.name ?? "",
            programmeCode: receipt.invoice.enrolment?.programme?.code ?? "",
            semesterNumber: receipt.invoice.enrolment?.semester?.semesterNumber ?? null,
          },
          invoice: {
            id: receipt.invoice.id,
            invoiceNumber: receipt.invoice.invoiceNumber,
            status: receipt.invoice.status,
            totalDemand: fromPaise(demandPaise),
            totalPaidOnInvoice: fromPaise(totalPaidPaise),
            remainingBalance: fromPaise(remainingPaise),
            dueDate: receipt.invoice.dueDate,
            structureName: receipt.invoice.feeStructure?.name ?? "",
            academicYearCode: ay?.code ?? "",
            academicYearName: ay?.name ?? "",
            feeHeads: (receipt.invoice.feeStructure?.feeHeads ?? []).map((h) => ({
              headName: h.headName,
              amount: fromPaise(toPaise(h.amount)),
              isOptional: h.isOptional,
            })),
          },
        },
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to load printable receipt.",
        code: "GET_RECEIPT_ERROR",
      };
    }
  }
}
