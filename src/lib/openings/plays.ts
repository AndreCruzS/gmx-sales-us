// WHAT IS KNOWN OF A DEALER PAST CONNECT: the facts, the five figures on its
// line, and how often it orders. What there is to do is in the checklists of
// Develop and Retain (checklist.ts).

import { HABIT_ORDERS, type OrderBook } from "./orders";
import type { StagedDealer } from "./stages";

/** Every dealer hears from its rep at least this often (meeting of 2026-12-30). */
export const CHECK_IN_DAYS = 21;

export interface PlayFacts {
  /** ISO, the last time somebody stood in front of them. */
  lastVisit: string | null;
  /** ISO, the last time anything was recorded with them: a visit, a call, an e-mail. */
  lastContact: string | null;
  /** ISO, the last time a builder was seen with them. */
  lastBuilder: string | null;
  /** ISO, the newest quote. */
  lastQuote: string | null;
  /** ISO, the last sample followed up. */
  lastSample: string | null;
  /** How many of each, in the last twelve months. */
  visits: number;
  samples: number;
  followUps: number;
  displayWall: boolean;
  /** ISO, when the display was last looked at. */
  displayChecked: string | null;
  /** YYYY-MM-01, every month with an order, oldest first. */
  orderMonths: readonly string[];
  /** How often it orders and how much, and the last look at its stock. */
  orders: OrderBook;
}

/** Everything opens over the page: nobody is sent away to act (Andre, 2026-12-29). */
export type PlayAct =
  /** Opens the visit form on the dealer, with why already picked or not. */
  | { label: string; visit: string | null }
  /** Opens the quote form on the dealer. */
  | { label: string; quote: true }
  /** Opens "Record an order". */
  | { label: string; order: true }
  /** Opens "Check the stock". */
  | { label: string; stock: true }
  /** Opens "Add a next step" on the dealer, with these words already in it. */
  | { label: string; nextStep: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function day(iso: string, now: Date): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}
const monthNo = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const monthLabel = (n: number) => `${MONTHS[n % 12]} ${Math.floor(n / 12)}`;

export interface Rhythm {
  /** Months between orders, usually. */
  every: number;
  last: string;
  next: string;
  /** The month it was expected in is over, and its file should be in. */
  overdue: boolean;
}

/** "Oct 2026" when only the month is known, "Dec 4" otherwise. */
export function orderDay(b: OrderBook, now: Date): string {
  if (!b.last) return "";
  return b.lastMonthOnly ? monthLabel(monthNo(b.last)) : day(`${b.last}T12:00:00Z`, now);
}
/** "3 orders in 6 months, last Oct 2026". */
export function orderFact(b: OrderBook, now: Date): string {
  if (!b.last) return "No order known yet";
  return `${b.in6} ${b.in6 === 1 ? "order" : "orders"} in 6 months, last ${orderDay(b, now)}`;
}

/** How often a dealer orders, from the months it ordered in. Null under two. */
export function orderRhythm(orderMonths: readonly string[], now: Date): Rhythm | null {
  const months = [...new Set(orderMonths.map(monthNo))].sort((a, b) => a - b);
  if (months.length < 2) return null;
  const gaps = months.slice(1).map((m, i) => m - months[i]).sort((a, b) => a - b);
  const every = gaps[Math.floor(gaps.length / 2)];
  const last = months[months.length - 1];
  // The files arrive a month late: this month and the one before say nothing yet.
  const known = now.getFullYear() * 12 + now.getMonth() - 1;
  return { every, last: monthLabel(last), next: monthLabel(last + every), overdue: last + every < known };
}

export interface Tally {
  key: string;
  label: string;
  /** How many times; null for what is there or not. */
  count: number | null;
  there: boolean;
}

/**
 * Everything there is to do with a dealer past its opening, side by side, and
 * how many times it was done. Never "of how many": these have no order and
 * repeat. Words alone hid what could still be done, so the five are always
 * there (Andre, 2026-12-29), the same thing in the same place on every line.
 */
export function talliesOf(d: StagedDealer, f: PlayFacts): Tally[] {
  const n = (key: string, label: string, count: number): Tally => ({ key, label, count, there: count > 0 });
  return [
    d.stage === "RECURRING" ? n("order", "Orders", f.orders.in12) : n("sample", "Samples", f.samples),
    n("visit", "Visits", f.visits),
    n("quote", "Quotes", d.quotes),
    n("follow", "Check-ins", f.followUps),
    { key: "display", label: "Display", count: null, there: f.displayWall },
  ];
}

/** The last thing that happened there: "Last: Quote Nov 4". Null when nothing did. */
export function lastOf(d: StagedDealer, f: PlayFacts, now: Date): string | null {
  const lastOrder = d.purchases?.last ?? null;
  const events: { at: number; text: string }[] = [];
  if (f.lastVisit) events.push({ at: Date.parse(f.lastVisit), text: `Visit ${day(f.lastVisit, now)}` });
  if (f.lastQuote) events.push({ at: Date.parse(f.lastQuote), text: `Quote ${day(f.lastQuote, now)}` });
  if (f.lastSample) events.push({ at: Date.parse(f.lastSample), text: `Samples ${day(f.lastSample, now)}` });
  if (f.orders.last) events.push({ at: Date.parse(`${f.orders.last}T12:00:00Z`), text: `Order ${orderDay(f.orders, now)}` });
  else if (lastOrder) {
    // The file says the month; it is read as the month's end.
    const [y, m] = lastOrder.split("-").map(Number);
    events.push({ at: Date.UTC(y, m, 0), text: `Order ${monthLabel(monthNo(lastOrder))}` });
  }
  const newest = events.sort((x, y) => y.at - x.at)[0];
  return newest ? `Last: ${newest.text}` : null;
}

/** The habit Retain works towards: how many of the 3 orders in 6 months there are. */
export function ordersToGo(f: PlayFacts): { done: number; goal: number } {
  return { done: Math.min(f.orders.in6, HABIT_ORDERS), goal: HABIT_ORDERS };
}
