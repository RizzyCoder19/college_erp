export type PolicyCountKey = "ratified" | "provisional" | "proposed";

export interface PolicySummary {
  ratified: number;
  provisional: number;
  proposed: number;
  status: "OK" | "PARTIAL" | "UNAVAILABLE";
  unavailableFields?: PolicyCountKey[];
}

export interface PolicyCountLoaders {
  ratified: () => Promise<number>;
  provisional: () => Promise<number>;
  proposed: () => Promise<number>;
}

/**
 * Loads academic policy counts while preserving genuine zeros and clearly
 * flagging total or partial query failures (G62-04).
 */
export async function loadPolicySummary(
  loaders: PolicyCountLoaders,
  onError?: (field: PolicyCountKey, error: unknown) => void
): Promise<PolicySummary> {
  const keys: PolicyCountKey[] = ["ratified", "provisional", "proposed"];
  const settled = await Promise.allSettled([
    loaders.ratified(),
    loaders.provisional(),
    loaders.proposed(),
  ]);

  const counts: Record<PolicyCountKey, number> = {
    ratified: 0,
    provisional: 0,
    proposed: 0,
  };
  const unavailableFields: PolicyCountKey[] = [];

  settled.forEach((entry, index) => {
    const key = keys[index];
    if (entry.status === "fulfilled" && typeof entry.value === "number" && Number.isFinite(entry.value)) {
      counts[key] = entry.value;
    } else {
      unavailableFields.push(key);
      if (onError) {
        const reason = entry.status === "rejected" ? entry.reason : new Error("Non-numeric policy count");
        onError(key, reason);
      }
    }
  });

  if (unavailableFields.length === keys.length) {
    return {
      ...counts,
      status: "UNAVAILABLE",
      unavailableFields,
    };
  }

  if (unavailableFields.length > 0) {
    return {
      ...counts,
      status: "PARTIAL",
      unavailableFields,
    };
  }

  return {
    ...counts,
    status: "OK",
  };
}
