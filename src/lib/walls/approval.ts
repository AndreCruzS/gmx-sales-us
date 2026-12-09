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
import { addedSince } from "./steps";
import type { WallFile, WallRound } from "./types";

const byNo = (a: WallRound, b: WallRound) => a.round_no - b.round_no;

/** The round the dealer has not answered yet, if one waits. */
export function waitingRound(rounds: readonly WallRound[]): WallRound | null {
  return [...rounds].sort(byNo).reverse().find((r) => r.answer === null) ?? null;
}

/** The newest round, whatever its answer. */
export function lastRound(rounds: readonly WallRound[]): WallRound | null {
  return [...rounds].sort(byNo).at(-1) ?? null;
}

/** The round that was approved last. */
export function approvedRound(rounds: readonly WallRound[]): WallRound | null {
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
    default:
      return "Waiting for the dealer";
  }
}

/**
 * What a round sent, against the files there are now: each rendering AT THE
 * VERSION THAT WAS SENT (a newer one is not what the dealer saw), and by name
 * what was sent and has been removed since.
 */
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
 * WHAT MARKETING'S STEPS SEE at their top. With a round approved: that
 * round's renderings, and how many documents got a file after the approval
 * (those are not what the dealer approved). With none approved — a project
 * brought over, or Dealer Approval skipped — the newest renderings, said to
 * be not approved in the module.
 */
export function approvedView(
  rounds: readonly WallRound[],
  files: readonly WallFile[],
): { docs: WallDocument[]; approved: boolean; round: WallRound | null; gone: string[]; addedSince: number } {
  const round = approvedRound(rounds);
  if (!round) {
    return {
      docs: documents(files.filter((f) => f.kind === "rendering")),
      approved: false,
      round: null,
      gone: [],
      addedSince: 0,
    };
  }
  const view = roundView(round, files);
  return {
    ...view,
    approved: true,
    round,
    addedSince: addedSince([...files], ["rendering"], round.answered_at),
  };
}

/** The one thing Send for approval needs (wall_approval_send refuses the same): a rendering. */
export function nothingToSend(files: readonly WallFile[]): string | null {
  return files.some((f) => f.kind === "rendering") ? null : "Add a rendering first: there is nothing to send yet.";
}
