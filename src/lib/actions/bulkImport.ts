"use server";

import prisma from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { getProgrammeScope, scopeDenied } from "@/lib/auth/programmeScope";
import { Result } from "@/lib/dal/types";
import type { DataOrigin } from "@/lib/utils/dataProvenance";
import {
  assertSupportedImportFormat,
  buildErrorReportCsv,
  mapAndValidateFacultyCsv,
  mapAndValidateStudentCsv,
  parseCsvTable,
  type BulkImportSummary,
  type FacultyColumnMapping,
  type ImportRowError,
  type StudentColumnMapping,
} from "@/lib/utils/bulkImport";

const DEFAULT_CHUNK_SIZE = 100;

export interface ImportAuditEvent {
  entityType: "STUDENT" | "FACULTY";
  actorId: string;
  actorRole: string;
  sourceFileName: string;
  origin: DataOrigin;
  dryRun: boolean;
  totalRows: number;
  insertedCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  timestampIso: string;
}

export async function bulkImportStudentsAction(input: {
  fileName: string;
  csvText: string;
  mapping: StudentColumnMapping;
  origin: DataOrigin;
  dryRun?: boolean;
  chunkSize?: number;
  atomicAllOrNothing?: boolean;
}): Promise<Result<BulkImportSummary & { audit: ImportAuditEvent }>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  const formatCheck = assertSupportedImportFormat(input.fileName);
  if (!formatCheck.ok) {
    return { success: false, error: formatCheck.error, code: "UNSUPPORTED_FORMAT" };
  }

  const scope = await getProgrammeScope(user);
  if (!scope.success) return scopeDenied();

  const dryRun = input.dryRun !== false; // default true (safe preview)
  const chunkSize = Math.max(10, Math.min(250, input.chunkSize ?? DEFAULT_CHUNK_SIZE));
  const table = parseCsvTable(input.csvText || "");
  if (table.rows.length === 0) {
    return { success: false, error: "CSV contains no data rows to import.", code: "EMPTY_CSV" };
  }

  const { valid, errors: parseErrors, warnings } = mapAndValidateStudentCsv(
    table,
    input.mapping,
    input.origin
  );

  // Resolve academic hierarchy lookup maps once
  const [years, programmes, semesters, divisions] = await Promise.all([
    prisma.academicYear.findMany({ select: { id: true, code: true } }),
    prisma.programme.findMany({ select: { id: true, code: true } }),
    prisma.semester.findMany({ select: { id: true, programmeId: true, semesterNumber: true } }),
    prisma.division.findMany({ select: { id: true, semesterId: true, name: true } }),
  ]);

  const yearByCode = new Map(years.map((y) => [y.code.trim(), y.id]));
  const progByCode = new Map(programmes.map((p) => [p.code.trim().toUpperCase(), p.id]));
  const semKey = (progId: string, semNum: number) => `${progId}:${semNum}`;
  const semByKey = new Map(semesters.map((s) => [semKey(s.programmeId, s.semesterNumber), s.id]));
  const divKey = (semId: string, name: string) => `${semId}:${name.trim().toLowerCase()}`;
  const divByKey = new Map(divisions.map((d) => [divKey(d.semesterId, d.name), d.id]));

  const errors: ImportRowError[] = [...parseErrors];
  const ready: Array<{
    row: (typeof valid)[number];
    academicYearId: string;
    programmeId: string;
    semesterId: string;
    divisionId: string;
  }> = [];

  for (const row of valid) {
    const academicYearId = yearByCode.get(row.academicYearCode);
    const programmeId = progByCode.get(row.programmeCode);
    if (!academicYearId) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.prn, field: "academicYearCode", code: "UNKNOWN_ACADEMIC_YEAR", message: `Academic year '${row.academicYearCode}' not found.` });
      continue;
    }
    if (!programmeId) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.prn, field: "programmeCode", code: "UNKNOWN_PROGRAMME", message: `Programme '${row.programmeCode}' not found.` });
      continue;
    }
    if (scope.data && !scope.data.programmeIds.includes(programmeId)) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.prn, field: "programmeCode", code: "FORBIDDEN_PROGRAMME_SCOPE", message: `Programme '${row.programmeCode}' is outside your authorized scope.` });
      continue;
    }
    const semesterId = semByKey.get(semKey(programmeId, row.semesterNumber));
    if (!semesterId) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.prn, field: "semesterNumber", code: "UNKNOWN_SEMESTER", message: `Semester ${row.semesterNumber} not found for '${row.programmeCode}'.` });
      continue;
    }
    const divisionId = divByKey.get(divKey(semesterId, row.divisionName));
    if (!divisionId) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.prn, field: "divisionName", code: "UNKNOWN_DIVISION", message: `Division '${row.divisionName}' not found for '${row.programmeCode}' Sem ${row.semesterNumber}.` });
      continue;
    }
    ready.push({ row, academicYearId, programmeId, semesterId, divisionId });
  }

  // Idempotent duplicate check against existing DB records
  const existingStudents = await prisma.student.findMany({
    where: {
      OR: [
        { prn: { in: ready.map((r) => r.row.prn) } },
        { rollNumber: { in: ready.map((r) => r.row.rollNumber) } },
        { email: { in: ready.map((r) => r.row.email) } },
      ],
    },
    select: { id: true, prn: true, rollNumber: true, email: true },
  });
  const existingByPrn = new Map(existingStudents.map((student) => [student.prn, student]));
  const existingByRoll = new Map(existingStudents.map((student) => [student.rollNumber, student]));
  const existingByEmail = new Map(existingStudents.map((student) => [student.email.toLowerCase(), student]));
  let skippedDuplicateCount = 0;
  const toInsert = ready.filter((item) => {
    const matches = new Map<string, (typeof existingStudents)[number]>();
    for (const existing of [
      existingByPrn.get(item.row.prn),
      existingByRoll.get(item.row.rollNumber),
      existingByEmail.get(item.row.email),
    ]) if (existing) matches.set(existing.id, existing);
    const exactMatch = matches.size === 1 && [...matches.values()].some((student) =>
      student.prn === item.row.prn && student.rollNumber === item.row.rollNumber &&
      student.email.toLowerCase() === item.row.email
    );
    if (exactMatch) {
      skippedDuplicateCount += 1;
      return false; // Idempotent retry match — never overwrite
    }
    if (matches.size > 0) {
      errors.push({
        rowNumber: item.row.rowNumber,
        identifier: item.row.prn,
        code: "CONFLICTING_DUPLICATE",
        message: "Conflicts with an existing student record on PRN, roll number, or email.",
      });
      return false;
    }
    return true;
  });

  let insertedCount = 0;
  let chunksProcessed = 0;
  let rolledBackChunks = 0;

  if (!dryRun && !(input.atomicAllOrNothing && errors.length > 0)) {
    for (let i = 0; i < toInsert.length; i += chunkSize) {
      const chunk = toInsert.slice(i, i + chunkSize);
      chunksProcessed += 1;
      try {
        await prisma.$transaction(async (tx) => {
          for (const item of chunk) {
            const stu = await tx.student.create({
              data: {
                prn: item.row.prn,
                rollNumber: item.row.rollNumber,
                fullName: item.row.fullName,
                email: item.row.email,
                phone: item.row.phone,
                dob: item.row.dob,
                gender: item.row.gender,
                status: "ACTIVE",
              },
            });
            await tx.enrolment.create({
              data: {
                studentId: stu.id,
                academicYearId: item.academicYearId,
                programmeId: item.programmeId,
                semesterId: item.semesterId,
                divisionId: item.divisionId,
                status: "ENROLLED",
              },
            });
          }
        });
        insertedCount += chunk.length;
      } catch (err) {
        rolledBackChunks += 1;
        const msg = err instanceof Error ? err.message : "Transaction rolled back.";
        for (const item of chunk) {
          errors.push({
            rowNumber: item.row.rowNumber,
            identifier: item.row.prn,
            code: "BATCH_ROLLBACK",
            message: `Chunk ${chunksProcessed} rolled back safely: ${msg}`,
          });
        }
      }
    }
  }

  const audit: ImportAuditEvent = {
    entityType: "STUDENT",
    actorId: user.id,
    actorRole: user.role,
    sourceFileName: input.fileName,
    origin: input.origin,
    dryRun,
    totalRows: table.rows.length,
    insertedCount,
    skippedDuplicateCount,
    failedCount: errors.length,
    timestampIso: new Date().toISOString(),
  };
  console.info("[BULK_IMPORT_AUDIT]", JSON.stringify(audit));

  return {
    success: true,
    data: {
      entityType: "STUDENT",
      origin: input.origin,
      dryRun,
      totalRows: table.rows.length,
      validRows: ready.length,
      insertedCount,
      skippedDuplicateCount,
      failedCount: errors.length,
      partialSuccess: !dryRun && insertedCount > 0 && errors.length > 0,
      warnings,
      errors,
      errorReportCsv: buildErrorReportCsv(errors),
      chunksProcessed,
      rolledBackChunks,
      audit,
    },
  };
}

