// WHAT TO DO NEXT WITH A DEALER, in one line (Andre, 2026-12-29: the page is a
// visual guide of the work, and what "Today" showed apart now sits on the
// dealer it belongs to). Two sources, the earliest wins:
//   · the unticked check of the opening that is due first;
//   · whatever is booked with that dealer: a visit, a call, a to-do.
// Pure: the caller passes today's date, nothing here reads the clock.

import type { CachedAgendaItem } from "@/lib/offline";
import type { StagedDealer } from "./stages";
import { isWaiting, waitingLabel } from "./help";
import { cardsOf } from "./view";

export interface NextUp {
  action: string;
  /** YYYY-MM-DD; null when nothing says by when. */
  date: string | null;
  /** HH:MM[:SS] */
  time: string | null;
}

/** An open item booked with a dealer, apart from the opening's own tasks. */
export type Booked = Pick<
  CachedAgendaItem,
  "id" | "action" | "due_date" | "due_time" | "account_id" | "completed_at" | "owner_id"
> & {
  created_via?: string | null;
  /** VISIT, CALL…; a visit booked a moment ago may still carry only why. */
  kind?: string | null;
  objective?: string | null;
};

/**
 * The visit booked with a dealer, out of what is booked with it (already in
 * order): the next one, or, with none to come, the last whose day went by. An
 * old one left open does not hide the one just planned.
 */
export function bookedVisit(booked: readonly Booked[], today: string): Booked | null {
  const visits = booked.filter((b) => b.kind === "VISIT" || (!b.kind && !!b.objective));
  return visits.find((b) => b.due_date >= today) ?? visits.at(-1) ?? null;
}

/** A check is worded as done ("Decision maker identified"); here it is asked for. */
const ASKED: Record<string, string> = {
  decision_maker: "Identify the decision maker",
  legend: "Identify the legend",
  mail_distributor_next: "Write the next steps in the email to the distributor",
  portal_registered: "Register the dealer in the dealer portal",
  marketing_presented: "Present the marketing tools, or turn support on",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;
const key = (n: NextUp) => `${n.date ?? "9999-12-31"} ${n.time ?? "99"}`;

/** The day a check is due, in the office's zone, as the server books it. */
function officeDay(dueAt: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(dueAt));
}

export function bookedByAccount(
  agenda: readonly Booked[],
  me: string,
  dealers: readonly StagedDealer[],
): Map<string, Booked[]> {
  const checks = new Set(dealers.flatMap((d) => d.opening?.items.flatMap((i) => (i.task ? [i.task.id] : [])) ?? []));
  const out = new Map<string, Booked[]>();
  for (const a of agenda) {
    // The cards' own tasks are read on the cards. By their origin too: a step
    // just ticked no longer names its task, and this device may still hold it open.
    if (!a.account_id || a.completed_at || a.created_via === "opening" || checks.has(a.id)) continue;
    if (a.owner_id && a.owner_id !== me) continue;
    const list = out.get(a.account_id) ?? [];
    list.push(a);
    out.set(a.account_id, list);
  }
  for (const list of out.values()) {
    list.sort((a, b) => `${a.due_date} ${a.due_time ?? "99"}`.localeCompare(`${b.due_date} ${b.due_time ?? "99"}`));
  }
  return out;
}

export function nextUp(d: StagedDealer, booked: readonly Booked[], now: Date): NextUp | null {
  const options: NextUp[] = booked.map((b) => ({ action: b.action, date: b.due_date, time: b.due_time ?? null }));
  // A dealer that keeps ordering is worked by its own stage: a Connect step left
  // there is pending on its card, not the next thing to do (Bianca, 2026-12-29).
  if (d.opening && !d.opening.opened_at && d.stage !== "RECURRING") {
    const card = cardsOf(d.opening, now).find((c) => !c.complete);
    // A step somebody owes an answer on is not the rep's to do now.
    const open = card?.items.filter((i) => !i.done && !isWaiting(i)) ?? [];
    // The one due first; with the same day, or none, the checklist's own order.
    const checks = open.map((i) => ({
      action: ASKED[i.step_key] ?? i.label,
      date: i.due_at ? officeDay(i.due_at) : null,
      time: null,
    }));
    const first = checks.sort((a, b) => key(a).localeCompare(key(b)))[0];
    if (first) options.push(first);
  }
  return options.sort((a, b) => key(a).localeCompare(key(b)))[0] ?? null;
}

/** "Waiting on Bianca", when help was asked for on any step still open. */
export function waitingOn(d: StagedDealer): string | null {
  const asked = d.opening?.items.find(isWaiting);
  return asked ? waitingLabel(asked.help!) : null;
}

/** "3 days late", "Today 10:00", "Tomorrow", "Jan 4"; empty when undated. */
export function whenLabel(n: NextUp | null, today: string): { text: string; tone: "late" | "today" | "later" | "none" } {
  if (!n?.date) return { text: "", tone: "none" };
  const gap = day(n.date) - day(today);
  const at = n.time ? ` ${n.time.slice(0, 5)}` : "";
  if (gap < 0) return { text: gap === -1 ? "1 day late" : `${-gap} days late`, tone: "late" };
  if (gap === 0) return { text: `Today${at}`, tone: "today" };
  if (gap === 1) return { text: `Tomorrow${at}`, tone: "later" };
  const [y, m, dd] = n.date.split("-").map(Number);
  const year = y === Number(today.slice(0, 4)) ? "" : `, ${y}`;
  return { text: `${MONTHS[m - 1]} ${dd}${year}${at}`, tone: "later" };
}

/** The most pressing first; a dealer with nothing to do goes last. */
export function byUrgency<T extends { next: NextUp | null; name: string }>(rows: readonly T[]): T[] {
  const idle = (r: T) => (r.next === null ? 1 : 0);
  return [...rows].sort(
    (a, b) =>
      idle(a) - idle(b) ||
      (a.next && b.next ? key(a.next).localeCompare(key(b.next)) : 0) ||
      a.name.localeCompare(b.name),
  );
}

/** As many as a person can act on in a day; the others wait right under them. */
export const DO_NOW_MAX = 5;

/**
 * The dealers to act on today, out of a list already in order: something late,
 * something for today, or an order that did not come. They are the top of the
 * same list, not a copy of it (Andre, 2026-12-29).
 */
export function doNow<T extends { next: NextUp | null; orderMissed: boolean }>(
  rows: readonly T[],
  today: string,
): { now: T[]; rest: T[] } {
  const pressing = (r: T) => {
    const tone = whenLabel(r.next, today).tone;
    return tone === "late" || tone === "today" || r.orderMissed;
  };
  const now = rows.filter(pressing).slice(0, DO_NOW_MAX);
  const taken = new Set(now);
  return { now, rest: rows.filter((r) => !taken.has(r)) };
}
