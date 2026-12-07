// Display Walls — the take-off's status and its approval lines (step 5).
//
// A take-off is being REVISED or is APPROVED, and under it sits a short list
// of lines somebody signs: "Approved by · Architecture", "Sent to Produce by ·
// Marketing". A line is ticked by the person named on it, or by an admin of
// the module; the system stamps who and when. Setting the take-off back to
// Revising clears every tick — an approval of a take-off that is being redone
// is stale. The rules are the database's (wall_takeoff_*); what is here is
// the words and what is worth offering to whom.

import type { WallAccess, WallTakeoffLine } from "./types";

export type TakeoffStatus = "revising" | "approved";

export const TAKEOFF_STATUSES: readonly { key: TakeoffStatus; label: string }[] = [
  { key: "revising", label: "Revising" },
  { key: "approved", label: "Approved" },
];

export function takeoffStatusLabel(key: unknown): string {
  if (key === null || key === undefined) return "—";
  return TAKEOFF_STATUSES.find((s) => s.key === key)?.label ?? String(key);
}

/** "Approved by · Architecture". */
export function lineName(line: { action?: unknown; label?: unknown }): string {
  return [line.action, line.label]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}

export function tickedCount(lines: WallTakeoffLine[]): { ticked: number; of: number } {
  return { ticked: lines.filter((l) => l.checked_at !== null).length, of: lines.length };
}

/** The person named on the line, or an admin of the module — and only a line not yet ticked. */
export function canTick(line: WallTakeoffLine, access: WallAccess): boolean {
  if (!access.member || line.checked_at !== null) return false;
  return access.admin || (line.member_id !== null && line.member_id === access.membershipId);
}

/** Who ticked it, or an admin. A tick brought over from the prototype is nobody's here. */
export function canUntick(line: WallTakeoffLine, access: WallAccess): boolean {
  if (!access.member || line.checked_at === null) return false;
  return access.admin || (line.checked_by !== null && line.checked_by === access.membershipId);
}

/**
 * The quiet line under the status: "Approved since 1 Dec by Kelcy Batista ·
 * 1 take-off file added since". A status brought over from the prototype was
 * said by nobody here, and the line names nobody.
 */
export function statusLine(status: unknown, since: string, who: string | null, added: number): string {
  const said = `${takeoffStatusLabel(status)} since ${since}${who ? ` by ${who}` : ""}`;
  return added > 0 ? `${said} · ${added} take-off file${added === 1 ? "" : "s"} added since` : said;
}
