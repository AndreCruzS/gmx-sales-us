// Display Walls — what each step keeps of its own, beside its documents.
//
// A step used to be a status, a clock and its drawers, the same for all nine.
// Each one now has the fields its team actually works with (the design of
// 2026-12-03): the request notes on step 1, the dealer's response on step 3,
// the date and the crew on Installation. The rules live in the database; what
// is here is the words, and what is worth offering to whom.

import type { WallAccess, WallFile, WallFileKind, WallInfo, WallStepDef } from "./types";
import { mineStep } from "./with";

/** The step's team, the module's admins and whoever is with the step, while the wall is open. The database decides again. */
export function canWriteStep(
  access: WallAccess,
  defs: WallStepDef[],
  key: string,
  wall: Pick<WallInfo, "archived_at" | "completed_at">,
): boolean {
  if (!access.member || wall.archived_at || wall.completed_at) return false;
  if (access.admin) return true;
  const def = defs.find((d) => d.key === key);
  return def !== undefined && mineStep(access, def);
}

/** Step 3: what the dealer said of the renderings. */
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
