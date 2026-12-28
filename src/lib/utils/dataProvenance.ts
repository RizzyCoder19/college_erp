export type DataOrigin = "PROTOTYPE_SYNTHETIC" | "VERIFIED_INSTITUTIONAL" | "INSTITUTIONAL_DEMONSTRATION";

export interface ProvenanceValidationResult {
  valid: boolean;
  origin: DataOrigin;
  totalRows: number;
  distinctNames: number;
  errors: string[];
  warnings: string[];
}

export interface StudentRosterCandidate {
  prn: string;
  rollNumber: string;
  fullName: string;
  email?: string | null;
  programmeCode?: string;
}

export interface FacultyRosterCandidate {
  employeeId: string;
  fullName: string;
  email: string;
  departmentCode?: string;
}

const PLACEHOLDER_PATTERNS = [
  /^test\b/i,
  /^sample\b/i,
  /^dummy\b/i,
  /^placeholder\b/i,
  /^user\s*\d+$/i,
  /^student\s*\d+$/i,
  /^faculty\s*\d+$/i,
];

function hasPlaceholderName(name: string): boolean {
  const trimmed = name.trim();
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

/**
 * Validates a student roster batch prior to import.
 * Enforces uniqueness on PRN, rollNumber, and email, and flags repeated placeholder name clusters.
 */
export function validateStudentImportBatch(
  rows: StudentRosterCandidate[],
  origin: DataOrigin
): ProvenanceValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenPrns = new Set<string>();
  const seenRolls = new Set<string>();
  const seenEmails = new Set<string>();
  const distinctNames = new Set<string>();

  rows.forEach((row, index) => {
    const rowLabel = `Row ${index + 1}`;
    const prn = row.prn?.trim();
    const roll = row.rollNumber?.trim();
    const name = row.fullName?.trim();
    const email = row.email?.trim().toLowerCase();

    if (!prn) errors.push(`${rowLabel}: Missing PRN.`);
    else if (seenPrns.has(prn)) errors.push(`${rowLabel}: Duplicate PRN '${prn}'.`);
    else seenPrns.add(prn);

    if (!roll) errors.push(`${rowLabel}: Missing rollNumber.`);
    else if (seenRolls.has(roll)) errors.push(`${rowLabel}: Duplicate rollNumber '${roll}'.`);
    else seenRolls.add(roll);

    if (!name) errors.push(`${rowLabel}: Missing fullName.`);
    else {
      distinctNames.add(name.toLowerCase());
      if (origin === "VERIFIED_INSTITUTIONAL" && hasPlaceholderName(name)) {
        errors.push(`${rowLabel}: Placeholder name '${name}' rejected for verified institutional import.`);
      }
    }

    if (email) {
      if (seenEmails.has(email)) errors.push(`${rowLabel}: Duplicate email '${email}'.`);
      else seenEmails.add(email);
    }
  });

  // Detect synthetic name-cycling (e.g. 208 rows sharing a handful of repeated names)
  if (rows.length >= 10 && distinctNames.size < Math.ceil(rows.length * 0.5)) {
    const msg = `Low name diversity detected: ${distinctNames.size} distinct names across ${rows.length} student rows.`;
    if (origin === "VERIFIED_INSTITUTIONAL") errors.push(msg);
    else warnings.push(msg);
  }

  return {
    valid: errors.length === 0,
    origin,
    totalRows: rows.length,
    distinctNames: distinctNames.size,
    errors,
    warnings,
  };
}

/**
 * Validates a faculty roster batch prior to import.
 * Rejects repeated-name synthetic CSVs (e.g. 102 rows with only 12 distinct names) for institutional imports.
 */
export function validateFacultyImportBatch(
  rows: FacultyRosterCandidate[],
  origin: DataOrigin
): ProvenanceValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenEmpIds = new Set<string>();
  const seenEmails = new Set<string>();
  const distinctNames = new Set<string>();

  rows.forEach((row, index) => {
    const rowLabel = `Row ${index + 1}`;
    const empId = row.employeeId?.trim();
    const name = row.fullName?.trim();
    const email = row.email?.trim().toLowerCase();

    if (!empId) errors.push(`${rowLabel}: Missing employeeId.`);
    else if (seenEmpIds.has(empId)) errors.push(`${rowLabel}: Duplicate employeeId '${empId}'.`);
    else seenEmpIds.add(empId);

    if (!name) errors.push(`${rowLabel}: Missing fullName.`);
    else {
      distinctNames.add(name.toLowerCase());
      if (origin === "VERIFIED_INSTITUTIONAL" && hasPlaceholderName(name)) {
        errors.push(`${rowLabel}: Placeholder name '${name}' rejected for verified institutional import.`);
      }
    }

    if (!email) errors.push(`${rowLabel}: Missing email.`);
    else if (seenEmails.has(email)) errors.push(`${rowLabel}: Duplicate email '${email}'.`);
    else seenEmails.add(email);
  });

  if (rows.length >= 10 && distinctNames.size < Math.ceil(rows.length * 0.7)) {
    const msg = `Low faculty name diversity detected: ${distinctNames.size} distinct names across ${rows.length} rows.`;
    if (origin === "VERIFIED_INSTITUTIONAL") errors.push(msg);
    else warnings.push(msg);
  }

  return {
    valid: errors.length === 0,
    origin,
    totalRows: rows.length,
    distinctNames: distinctNames.size,
    errors,
    warnings,
  };
}
