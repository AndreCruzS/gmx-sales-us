// HOW OFTEN A DEALER ORDERS, AND HOW MUCH (Bianca's rules, 2026-12-29).
//
//   RETAIN    2,500 LF ordered in the last 6 months, or stock on their yard
//             (Andre, 2026-12-31: with either, a dealer is not in Develop any
//             more, but the purchase has to be "expressiva": some buy 6 LF).
//             Keeping the habit below is enough too, whatever the LF.
//   THE HABIT 3 or more orders in 6 months, at least one of them for stock, and
//             no more than 60 days between them: what Retain works towards. Until
//             2026-12-31 it was the way into Retain.
//   45 days without an order: check in. 60 days: confirm how much stock is left.
//   Selling: note the day the next order is expected, and it stays in Retain.
//   Not moving: AT RISK, until it orders again or a later check says otherwise.
//   HIGH PRIORITY: 2,500 LF in 6 months for a yard, 5,000 for a group of yards.
//
// TWO SOURCES. An order somebody wrote down (dealer_orders) has its day, and is
// stock or project. The distributors' files are a total per month, so a month
// with a purchase and no order written down counts as one order of unknown kind.
//
// ONLY WHAT IS KNOWN IS HELD AGAINST A DEALER. The files come a month late or
// more: days are counted up to the last month whose file is in, unless orders of
// this dealer are being written down. Two months are as close as they can have
// been. An unknown kind does not disqualify.
//
// Pure: facts in, reading out.

export type OrderKind = "STOCK" | "PROJECT";
export interface RecordedOrder {
  account_id: string;
  /** YYYY-MM-DD */
  ordered_on: string;
  kind: OrderKind;
  lf: number | string | null;
}
export interface StockCheck {
  account_id: string;
  checked_on: string;
  outcome: "SELLING" | "NOT_MOVING";
  reorder_on: string | null;
  note: string | null;
  created_at?: string;
}
/** A month out of the files: YYYY-MM-01, how much, and from which houses. */
export interface FileMonth {
  period: string;
  lf: number;
  houses: readonly string[];
}

/** An order, as closely as its day is known: a day, or somewhere in a month. */
interface OrderEvent {
  from: string;
  to: string;
  kind: OrderKind | null;
}

export type OrderAlarm = "CHECK_IN" | "CONFIRM_STOCK" | "REORDER_DUE";

export interface OrderBook {
  /** Orders in the 6 months up to what is known, and in the last 12. */
  in6: number;
  in12: number;
  lf6: number;
  /** Linear feet in those 12 months. */
  lf12: number;
  /** YYYY-MM-DD of the last order; the month's end when only the month is known. */
  last: string | null;
  lastMonthOnly: boolean;
  /** Days without an order that are known to be so. */
  quiet: number | null;
  /** Enough LF in the last 6 months, the habit, or stock seen on the yard since: this is what Retain means. */
  active: boolean;
  /** It keeps ordering. */
  habit: boolean;
  /** The last look at the stock, when no order came after it. */
  check: StockCheck | null;
  atRisk: boolean;
  alarm: OrderAlarm | null;
}

export const NO_ORDERS: OrderBook = {
  in6: 0, in12: 0, lf6: 0, lf12: 0, last: null, lastMonthOnly: false, quiet: null, active: false, habit: false, check: null, atRisk: false, alarm: null,
};

export const HABIT_ORDERS = 3;
export const MAX_GAP = 60;
export const CHECK_IN_DAYS = 45;
/** A look at the stock with no reorder day is good for a month. */
export const CHECK_HOLDS = 30;
export const HIGH_LF = { YARD: 2500, GROUP: 5000 } as const;
/** What a purchase has to come to, in 6 months, to be one that counts: Bianca's figure for a yard. */
export const RETAIN_LF = HIGH_LF.YARD;

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const days = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const monthEnd = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return iso(Date.UTC(y, m, 0));
};
function monthsBefore(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 - n + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 - n, Math.min(d, last)));
}
const min = (a: string, b: string) => (a < b ? a : b);

function eventsOf(files: readonly FileMonth[], recorded: readonly RecordedOrder[]): OrderEvent[] {
  const written = new Set(recorded.map((o) => o.ordered_on.slice(0, 7)));
  return [
    ...recorded.map((o) => ({ from: o.ordered_on, to: o.ordered_on, kind: o.kind })),
    ...files.filter((f) => !written.has(f.period.slice(0, 7))).map((f) => ({ from: f.period, to: monthEnd(f.period), kind: null })),
  ].sort((a, b) => a.to.localeCompare(b.to) || a.from.localeCompare(b.from));
}

