import { Prisma, PrismaClient } from "@prisma/client";
import prisma from "@/lib/db";

export class DivisionCapacityError extends Error {
  constructor(
    public readonly code: "DIVISION_NOT_FOUND" | "DIVISION_CAPACITY_EXCEEDED",
    message: string
  ) {
    super(message);
    this.name = "DivisionCapacityError";
  }
}

export interface DivisionCapacityCheckParams {
  divisionId: string;
  academicYearId: string;
  additionalCount?: number;
  excludeStudentId?: string;
}

export interface DivisionCapacityCheckResult {
  allowed: boolean;
  divisionName: string;
  maxCapacity: number;
  currentEnrolled: number;
  code?: "DIVISION_NOT_FOUND" | "DIVISION_CAPACITY_EXCEEDED";
  error?: string;
}

function isRetryableLockError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code) : "";
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === "P2034" ||
    code === "P2028" ||
    msg.includes("database is locked") ||
    msg.includes("sqlite_busy") ||
    msg.includes("deadlock") ||
    msg.includes("write conflict")
  );
}

/**
 * Executes a Prisma transaction with bounded retries on transient lock contention
 * so concurrent requests competing for the last division seat serialize deterministically.
 */
export async function runCapacityTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  db: PrismaClient = prisma
): Promise<T> {
  const maxAttempts = 8;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await db.$transaction(fn, { maxWait: 5000, timeout: 30000 });
    } catch (error) {
      if (attempt < maxAttempts && isRetryableLockError(error)) {
        const delayMs = 15 + Math.floor(Math.random() * 45) * attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  throw new Error("Exceeded capacity transaction retry attempts.");
}

/**
 * Locks the target Division row inside the active transaction and checks active (ENROLLED)
 * capacity for the specified academicYearId, optionally excluding a student already being edited.
 */
export async function lockAndCheckDivisionCapacityInTx(
  tx: Prisma.TransactionClient,
  params: DivisionCapacityCheckParams
): Promise<DivisionCapacityCheckResult> {
  const additionalCount = params.additionalCount ?? 1;
  const locked = await tx.$executeRaw`UPDATE "Division" SET "maxCapacity" = "maxCapacity" WHERE "id" = ${params.divisionId}`;
  if (locked === 0) {
    return {
      allowed: false,
      divisionName: "",
      maxCapacity: 0,
      currentEnrolled: 0,
      code: "DIVISION_NOT_FOUND",
      error: "Selected division does not exist.",
    };
  }

  const division = await tx.division.findUnique({
    where: { id: params.divisionId },
    select: { name: true, maxCapacity: true },
  });
  if (!division) {
    return {
      allowed: false,
      divisionName: "",
      maxCapacity: 0,
      currentEnrolled: 0,
      code: "DIVISION_NOT_FOUND",
      error: "Selected division does not exist.",
    };
  }

  const currentEnrolled = await tx.enrolment.count({
    where: {
      divisionId: params.divisionId,
      academicYearId: params.academicYearId,
      status: "ENROLLED",
      ...(params.excludeStudentId ? { studentId: { not: params.excludeStudentId } } : {}),
    },
  });

  if (currentEnrolled + additionalCount > division.maxCapacity) {
    return {
      allowed: false,
      divisionName: division.name,
      maxCapacity: division.maxCapacity,
      currentEnrolled,
      code: "DIVISION_CAPACITY_EXCEEDED",
      error: `DIVISION_CAPACITY_EXCEEDED: Division '${division.name}' has capacity ${division.maxCapacity} with ${currentEnrolled} active enrolment(s) for this academic year. Cannot place ${additionalCount} student(s).`,
    };
  }

  return {
    allowed: true,
    divisionName: division.name,
    maxCapacity: division.maxCapacity,
    currentEnrolled,
  };
}

/**
 * Batch capacity reservation inside an active transaction (used by bulk student import).
 * Locks all referenced divisions in sorted order, counts active (ENROLLED) enrolments per
 * (divisionId, academicYearId), and reserves seats sequentially.
 */
export async function reserveDivisionCapacitiesInTx(
  tx: Prisma.TransactionClient,
  requests: Array<{ divisionId: string; academicYearId: string; divisionName?: string; academicYearCode?: string }>
): Promise<Array<{ allowed: boolean; maxCapacity: number; safeMessage?: string }>> {
  if (requests.length === 0) return [];
  const divIds = [...new Set(requests.map((r) => r.divisionId))].sort();
  for (const divId of divIds) {
    await tx.$executeRaw`UPDATE "Division" SET "maxCapacity" = "maxCapacity" WHERE "id" = ${divId}`;
  }
  const yearIds = [...new Set(requests.map((r) => r.academicYearId))];
  const [divisionRows, enrolledRows] = await Promise.all([
    tx.division.findMany({ where: { id: { in: divIds } }, select: { id: true, name: true, maxCapacity: true } }),
    tx.$queryRaw<Array<{ divisionId: string; academicYearId: string; cnt: number | bigint }>>`
      SELECT "divisionId","academicYearId",COUNT(*) AS "cnt"
      FROM "Enrolment"
      WHERE "status"='ENROLLED'
        AND "divisionId" IN (${Prisma.join(divIds)})
        AND "academicYearId" IN (${Prisma.join(yearIds)})
      GROUP BY "divisionId","academicYearId"
    `,
  ]);
  const divMap = new Map(divisionRows.map((d) => [d.id, d]));
  const countByPair = new Map(enrolledRows.map((r) => [`${r.divisionId}:${r.academicYearId}`, Number(r.cnt)]));

  return requests.map((req) => {
    const div = divMap.get(req.divisionId);
    const maxCapacity = div?.maxCapacity ?? 0;
    const pairKey = `${req.divisionId}:${req.academicYearId}`;
    const current = countByPair.get(pairKey) ?? 0;
    if (current < maxCapacity) {
      countByPair.set(pairKey, current + 1);
      return { allowed: true, maxCapacity };
    }
    const name = req.divisionName ?? div?.name ?? "";
    const yearSuffix = req.academicYearCode ? ` for academic year ${req.academicYearCode}` : "";
    return {
      allowed: false,
      maxCapacity,
      safeMessage: `Division '${name}' has reached its maximum capacity of ${maxCapacity}${yearSuffix}.`,
    };
  });
}
