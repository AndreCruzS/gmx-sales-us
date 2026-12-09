// Display Walls — the e-mails that tell a person something is theirs.
//
// The team said on 8 Dec 2026 that the module gets fed when people are told:
//   · GIVEN — "this step is with you", when somebody is put on a step, once per
//     person per step per project. The project's owner is told she is the owner.
//   · TURN  — "your step started", when the step before was closed (or an admin
//     started it), to whoever is with it, or to its team when nobody is.
//
// This file is the part that can be reasoned about without a network: what
// each says, and whether one is owed. Who is owed a GIVEN e-mail is in with.ts
// (owedGiven); sending, the addresses and the record of who was told are the
// route's (src/app/api/walls/step-mail).

import { mailTemplate, type MailRow } from "@/lib/mail/template";
import { personName, stepLabel } from "./events";
import { fullDate } from "./format";
import type { WallEvent, WallInfo, WallPerson, WallRound, WallRoundFile, WallStepDef } from "./types";

type Mail = { subject: string; text: string; html: string };

/** An act older than this owes no e-mail: the route is asked right after the act. */
const FRESH_MS = 10 * 60_000;

type ProjectFacts = Pick<
  WallInfo,
  "code" | "account_name" | "account_city" | "account_state" | "parent_name" | "region" | "target_deadline" | "priority"
>;

function projectRows(wall: ProjectFacts): MailRow[] {
  const where = [wall.account_city, wall.account_state].filter(Boolean).join(", ");
  const rows: (MailRow | null)[] = [
    wall.parent_name ? { label: "Dealer", value: wall.parent_name } : null,
    where ? { label: "Where", value: where } : null,
    wall.region ? { label: "Region", value: wall.region } : null,
    wall.target_deadline ? { label: "Target deadline", value: fullDate(wall.target_deadline), data: true } : null,
    wall.priority ? { label: "Priority", value: "This project skips the line" } : null,
  ];
  return rows.filter((r): r is MailRow => r !== null);
}

const what = (wall: ProjectFacts) => `${wall.account_name} (${wall.code})`;

/**
 * "This step is with you." For the project's owner it says so first; an owner
 * named after step 1 was closed is told only that (no step to speak of).
 */
export function givenMail(a: {
  wall: ProjectFacts;
  stepNo: number | null;
  stepName: string | null;
  giver: string;
  owner: boolean;
  link: string;
  /** For the owner: another step that is hers by being the owner ("3 · Dealer Approval"). */
  also?: string | null;
}): Mail {
  const step = a.stepNo !== null && a.stepName ? `${a.stepNo} · ${a.stepName}` : null;
  const hers = step && a.also ? ` ${step} is with you, and so is ${a.also}.` : step || a.also ? ` ${step ?? a.also} is with you.` : "";
  const lead = a.owner ? `${a.giver} made you the owner of this project.${hers}` : `${a.giver} gave you ${step}.`;
  const textLead = `${lead} ${what(a.wall)}.`;
  const { html, text } = mailTemplate({
    preheader: textLead,
    eyebrow: `${a.owner ? "Your project" : "With you"} · ${a.wall.code}`,
    title: a.wall.account_name,
    lead,
    textLead,
    sections: [{ heading: "Project", rows: projectRows(a.wall) }],
    cta: { label: "Open the project", href: a.link },
    footer: [
      "Maximo Channel · Display Walls",
      `You get this because ${a.owner ? "the project is yours" : "the step is with you"}. A reply goes to ${a.giver}.`,
    ],
  });
  return {
    subject: a.owner ? `Your project: ${what(a.wall)}` : `With you: ${step}, ${what(a.wall)}`,
    text,
    html,
  };
}

