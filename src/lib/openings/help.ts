// "NEED HELP" on a step of the cards: the words, and who is waiting on whom.
// The reasons are the database's own list (opening_help.reason); what a rep
// picks from depends on which of the three cards the step is on.

import type { BoardItem, CardKey } from "./types";

export type HelpReason =
  | "DECIDER_UNKNOWN"
  | "DECIDER_UNREACHABLE"
  | "NOT_INTERESTED"
  | "DISTRIBUTOR_CONTACT"
  | "DISTRIBUTOR_SILENT"
  | "PORTAL"
  | "MARKETING_MATERIAL"
  | "OTHER";

const LABEL: Record<HelpReason, string> = {
  DECIDER_UNKNOWN: "I don't know who decides",
  DECIDER_UNREACHABLE: "I can't reach the right person",
  NOT_INTERESTED: "The dealer is not interested",
  DISTRIBUTOR_CONTACT: "I need the distributor's contact",
  DISTRIBUTOR_SILENT: "The distributor is not answering",
  PORTAL: "I need help with the dealer portal",
  MARKETING_MATERIAL: "I need marketing material",
  OTHER: "Something else",
};

const BY_CARD: Record<CardKey, readonly HelpReason[]> = {
  DEALER: ["DECIDER_UNKNOWN", "DECIDER_UNREACHABLE", "NOT_INTERESTED", "OTHER"],
  DISTRIBUTOR: ["DISTRIBUTOR_CONTACT", "DISTRIBUTOR_SILENT", "OTHER"],
  MARKETING: ["PORTAL", "MARKETING_MATERIAL", "NOT_INTERESTED", "OTHER"],
};

export function helpReasons(card: CardKey): { key: HelpReason; label: string }[] {
  return BY_CARD[card].map((key) => ({ key, label: LABEL[key] }));
}

export function reasonLabel(reason: string): string {
  return LABEL[reason as HelpReason] ?? reason;
}

/** What a step carries: the open request, or the last one that was answered. */
export interface ItemHelp {
  id: string;
  reason: string;
  note: string | null;
  asked_at: string;
  asked_by_name: string | null;
  taken_by_name: string | null;
  answer: string | null;
  answered_by_name: string | null;
  /** Null while somebody owes the answer. */
  closed_at: string | null;
}

/** One line of the desk's list. */
export interface OpenHelp {
  id: string;
  account_id: string;
  account_name: string;
  city: string | null;
  step: string;
  reason: string;
  note: string | null;
  asked_at: string;
  asked_by_name: string | null;
  /** The end of the next business day after it was asked. */
  answer_due: string;
  taken_by: string | null;
  taken_by_name: string | null;
}

export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] ?? "";

export function isWaiting(item: Pick<BoardItem, "done_at" | "help">): boolean {
  return item.done_at === null && !!item.help && item.help.closed_at === null;
}

/** "Waiting on Bianca", or "Help asked" until somebody takes it. */
export function waitingLabel(help: ItemHelp): string {
  const who = firstName(help.taken_by_name);
  return who ? `Waiting on ${who}` : "Help asked";
}

/** "just now", "3 hours ago", "2 days ago". */
export function agoLabel(at: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 60_000));
  if (minutes < 60) return minutes < 5 ? "just now" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}
