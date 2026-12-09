// Display Walls — what each step keeps of its own, beside its documents.
//
// A step used to be a status, a clock and its drawers, the same for all nine.
// Each one now has the fields its team actually works with (the design of
// 2026-12-03): the request notes on step 1, the date and the crew on
// Installation. The rules live in the database; what
// is here is the words, and what is worth offering to whom.

import type { WallAccess, WallFile, WallFileKind, WallInfo, WallStepDef } from "./types";
import { mineStep } from "./with";

/**
 * Are this step's things closed to everybody? An archived project takes no
 * edit. A FINISHED one takes none either, except Installation's (9 Dec):
 * it happens months later, or by the store's own hands, so a project is
 * finished before it and stays open for it alone. `key` null is what belongs
 * to no step (the additional documents).
 */
export function lockedFor(wall: Pick<WallInfo, "archived_at" | "completed_at">, key: string | null): boolean {
  if (wall.archived_at) return true;
  return !!wall.completed_at && key !== "installation";
}

/**
 * What step 6 still needs before it can be completed, as the sentence the page
 * shows — the one rule that blocks a completion (wall_step_action refuses the
 * same). Null once the print order's number and its expected delivery are said.
 */
export function printOrderMissing(wall: Pick<WallInfo, "print_order_no" | "print_expected_on">): string | null {
  const no = !wall.print_order_no?.trim();
  const day = !wall.print_expected_on;
  if (!no && !day) return null;
  const what = no && day ? "its number and its expected delivery" : no ? "its number" : "its expected delivery";
  return `Say the print order first: ${what}.`;
}

/** The step's team, the module's admins and whoever is with the step, while the step's things are open. The database decides again. */
export function canWriteStep(
  access: WallAccess,
  defs: WallStepDef[],
  key: string,
  wall: Pick<WallInfo, "archived_at" | "completed_at">,
): boolean {
  if (!access.member || lockedFor(wall, key)) return false;
  if (access.admin) return true;
  const def = defs.find((d) => d.key === key);
  return def !== undefined && mineStep(access, def);
}

/**
 * What the dealer said of the renderings, as ONE FIELD of four states: how the
 * module kept it until 8 Dec 2026, when Dealer Approval became a step with
 * rounds (approval.ts). Nothing writes it any more; the words stay for the
 * history lines written while it was there.
 */
export type RenderingStatus = "not_sent" | "sent" | "approved" | "changes_requested";

export const RENDERING_STATUSES: readonly { key: RenderingStatus; label: string }[] = [
  { key: "not_sent", label: "Not sent" },
  { key: "sent", label: "Sent" },
  { key: "approved", label: "Approved" },
  { key: "changes_requested", label: "Changes requested" },
];

export function renderingStatusLabel(key: unknown): string {
  if (key === null || key === undefined) return "—";
  return RENDERING_STATUSES.find((s) => s.key === key)?.label ?? String(key);
}

/**
 * How many DOCUMENTS of these drawers received a file after a moment — the
 * moment something was approved, so the page can say "2 added since". A
 * document counts once however many versions came after.
 */
export function addedSince(files: WallFile[], kinds: WallFileKind[], at: string | null): number {
  if (!at) return 0;
  const since = Date.parse(at);
  const docs = new Set<string>();
  for (const f of files) {
    if (kinds.includes(f.kind) && Date.parse(f.created_at) > since) docs.add(f.doc_id);
  }
  return docs.size;
}
