/**
 * Presentation-only display helper for neutral administrative account labels.
 * Does NOT modify database records, authentication, account IDs, or RBAC permissions.
 */
export function formatDisplayName(fullName?: string | null, role?: string | null): string {
  const trimmed = (fullName || "").trim();
  if (!trimmed) return "Guest Session";
  if (/^dr\.\s*principal\s*\(demo\)$/i.test(trimmed) || (role === "SYSTEM_ADMIN" && /\bprincipal\b/i.test(trimmed) && /\bdemo\b/i.test(trimmed))) {
    return "Campus Administrator";
  }
  return trimmed;
}

export function formatRoleLabel(role?: string | null, designation?: string | null): string {
  const cleanDesignation = (designation || "").trim();
  if (cleanDesignation && !/\bdemo\b/i.test(cleanDesignation)) {
    return cleanDesignation;
  }
  switch (role) {
    case "SYSTEM_ADMIN":
      return "System Administrator";
    case "ACADEMIC_ADMIN":
      return "Academic Administrator";
    case "FACULTY_MEMBER":
      return "Faculty Instructor";
    case "STUDENT_VIEWER":
      return "Student";
    default:
      return role ? role : "Unauthenticated";
  }
}
