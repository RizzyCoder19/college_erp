/**
 * Reusable Bulk Import Parser, Column Mapper, Validator & Error Report Builder
 * Zero new dependencies: native RFC-4180 CSV parser; reuses existing
 * dataProvenance.ts validators and csv.ts formula-injection-safe writer.
 * XLSX input is explicitly rejected with a clear fail-closed message until
 * an approved spreadsheet parser dependency is authorized.
 */
import { buildCsvDocument } from "./csv";
import {
  type DataOrigin,
  validateStudentImportBatch,
  validateFacultyImportBatch,
} from "./dataProvenance";

export type BulkImportEntityType = "STUDENT" | "FACULTY";

export interface StudentColumnMapping {
  prn: string;
  rollNumber: string;
  fullName: string;
  email: string;
  phone: string;
  dob?: string;
  gender?: string;
  programmeCode: string;
  academicYearCode: string;
  semesterNumber: string;
  divisionName: string;
}

export interface FacultyColumnMapping {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  departmentCode: string;
  designation: string;
  category?: string;
}

export interface ImportRowError {
  rowNumber: number; // 1-based data row index (excluding header)
  identifier: string; // non-sensitive key (PRN or employeeId)
  field?: string;
  code: string;
  message: string;
}

export interface BulkImportSummary {
  entityType: BulkImportEntityType;
  origin: DataOrigin;
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  insertedCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  partialSuccess: boolean;
  warnings: string[];
  errors: ImportRowError[];
  errorReportCsv: string;
  chunksProcessed: number;
  rolledBackChunks: number;
}

export interface ParsedCsvTable {
  headers: string[];
  rows: Array<Record<string, string>>;
}

/**
 * Explicitly rejects binary XLSX files when no approved spreadsheet library is installed.
 */
export function assertSupportedImportFormat(fileName: string): { ok: true } | { ok: false; error: string } {
  const lower = (fileName || "").trim().toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    return {
      ok: false,
      error:
        "XLSX/XLS binary parsing is not enabled because no spreadsheet library dependency has been approved in package.json. Please export your workbook as UTF-8 CSV and retry.",
    };
  }
  if (lower && !lower.endsWith(".csv")) {
    return {
      ok: false,
      error: `Unsupported import file format for '${fileName}'. Only UTF-8 .csv files are currently supported.`,
    };
  }
  return { ok: true };
}

/**
 * Native RFC-4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes (""),
 * embedded commas/newlines, and CRLF/LF endings.
 */
export function parseCsvTable(csvText: string): ParsedCsvTable {
  const input = csvText.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field.trim());
      field = "";
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    records.push(row);
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.trim());
  const rows = records.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cells[c] ?? "";
    }
    return obj;
  });

  return { headers, rows };
}

export function buildErrorReportCsv(errors: ImportRowError[]): string {
  return buildCsvDocument(
    ["Row", "Identifier", "Field", "Code", "Message"],
    errors.map((e) => [e.rowNumber, e.identifier, e.field ?? "", e.code, e.message])
  );
}

export interface NormalizedStudentRow {
  rowNumber: number;
  prn: string;
  rollNumber: string;
  fullName: string;
  email: string;
  phone: string;
  dob: Date;
  gender: string | null;
  programmeCode: string;
  academicYearCode: string;
  semesterNumber: number;
  divisionName: string;
}

export interface NormalizedFacultyRow {
  rowNumber: number;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  departmentCode: string;
  designation: string;
  category: string;
}

