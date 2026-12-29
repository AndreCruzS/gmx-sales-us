// WHERE EACH DEALER STANDS (Bianca and João, meeting of 2026-12-29; Andre,
// same day: "quantos estão na fase de opening, quantos no development e
// quantos no recurring"). Every dealer of a rep is in exactly one stage:
//
//   RECURRING    it keeps ordering: 3 or more orders in 6 months, one of them for
//                stock, no gap over 60 days (Bianca, same day; lib/openings/orders);
//   DEVELOPMENT  it bought once, or its opening is done, or it has a quote;
//   OPENING      everything else: its eight checks are running or not started.
//
// On the page they are Connect, Develop and Retain (Bianca, 2026-12-29); the
// keys keep the names they were born with.
//
// Buying outranks the checks: a dealer that keeps ordering is not "opening"
// because nobody ticked a box. Pure: facts in, stage out.

import { displayAccountName } from "@/lib/format";
import type { SellThroughRow } from "@/lib/domain/sell-through";
import { tierDealers } from "@/lib/domain/dealer-tiers";
import type { FileMonth, OrderBook } from "./orders";
import type { BoardDealer } from "./types";

export type Stage = "OPENING" | "DEVELOPMENT" | "RECURRING";

export const STAGES: readonly { key: Stage; label: string; meaning: string }[] = [
  { key: "OPENING", label: "Connect", meaning: "The first 8 checks" },
  { key: "DEVELOPMENT", label: "Develop", meaning: "Working towards repeat orders" },
  { key: "RECURRING", label: "Retain", meaning: "Ordering again and again" },
];

export interface DealerRef {
  id: string;
  name: string;
  city: string | null;
}

export interface Purchases {
  /** Months with a purchase, in the last twelve. */
  months: number;
  /** YYYY-MM-01 of the latest one. */
  last: string;
  /** YYYY-MM-01 of each one the monthly files name, oldest first. */
  periods: string[];
  /** The same months with how much, and from which houses. */
  byMonth?: FileMonth[];
}

/** NEW, moving or stopped (Bianca's buckets, meeting of 2026-12-29). */
export type Pulse = "NEW" | "ACTIVE" | "INACTIVE";

export const PULSES: readonly { key: Pulse; label: string }[] = [
  { key: "NEW", label: "New" },
  { key: "ACTIVE", label: "Active" },
  { key: "INACTIVE", label: "Inactive" },
];

/** A dealer is new this many days after its cards started (or it was added). */
const NEW_DAYS = 14;
/** Days with nothing done before a dealer counts as stopped: Bianca's for the
 *  first two (2026-12-29), and her 45 days without an order for the last. */
const IDLE_DAYS: Record<Stage, number> = { OPENING: 14, DEVELOPMENT: 30, RECURRING: 45 };

export interface StagedDealer extends DealerRef {
  stage: Stage;
  /** Its cards, when they were started. */
  opening: BoardDealer | null;
  quotes: number;
  purchases: Purchases | null;
}

/** What each dealer account bought in the twelve months before `asOf` (YYYY-MM-01). */
export function purchasesByAccount(
  rows: readonly SellThroughRow[],
  asOf: string,
): Map<string, Purchases> {
  const last = new Map<string, string>();
  const periods = new Map<string, Map<string, { lf: number; houses: Set<string> }>>();
  for (const r of rows) {
    if (!r.dealer_id) continue;
    const p = r.period.slice(0, 10);
    if (p >= asOf || Number(r.quantity) <= 0) continue;
    if (p > (last.get(r.dealer_id) ?? "")) last.set(r.dealer_id, p);
    if (r.period_kind === "YTD") continue;
    const seen = periods.get(r.dealer_id) ?? new Map<string, { lf: number; houses: Set<string> }>();
    const month = seen.get(p) ?? { lf: 0, houses: new Set<string>() };
    if (r.unit === "LF") month.lf += Number(r.quantity);
    if (r.distributor_id) month.houses.add(r.distributor_id);
    seen.set(p, month);
    periods.set(r.dealer_id, seen);
  }
  const out = new Map<string, Purchases>();
  for (const t of tierDealers(rows, asOf)) {
    if (!t.accountId) continue;
    const byMonth = [...(periods.get(t.accountId) ?? [])]
      .map(([period, m]) => ({ period, lf: m.lf, houses: [...m.houses] }))
      .sort((a, b) => a.period.localeCompare(b.period));
    out.set(t.accountId, {
      months: t.purchaseMonths,
      last: last.get(t.accountId) ?? "",
      periods: byMonth.map((m) => m.period),
      byMonth,
    });
  }
  return out;
}