/** "Your step started": what was just closed and by whom, and that the step is the reader's. */
export function turnMail(a: {
  wall: ProjectFacts;
  stepNo: number;
  stepName: string;
  /** "Gabriela Traya completed 6 · Plaques & Signage" (whatStarted). */
  because: string;
  /** Nobody is on the step: the e-mail went to its team. */
  toTeam: boolean;
  link: string;
  /** What the step before handed over, when it has something to hand (printOrderHanded). */
  handed?: { heading: string; rows: MailRow[] } | null;
}): Mail {
  const step = `${a.stepNo} · ${a.stepName}`;
  const lead = `${a.because}. ${step} has started${
    a.toTeam ? ". Nobody is on it yet: it is your team's." : " and is with you."
  }`;
  const textLead = `${lead} ${what(a.wall)}.`;
  const { html, text } = mailTemplate({
    preheader: textLead,
    eyebrow: `Your turn · ${a.wall.code}`,
    title: a.wall.account_name,
    lead,
    textLead,
    sections: [...(a.handed ? [a.handed] : []), { heading: "Project", rows: projectRows(a.wall) }],
    cta: { label: "Open the project", href: a.link },
    footer: [
      "Maximo Channel · Display Walls",
      `You get this because the step is ${a.toTeam ? "your team's" : "with you"}.`,
    ],
  });
  return { subject: `Your turn: ${step}, ${what(a.wall)}`, text, html };
}

const fresh = (e: WallEvent, now: number) => now - Date.parse(e.created_at) <= FRESH_MS;
const latest = (events: readonly WallEvent[], test: (e: WallEvent) => boolean): WallEvent | null =>
  events.filter(test).reduce<WallEvent | null>((a, e) => (!a || e.seq > a.seq ? e : a), null);

/**
 * The start a "your turn" e-mail is owed for, or null. Owed when the step's
 * LATEST start was the caller's own act, minutes ago, and no e-mail went after
 * it. So a step reopened and started anew owes one again, nobody is told twice
 * for one start, and a project brought over with steps already open owes
 * nothing.
 */
export function turnOwed(
  events: readonly WallEvent[],
  stepNo: number,
  me: string | null,
  now: number,
): WallEvent | null {
  const started = latest(events, (e) => e.step_no === stepNo && e.kind === "step_started");
  if (!started || !me || started.actor_id !== me || !fresh(started, now)) return null;
  const told = latest(events, (e) => e.step_no === stepNo && e.kind === "step_turn_mail");
  return told && told.seq > started.seq ? null : started;
}

/** Why the step started, as a sentence: what the same person had just closed, or that they started it. */
export function whatStarted(
  events: readonly WallEvent[],
  started: WallEvent,
  defs: WallStepDef[],
  people: WallPerson[],
): string {
  const who = personName(started.actor_id, people);
  if (started.params.auto !== true) return `${who} started it`;
  const closed = latest(
    events,
    (e) => e.seq < started.seq && e.actor_id === started.actor_id && CLOSING.has(e.kind),
  );
  if (!closed) return `${who} moved the project on`;
  // The two steps that close by an act of their own (the flow of 8 Dec).
  if (closed.kind === "approval_sent") return `${who} sent the renderings for approval`;
  if (closed.kind === "approval_approved") return `${who} recorded the dealer's approval`;
  return `${who} ${closed.kind === "step_skipped" ? "skipped" : "completed"} ${stepLabel(closed.step_no, defs)}`;
}

/** The lines that close a step and may so start the next. */
const CLOSING = new Set(["step_completed", "step_skipped", "approval_sent", "approval_approved"]);

/**
 * What Design & Rendering hands Dealer Approval: the round and the renderings
 * it holds, by name. Null when no round waits.
 */
/** A rendering as a round names it: with the folder it was in when it was sent. */
export function sentName(f: Pick<WallRoundFile, "file_name" | "path">): string {
  return f.path ? `${f.path} / ${f.file_name}` : f.file_name;
}

export function renderingsHanded(
  round: Pick<WallRound, "round_no" | "files"> | null,
): { heading: string; rows: MailRow[] } | null {
  if (!round) return null;
  return {
    heading: "Sent for approval",
    rows: [
      { label: "Round", value: String(round.round_no), data: true },
      { label: "Renderings", value: round.files.map(sentName).join(", ") },
    ],
  };
}

