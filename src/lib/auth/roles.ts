/**
 * Demonstrative development roles for RPIHM CampusOS prototype.
 * NOTE: These roles represent functional ERP prototypes and do not imply
 * that individual institutional designations confer verified administrative authority.
 */
export type Role = "SYSTEM_ADMIN" | "ACADEMIC_ADMIN" | "FACULTY_MEMBER" | "STUDENT_VIEWER";

export type Permission =
  | "READ_STUDENTS"
  | "WRITE_STUDENTS"
  | "DELETE_STUDENTS"
  | "READ_FACULTY"
  | "WRITE_FACULTY"
  | "DELETE_FACULTY"
  | "MANAGE_ACADEMICS"
  | "DELETE_ACADEMICS"
  | "MANAGE_OPERATIONAL_SETTINGS"
  | "ADMIN_ALL"
  | "RECORD_ATTENDANCE"
  | "EDIT_FINALIZED_ATTENDANCE"
  | "VIEW_ATTENDANCE"
  | "MANAGE_EXAMS"
  | "ENTER_MARKS"
  | "MODERATE_MARKS"
  | "PUBLISH_RESULTS"
  | "VIEW_RESULTS"
  | "MANAGE_FEES"
  | "COLLECT_FEES"
  | "VIEW_FEES"
  | "UPLOAD_STUDENT_DOCUMENTS"
  | "VERIFY_STUDENT_DOCUMENTS";

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SYSTEM_ADMIN: [
    "ADMIN_ALL",
    "READ_STUDENTS",
    "WRITE_STUDENTS",
    "DELETE_STUDENTS",
    "READ_FACULTY",
    "WRITE_FACULTY",
    "DELETE_FACULTY",
    "MANAGE_ACADEMICS",
    "DELETE_ACADEMICS",
    "MANAGE_OPERATIONAL_SETTINGS",
    "RECORD_ATTENDANCE",
    "EDIT_FINALIZED_ATTENDANCE",
    "VIEW_ATTENDANCE",
    "MANAGE_EXAMS",
    "ENTER_MARKS",
    "MODERATE_MARKS",
    "PUBLISH_RESULTS",
    "VIEW_RESULTS",
    "MANAGE_FEES",
    "COLLECT_FEES",
    "VIEW_FEES",
    "UPLOAD_STUDENT_DOCUMENTS",
    "VERIFY_STUDENT_DOCUMENTS",
  ],
  ACADEMIC_ADMIN: [
    "READ_STUDENTS",
    "WRITE_STUDENTS",
    "READ_FACULTY",
    "WRITE_FACULTY",
    "MANAGE_ACADEMICS",
    "MANAGE_OPERATIONAL_SETTINGS",
    "RECORD_ATTENDANCE",
    "EDIT_FINALIZED_ATTENDANCE",
    "VIEW_ATTENDANCE",
    "MANAGE_EXAMS",
    "ENTER_MARKS",
    "MODERATE_MARKS",
    "PUBLISH_RESULTS",
    "VIEW_RESULTS",
    "MANAGE_FEES",
    "COLLECT_FEES",
    "VIEW_FEES",
    "UPLOAD_STUDENT_DOCUMENTS",
    "VERIFY_STUDENT_DOCUMENTS",
  ],
  FACULTY_MEMBER: [
    "READ_STUDENTS",
    "READ_FACULTY",
    "RECORD_ATTENDANCE",
    "VIEW_ATTENDANCE",
    "ENTER_MARKS",
    "VIEW_RESULTS",
  ],
  STUDENT_VIEWER: [
    "READ_STUDENTS",
    "VIEW_ATTENDANCE",
    "VIEW_RESULTS",
    "VIEW_FEES",
    "UPLOAD_STUDENT_DOCUMENTS",
  ],
};

/**
 * Checks whether a given role holds a specific permission.
 */
export function hasPermission(role: string, permission: Permission): boolean {
  const typedRole = role as Role;
  const permissions = ROLE_PERMISSIONS[typedRole];
  if (!permissions) {
    return false;
  }
  return permissions.includes("ADMIN_ALL") || permissions.includes(permission);
}

