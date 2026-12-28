import type {
  AutoVizRecommendation,
  CategoryDatum,
  TreasuryPoint,
  WorkflowStageDatum,
} from "./types";

/**
 * Inspects real aggregated data and automatically recommends the clearest visual form.
 * Never fabricates missing points; returns EMPTY when no positive records exist.
 */
export function selectTreasuryVisualization(
  points: TreasuryPoint[],
  totalInvoiced: number,
  totalCollected: number
): AutoVizRecommendation {
  const validPoints = points.filter((p) => p.dailyAmount > 0 || p.cumulativeAmount > 0);
  if (validPoints.length === 0 && totalInvoiced <= 0 && totalCollected <= 0) {
    return {
      kind: "EMPTY",
      rationale: "No dated fee receipts or active invoice demand exist for this academic year.",
      totalValue: 0,
      itemCount: 0,
      hasTemporalCoverage: false,
    };
  }
  return {
    kind: "TREASURY_COMPOSITE",
    rationale:
      validPoints.length >= 2
        ? `Combining cumulative trajectory (${validPoints.length} collection dates), daily receipt bars, and active demand gap band.`
        : "Single collection snapshot paired with active demand gap comparison.",
    totalValue: totalCollected,
    itemCount: validPoints.length,
    hasTemporalCoverage: validPoints.length >= 2,
  };
}

export function selectCategoryVisualization(
  items: CategoryDatum[]
): AutoVizRecommendation {
  const nonZero = items.filter((i) => i.value > 0);
  const totalValue = nonZero.reduce((sum, i) => sum + i.value, 0);
  if (nonZero.length === 0 || totalValue <= 0) {
    return {
      kind: "EMPTY",
      rationale: "No active category records exist for this academic year.",
      totalValue: 0,
      itemCount: 0,
      hasTemporalCoverage: false,
    };
  }
  if (nonZero.length >= 4) {
    return {
      kind: "PROGRAMME_TREEMAP",
      rationale: `Using a proportional squarified treemap to compare ${nonZero.length} categories at a glance, with a ranked bar toggle for exact linear comparison.`,
      totalValue,
      itemCount: nonZero.length,
      hasTemporalCoverage: false,
    };
  }
  return {
    kind: "RANKED_BAR",
    rationale: `Using ranked bars because only ${nonZero.length} active categories are present.`,
    totalValue,
    itemCount: nonZero.length,
    hasTemporalCoverage: false,
  };
}

export function selectWorkflowVisualization(
  stages: WorkflowStageDatum[],
  emptyReason: string
): AutoVizRecommendation {
  const totalValue = stages.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  if (totalValue <= 0) {
    return {
      kind: "EMPTY",
      rationale: emptyReason,
      totalValue: 0,
      itemCount: 0,
      hasTemporalCoverage: false,
    };
  }
  return {
    kind: "WORKFLOW_PIPELINE",
    rationale: `Showing proportional stage distribution across ${stages.length} lifecycle stages.`,
    totalValue,
    itemCount: stages.filter((s) => s.value > 0).length,
    hasTemporalCoverage: false,
  };
}
