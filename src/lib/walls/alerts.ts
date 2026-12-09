// Display Walls — the shipping alert.
//
// Gabi, 3 Dec: "um alerta de envio para os envolvidos quando ela completar a
// etapa do BOL". When the shipping step is completed, the people who need to
// act on it are told by e-mail: the project's owner and whoever is with
// Installation — the step that comes next for the yard. (The sales rep was
// told too until 8 Dec: a display wall is not the rep's, said the team.)
//
// This file is the part that can be reasoned about without a network: who is
// told, whether an alert is owed, and what it says. Sending is the route's.

import { mailTemplate, type MailRow } from "@/lib/mail/template";
import { deliveryPlace, trackingLink } from "./delivery";
import { FILE_KINDS } from "./files";
import { fullDate } from "./format";
import type { WallDelivery, WallEvent, WallFile, WallInfo, WallStep, WallStepDef } from "./types";

/** Membership ids, each once: the project owner, then whoever is with Installation. */
export function shippingAlertRecipients(
  wall: Pick<WallInfo, "owner_id">,
  steps: Pick<WallStep, "step_no" | "people">[],
  defs: WallStepDef[],
): string[] {
  const installNo = defs.find((d) => d.key === "installation")?.step_no;
  const installers = steps.find((s) => s.step_no === installNo)?.people.map((p) => p.id) ?? [];
  return [...new Set([wall.owner_id, ...installers].filter((id): id is string => !!id))];
}

/**
 * Is an alert owed? Yes once the shipping step's LATEST completion has no
 * alert after it — so a step reopened and completed again owes a new one, and
 * nobody is told twice about the same completion.
 */
export function shippingAlertState(
  events: WallEvent[],
  defs: WallStepDef[],
): { due: boolean; sent: WallEvent | null } {
  const no = defs.find((d) => d.key === "shipping")?.step_no;
  const mine = events.filter((e) => e.step_no === no);
  const last = (kind: string) =>
    mine.filter((e) => e.kind === kind).reduce<WallEvent | null>((a, e) => (!a || e.seq > a.seq ? e : a), null);
  const done = last("step_completed");
  const alert = last("shipping_alert");
  if (!done) return { due: false, sent: null };
  const sent = alert && alert.seq > done.seq ? alert : null;
  return { due: sent === null, sent };
}

/** The names of the documents filed under a step: its drawers' newest versions. */
export function stepDocumentNames(files: WallFile[], stepKey: string): string[] {
  const newest = new Map<string, WallFile>();
  for (const f of files) {
    if (FILE_KINDS[f.kind]?.stepKey !== stepKey) continue;
    const have = newest.get(f.doc_id);
    if (!have || f.version_no > have.version_no) newest.set(f.doc_id, f);
  }
  return [...newest.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map((f) => f.file_name);
}

/**
 * What the alert says. The page is the app's own (mail/template.ts): the
 * project as the title, THE SHIPMENT first — carrier, BOL, tracking, the two
 * dates, where it goes and who receives it, as far as each was written — then
 * the project, the step's documents and one button. The same in words alone.
 */
export function shippingAlertMail(a: {
  wall: WallInfo;
  stepName: string;
  senderName: string;
  documents: string[];
  /** "Installation, with David Freitas" — what comes next, when there is something. */
  next: string | null;
  link: string;
  /** What Shipping & Delivery wrote of the delivery; null when nothing. */
  delivery?: WallDelivery | null;
  /** The photos the message carries inside it (the route attaches them under these ids). */
  photos?: { cid: string; alt: string }[];
  /** What was too large to carry: named, so the reader knows to look on the project. */
  left?: string[];
}): { subject: string; text: string; html: string } {
  const { wall } = a;
  const d = a.delivery ?? null;
  const what = `${wall.account_name} (${wall.code})`;
  const where = [wall.account_city, wall.account_state].filter(Boolean).join(", ");
  const said = (...parts: (string | null | undefined)[]) =>
    parts.map((x) => x?.trim()).filter((x): x is string => !!x).join(" · ");

  const row = (label: string, value: string, data = false): MailRow | null =>
    value ? { label, value, ...(data ? { data } : {}) } : null;
  const rows = (...list: (MailRow | null)[]) => list.filter((r): r is MailRow => r !== null);

  const shipment = d
    ? rows(
        row("Carrier", said(d.carrier)),
        row("BOL number", said(d.bol_number), true),
        row("PRO Tracking Number", said(d.tracking_number), true),
        row("Date shipped", fullDate(d.shipped_on), true),
        row("Delivery date", fullDate(d.delivery_on), true),
        row("Deliver to", said(d.recipient, deliveryPlace(d))),
        row("Distributor", said(d.distributor)),
        row("Contact", said(d.contact_name, d.contact_phone, d.contact_email)),
        row("Receiving hours", said(d.receiving_hours)),
        row("Special instructions", d.instructions?.trim() ?? ""),
      )
    : [];
  const project = rows(
    row("Dealer", said(wall.parent_name)),
    row("Where", where),
    row("Region", said(wall.region)),
    row("Next", said(a.next)),
  );

  const track = trackingLink(d?.tracking_url);
  const textLead = `${a.senderName} marked ${a.stepName} complete for ${what}.`;
  // Beside the subject, before the message is opened: what a rep looks for first.
  const glance = d
    ? said(d.carrier, d.bol_number && `BOL ${d.bol_number}`, d.delivery_on && `arrives ${fullDate(d.delivery_on)}`)
    : "";

  const { html, text } = mailTemplate({
    preheader: glance || textLead,
    eyebrow: `Shipped · ${wall.code}`,
    title: wall.account_name,
    lead: `${a.senderName} marked ${a.stepName} complete.`,
    textLead,
    sections: [
      { heading: "Shipment", rows: shipment },
      { heading: "Project", rows: project },
      { heading: "Documents on this step", lines: a.documents },
      { heading: "Too large to attach, on the project", lines: a.left ?? [] },
    ],
    images: a.photos,
    // A click, not a number to copy: Gabriela pastes the carrier's own page (8 Dec).
    ...(track ? { cta2: { label: "Track the shipment", href: track } } : {}),
    cta: { label: "Open the project", href: a.link },
    footer: [
      "Maximo Channel · Display Walls",
      `You get this as the project's owner or its installer. A reply goes to ${a.senderName}.`,
    ],
  });

  return { subject: `Shipped: ${what}`, text, html };
}

/** The most an e-mail carries in all: mailboxes refuse more than about 25 MB once encoded. */
export const MAIL_CARRY_BYTES = 15 * 1024 * 1024;

/**
 * Which of the step's files the shipment e-mail carries: all of them when they
 * fit, otherwise the LARGEST are left out first until the rest fit. What is
 * left out is named, never dropped in silence. `keep` is positions in `files`.
 */
export function pickAttachments(
  files: readonly { name: string; bytes: number }[],
  cap = MAIL_CARRY_BYTES,
): { keep: number[]; left: string[] } {
  const order = files.map((f, i) => ({ ...f, i })).sort((a, b) => b.bytes - a.bytes);
  let total = files.reduce((n, f) => n + f.bytes, 0);
  const out = new Set<number>();
  for (const f of order) {
    if (total <= cap) break;
    out.add(f.i);
    total -= f.bytes;
  }
  return {
    keep: files.map((_, i) => i).filter((i) => !out.has(i)),
    left: files.filter((_, i) => out.has(i)).map((f) => f.name),
  };
}