export function mapAndValidateStudentCsv(
  table: ParsedCsvTable,
  mapping: StudentColumnMapping,
  origin: DataOrigin
): { valid: NormalizedStudentRow[]; errors: ImportRowError[]; warnings: string[] } {
  const errors: ImportRowError[] = [];
  const valid: NormalizedStudentRow[] = [];

  const requiredCols = [
    mapping.prn,
    mapping.rollNumber,
    mapping.fullName,
    mapping.email,
    mapping.phone,
    mapping.programmeCode,
    mapping.academicYearCode,
    mapping.semesterNumber,
    mapping.divisionName,
  ];
  for (const col of requiredCols) {
    if (!table.headers.includes(col)) {
      errors.push({
        rowNumber: 0,
        identifier: "",
        field: col,
        code: "MISSING_COLUMN",
        message: `Required mapped column '${col}' is missing from CSV headers.`,
      });
    }
  }
  if (errors.length > 0) {
    return { valid: [], errors, warnings: [] };
  }

  const provenanceCandidates = table.rows.map((r) => ({
    prn: r[mapping.prn] || "",
    rollNumber: r[mapping.rollNumber] || "",
    fullName: r[mapping.fullName] || "",
    email: r[mapping.email] || "",
    programmeCode: r[mapping.programmeCode] || "",
  }));
  const provResult = validateStudentImportBatch(provenanceCandidates, origin);
  const warnings = [...provResult.warnings];

  const seenPrn = new Set<string>();
  const seenRoll = new Set<string>();
  const seenEmail = new Set<string>();

  for (let i = 0; i < table.rows.length; i++) {
    const raw = table.rows[i];
    const rowNumber = i + 1;
    const prn = (raw[mapping.prn] || "").trim();
    const rollNumber = (raw[mapping.rollNumber] || "").trim();
    const fullName = (raw[mapping.fullName] || "").trim();
    const email = (raw[mapping.email] || "").trim().toLowerCase();
    const phone = (raw[mapping.phone] || "").trim();
    const programmeCode = (raw[mapping.programmeCode] || "").trim().toUpperCase();
    const academicYearCode = (raw[mapping.academicYearCode] || "").trim();
    const semesterRaw = (raw[mapping.semesterNumber] || "").trim();
    const semesterNumber = Number.parseInt(semesterRaw, 10);
    const divisionName = (raw[mapping.divisionName] || "").trim();
    const dobRaw = mapping.dob ? (raw[mapping.dob] || "").trim() : "2005-01-01";
    const dob = new Date(dobRaw.includes("T") ? dobRaw : `${dobRaw}T00:00:00Z`);
    const gender = mapping.gender ? (raw[mapping.gender] || "").trim().toUpperCase() || null : null;

    const rowErrs: ImportRowError[] = [];
    if (!prn) rowErrs.push({ rowNumber, identifier: prn, field: "prn", code: "REQUIRED", message: "PRN is required." });
    else if (seenPrn.has(prn)) rowErrs.push({ rowNumber, identifier: prn, field: "prn", code: "DUPLICATE_IN_FILE", message: `Duplicate PRN '${prn}' in CSV.` });
    if (!rollNumber) rowErrs.push({ rowNumber, identifier: prn, field: "rollNumber", code: "REQUIRED", message: "Roll number is required." });
    else if (seenRoll.has(rollNumber)) rowErrs.push({ rowNumber, identifier: prn, field: "rollNumber", code: "DUPLICATE_IN_FILE", message: `Duplicate roll number '${rollNumber}' in CSV.` });
    if (!fullName) rowErrs.push({ rowNumber, identifier: prn, field: "fullName", code: "REQUIRED", message: "Full name is required." });
    if (!email || !email.includes("@")) rowErrs.push({ rowNumber, identifier: prn, field: "email", code: "INVALID_EMAIL", message: "Valid email address is required." });
    else if (seenEmail.has(email)) rowErrs.push({ rowNumber, identifier: prn, field: "email", code: "DUPLICATE_IN_FILE", message: `Duplicate email '${email}' in CSV.` });
    if (!phone) rowErrs.push({ rowNumber, identifier: prn, field: "phone", code: "REQUIRED", message: "Phone is required." });
    if (!programmeCode) rowErrs.push({ rowNumber, identifier: prn, field: "programmeCode", code: "REQUIRED", message: "Programme code is required." });
    if (!academicYearCode) rowErrs.push({ rowNumber, identifier: prn, field: "academicYearCode", code: "REQUIRED", message: "Academic year code is required." });
    if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 10) {
      rowErrs.push({ rowNumber, identifier: prn, field: "semesterNumber", code: "INVALID_SEMESTER", message: `Invalid semester number '${semesterRaw}'.` });
    }
    if (!divisionName) rowErrs.push({ rowNumber, identifier: prn, field: "divisionName", code: "REQUIRED", message: "Division name is required." });
    if (Number.isNaN(dob.getTime())) rowErrs.push({ rowNumber, identifier: prn, field: "dob", code: "INVALID_DATE", message: `Invalid date of birth '${dobRaw}'.` });

    if (rowErrs.length > 0) {
      errors.push(...rowErrs);
      continue;
    }

    seenPrn.add(prn);
    seenRoll.add(rollNumber);
    seenEmail.add(email);
    valid.push({ rowNumber, prn, rollNumber, fullName, email, phone, dob, gender, programmeCode, academicYearCode, semesterNumber, divisionName });
  }

  // Flag provenance-level errors (e.g. placeholder names for VERIFIED_INSTITUTIONAL)
  if (!provResult.valid) {
    for (const msg of provResult.errors) {
      if (!errors.some((e) => msg.includes(e.message))) {
        errors.push({ rowNumber: 0, identifier: "", code: "PROVENANCE_ERROR", message: msg });
      }
    }
  }

  return { valid, errors, warnings };
}

