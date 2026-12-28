/**
 * Reusable Visual Intelligence data contracts for RPIHM CampusOS.
 * Every visualisation consumes real aggregated server data — never fabricated numbers.
 */

export type VizChartKind =
  | "TREASURY_COMPOSITE"
  | "PROGRAMME_TREEMAP"
  | "RANKED_BAR"
  | "WORKFLOW_PIPELINE"
  | "EMPTY";

export interface TreasuryPoint {
  dateKey: string;
  label: string;
  dailyAmount: number;
  cumulativeAmount: number;
  receiptCount: number;
}

export interface PaymentChannelDatum {
  method: string;
  amount: number;
}

export interface CategoryDatum {
  id: string;
  code: string;
  label: string;
  value: number;
  group: string;
  color: string;
  href?: string;
}

export interface WorkflowStageDatum {
  key: string;
  label: string;
  value: number;
  color: string;
  description?: string;
}

export interface AutoVizRecommendation {
  kind: VizChartKind;
  rationale: string;
  totalValue: number;
  itemCount: number;
  hasTemporalCoverage: boolean;
}
