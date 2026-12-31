// WHO COMES FIRST (Bianca's order, sent by Andre on 2026-12-31): "reps should
// focus on what the dealer is waiting for and what protects or creates an order,
// not on what is most days late".
//
//   1 OWED     what we promised: a next step past its day or for today, whoever
//              has it;
//   2 RISK     a buyer at 45 or 60 days without an order, or whose stock does
//              not move;
//   3 OPEN     a quote with no answer for 2 weeks, samples nobody asked about, a
//              display agreed on and not up;
//   4 NEW      the Connect steps, while the PK is fresh;
//   5 ROUTINE  the check-in every 3 weeks.
//
// Two alike: the one with more LF in 6 months, then the one late for longer.
// Connect steps of a PK long gone are in none of them: past 30 days late, the
// manager and the rep decide if it is done now, moved or dropped.
//
// Pure: the row in, its place out.

import { CHECK_IN_DAYS, type PlayFacts } from "./plays";
import type { StagedDealer } from "./stages";
import type { NextUp } from "./next-up";

export type Rank = 1 | 2 | 3 | 4 | 5;
export const RANK_LABEL: Record<Rank, string> = {
  1: "We owe them",
  2: "Buyer at risk",
  3: "Open opportunity",
  4: "New after a PK",
  5: "Routine",
};

export interface Priority {
  rank: Rank | null;
  /** What to do or know there; null to say the next step as it is. */
  what: string | null;
  /** YYYY-MM-DD it counts from. */
  since: string | null;
  /** More than 30 days late: not the rep's alone to decide. */
  decide: boolean;
}

/** What the database says each dealer is waiting for (dealer_priorities). */
export interface Owed {
  late: number;
  since: string | null;
  holders: readonly string[];
  samples_since: string | null;
  display_since: string | null;
}
export interface OpenQuote {
  created_at: string;
}

const DAY = 86_400_000;
const QUOTE_DAYS = 14;
const SAMPLE_DAYS = 7;
const DISPLAY_DAYS = 30;
/** How long a PK is fresh. */
const FRESH_DAYS = 30;
const DECIDE_DAYS = 30;

const dayNo = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY);
const newest = (...at: (string | null | undefined)[]) => at.filter((t): t is string => !!t).sort().at(-1) ?? null;

export function priorityOf(
  d: StagedDealer & { next: NextUp | null; facts: PlayFacts; orderMissed: boolean; atRisk: boolean },
  { owed, booked, quote, quoteTalk }: {
    owed: Owed | null;
    /** The reader's own next steps there, the soonest first. */
    booked: readonly { due_date: string }[];
    /** The newest quote still out. */
    quote: OpenQuote | null;
    /** The last word about a quote. */
    quoteTalk: string | null;
  },
  today: string,
): Priority {
  const ago = (iso: string) => dayNo(today) - dayNo(iso);
  const at = (rank: Rank | null, what: string | null, since: string | null, decide = false): Priority => ({ rank, what, since, decide });

  if (owed && owed.late > 0) {
    const names = owed.holders.map((n) => n.trim().split(/\s+/)[0]).join(" and ");
    const own = owed.late === 1 && !names && booked[0]?.due_date === owed.since;
    return at(1, own ? null : `${owed.late} ${owed.late === 1 ? "promise" : "promises"} late${names ? `, with ${names}` : ""}`, owed.since, owed.since !== null && ago(owed.since) > DECIDE_DAYS);
  }
  if (booked.some((b) => b.due_date <= today)) return at(1, null, booked[0].due_date, ago(booked[0].due_date) > DECIDE_DAYS);

  const { orders, lastContact } = d.facts;
  if (d.atRisk) return at(2, "The stock is not moving", orders.check?.checked_on ?? null);
  if (d.orderMissed) return at(2, orders.alarm === "REORDER_DUE" ? "The order that was expected did not come" : `${orders.quiet} days without an order`, orders.last);

  const asked = quote ? newest(quote.created_at, quoteTalk) : null;
  if (asked && ago(asked) > QUOTE_DAYS) return at(3, `Quote with no answer for ${ago(asked)} days`, asked.slice(0, 10));
  if (owed?.samples_since && ago(owed.samples_since) > SAMPLE_DAYS) return at(3, "Ask what they thought of the samples", owed.samples_since.slice(0, 10));
  if (owed?.display_since && ago(owed.display_since) > DISPLAY_DAYS) return at(3, "The display was agreed on and is not up", owed.display_since.slice(0, 10));

  const pk = d.opening ? newest(d.opening.started_at, d.opening.reopened_at) : null;
  const connecting = d.opening !== null && d.next !== null && d.next.date !== null && d.next.date <= today;
  if (connecting && pk && ago(pk) <= FRESH_DAYS) return at(4, null, d.next!.date);
  if (connecting) return at(null, null, d.next!.date, ago(d.next!.date!) > DECIDE_DAYS);

  // With something booked ahead, that is the contact.
  if (booked.length === 0 && d.stage !== "OPENING" && lastContact && ago(lastContact) > CHECK_IN_DAYS) return at(5, "Check in, with a reason", lastContact.slice(0, 10));
  return at(null, null, null);
}

/** Bianca's order; what has no place in it keeps the order it came in. */
export function byPriority<T extends { priority: Priority; facts: PlayFacts }>(rows: readonly T[]): T[] {
  const place = (r: T) => r.priority.rank ?? 9;
  return [...rows].sort(
    (a, b) =>
      place(a) - place(b) ||
      (a.priority.rank === null
        ? 0
        : b.facts.orders.lf6 - a.facts.orders.lf6 || (a.priority.since ?? "9999").localeCompare(b.priority.since ?? "9999")),
  );
}

/** As many as a person can act on in a day. */
export const DO_NOW_MAX = 5;
/** Under this, a short list would be all "now", and so nothing would. */
const DO_NOW_MIN = 3;

/**
 * The dealers to act on today: the top of the same list, not a copy of it
 * (Andre, 2026-12-29). Never more than five, and no more than half of a short
 * list: with four of five dealers in it, it set no priority.
 */
export function doNow<T extends { priority: Priority }>(rows: readonly T[]): { now: T[]; rest: T[] } {
  const most = Math.min(DO_NOW_MAX, Math.max(DO_NOW_MIN, Math.ceil(rows.length / 2)));
  const now = rows.filter((r) => r.priority.rank !== null).slice(0, most);
  const taken = new Set(now);
  return { now, rest: rows.filter((r) => !taken.has(r)) };
}
