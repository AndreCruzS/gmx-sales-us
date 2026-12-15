// Display Walls — THE APPROVAL PAGE (11 Dec 2026): what it shows and says.
//
// One page per project, for two kinds of reader: somebody INVITED from
// outside, who enters by a personal link and either answers or only sees; and
// the team, who open the same page from the project. The server builds the
// page (approval-server.ts); what is here is its shape and its sentences, so
// they can be reasoned about without a network.

import { shortDate } from "./format";

export type GuestRole = "approver" | "viewer";

/** One thing a round sent, as the page shows it. Links are short-lived and signed. */
export interface PageFile {
  id: string;
  name: string;
  /** The folder it was in when it was sent, if any. */
  path: string | null;
  version: number;
  /** image: shown large · pdf: its first page, and opened whole · file: a working format, to download. */
  kind: "image" | "pdf" | "file";
  size: number;
  thumb: string | null;
  view: string | null;
  open: string | null;
  download: string | null;
  /** Sent in the round and removed from the project since. */
  gone: boolean;
}

export type Decision = "approved" | "changes";

/** What was said of one rendering: the round's answer follows from these. */
export interface RoundDecision {
  file_id: string;
  decision: Decision;
  note: string | null;
}

export interface PageRound {
  round_no: number;
  sent_at: string;
  sent_name: string | null;
  /** The renderings the round sent, and nothing else: the technical drawings are the team's. */
  files: PageFile[];
  brought_over: boolean;
  answer: "approved" | "changes" | "replaced" | "withdrawn" | null;
  answered_at: string | null;
  answered_name: string | null;
  answered_by_guest: boolean;
  words: string | null;
  /** Rendering by rendering, when it was answered so; empty on a round answered whole. */
  decisions: RoundDecision[];
}

export interface ApprovalPageData {
  wall: { id: string; code: string; account_name: string | null; store_city: string | null; store_state: string | null; closed: boolean };
  /** Dealer Approval is in progress and a round waits. */
  open: boolean;
  /** Who holds the link; null for somebody of the team. */
  guest: { name: string; role: GuestRole } | null;
  /** Somebody of the team who has Dealer Approval: they record the dealer's answer here too. */
  can_record: boolean;
  /** Dealer Approval's number in this organisation's steps; only told to the team. */
  approval_step: number | null;
  rounds: PageRound[];
}

/** Who the team invited, as its screens list them. Never the link. */
export interface ApprovalGuest {
  id: string;
  name: string;
  email: string;
  role: GuestRole;
  invited_at: string;
  emailed_at: string | null;
  email_error: string | null;
  last_seen_at: string | null;
  removed_at: string | null;
  has_link: boolean;
}

export interface ApprovalGuests {
  can_manage: boolean;
  guests: ApprovalGuest[];
  rounds: { round_no: number; answered_name: string | null }[];
}

export const roleLabel = (role: GuestRole): string => (role === "approver" ? "Answers" : "Only sees");

const asked = (r: PageRound) => r.answer !== "replaced" && r.answer !== "withdrawn";

/** The round that waits for an answer, if one does. */
export function pageWaiting(data: Pick<ApprovalPageData, "rounds">): PageRound | null {
  return [...data.rounds].reverse().find((r) => r.answer === null) ?? null;
}

/** The round the page leads with: the one that waits, else the newest the dealer was asked about. */
export function pageCurrent(data: Pick<ApprovalPageData, "rounds">): PageRound | null {
  return pageWaiting(data) ?? [...data.rounds].reverse().find(asked) ?? null;
}

/** The rounds under it, newest first; a round sent again before an answer was never the dealer's to answer. */
export function pageEarlier(data: Pick<ApprovalPageData, "rounds">): PageRound[] {
  const current = pageCurrent(data);
  return [...data.rounds].reverse().filter((r) => r !== current && asked(r));
}

/**
 * May whoever reads the page answer now? An invited approver answers for
 * themselves; somebody of the team who has Dealer Approval records what the
 * dealer said. Both only while the answer is open.
 */
