/**
 * RFC 4180 CSV cell escaping with spreadsheet formula-injection protection.
 * - Finite numeric values (including legitimate negative numbers like -12.5) are preserved as numbers.
 * - String/untrusted values starting with =, +, -, @ (even after leading spaces) or tab/CR
 *   are prefixed with a single quote so Excel/Sheets/Calc treat them as literal text.
 * - Embedded quotes are doubled; commas, newlines, and Unicode text are preserved safely.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === "number" && Number.isFinite(value)) {
    return `"${String(value)}"`;
  }
  let str = String(value);
  if (/^[\t\r]|^\s*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\n");
}
