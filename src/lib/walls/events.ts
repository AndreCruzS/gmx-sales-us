// Display Walls — the history, written out.
//
// The database stores a KIND and its PARAMS and never a sentence
// (wall_events). The line is written here, so it can change, or be said in
// another language, without touching a single stored row. The import-orders
// system stores English text and cannot.

import { speciesChange } from "./species";
import { DELIVERY_FIELDS, deliveryFieldLabel } from "./delivery";
import { FILE_KINDS } from "./files";
import { orderKindLabel, piecesLabel } from "./orders";
import { fullDate } from "./format";
import { inches } from "./measure";
import { serviceLabel, statusLabel } from "./production";
import { arrivalLabel, signName } from "./signage";
import { renderingStatusLabel } from "./steps";
import { lineName, takeoffStatusLabel } from "./takeoff";
import type { WallEvent, WallFileKind, WallPerson, WallStepDef } from "./types";

export interface EventContext {
  people: WallPerson[];
  defs: WallStepDef[];
}

/** What changed in a print order: "sent DW-007-1 to the printer, 10 Dec 2026"; its price is said, never how much. */
function orderChanges(order: string, raw: unknown): string {
  const f = (raw ?? {}) as Record<string, { from?: unknown; to?: unknown; said?: unknown } | undefined>;
  const day = (v: unknown) => (v ? fullDate(String(v)) : "—");
  // Its sending alone is an act, not a field.
  if (f.sent_on && Object.keys(f).length === 1) {
    if (!f.sent_on.to) return `said ${order} was not sent to the printer after all`;
    if (!f.sent_on.from) return `sent ${order} to the printer, ${day(f.sent_on.to)}`;
  }
  const said = [
    f.kind && `now ${orderKindLabel(f.kind.to).toLowerCase()}`,
    f.name && (f.name.to ? `called “${String(f.name.to)}”` : "its name cleared"),
    f.pieces && (f.pieces.to ? piecesLabel(Number(f.pieces.to)) : "how many pieces cleared"),
    f.sent_on && `sent ${day(f.sent_on.to)}`,
    f.quote_no && `quote ${f.quote_no.to ? `“${String(f.quote_no.to)}”` : "—"}`,
    f.ready_on && `ready ${day(f.ready_on.to)}`,
    f.price && (f.price.said ? "its price said" : "its price cleared"),
  ].filter(Boolean);
  return `changed the print order ${order}: ${said.join(", ") || "nothing"}`;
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
  contact_name: "Contact name",
  contact_phone: "Contact phone",
  contact_email: "Contact e-mail",
  store_street: "Store street",
  store_city: "Store city",
  store_state: "Store state",
  store_zip: "Store ZIP",
};
const PERSON_FIELDS = new Set(["sales_rep_id", "owner_id"]);