/**
 * "The dealer asked for changes": the dealer's words, to whoever has Design &
 * Rendering, which the request opened again. It takes the place of "your
 * turn" for that reopening: one e-mail, not two.
 */
export function changesMail(a: {
  wall: ProjectFacts;
  stepNo: number;
  stepName: string;
  /** Who recorded the dealer's answer. */
  who: string;
  round: number;
  words: string;
  /** Nobody is on the step: the e-mail went to its team. */
  toTeam: boolean;
  link: string;
}): Mail {
  const step = `${a.stepNo} · ${a.stepName}`;
  const lead = `${a.who} recorded the dealer's answer to round ${a.round}: changes requested. ${step} is open again${
    a.toTeam ? ". Nobody is on it yet: it is your team's." : " and is with you."
  }`;
  const textLead = `${lead} ${what(a.wall)}.`;
  const { html, text } = mailTemplate({
    preheader: textLead,
    eyebrow: `Changes requested · ${a.wall.code}`,
    title: a.wall.account_name,
    lead,
    textLead,
    sections: [
      { heading: "What the dealer asked", rows: [{ label: "In the dealer's words", value: a.words }] },
      { heading: "Project", rows: projectRows(a.wall) },
    ],
    cta: { label: "Open the project", href: a.link },
    footer: [
      "Maximo Channel · Display Walls",
      `You get this because the step is ${a.toTeam ? "your team's" : "with you"}. A reply goes to ${a.who}.`,
    ],
  });
  return { subject: `Changes requested: ${what(a.wall)}`, text, html };
}

/**
 * The request for changes an e-mail is owed for, or null: the latest one, when
 * the caller recorded it minutes ago and no e-mail went after it.
 */
export function changesOwed(events: readonly WallEvent[], me: string | null, now: number): WallEvent | null {
  const asked = latest(events, (e) => e.kind === "approval_changes");
  if (!asked || !me || asked.actor_id !== me || !fresh(asked, now)) return null;
  const told = latest(events, (e) => e.kind === "changes_mail");
  return told && told.seq > asked.seq ? null : asked;
}

/**
 * Is the "this project is yours" e-mail owed? Yes when the caller just started
 * the project, or just changed its owner, for somebody who is not themself,
 * and no such e-mail went after that.
 */
export function ownerOwed(
  events: readonly WallEvent[],
  wall: Pick<WallInfo, "owner_id">,
  me: string | null,
  now: number,
): boolean {
  if (!me || !wall.owner_id || wall.owner_id === me) return false;
  const named = latest(
    events,
    (e) => e.kind === "wall_created" || (e.kind === "field_changed" && e.params.field === "owner_id"),
  );
  if (!named || named.actor_id !== me || !fresh(named, now)) return false;
  const told = latest(events, (e) => e.kind === "owner_mail");
  return !(told && told.seq > named.seq);
}

/**
 * Why a send failed, as the page may show it: what the mail server said, with
 * any address taken out. A refusal can quote the recipient, and no address
 * reaches a browser in this module.
 */
export function quietReason(e: unknown): string {
  if (!(e instanceof Error) || !e.message.trim()) return "unknown reason";
  return e.message.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "an address");
}

/**
 * What Plaques & Signage hands Production (Gabriela, 8 Dec): the print shop's
 * order number, which Juan answers to, and the day he promised the pieces.
 * Null when neither was said (a step 6 that was skipped).
 */
export function printOrderHanded(
  wall: Pick<WallInfo, "print_order_no" | "print_expected_on">,
): { heading: string; rows: MailRow[] } | null {
  const rows: MailRow[] = [];
  if (wall.print_order_no?.trim()) rows.push({ label: "Print order", value: wall.print_order_no.trim(), data: true });
  if (wall.print_expected_on) {
    rows.push({ label: "Expected delivery", value: fullDate(wall.print_expected_on), data: true });
  }
  return rows.length ? { heading: "From Plaques & Signage", rows } : null;
}