export function mapAndValidateFacultyCsv(
  table: ParsedCsvTable,
  mapping: FacultyColumnMapping,
  origin: DataOrigin
): { valid: NormalizedFacultyRow[]; errors: ImportRowError[]; warnings: string[] } {
  const errors: ImportRowError[] = [];
  const valid: NormalizedFacultyRow[] = [];

  for (const col of [mapping.employeeId, mapping.fullName, mapping.email, mapping.phone, mapping.departmentCode, mapping.designation]) {
    if (!table.headers.includes(col)) {
      errors.push({
        rowNumber: 0,
        identifier: "",
        field: col,
        code: "MISSING_COLUMN",
        message: `Required mapped column '${col}' is missing from CSV headers.`,
      });
    }
  }
  if (errors.length > 0) {
    return { valid: [], errors, warnings: [] };
  }

  const provResult = validateFacultyImportBatch(
    table.rows.map((r) => ({
      employeeId: r[mapping.employeeId] || "",
      fullName: r[mapping.fullName] || "",
      email: r[mapping.email] || "",
      departmentCode: r[mapping.departmentCode] || "",
    })),
    origin
  );
  const warnings = [...provResult.warnings];
  const seenEmp = new Set<string>();
  const seenEmail = new Set<string>();

  for (let i = 0; i < table.rows.length; i++) {
    const raw = table.rows[i];
    const rowNumber = i + 1;
    const employeeId = (raw[mapping.employeeId] || "").trim();
    const fullName = (raw[mapping.fullName] || "").trim();
    const email = (raw[mapping.email] || "").trim().toLowerCase();
    const phone = (raw[mapping.phone] || "").trim();
    const departmentCode = (raw[mapping.departmentCode] || "").trim().toUpperCase();
    const designation = (raw[mapping.designation] || "").trim();
    const category = mapping.category ? (raw[mapping.category] || "TEACHING").trim().toUpperCase() : "TEACHING";

    const rowErrs: ImportRowError[] = [];
    if (!employeeId) rowErrs.push({ rowNumber, identifier: employeeId, field: "employeeId", code: "REQUIRED", message: "Employee ID is required." });
    else if (seenEmp.has(employeeId)) rowErrs.push({ rowNumber, identifier: employeeId, field: "employeeId", code: "DUPLICATE_IN_FILE", message: `Duplicate employeeId '${employeeId}' in CSV.` });
    if (!fullName) rowErrs.push({ rowNumber, identifier: employeeId, field: "fullName", code: "REQUIRED", message: "Full name is required." });
    if (!email || !email.includes("@")) rowErrs.push({ rowNumber, identifier: employeeId, field: "email", code: "INVALID_EMAIL", message: "Valid email is required." });
    else if (seenEmail.has(email)) rowErrs.push({ rowNumber, identifier: employeeId, field: "email", code: "DUPLICATE_IN_FILE", message: `Duplicate email '${email}' in CSV.` });
    if (!phone) rowErrs.push({ rowNumber, identifier: employeeId, field: "phone", code: "REQUIRED", message: "Phone is required." });
    if (!departmentCode) rowErrs.push({ rowNumber, identifier: employeeId, field: "departmentCode", code: "REQUIRED", message: "Department code is required." });
    if (!designation) rowErrs.push({ rowNumber, identifier: employeeId, field: "designation", code: "REQUIRED", message: "Designation is required." });

    if (rowErrs.length > 0) {
      errors.push(...rowErrs);
      continue;
    }

    seenEmp.add(employeeId);
    seenEmail.add(email);
    valid.push({ rowNumber, employeeId, fullName, email, phone, departmentCode, designation, category });
  }

  return { valid, errors, warnings };
}
