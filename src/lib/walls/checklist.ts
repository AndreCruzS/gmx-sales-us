// Display Walls — MARKETING'S CHECKLIST and its approval (Alex Mattos, 9 Dec 2026).
//
// After the take-off is sent, Marketing goes through everything once more and
// writes it in a spreadsheet: the checklist, a drawer of the Marketing step. Beside it
// somebody records that it was seen and APPROVED — by whom, as a NAME (the
// people who usually approve are not all in the module), with who recorded it
// and when. The approval is of ONE VERSION: a new version is not approved.
//
// The database holds the rule (wall_checklist_approve / _unapprove); here is
// what a screen says of a checklist and which names it offers.

import { documents, type WallDocument } from "./files";
import type { WallFile, WallPerson } from "./types";

export interface ChecklistState {
  /** The version in view is approved: by whom, when, and who recorded it. */
  approved: { name: string; at: string; by: string | null } | null;
  /** It is not, but a version before it was: the newest of those. */
  before: { version: number; name: string; at: string } | null;
}

/** What stands beside one checklist. */
export function checklistState(doc: WallDocument): ChecklistState {
  const now = doc.current;
  if (now.approved_at && now.approved_name) {
    return { approved: { name: now.approved_name, at: now.approved_at, by: now.approved_by ?? null }, before: null };
  }
  const was = doc.versions.find((v) => v.id !== now.id && v.approved_at && v.approved_name);
  return {
    approved: null,
    before: was ? { version: was.version_no, name: was.approved_name as string, at: was.approved_at as string } : null,
  };
}

/** Is there a checklist, with the version that stands approved — every one of them, when there are several? */
export function checklistApproved(files: readonly WallFile[]): boolean {
  const docs = documents(files.filter((f) => f.kind === "checklist"));
  return docs.length > 0 && docs.every((d) => !!d.current.approved_at);
}

/**
 * The names one tap away when an approval is recorded: whoever is recording
 * first, then the names already used on this project, then the people of the
 * module. A name is offered once, whatever its capitals.
 */
export function approverNames(me: string | null, people: readonly WallPerson[], files: readonly WallFile[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string | null | undefined) => {
    const name = (raw ?? "").trim();
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push(name);
  };
  add(me);
  for (const f of files) add(f.approved_name);
  for (const p of people) if (p.active && p.is_member) add(p.full_name);
  return out;
}