/** Whether, looking back 6 months from `end`, the dealer kept ordering. */
function hadHabit(events: readonly OrderEvent[], end: string): boolean {
  const since = monthsBefore(end, 6);
  const inside = events.filter((e) => e.from > since && e.from <= end);
  if (inside.length < HABIT_ORDERS) return false;
  if (inside.every((e) => e.kind === "PROJECT")) return false;
  return inside.slice(1).every((e, i) => days(inside[i].to, e.from) <= MAX_GAP);
}

export function readOrders({
  files,
  recorded,
  checks,
  coveredTo,
  today,
}: {
  files: readonly FileMonth[];
  recorded: readonly RecordedOrder[];
  checks: readonly StockCheck[];
  /** YYYY-MM-01, the last month all of this dealer's houses reported; null when unknown. */
  coveredTo: string | null;
  today: string;
}): OrderBook {
  const events = eventsOf(files, recorded);
  const last = events.at(-1) ?? null;
  const check =
    [...checks].sort((a, b) => a.checked_on.localeCompare(b.checked_on) || (a.created_at ?? "").localeCompare(b.created_at ?? "")).at(-1) ?? null;
  // An order after the look answers it.
  const standing = check && !(last && last.from > check.checked_on) ? check : null;
  // Selling or not, a look that nothing came after says there is stock.
  const stocked = standing !== null && standing.checked_on > monthsBefore(today, 6);
  if (!last) return { ...NO_ORDERS, active: stocked, check: standing, atRisk: standing?.outcome === "NOT_MOVING" };

  // Until when silence means something.
  const filesTo = coveredTo ? monthEnd(coveredTo) : last.to;
  const known = recorded.length > 0 ? today : min(filesTo > last.to ? filesTo : last.to, today);
  const since6 = monthsBefore(known, 6);
  const since12 = monthsBefore(known, 12);
  const quiet = Math.max(0, days(last.to, known));

  // A month of a file that began after `since`, and the orders written down after
  // it. The same order can be in both: the larger of the two is that month's.
  const lfSince = (since: string) => {
    const months = new Map<string, { file: number; written: number }>();
    const add = (month: string, part: "file" | "written", lf: number) => {
      const m = months.get(month) ?? { file: 0, written: 0 };
      months.set(month, { ...m, [part]: m[part] + lf });
    };
    for (const f of files) if (f.period > since) add(f.period.slice(0, 7), "file", f.lf);
    for (const o of recorded) if (o.ordered_on > since) add(o.ordered_on.slice(0, 7), "written", Number(o.lf ?? 0));
    return Math.round([...months.values()].reduce((n, m) => n + Math.max(m.file, m.written), 0));
  };

  const atRisk = standing?.outcome === "NOT_MOVING";
  // Selling through, with the next order expected: it keeps its place meanwhile.
  const held =
    standing?.outcome === "SELLING" && standing.reorder_on !== null && standing.reorder_on >= today && hadHabit(events, standing.checked_on);
  const habit = hadHabit(events, known) || held;
  const lf6 = lfSince(since6);
  const active = lf6 >= RETAIN_LF || habit || stocked;

  let alarm: OrderAlarm | null = null;
  if (active && !atRisk) {
    if (standing?.outcome === "SELLING" && (standing.reorder_on ?? iso(at(standing.checked_on) + CHECK_HOLDS * DAY)) >= today) alarm = null;
    else if (standing?.reorder_on) alarm = "REORDER_DUE";
    else if (quiet >= MAX_GAP) alarm = "CONFIRM_STOCK";
    else if (quiet >= CHECK_IN_DAYS) alarm = "CHECK_IN";
  }
  return {
    in6: events.filter((e) => e.from > since6).length,
    in12: events.filter((e) => e.from > since12).length,
    lf6,
    lf12: lfSince(since12),
    last: last.to,
    lastMonthOnly: last.from !== last.to,
    quiet,
    active,
    habit,
    check: standing,
    atRisk,
    alarm,
  };
}

export function isHighPriority(book: OrderBook, group: boolean): boolean {
  return book.lf6 >= (group ? HIGH_LF.GROUP : HIGH_LF.YARD);
}

/** The last month every house this dealer buys from has reported; null when one is unknown. */
export function coveredFor(files: readonly FileMonth[], coverage: ReadonlyMap<string, string>): string | null {
  const houses = new Set(files.flatMap((f) => f.houses));
  let to: string | null = null;
  for (const h of houses) {
    const c = coverage.get(h);
    if (!c) return null;
    if (to === null || c < to) to = c;
  }
  return to;
}

export const KIND_LABEL: Record<OrderKind, string> = { STOCK: "Stock", PROJECT: "Project" };
