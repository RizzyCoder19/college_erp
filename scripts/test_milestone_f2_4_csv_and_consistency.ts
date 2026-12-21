import fs from "fs";
import path from "path";
import crypto from "crypto";
import { escapeCsvCell, buildCsvDocument } from "../src/lib/utils/csv";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

const devDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db");
const bakDbPath = path.resolve("G:/rpihm-campusos/prisma/dev.db.pre_notices_migration.bak");
const devHashBefore = sha256(devDbPath);
const bakHashBefore = sha256(bakDbPath);

console.log("=================================================================");
console.log("CAMPUSOS — MILESTONE F.2.4: CSV SECURITY & DOSSIER CONSISTENCY");
console.log("=================================================================\n");

// 1. Formula-injection neutralization & RFC 4180 tests
console.log("1. Testing escapeCsvCell & buildCsvDocument...");
assert(escapeCsvCell("=SUM(A1:A2)") === `"'=SUM(A1:A2)"`, "Neutralizes =SUM(A1:A2)");
assert(escapeCsvCell("+cmd") === `"'+cmd"`, "Neutralizes +cmd");
assert(escapeCsvCell("-1+2") === `"'-1+2"`, "Neutralizes string -1+2");
assert(escapeCsvCell("@SUM(A1:A2)") === `"'@SUM(A1:A2)"`, "Neutralizes @SUM(A1:A2)");
assert(escapeCsvCell("   =SUM(A1:A2)") === `"'   =SUM(A1:A2)"`, "Neutralizes leading whitespace before =");
assert(escapeCsvCell("  +cmd") === `"'  +cmd"`, "Neutralizes leading whitespace before +");
assert(escapeCsvCell("\t=1+1") === `"'\t=1+1"`, "Neutralizes leading tab");
assert(escapeCsvCell("\r=1+1") === `"'\r=1+1"`, "Neutralizes leading carriage return");
assert(escapeCsvCell(-42.5) === `"-42.5"`, "Preserves legitimate negative number (-42.5)");
assert(escapeCsvCell(0) === `"0"`, "Preserves numeric zero");
assert(escapeCsvCell("Vasai, Maharashtra") === `"Vasai, Maharashtra"`, "Handles embedded comma");
assert(escapeCsvCell('Chef "Alpha"') === `"Chef ""Alpha"""`, "Doubles embedded quotation marks");
assert(escapeCsvCell("Line 1\nLine 2") === `"Line 1\nLine 2"`, "Preserves embedded newline inside quotes");
assert(escapeCsvCell("") === `""`, "Handles empty string");
assert(escapeCsvCell(null) === `""`, "Handles null");
assert(escapeCsvCell(undefined) === `""`, "Handles undefined");
assert(escapeCsvCell("अद्वैत जोशी (रोल 1)") === `"अद्वैत जोशी (रोल 1)"`, "Preserves Devanagari / Unicode text");
assert(escapeCsvCell("Dr. Meera Deshpande") === `"Dr. Meera Deshpande"`, "Preserves ordinary text unchanged");

const csv = buildCsvDocument(
  ["Name", "Note", "Balance"],
  [["अद्वैत", "=HYPERLINK(\"http://evil\")", -100]]
);
assert(csv.includes(`"अद्वैत","'=HYPERLINK(""http://evil"")","-100"`), "buildCsvDocument combines formula protection, Unicode, and numeric preservation");

// 2. Static wiring & cleanup checks
console.log("\n2. Testing Student & Faculty CSV unification & cleanup...");
const stuView = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/students/StudentsView.tsx"), "utf8");
const facView = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/faculty/FacultyView.tsx"), "utf8");
const stuDos = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/students/StudentDossierView.tsx"), "utf8");
const facDos = fs.readFileSync(path.resolve("G:/rpihm-campusos/src/components/modules/faculty/FacultyDossierView.tsx"), "utf8");

assert(stuView.includes("buildCsvDocument") && !stuView.includes("const esc = (v: unknown)"), "StudentsView uses shared buildCsvDocument (no duplicate inline helper)");
assert(facView.includes("buildCsvDocument") && !facView.includes("encodeURI(csvContent)"), "FacultyView uses shared buildCsvDocument (removed unsafe raw interpolation)");
const exportBtnCount = (facView.match(/Export CSV/g) || []).length;
assert(exportBtnCount === 1, `FacultyView has exactly 1 Export CSV button (found ${exportBtnCount})`);
const stuCsvSlice = stuView.slice(stuView.indexOf("const handleExportCSV"), stuView.indexOf("const handleExportCSV") + 600);
const facCsvSlice = facView.slice(facView.indexOf("const exportCSV"), facView.indexOf("const exportCSV") + 700);
assert(!stuCsvSlice.includes("passwordHash") && !stuCsvSlice.includes("storageKey") && !facCsvSlice.includes("passwordHash") && !facCsvSlice.includes("storageKey"), "Neither CSV export includes passwordHash or storageKey");
assert(!stuDos.includes("const initials = student.fullName"), "Removed unused initials variable in StudentDossierView");
assert(stuDos.includes("IdentityPhoto") && facDos.includes("IdentityPhoto"), "Both dossiers render shared IdentityPhoto");
assert(stuDos.includes("useAcademicYear()") && facDos.includes("useAcademicYear()"), "Both dossiers bind to shared AcademicYearContext");
assert(stuDos.includes('href="/modules/students"') && facDos.includes('href="/modules/faculty"'), "Both dossiers include back-navigation to their respective directories");

// Protected DB hashes unchanged
assert(sha256(devDbPath) === devHashBefore, "prisma/dev.db unchanged");
assert(sha256(bakDbPath) === bakHashBefore, "prisma/dev.db.pre_notices_migration.bak unchanged");

console.log(`\n=================================================================`);
console.log(`MILESTONE F.2.4 SUMMARY: ${passed} passed, ${failed} failed`);
console.log(`=================================================================`);
process.exit(failed > 0 ? 1 : 0);