/**
 * Module-level required permissions mapping.
 * Enforces server-side authorization boundaries before any module data is retrieved.
 */
export const MODULE_REQUIRED_PERMISSIONS: Record<string, Permission[]> = {
  students: ["READ_STUDENTS"],
  academics: ["MANAGE_ACADEMICS", "READ_STUDENTS"],
  faculty: ["READ_FACULTY"],
  attendance: ["VIEW_ATTENDANCE", "RECORD_ATTENDANCE"],
  timetable: ["VIEW_ATTENDANCE", "MANAGE_ACADEMICS"],
  examinations: ["VIEW_RESULTS", "MANAGE_EXAMS"],
  finance: ["VIEW_FEES", "MANAGE_FEES", "COLLECT_FEES"],
  fees: ["VIEW_FEES", "MANAGE_FEES", "COLLECT_FEES"],
  reports: ["ADMIN_ALL", "MANAGE_ACADEMICS"],
  settings: ["ADMIN_ALL", "MANAGE_OPERATIONAL_SETTINGS"],
  placements: ["READ_STUDENTS"],
  facilities: ["READ_FACULTY", "MANAGE_ACADEMICS"],
  calendar: ["READ_STUDENTS", "READ_FACULTY", "MANAGE_ACADEMICS"],
  notices: ["READ_STUDENTS", "READ_FACULTY", "MANAGE_ACADEMICS"],
  imports: ["MANAGE_ACADEMICS"],
};

export const EXCLUDED_MODULE_SLUGS = ["library", "hostel", "transport"] as const;
export type ExcludedModuleSlug = (typeof EXCLUDED_MODULE_SLUGS)[number];

export function isExcludedModule(moduleSlug: string): boolean {
  return (EXCLUDED_MODULE_SLUGS as readonly string[]).includes(moduleSlug);
}

export const SUPPORTED_MODULE_SLUGS = [
  "students",
  "academics",
  "faculty",
  "attendance",
  "timetable",
  "examinations",
  "finance",
  "placements",
  "facilities",
  "calendar",
  "notices",
  "reports",
  "settings",
  "imports",
] as const;
export type SupportedModuleSlug = (typeof SUPPORTED_MODULE_SLUGS)[number];

export function isSupportedModule(moduleSlug: string): moduleSlug is SupportedModuleSlug {
  return (SUPPORTED_MODULE_SLUGS as readonly string[]).includes(moduleSlug);
}

/**
 * Checks whether a role holds authorization to access a given module.
 * Strictly partitions self-service portal roles (STUDENT_VIEWER, FACULTY_MEMBER)
 * away from administrative back-office modules (/modules/*).
 *
 * Hardened rules:
 * - Excluded modules (library, hostel, transport) are denied to ALL roles, including SYSTEM_ADMIN.
 * - Unknown module slugs are denied to ALL roles, including SYSTEM_ADMIN.
 * - System Administrator holds full access to all 13 supported administrative modules.
 * - Academic Admin (HOD) holds full access to academic/institutional administrative modules
 *   and operational settings (academic calendar matrix); security-critical settings remain strictly protected.
 * - Portal roles (STUDENT_VIEWER, FACULTY_MEMBER) are concealed away from administrative modules.
 */
export function hasModuleAccess(role: string, moduleSlug: string): boolean {
  // 1. Excluded modules are denied to ALL roles, including SYSTEM_ADMIN
  if (isExcludedModule(moduleSlug)) {
    return false;
  }

  // 2. Unknown module slugs must never default to permitted access
  if (!isSupportedModule(moduleSlug)) {
    return false;
  }

  // 3. Portal accounts are strictly restricted away from administrative back-office modules
  if (role === "STUDENT_VIEWER" || role === "FACULTY_MEMBER") {
    return false;
  }

  // 4. System Administrator retains legitimate access to supported, recognized modules
  if (role === "SYSTEM_ADMIN") {
    return true;
  }

  // 5. Academic Admin (HOD) holds legitimate access to academic and institutional modules
  const required = MODULE_REQUIRED_PERMISSIONS[moduleSlug];
  if (!required || required.length === 0) {
    return false;
  }

  return required.some((perm) => hasPermission(role, perm));
}
