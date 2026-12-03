// Display Walls — the history, written out.
//
// The database stores a KIND and its PARAMS and never a sentence
// (wall_events). The line is written here, so it can change, or be said in
// another language, without touching a single stored row. The import-orders
// system stores English text and cannot.

import type { WallEvent, WallPerson, WallStepDef } from "./types";

export interface EventContext {
  people: WallPerson[];
  defs: WallStepDef[];
}

/** "Alex Mattos". wall_people() already falls back to the mailbox for a person
 *  with no name on file, so no address has to reach the client. */
export function personName(id: string | null | undefined, people: WallPerson[]): string {
  if (!id) return "The system";
  return people.find((x) => x.membership_id === id)?.full_name?.trim() || "Someone";
}

/** "2 · Surfaces & Measurements". */
export function stepLabel(no: number | null, defs: WallStepDef[]): string {
  const d = defs.find((x) => x.step_no === no);
  return d ? `${d.step_no} · ${d.name}` : `step ${no ?? "?"}`;
}

const FIELD_LABELS: Record<string, string> = {
  next_action: "Next action",
  target_deadline: "Target deadline",
  display_type: "Display type",
  sales_rep_id: "Sales rep",
  owner_id: "Project owner",
};
const PERSON_FIELDS = new Set(["sales_rep_id", "owner_id"]);

function took(days: unknown): string {
  const n = typeof days === "number" ? days : Number(days);
  if (!Number.isFinite(n) || n < 1) return "under a day";
  const whole = Math.round(n);
  return whole === 1 ? "1 day" : `${whole} days`;
}

export function renderWallEvent(e: WallEvent, ctx: EventContext): string {
  const who = personName(e.actor_id, ctx.people);
  const step = stepLabel(e.step_no, ctx.defs);
  const p = e.params ?? {};
  switch (e.kind) {
    case "wall_created":
      return `${who} started this wall`;
    case "wall_imported": {
      // Written by the import of the prototype's walls, not by a person. The
      // stage is the prototype's own word for where the wall stood.
      const label = p.label ? ` (${String(p.label)})` : "";
      const stage = p.stage ? `, where it was at “${String(p.stage)}”` : "";
      return `Brought over from the prototype${label}${stage}`;
    }
    case "step_started":
      return p.auto === false ? `${who} started ${step} out of order` : `${step} started`;
    case "step_completed":
      return `${who} completed ${step} (${took(p.days)})`;
    case "step_skipped":
      return `${who} skipped ${step} — “${String(p.reason ?? "")}”`;
    case "step_reopened":
      return `${who} reopened ${step}`;
    case "step_assigned":
      return p.assignee_id
        ? `${who} gave ${step} to ${personName(String(p.assignee_id), ctx.people)}`
        : `${who} cleared who has ${step}`;
    case "wall_completed":
      return `${who} finished the wall`;
    case "wall_reopened":
      return "The wall is open again";
    case "wall_archived":
      return `${who} archived the wall`;
    case "wall_unarchived":
      return `${who} restored the wall`;
    case "priority_set":
      return p.value ? `${who} marked the wall as priority` : `${who} removed the priority`;
    case "field_changed": {
      const field = String(p.field ?? "");
      const label = FIELD_LABELS[field] ?? field.replace(/_/g, " ");
      const show = (v: unknown) =>
        `“${PERSON_FIELDS.has(field) ? personName(String(v), ctx.people) : String(v)}”`;
      if (p.to === null || p.to === undefined) return `${who} cleared ${label}`;
      if (p.from === null || p.from === undefined) return `${who} set ${label} to ${show(p.to)}`;
      return `${who} changed ${label} from ${show(p.from)} to ${show(p.to)}`;
    }
    default:
      // A kind this build does not know yet is still shown, never dropped.
      return e.kind.replace(/_/g, " ");
  }
}