export function stageOf(d: {
  opening: BoardDealer | null;
  quotes: number;
  purchases: Purchases | null;
  orders?: OrderBook;
}): Stage {
  if (d.orders?.habit) return "RECURRING";
  if ((d.purchases?.months ?? 0) > 0 || d.orders?.last || d.quotes > 0 || d.opening?.opened_at) return "DEVELOPMENT";
  return "OPENING";
}

/** Every dealer once, staged. A dealer known only by its cards is added. */
export function stageDealers(
  accounts: readonly DealerRef[],
  openings: readonly BoardDealer[],
  quotesByAccount: ReadonlyMap<string, number>,
  purchases: ReadonlyMap<string, Purchases>,
  orders: ReadonlyMap<string, OrderBook> = new Map(),
): StagedDealer[] {
  const refs = new Map(accounts.map((a) => [a.id, a] as const));
  const cards = new Map(openings.map((o) => [o.account_id, o] as const));
  for (const o of openings) {
    if (!refs.has(o.account_id)) refs.set(o.account_id, { id: o.account_id, name: o.account_name, city: o.city });
  }
  return [...refs.values()]
    .map((a) => {
      const facts = {
        opening: cards.get(a.id) ?? null,
        quotes: quotesByAccount.get(a.id) ?? 0,
        purchases: purchases.get(a.id) ?? null,
      };
      return { ...a, ...facts, stage: stageOf({ ...facts, orders: orders.get(a.id) }) };
    })
    .sort((a, b) => displayAccountName(a.name).localeCompare(displayAccountName(b.name)));
}

/** What a row says under a dealer's name: where it is and what it still owes. */
export function stageLine(d: StagedDealer): string {
  const out: string[] = d.city ? [d.city] : [];
  // The checks of a dealer still opening are drawn beside the name.
  if (d.opening?.opened_at) out.push("Connect done");
  else if (d.opening && d.stage !== "OPENING") {
    const done = d.opening.items.filter((i) => i.done_at !== null).length;
    out.push(`Connect ${done} of ${d.opening.items.length}`);
  }
  return out.join(" · ");
}

const DAY = 86_400_000;
const daysSince = (at: number, now: Date) => Math.max(0, Math.floor((now.getTime() - at) / DAY));

/** Days since the cards were started; null when they were not. */
export function openingAge(d: StagedDealer, now: Date): number | null {
  return d.opening && !d.opening.opened_at ? daysSince(Date.parse(d.opening.started_at), now) : null;
}

/**
 * Whether a dealer is new, moving or stopped, and for how many days nothing has
 * happened. What counts as movement: a check ticked, an order in the files, and
 * whatever `lastActivity` carries (lib/openings/dealer-list).
 */
export function pulseOf(
  d: StagedDealer,
  seen: { created: string; lastActivity: string | null },
  now: Date,
): { pulse: Pulse; idle: number } {
  const born = Date.parse(d.opening?.started_at ?? seen.created);
  const moves = [born];
  for (const i of d.opening?.items ?? []) if (i.done_at) moves.push(Date.parse(i.done_at));
  if (seen.lastActivity) moves.push(Date.parse(seen.lastActivity));
  if (d.purchases?.last) {
    // A file says the month, not the day: the month's end.
    const [y, m] = d.purchases.last.split("-").map(Number);
    moves.push(Math.min(Date.UTC(y, m, 0), now.getTime()));
  }
  const idle = daysSince(Math.max(...moves.filter((t) => t <= now.getTime())), now);
  if (d.stage !== "RECURRING" && daysSince(born, now) < NEW_DAYS) return { pulse: "NEW", idle };
  return { pulse: idle >= IDLE_DAYS[d.stage] ? "INACTIVE" : "ACTIVE", idle };
}