/** The ids a history line carries in a list; nothing else is let through. */
function ids(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** "Alex Mattos", "Alex Mattos and Gabriela Traya", "A, B and C". */
export function nameList(list: readonly string[], people: WallPerson[]): string {
  const names = list.map((id) => personName(id, people));
  if (names.length === 0) return "Nobody";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function took(days: unknown): string {
  const n = typeof days === "number" ? days : Number(days);
  if (!Number.isFinite(n) || n < 1) return "under a day";
  const whole = Math.round(n);
  return whole === 1 ? "1 day" : `${whole} days`;
}

// A drawer that is gone still has to be read in the lines written while it
// was there: renderings had an initial and a final drawer until 8 Dec 2026.
const RETIRED_DRAWERS: Record<string, string> = { final_rendering: "Final renderings" };

function drawer(kind: unknown): string {
  return FILE_KINDS[kind as WallFileKind]?.label ?? RETIRED_DRAWERS[String(kind)] ?? "the documents";
}

/** "Renderings › Lobby › Option A": a drawer and the folder inside it, as the database wrote the path. */
function place(kind: unknown, path: unknown): string {
  const inside = typeof path === "string" && path ? path.split(" / ").join(" › ") : "";
  return inside ? `${drawer(kind)} › ${inside}` : drawer(kind);
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** "6 documents and 1 folder"; a kind there is none of is left out. */
function docsAndFolders(docs: unknown, folders: unknown): string {
  const d = Number(docs ?? 0);
  const f = Number(folders ?? 0);
  return [d > 0 ? counted(d, "document") : "", f > 0 ? counted(f, "folder") : ""].filter(Boolean).join(" and ");
}

/** The two ends of a move, as they were called when the move was made. */
function drawerThen(kind: unknown, other: unknown): string {
  if (kind === "rendering" && other === "final_rendering") return "Initial renderings";
  return drawer(kind);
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
  const p = e.params ?? {};
  // A line written before the steps were reorganised (8 Dec 2026) carries the
  // name its step had THEN: it still says what happened.
  const step =
    typeof p.step_label === "string" && p.step_label.trim() ? p.step_label : stepLabel(e.step_no, ctx.defs);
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
    case "steps_imported": {
      // Written by the import of what the prototype kept inside each step,
      // once a wall, in the order of the steps.
      const n = (v: unknown, one: string) => {
        const k = Number(v ?? 0);
        return k > 0 ? `${k} ${one}${k === 1 ? "" : "s"}` : "";
      };
      const note = p.approved_note ? ` (“${String(p.approved_note)}”)` : "";
      const deadline = p.deadline as { to?: unknown } | undefined;
      const what = [
        p.takeoff ? `the take-off as ${takeoffStatusLabel(p.takeoff)}${note}` : "",
        n(p.ticks, "approval"),
        n(p.signs, "sign"),
        p.delivery ? "the delivery" : "",
        p.installation ? "the installation" : "",
        deadline ? (deadline.to ? `the deadline moved to ${fullDate(String(deadline.to))}` : "the deadline cleared") : "",
      ].filter(Boolean);
      return what.length
        ? `Brought over from the prototype: ${what.join(", ")}`
        : "Brought over nothing from the prototype";
    }
    case "step_started":
      // Started by hand, the step is its starter's when nobody had it.
      return p.auto === false
        ? `${who} started ${step} out of order${p.took ? " and has it" : ""}`
        : `${step} started`;
    case "step_completed":
      return `${who} completed ${step} (${took(p.days)})`;
    case "step_skipped":
      return `${who} skipped ${step} — “${String(p.reason ?? "")}”`;
    case "step_reopened":
      // Opened again by the rule, when the dealer asked for changes: no admin did it.
      return p.auto === true ? `${step} opened again for the dealer’s changes` : `${who} reopened ${step}`;
    case "approval_sent": {
      const n = Number(p.files ?? 0);
      return `${who} sent ${n} rendering${n === 1 ? "" : "s"} for approval (round ${String(p.round ?? "?")})`;
    }
    case "approval_approved":
      // Answered on the approval page by somebody invited: nobody of the module recorded it.
      if (typeof p.guest === "string") return `${p.guest} (invited) approved round ${String(p.round ?? "?")} on the approval page`;
      return `${who} recorded the dealer’s approval (round ${String(p.round ?? "?")})`;
    case "guest_answer_mail":
      return `${nameList(ids(p.to), ctx.people)} ${ids(p.to).length === 1 ? "was" : "were"} told by e-mail of the answer given on the approval page`;
    case "approval_changes":
      if (typeof p.guest === "string") {
        return `${p.guest} (invited) asked for changes on the approval page (round ${String(p.round ?? "?")}): “${String(p.words ?? "")}”`;
      }
      return `${who} recorded that the dealer asked for changes (round ${String(p.round ?? "?")}): “${String(p.words ?? "")}”`;
    case "changes_mail":
      return `${nameList(ids(p.to), ctx.people)} ${ids(p.to).length === 1 ? "was" : "were"} told by e-mail what the dealer asked to change`;
    case "steps_reorganised":
      return "The steps were reorganised: the surfaces are part of step 1, and Dealer Approval is a step of its own";
    case "step_people_set": {
      const added = ids(p.added);
      const removed = ids(p.removed);
      const gave = added.length ? `gave ${step} to ${nameList(added, ctx.people)}` : "";
      const took = removed.length ? `took ${nameList(removed, ctx.people)} off ${added.length ? "it" : step}` : "";
      return `${who} ${[gave, took].filter(Boolean).join(" and ") || `changed who has ${step}`}`;
    }
    case "step_given_mail":
      return `${nameList(ids(p.to), ctx.people)} ${ids(p.to).length === 1 ? "was" : "were"} told by e-mail that ${step} is with them`;
    case "step_turn_mail":
      return `${nameList(ids(p.to), ctx.people)} ${ids(p.to).length === 1 ? "was" : "were"} told by e-mail that ${step} started`;
    case "owner_mail":
      return `${nameList(ids(p.to), ctx.people)} was told by e-mail that the project is theirs`;
    case "step_assigned":
      return p.assignee_id
        ? `${who} gave ${step} to ${personName(String(p.assignee_id), ctx.people)}`
        : `${who} cleared who has ${step}`;
    case "wall_completed":
      return `${who} finished the wall${p.installation_open === true ? ", with Installation still open" : ""}`;
    case "print_order_set": {
      const f = (p.fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
      const clauses: string[] = [];
      if (f.print_order_no) clauses.push(`number ${f.print_order_no.to ? `“${String(f.print_order_no.to)}”` : "—"}`);
      if (f.print_expected_on) {
        clauses.push(`expected ${f.print_expected_on.to ? fullDate(String(f.print_expected_on.to)) : "—"}`);
      }
      return `${who} said the print order: ${clauses.join(", ") || "nothing"}`;
    }
    case "orders_made": {
      const made = (Array.isArray(p.orders) ? p.orders : []) as { order?: unknown; kind?: unknown; pieces?: unknown }[];
      const what = made.map(
        (o) => `${String(o.order ?? "")} (${orderKindLabel(o.kind).toLowerCase()}, ${piecesLabel(Number(o.pieces ?? 0))})`,
      );
      return `${who} made the print orders from the sign checklist: ${what.join(" and ")}`;
    }
    case "order_added": {
      const n = p.pieces === null || p.pieces === undefined ? "" : `, ${piecesLabel(Number(p.pieces))}`;
      const sent = p.sent_on ? `, sent ${fullDate(String(p.sent_on))}` : "";
      return `${who} added the print order ${String(p.order ?? "")}: ${String(p.name ?? orderKindLabel(p.kind))}${n}${sent}`;
    }
    case "order_changed":
      return `${who} ${orderChanges(String(p.order ?? ""), p.fields)}`;
    case "order_arrived":
      return p.on
        ? `${who} said ${String(p.order ?? "")} arrived ${fullDate(String(p.on))}`
        : `${who} said ${String(p.order ?? "")} has not arrived after all`;
    case "order_removed":
      return `${who} removed the print order ${String(p.order ?? "")}, which was not sent`;
    case "production_note_set":
      return `${who} ${p.cleared === true ? "cleared" : "wrote"} Production’s note`;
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
      // A paragraph, not a value: the line says it changed, the step shows it.
      if (field === "request_notes") {
        const verb = p.to === null || p.to === undefined ? "cleared" : p.from ? "changed" : "wrote";
        return `${who} ${verb} the request notes`;
      }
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
      return `${who} added “${String(p.name ?? "")}” to ${place(p.kind, p.path)}`;
    case "checklist_approved": {
      // Recorded by one person, approved by another: the people who approve are not all in the module.
      const by = String(p.by ?? "").trim();
      const what = `${Number(p.version ?? 1) > 1 ? `version ${String(p.version)} of ` : ""}“${String(p.name ?? "")}”`;
      return by && by.toLowerCase() !== who.toLowerCase()
        ? `${who} recorded ${what} as approved by ${by}`
        : `${who} approved ${what}`;
    }
    case "checklist_approval_removed": {
      const by = String(p.by ?? "").trim();
      const what = `${Number(p.version ?? 1) > 1 ? `version ${String(p.version)} of ` : ""}“${String(p.name ?? "")}”`;
      return by && by.toLowerCase() !== who.toLowerCase()
        ? `${who} took back ${by}’s approval of ${what}`
        : `${who} took back the approval of ${what}`;
    }
    case "folder_created":
      return `${who} created the folder “${String(p.name ?? "")}” in ${place(p.kind, p.path)}`;
    case "folder_renamed":
      return `${who} renamed the folder “${String(p.from ?? "")}” to “${String(p.to ?? "")}” in ${place(p.kind, p.path)}`;
    case "filed": {
      // One thing moved is named; several are counted.
      const one = typeof p.name === "string" && p.name ? p.name : null;
      const what = one
        ? Number(p.folders ?? 0) > 0
          ? `the folder “${one}”`
          : `“${one}”`
        : docsAndFolders(p.docs, p.folders) || "nothing";
      return `${who} moved ${what} to ${place(p.kind, p.to)}`;
    }
    case "selection_removed": {
      // Several things ticked and removed at once (Select, since 9 Dec): one line.
      const names = Array.isArray(p.names) ? p.names : [];
      const one = Number(p.docs ?? 0) === 1 && Number(p.folders ?? 0) === 0 && typeof names[0] === "string";
      const what = one ? `“${String(names[0])}”` : docsAndFolders(p.docs, p.folders) || "nothing";
      return `${who} removed ${what} from ${place(p.kind, p.path)}`;
    }
    case "folder_deleted": {
      // The folder went with what was in it (since Alex's word of 9 Dec).
      const gone = docsAndFolders(p.docs, p.folders);
      return `${who} removed the folder “${String(p.name ?? "")}” from ${place(p.kind, p.path)}${gone ? `, with the ${gone} in it` : ""}`;
    }
    case "folder_removed": {
      const up = docsAndFolders(p.docs, p.folders);
      return `${who} removed the folder “${String(p.name ?? "")}” from ${place(p.kind, p.path)}${up ? `; its ${up} moved up` : ""}`;
    }
    case "file_versioned":
      return `${who} added version ${String(p.version ?? "?")} of “${String(p.name ?? "")}” in ${drawer(p.kind)}`;
    case "file_removed": {
      // The version is named only when the document has, or had, more than one.
      const versioned = Number(p.version ?? 1) > 1 || Number(p.others ?? 0) > 0;
      const what = versioned ? `version ${String(p.version)} of ` : "";
      return `${who} removed ${what}“${String(p.name ?? "")}” from ${drawer(p.kind)}`;
    }
    case "file_moved":
      return `${who} moved “${String(p.name ?? "")}” from ${drawerThen(p.from, p.to)} to ${drawerThen(p.to, p.from)}`;
    case "shipping_alert": {
      const to = Array.isArray(p.to) ? p.to.map((id) => personName(String(id), ctx.people)) : [];
      const names =
        to.length <= 1 ? (to[0] ?? "nobody") : `${to.slice(0, -1).join(", ")} and ${to[to.length - 1]}`;
      return `${who} sent the shipping alert to ${names}`;
    }
    case "rendering_status_set":
      return `${who} changed the dealer response from ${renderingStatusLabel(p.from)} to ${renderingStatusLabel(p.to)}`;
    case "installation_changed": {
      const f = (p.fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
      const clauses: string[] = [];
      const day = (v: unknown) => (v ? fullDate(String(v)) : "—");
      const name = (v: unknown) => (v ? `“${String(v)}”` : "—");
      if (f.installed_on) clauses.push(`date ${day(f.installed_on.from)} → ${day(f.installed_on.to)}`);
      if (f.installed_by) clauses.push(`installed by ${name(f.installed_by.from)} → ${name(f.installed_by.to)}`);
      if (f.notes) clauses.push(`note ${name(f.notes.from)} → ${name(f.notes.to)}`);
      return `${who} changed the installation: ${clauses.join(", ") || "nothing"}`;
    }
    case "takeoff_status_set": {
      // The word written on the status that was goes with it; the line keeps what it said.
      const dropped = p.note ? `, dropping its note “${String(p.note)}”` : "";
      if (p.to !== "revising") return `${who} set the take-off to ${takeoffStatusLabel(p.to)}${dropped}`;
      // Going back to Revising clears the approvals given to the take-off as it was.
      const cleared = Array.isArray(p.cleared) ? (p.cleared as { label?: unknown }[]) : [];
      const names = cleared.map((c) => String(c.label ?? "")).filter(Boolean);
      const and = cleared.length
        ? `, clearing ${cleared.length} approval${cleared.length === 1 ? "" : "s"}${names.length ? ` (${names.join(", ")})` : ""}`
        : "";
      return `${who} set the take-off back to Revising${and}${dropped}`;
    }
    case "takeoff_note_set":
      return p.note
        ? `${who} noted on the take-off: “${String(p.note)}”`
        : `${who} cleared the note on the take-off`;
    case "takeoff_ticked":
      return `${who} ticked “${lineName(p)}”`;
    case "takeoff_unticked": {
      const other = p.by && p.by !== e.actor_id ? `, ticked by ${personName(String(p.by), ctx.people)}` : "";
      return `${who} took back “${lineName(p)}”${other}`;
    }
    case "takeoff_line_added":
      return `${who} added the approval line “${lineName(p)}”`;
    case "takeoff_line_removed":
      return `${who} removed the approval line “${lineName(p)}”`;
    case "takeoff_line_changed": {
      const f = (p.fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
      const text = (v: unknown) => (v ? `“${String(v)}”` : "—");
      const someone = (v: unknown) => (v ? personName(String(v), ctx.people) : "—");
      const clauses: string[] = [];
      if (f.action) clauses.push(`action ${text(f.action.from)} → ${text(f.action.to)}`);
      if (f.label) clauses.push(`label ${text(f.label.from)} → ${text(f.label.to)}`);
      if (f.member_id) clauses.push(`signer ${someone(f.member_id.from)} → ${someone(f.member_id.to)}`);
      return `${who} changed the approval line “${lineName(p)}”: ${clauses.join(", ") || "nothing"}`;
    }
    case "delivery_changed": {
      // In the form's own order; a paragraph is named, not quoted.
      const f = (p.fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
      const order = [...DELIVERY_FIELDS.map((d) => d.key as string), "distributor"];
      const clauses = order
        .filter((k) => f[k])
        .map((k) => {
          const field = DELIVERY_FIELDS.find((d) => d.key === k);
          const label = deliveryFieldLabel(k);
          const word = /^(BOL|ZIP)\b/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
          if (field?.kind === "long") return word;
          const show = (v: unknown) =>
            v === null || v === undefined || v === ""
              ? "—"
              : field?.kind === "date"
                ? fullDate(String(v))
                : `“${String(v)}”`;
          return `${word} ${show(f[k].from)} → ${show(f[k].to)}`;
        });
      return `${who} changed the delivery: ${clauses.join(", ") || "nothing"}`;
    }
    case "signage_added":
      return `${who} added the sign “${signName(p)}”`;
    case "signage_removed":
      return `${who} removed the sign “${signName(p)}”`;
    case "signage_changed": {
      const f = (p.fields ?? {}) as Record<string, { from?: unknown; to?: unknown }>;
      const text = (v: unknown) => (v ? `“${String(v)}”` : "—");
      const clauses: string[] = [];
      if (f.store_label) clauses.push(`label ${text(f.store_label.from)} → ${text(f.store_label.to)}`);
      if (f.render_no) clauses.push(`render number ${text(f.render_no.from)} → ${text(f.render_no.to)}`);
      if (f.type) clauses.push(`type ${text(f.type.from)} → ${text(f.type.to)}`);
      for (const [key, word] of [
        ["width_in", "width"],
        ["height_in", "height"],
      ] as const) {
        const c = f[key];
        if (c) clauses.push(`${word} ${inches(c.from as number | null)} → ${inches(c.to as number | null)}`);
      }
      if (f.quantity) clauses.push(`quantity ${String(f.quantity.from ?? "—")} → ${String(f.quantity.to ?? "—")}`);
      if (f.content) clauses.push("content");
      if (f.arrival) clauses.push(`arrival ${arrivalLabel(f.arrival.from)} → ${arrivalLabel(f.arrival.to)}`);
      // What plaque it is, word by word.
      for (const [key, word] of [
        ["plaque_species", "species"],
        ["plaque_profile", "profile"],
        ["plaque_coating", "coating"],
        ["plaque_texture", "texture"],
      ] as const) {
        const c = f[key];
        if (c) clauses.push(`${word} ${text(c.from)} → ${text(c.to)}`);
      }
      if (f.art_file_id) clauses.push("artwork");
      // A reading settled and nothing else: said as that.
      if (f.needs_check && clauses.length === 0) {
        return f.needs_check.to
          ? `${who} marked the sign “${signName(p)}” to be checked`
          : `${who} checked the sign “${signName(p)}”`;
      }
      return `${who} changed the sign “${signName(p)}”: ${clauses.join(", ") || "nothing"}`;
    }
    case "signs_read": {
      const n = Number(p.count ?? 0);
      const from = p.file ? ` from “${String(p.file)}”` : " from the take-off";
      return `${who} read ${n} sign${n === 1 ? "" : "s"}${from} into the checklist`;
    }
    case "signs_locked":
      return `The sign checklist was signed by everybody and locked (${Number(p.signs ?? 0)} signs)`;
    case "signs_unlocked":
      return "The sign checklist was opened again";
    case "service_changed":
      return `${who} ${serviceChange(p.service, p.fields)}`;
    case "species_set":
      return `${who} ${speciesChange(strings(p.added), strings(p.removed))} · species`;
    case "file_comment": {
      // The words stay beside the picture; the history says only which one.
      const file = `“${String(p.file ?? "a rendering")}”`;
      return p.did === "removed"
        ? `${who} removed a comment from ${file}`
        : p.did === "changed"
          ? `${who} changed a comment on ${file}`
          : p.did === "drew"
            ? `${who} drew on ${file}`
            : `${who} commented on ${file}`;
    }
    case "step_note_set": {
      // The note is on the step; the history says only that it was touched.
      const did = p.has === false ? "cleared" : p.had === true ? "changed" : "wrote";
      // Since 11 Dec a step keeps a list of signed notes ("one"); before, a single one.
      if (p.one === true) {
        // A site note says the surface it is about, not the step (16 Dec).
        if (p.surface) {
          const on = `“${String(p.surface)}”`;
          return p.has === false
            ? `${who} removed a site note from ${on}`
            : p.had === true
              ? `${who} changed a site note of ${on}`
              : `${who} added a site note to ${on}`;
        }
        return p.has === false
          ? `${who} removed a note from ${step}`
          : p.had === true
            ? `${who} changed a note of ${step}`
            : `${who} added a note to ${step}`;
      }
      return `${who} ${did} the notes of ${step}`;
    }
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

/** A history line's list of names, whatever was written there. */
function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
