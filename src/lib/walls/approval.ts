// Display Walls — Dealer Approval and its rounds (the flow of 8 Dec 2026).
//
// Design & Rendering is SENT FOR APPROVAL; the sending is a ROUND: which
// renderings, at which version, when, by whom. Dealer Approval closes by the
// dealer's answer to the round that waits. "Changes requested" keeps the
// dealer's words and opens step 2 again; the next sending is the next round.
//
// A round is a snapshot (the database keeps the file ids, names and versions
// it sent), so what the dealer was shown stays true whatever is added, replaced
// or removed afterwards. What is here reads the rounds for the screens.

import { documents, type WallDocument } from "./files";
import type { WallFile, WallRound, WallRoundFile } from "./types";

const byNo = (a: WallRound, b: WallRound) => a.round_no - b.round_no;

/** The round the dealer has not answered yet, if one waits. */
export function waitingRound(rounds: readonly WallRound[]): WallRound | null {
  return [...rounds].sort(byNo).reverse().find((r) => r.answer === null) ?? null;
}

/** The newest round, whatever its answer. */
export function lastRound(rounds: readonly WallRound[]): WallRound | null {
  return [...rounds].sort(byNo).at(-1) ?? null;
}

/** A round the dealer was never asked to answer: sent again first, or the step skipped. */
const unasked = (r: WallRound) => r.answer === "replaced" || r.answer === "withdrawn";

/**
 * The round whose approval STANDS: the newest round the dealer was asked
 * about, when its answer is "approved". An approval followed by a request for
 * changes, or by a round still waiting, stands no more — the dealer changed
 * his mind, or is looking at something new.
 */
export function approvedRound(rounds: readonly WallRound[]): WallRound | null {
  const last = [...rounds].sort(byNo).reverse().find((r) => !unasked(r));
  return last?.answer === "approved" ? last : null;
}

/** The round that was approved before the question was opened again, if that is how things stand. */
export function reopenedApproval(rounds: readonly WallRound[]): WallRound | null {
  if (approvedRound(rounds)) return null;
  return [...rounds].sort(byNo).reverse().find((r) => r.answer === "approved") ?? null;
}

/**
 * The dealer's request that stands at the top of step 2: the newest round was
 * answered "changes" and nothing has been sent since. Null otherwise.
 */
export function changesStanding(rounds: readonly WallRound[]): WallRound | null {
  const last = lastRound(rounds);
  return last?.answer === "changes" ? last : null;
}

export function roundAnswerLabel(round: Pick<WallRound, "answer">): string {
  switch (round.answer) {
    case "approved":
      return "Approved";
    case "changes":
      return "Changes requested";
    case "replaced":
      return "Sent again before an answer";
    case "withdrawn":
      return "No answer: the step was skipped";
    default:
      return "Waiting for the dealer";
  }
}

/**
 * What a round sent, against the files there are now: each rendering AT THE
 * VERSION THAT WAS SENT (a newer one is not what the dealer saw), and by name
 * what was sent and has been removed since.
 */
/** A rendering as a round names it: with the folder it was in when it was sent. */
export function sentName(f: Pick<WallRoundFile, "file_name" | "path">): string {
  return f.path ? `${f.path} / ${f.file_name}` : f.file_name;
}

/**
 * A round's renderings GROUPED by the folder each was in when it was sent
 * (the round keeps that; where the file is today does not matter): the ones
 * at the top of the drawer first, with no path, then each folder by its path,
 * so a folder comes before the folders inside it. A round sent before folders
 * is one group.
 */
export function roundGroups(
  round: Pick<WallRound, "files">,
  docs: readonly WallDocument[],
  sep = " › ",
): { path: string; docs: WallDocument[] }[] {
  const pathOf = new Map(round.files.map((f) => [f.file_id, f.path ? f.path.split(" / ").join(sep) : ""]));
  const groups: { path: string; docs: WallDocument[] }[] = [];
  for (const d of docs) {
    const path = pathOf.get(d.current.id) ?? "";
    const g = groups.find((x) => x.path === path);
    if (g) g.docs.push(d);
    else groups.push({ path, docs: [d] });
  }
  const byPath = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  return groups.sort((a, b) => (a.path === "" ? -1 : b.path === "" ? 1 : byPath.compare(a.path, b.path)));
}

export function roundView(round: Pick<WallRound, "files">, files: readonly WallFile[]): { docs: WallDocument[]; gone: string[] } {
  const docs: WallDocument[] = [];
  const gone: string[] = [];
  for (const sent of round.files) {
    const file = files.find((f) => f.id === sent.file_id);
    if (file) docs.push({ docId: file.doc_id, current: file, versions: [file] });
    else gone.push(sent.file_name);
  }
  return { docs, gone };
}

/**
 * WHAT MARKETING'S STEPS SEE at their top. With an approval that stands: that
 * round's renderings, and how many rendering documents are NOT as that round
 * sent them — a new document, or a newer version, whenever it was uploaded
 * (a V2 that arrived between the sending and the answer is not what the
 * dealer approved either). With none standing — a project brought over,
 * Dealer Approval skipped, or an approval opened again (`reopened` says which
 * round) — the newest renderings, said to be not approved.
 */
export function approvedView(
  rounds: readonly WallRound[],
  files: readonly WallFile[],
): {
  docs: WallDocument[];
  approved: boolean;
  round: WallRound | null;
  reopened: WallRound | null;
  gone: string[];
  addedSince: number;
} {
  const round = approvedRound(rounds);
  const now = documents(files.filter((f) => f.kind === "rendering"));
  if (!round) {
    return { docs: now, approved: false, round: null, reopened: reopenedApproval(rounds), gone: [], addedSince: 0 };
  }
  const sent = new Set(round.files.map((f) => f.file_id));
  return {
    ...roundView(round, files),
    approved: true,
    round,
    reopened: null,
    addedSince: now.filter((d) => !sent.has(d.current.id)).length,
  };
}

/** The one thing Send for approval needs (wall_approval_send refuses the same): a rendering. */
export function nothingToSend(files: readonly WallFile[]): string | null {
  return files.some((f) => f.kind === "rendering") ? null : "Add a rendering first: there is nothing to send yet.";
}

/**
 * The rounds with WHO ANSWERED ON THE APPROVAL PAGE put on them: the project's
 * own reading does not carry a guest's name, the guests' reading does.
 */
export function withGuestNames(
  rounds: readonly WallRound[],
  guests: { rounds: readonly { round_no: number; answered_name: string | null }[] } | null,
): WallRound[] {
  if (!guests) return [...rounds];
  const names = new Map(guests.rounds.map((r) => [r.round_no, r.answered_name]));
  return rounds.map((r) => ({ ...r, answered_name: names.get(r.round_no) ?? r.answered_name ?? null }));
}

/** Who answered a round: somebody of the module by id, or somebody invited, by the name they were invited under. */
export function answeredBy(r: Pick<WallRound, "answered_by" | "answered_name">, name: (id: string | null) => string): string {
  if (!r.answered_by && r.answered_name) return `${r.answered_name} (invited, on the approval page)`;
  return name(r.answered_by);
}
