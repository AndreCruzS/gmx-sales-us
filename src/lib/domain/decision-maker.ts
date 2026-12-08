// "Decision maker" on a contact is one value of contacts.influence_level.
// The control is a checkbox; this is the one place that turns it into the
// column, shared by the forms, the offline layer and the agent tools.

export const INFLUENCE_LEVELS = ["LOW", "MEDIUM", "HIGH", "DECISION_MAKER"] as const;
export type InfluenceLevel = (typeof INFLUENCE_LEVELS)[number];

export function isDecisionMaker(level: string | null | undefined): boolean {
  return level === "DECISION_MAKER";
}

/**
 * On -> DECISION_MAKER. Off from DECISION_MAKER -> null. Off from anything
 * else -> that value, untouched (the control never erases LOW/MEDIUM/HIGH).
 */
export function applyDecisionMaker(
  current: InfluenceLevel | null | undefined,
  on: boolean,
): InfluenceLevel | null {
  if (on) return "DECISION_MAKER";
  if (current === "DECISION_MAKER") return null;
  return current ?? null;
}

/**
 * What an edit sends for the control: nothing unless the control moved from
 * what the row already says, so a save that never touched it cannot rewrite
 * the column (nor erase a value a stale cache did not know about).
 */
export function decisionMakerPatch(
  current: InfluenceLevel | null | undefined,
  on: boolean,
): { influence_level?: InfluenceLevel | null } {
  if (on === isDecisionMaker(current)) return {};
  return { influence_level: applyDecisionMaker(current, on) };
}