export async function bulkImportFacultyAction(input: {
  fileName: string;
  csvText: string;
  mapping: FacultyColumnMapping;
  origin: DataOrigin;
  dryRun?: boolean;
  chunkSize?: number;
}): Promise<Result<BulkImportSummary & { audit: ImportAuditEvent }>> {
  const guard = await requirePermission("MANAGE_ACADEMICS");
  if (!guard.success || !guard.data) return guard as Result<never>;
  const user = guard.data;

  if (user.role !== "SYSTEM_ADMIN") {
    return scopeDenied();
  }

  const formatCheck = assertSupportedImportFormat(input.fileName);
  if (!formatCheck.ok) {
    return { success: false, error: formatCheck.error, code: "UNSUPPORTED_FORMAT" };
  }

  const dryRun = input.dryRun !== false;
  const chunkSize = Math.max(10, Math.min(250, input.chunkSize ?? DEFAULT_CHUNK_SIZE));
  const table = parseCsvTable(input.csvText || "");
  if (table.rows.length === 0) {
    return { success: false, error: "CSV contains no data rows to import.", code: "EMPTY_CSV" };
  }

  const { valid, errors: parseErrors, warnings } = mapAndValidateFacultyCsv(
    table,
    input.mapping,
    input.origin
  );

  const departments = await prisma.department.findMany({ select: { id: true, code: true } });
  const deptByCode = new Map(departments.map((d) => [d.code.trim().toUpperCase(), d.id]));

  const errors: ImportRowError[] = [...parseErrors];
  const ready: Array<{ row: (typeof valid)[number]; departmentId: string }> = [];
  for (const row of valid) {
    const departmentId = deptByCode.get(row.departmentCode);
    if (!departmentId) {
      errors.push({ rowNumber: row.rowNumber, identifier: row.employeeId, field: "departmentCode", code: "UNKNOWN_DEPARTMENT", message: `Department '${row.departmentCode}' not found.` });
      continue;
    }
    ready.push({ row, departmentId });
  }

  const existingStaff = await prisma.staff.findMany({
    where: {
      OR: [
        { employeeId: { in: ready.map((r) => r.row.employeeId) } },
        { email: { in: ready.map((r) => r.row.email) } },
      ],
    },
    select: { id: true, employeeId: true, email: true },
  });
  const existingByEmployeeId = new Map(existingStaff.map((staff) => [staff.employeeId, staff]));
  const existingFacultyByEmail = new Map(existingStaff.map((staff) => [staff.email.toLowerCase(), staff]));
  let skippedDuplicateCount = 0;
  const toInsert = ready.filter((item) => {
    const matches = new Map<string, (typeof existingStaff)[number]>();
    for (const existing of [existingByEmployeeId.get(item.row.employeeId), existingFacultyByEmail.get(item.row.email)]) {
      if (existing) matches.set(existing.id, existing);
    }
    const exactMatch = matches.size === 1 && [...matches.values()].some((staff) =>
      staff.employeeId === item.row.employeeId && staff.email.toLowerCase() === item.row.email
    );
    if (exactMatch) {
      skippedDuplicateCount += 1;
      return false;
    }
    if (matches.size > 0) {
      errors.push({
        rowNumber: item.row.rowNumber,
        identifier: item.row.employeeId,
        code: "CONFLICTING_DUPLICATE",
        message: "Conflicts with an existing staff record on employeeId or email.",
      });
      return false;
    }
    return true;
  });

  let insertedCount = 0;
  let chunksProcessed = 0;
  let rolledBackChunks = 0;

  if (!dryRun) {
    for (let i = 0; i < toInsert.length; i += chunkSize) {
      const chunk = toInsert.slice(i, i + chunkSize);
      chunksProcessed += 1;
      try {
        await prisma.$transaction(async (tx) => {
          for (const item of chunk) {
            await tx.staff.create({
              data: {
                employeeId: item.row.employeeId,
                fullName: item.row.fullName,
                email: item.row.email,
                phone: item.row.phone,
                departmentId: item.departmentId,
                designation: item.row.designation,
                category: item.row.category,
                dateOfJoining: new Date(),
                status: "ACTIVE",
              },
            });
          }
        });
        insertedCount += chunk.length;
      } catch (err) {
        rolledBackChunks += 1;
        const msg = err instanceof Error ? err.message : "Transaction rolled back.";
        for (const item of chunk) {
          errors.push({
            rowNumber: item.row.rowNumber,
            identifier: item.row.employeeId,
            code: "BATCH_ROLLBACK",
            message: `Chunk ${chunksProcessed} rolled back safely: ${msg}`,
          });
        }
      }
    }
  }

  const audit: ImportAuditEvent = {
    entityType: "FACULTY",
    actorId: user.id,
    actorRole: user.role,
    sourceFileName: input.fileName,
    origin: input.origin,
    dryRun,
    totalRows: table.rows.length,
    insertedCount,
    skippedDuplicateCount,
    failedCount: errors.length,
    timestampIso: new Date().toISOString(),
  };
  console.info("[BULK_IMPORT_AUDIT]", JSON.stringify(audit));

  return {
    success: true,
    data: {
      entityType: "FACULTY",
      origin: input.origin,
      dryRun,
      totalRows: table.rows.length,
      validRows: ready.length,
      insertedCount,
      skippedDuplicateCount,
      failedCount: errors.length,
      partialSuccess: !dryRun && insertedCount > 0 && errors.length > 0,
      warnings,
      errors,
      errorReportCsv: buildErrorReportCsv(errors),
      chunksProcessed,
      rolledBackChunks,
      audit,
    },
  };
}
