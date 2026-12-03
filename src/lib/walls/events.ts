// Display Walls — the history, written out.
//
// The database stores a KIND and its PARAMS and never a sentence
// (wall_events). The line is written here, so it can change, or be said in
// another language, without touching a single stored row. The import-orders
// system stores English text and cannot.

import { FILE_KINDS } from "./files";
import { fullDate } from "./format";
import { inches } from "./measure";
import { serviceLabel, statusLabel } from "./production";
import type { WallEvent, WallFileKind, WallPerson, WallStepDef } from "./types";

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

function drawer(kind: unknown): string {
  return FILE_KINDS[kind as WallFileKind]?.label ?? "the documents";
}

const SURFACE_FIELDS: [string, string][] = [
  ["name", "name"],
  ["kind", "kind"],
  ["width_in", "width"],
  ["height_in", "height"],
  ["depth_in", "depth"],
  ["notes", "notes"],
];

/** "width 115″ → 120″, notes": one clause a field, in a fixed order. */
function surfaceChanges(fields: unknown): string {
  const f = (fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
  const clauses: string[] = [];
  for (const [key, word] of SURFACE_FIELDS) {
    const c = f[key];
    if (!c) continue;
    if (key === "notes") clauses.push(word);
    else if (key === "name") clauses.push(`${word} “${String(c.from ?? "")}” → “${String(c.to ?? "")}”`);
    else if (key === "kind") clauses.push(`${word} ${String(c.from ?? "—")} → ${String(c.to ?? "—")}`);
    else clauses.push(`${word} ${inches(c.from as number | null)} → ${inches(c.to as number | null)}`);
  }
  return clauses.join(", ") || "nothing";
}

/** "set Painting to Pending, done by a third party (Coral Coatings)". */
function serviceChange(service: unknown, fields: unknown): string {
  const f = (fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
  const label = serviceLabel(service);
  const shop = f.provider_name?.to ? ` (${String(f.provider_name.to)})` : "";
  const by = (provider: unknown) => (provider === "internal" ? "in-house" : `by a third party${shop}`);
  if (f.status) {
    const who = f.provider?.to ? `, done ${by(f.provider.to)}` : "";
    return `set ${label} to ${statusLabel(f.status.to)}${who}`;
  }
  if (f.provider?.to) return `set ${label} to be done ${by(f.provider.to)}`;
  if (f.provider_name) {
    return f.provider_name.to
      ? `named ${label}’s shop “${String(f.provider_name.to)}”`
      : `cleared ${label}’s shop`;
  }
  return `changed ${label}`;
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
    case "files_imported": {
      // Written by the import of the prototype's files, once a wall.
      const n = (v: unknown, one: string) => {
        const k = Number(v ?? 0);
        return k > 0 ? `${k} ${one}${k === 1 ? "" : "s"}` : "";
      };
      const what = [n(p.documents, "document"), n(p.surfaces, "surface")].filter(Boolean).join(" and ");
      return `Brought over ${what || "nothing"} from the prototype`;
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
    case "surface_added":
      return `${who} added the surface “${String(p.name ?? "")}”`;
    case "surface_changed":
      return `${who} changed “${String(p.name ?? "")}”: ${surfaceChanges(p.fields)}`;
    case "surface_removed": {
      const photos = Number(p.photos ?? 0);
      const and = photos > 1 ? ` and its ${photos} photos` : photos === 1 ? " and its photo" : "";
      return `${who} removed the surface “${String(p.name ?? "")}”${and}`;
    }
    case "file_added":
      return `${who} added “${String(p.name ?? "")}” to ${drawer(p.kind)}`;
    case "file_versioned":
      return `${who} added version ${String(p.version ?? "?")} of “${String(p.name ?? "")}” in ${drawer(p.kind)}`;
    case "file_removed": {
      // The version is named only when the document has, or had, more than one.
      const versioned = Number(p.version ?? 1) > 1 || Number(p.others ?? 0) > 0;
      const what = versioned ? `version ${String(p.version)} of ` : "";
      return `${who} removed ${what}“${String(p.name ?? "")}” from ${drawer(p.kind)}`;
    }
    case "shipping_alert": {
      const to = Array.isArray(p.to) ? p.to.map((id) => personName(String(id), ctx.people)) : [];
      const names =
        to.length <= 1 ? (to[0] ?? "nobody") : `${to.slice(0, -1).join(", ")} and ${to[to.length - 1]}`;
      return `${who} sent the shipping alert to ${names}`;
    }
    case "service_changed":
      return `${who} ${serviceChange(p.service, p.fields)}`;
    case "step_due_set": {
      if (p.to === null || p.to === undefined) return `${who} took back the delivery date of ${step}`;
      if (p.from === null || p.from === undefined) return `${who} set ${step} to deliver by ${fullDate(String(p.to))}`;
      return `${who} moved ${step} from ${fullDate(String(p.from))} to ${fullDate(String(p.to))}`;
    }
    default:
      // A kind this build does not know yet is still shown, never dropped.
      return e.kind.replace(/_/g, " ");
  }
}
