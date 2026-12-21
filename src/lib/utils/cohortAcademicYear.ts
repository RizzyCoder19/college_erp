export type AcademicYearSelectionResolution =
  | {
      status: "SINGLE_CURRENT";
      defaultAcademicYearId: string;
      warning: null;
    }
  | {
      status: "MULTIPLE_CURRENT";
      defaultAcademicYearId: "";
      warning: string;
      currentCount: number;
    }
  | {
      status: "NO_CURRENT";
      defaultAcademicYearId: "";
      warning: string;
    };

/**
 * Resolves the default Academic Year selection for Cohort Progression.
 * Defaults to the current academic year ONLY when exactly one valid current year exists.
 * If multiple or zero current years exist, requires explicit selection and surfaces an administrative warning.
 */
export function resolveCohortAcademicYearSelection(
  years: Array<{ id: string; code: string; name: string; isCurrent: boolean }>
): AcademicYearSelectionResolution {
  const currentYears = years.filter((y) => y.isCurrent);
  if (currentYears.length === 1) {
    return {
      status: "SINGLE_CURRENT",
      defaultAcademicYearId: currentYears[0].id,
      warning: null,
    };
  }
  if (currentYears.length > 1) {
    return {
      status: "MULTIPLE_CURRENT",
      defaultAcademicYearId: "",
      currentCount: currentYears.length,
      warning: `Administrative Configuration Warning: ${currentYears.length} academic years are marked as current (isCurrent = true). Please select the exact source Academic Year explicitly.`,
    };
  }
  return {
    status: "NO_CURRENT",
    defaultAcademicYearId: "",
    warning:
      "Administrative Configuration Warning: No active current academic year is configured. Please select the source Academic Year explicitly.",
  };
}