export function canAnswer(data: ApprovalPageData): boolean {
  if (!data.open || pageWaiting(data) === null) return false;
  return data.guest ? data.guest.role === "approver" : data.can_record;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "3 renderings". */
export function roundHolds(r: Pick<PageRound, "files">): string {
  return r.files.length ? count(r.files.length, "rendering") : "no rendering on record";
}

/** "Approved 12 Dec by Dana Whitfield (invited)". */
export function answeredLine(r: PageRound, now: Date = new Date()): string {
  if (r.answer === null) return "Waiting for an answer";
  const what = r.answer === "approved" ? "Approved" : r.answer === "changes" ? "Changes requested" : "Not answered";
  const who = r.answered_name ? ` by ${r.answered_name}${r.answered_by_guest ? " (invited)" : ""}` : "";
  return `${what}${r.answered_at ? ` ${shortDate(r.answered_at, now)}` : ""}${who}`;
}

/** The band at the top of the page: where things stand, for this reader. */
export function pageStanding(data: ApprovalPageData, now: Date = new Date()): { tone: "wait" | "done" | "quiet"; title: string; sub: string } {
  const waiting = pageWaiting(data);
  const current = pageCurrent(data);
  if (waiting) {
    const sent = `Sent ${shortDate(waiting.sent_at, now)}${waiting.sent_name ? ` by ${waiting.sent_name}` : ""} · ${roundHolds(waiting)}`;
    if (canAnswer(data) && data.guest) return { tone: "wait", title: `Round ${waiting.round_no} is waiting for your answer`, sub: sent };
    if (!data.open) {
      return {
        tone: "quiet",
        title: `Round ${waiting.round_no} was sent`,
        sub: data.wall.closed ? `${sent}. This project is closed.` : `${sent}. The answer is not open yet.`,
      };
    }
    return { tone: "wait", title: `Round ${waiting.round_no} is waiting for the dealer's answer`, sub: sent };
  }
  if (current?.answer === "approved") {
    return { tone: "done", title: `Round ${current.round_no} was approved`, sub: answeredLine(current, now) };
  }
  if (current?.answer === "changes") {
    return {
      tone: "quiet",
      title: `Changes were requested on round ${current.round_no}`,
      sub: `${answeredLine(current, now)}. The next round shows here when it is sent.`,
    };
  }
  return { tone: "quiet", title: "Nothing was sent for approval yet", sub: "The renderings show here when they are sent." };
}

/** Where an invited person stands, for the team's list. */
export function guestStateLine(g: ApprovalGuest, now: Date = new Date()): string {
  if (g.removed_at) return `removed ${shortDate(g.removed_at, now)}`;
  if (g.email_error) return `the e-mail did not go: ${g.email_error}`;
  if (!g.has_link || !g.emailed_at) return "not e-mailed yet";
  const sent = `link e-mailed ${shortDate(g.emailed_at, now)}`;
  return g.last_seen_at ? `${sent} · opened ${shortDate(g.last_seen_at, now)}` : `${sent} · not opened yet`;
}

/** What the page says under "Send for approval", BEFORE the click: who gets a link by e-mail. */
export function inviteSentence(names: readonly string[], invited: number = names.length): string {
  if (invited === 0) return "Nobody outside is e-mailed: nobody is invited to the approval page yet.";
  if (names.length === 0) return "Nobody outside is e-mailed: no invited person is ticked.";
  const list = names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  return `${list} ${names.length === 1 ? "gets" : "get"} the link to the approval page by e-mail.`;
}

export interface InviteResult {
  id: string;
  name: string;
  mailed: boolean;
  error: string | null;
}

/** What the page says after the links were asked for. An e-mail that did not go is said, never hidden. */
export function inviteOutcome(results: readonly InviteResult[]): string | null {
  if (results.length === 0) return null;
  const went = results.filter((r) => r.mailed).map((r) => r.name);
  const failed = results.filter((r) => !r.mailed);
  const parts: string[] = [];
  if (went.length) parts.push(`The link was e-mailed to ${went.join(", ")}.`);
  for (const f of failed) parts.push(`${f.name} was not e-mailed: ${f.error ?? "unknown reason"}.`);
  return parts.join(" ");
}

/** A guest's refusal, in words for the person on the page. */
export function answerRefusal(message: string): string {
  if (/in progress|already answered/i.test(message)) {
    return "This round was already answered, or its answer is not open. Reload the page to see where it stands.";
  }
  return message;
}

/**
 * RENDERING BY RENDERING (Andre, 11 Dec: the dealer approves image by image).
 * Each rendering of the round is marked approved or to change, with a comment
 * (required to ask for a change: the designer needs to know what). The round's
 * answer follows: every one approved is an approval; one to change makes it a
 * request for changes. Nothing is sent before every rendering was looked at.
 */
export type Marks = Readonly<Record<string, Decision>>;
export type Notes = Readonly<Record<string, string>>;

type Sent = Pick<PageFile, "id" | "name">;
const noteOf = (notes: Notes, id: string) => (notes[id] ?? "").trim();

/** How the review stands: how many were looked at, how many are to change, which is next. */
export function reviewState(files: readonly Sent[], marks: Marks): { total: number; reviewed: number; changes: number; next: number | null; done: boolean } {
  const reviewed = files.filter((f) => marks[f.id]).length;
  const next = files.findIndex((f) => !marks[f.id]);
  return {
    total: files.length,
    reviewed,
    changes: files.filter((f) => marks[f.id] === "changes").length,
    next: next === -1 ? null : next,
    done: files.length > 0 && reviewed === files.length,
  };
}

/** The round's answer, from what was said of each rendering; null while one is still to look at. */
export function reviewAnswer(files: readonly Sent[], marks: Marks): Decision | null {
  const s = reviewState(files, marks);
  if (!s.done) return null;
  return s.changes > 0 ? "changes" : "approved";
}

/** What goes to the database: one entry a rendering that was marked. */
export function reviewDecisions(files: readonly Sent[], marks: Marks, notes: Notes): RoundDecision[] {
  return files
    .filter((f) => marks[f.id])
    .map((f) => ({ file_id: f.id, decision: marks[f.id], note: noteOf(notes, f.id) || null }));
}

/**
 * The words of the answer, as the team reads them in the round and the
 * e-mail: first each rendering to change with its comment, then the comments
 * left on approved ones, then what was written about the round as a whole.
 */
export function composeWords(files: readonly Sent[], marks: Marks, notes: Notes, general: string): string {
  const line = (f: Sent, label: string) => `${f.name}${label}: ${noteOf(notes, f.id)}`;
  const toChange = files.filter((f) => marks[f.id] === "changes" && noteOf(notes, f.id)).map((f) => line(f, ""));
  const approved = files.filter((f) => marks[f.id] === "approved" && noteOf(notes, f.id)).map((f) => line(f, " (approved)"));
  const rest = general.trim();
  return [...toChange, ...approved, ...(rest ? [rest] : [])].join("\n");
}

/** The button while some renderings are still to look at: how many, and it opens the next. */
export function reviewLeft(files: readonly Sent[], marks: Marks): string {
  const s = reviewState(files, marks);
  const left = s.total - s.reviewed;
  if (s.reviewed === 0) return left === 1 ? "Review the rendering" : `Review the ${left} renderings`;
  return left === 1 ? "Review the last one" : `Review the ${left} left`;
}

/** What the page says the answer will be, before it is sent. */
export function reviewSentence(files: readonly Sent[], marks: Marks): string {
  const s = reviewState(files, marks);
  const of = `${s.reviewed} of ${s.total} reviewed`;
  if (!s.done) return `${of}. Your answer can be sent once every rendering is approved or has a change asked.`;
  return s.changes === 0
    ? `${of}: all approved. Sending approves the round.`
    : `${of}: ${s.changes} to change. Sending asks the design team for those changes.`;
}
