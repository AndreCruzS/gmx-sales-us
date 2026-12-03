// Display Walls — the shipping alert.
//
// Gabi, 3 Dec: "um alerta de envio para os envolvidos quando ela completar a
// etapa do BOL". When the shipping step is completed, the people who need to
// act on it are told by e-mail: the project's sales rep, its owner, and
// whoever has Installation — the step that comes next for the yard.
//
// This file is the part that can be reasoned about without a network: who is
// told, whether an alert is owed, and what it says. Sending is the route's.

import { FILE_KINDS } from "./files";
import type { WallEvent, WallFile, WallInfo, WallStep, WallStepDef } from "./types";

/** Membership ids, each once: sales rep, project owner, who has Installation. */
export function shippingAlertRecipients(
  wall: Pick<WallInfo, "sales_rep_id" | "owner_id">,
  steps: WallStep[],
  defs: WallStepDef[],
): string[] {
  const installNo = defs.find((d) => d.key === "installation")?.step_no;
  const installer = steps.find((s) => s.step_no === installNo)?.assignee_id ?? null;
  return [...new Set([wall.sales_rep_id, wall.owner_id, installer].filter((id): id is string => !!id))];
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

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function shippingAlertMail(a: {
  wall: WallInfo;
  stepName: string;
  senderName: string;
  documents: string[];
  /** "Installation, with David Freitas" — what comes next, when there is something. */
  next: string | null;
  link: string;
}): { subject: string; text: string; html: string } {
  const { wall } = a;
  const what = `${wall.account_name} (${wall.code})`;
  const lead = `${a.senderName} marked ${a.stepName} complete for ${what}.`;
  const where = [wall.account_city, wall.account_state].filter(Boolean).join(", ");
  const facts = [
    wall.parent_name && `Dealer: ${wall.parent_name}`,
    where && `Where: ${where}`,
    wall.region && `Region: ${wall.region}`,
  ].filter((x): x is string => !!x);

  // Blocks, each separated from the next by an empty line.
  const blocks: string[][] = [[lead]];
  if (facts.length) blocks.push(facts);
  if (a.documents.length) blocks.push(["Documents on this step:", ...a.documents.map((d) => `- ${d}`)]);
  if (a.next) blocks.push([`Next: ${a.next}`]);
  blocks.push([`Open the project: ${a.link}`]);
  blocks.push(["Maximo Channel · Display Walls"]);
  const text = blocks.map((b) => b.join("\n")).join("\n\n");

  const p = (inner: string) => `<p style="margin:0 0 14px">${inner}</p>`;
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#2b2a2a">`,
    p(esc(lead)),
    facts.length ? p(facts.map(esc).join("<br>")) : "",
    a.documents.length
      ? p(`Documents on this step:<br>${a.documents.map((d) => `· ${esc(d)}`).join("<br>")}`)
      : "",
    a.next ? p(`Next: ${esc(a.next)}`) : "",
    p(`<a href="${esc(a.link)}" style="color:#2b2a2a;font-weight:bold">Open the project</a>`),
    `<p style="margin:0;font-size:12px;color:#6b6862">Maximo Channel · Display Walls</p>`,
    `</div>`,
  ].join("");

  return { subject: `Shipped: ${what}`, text, html };
}
