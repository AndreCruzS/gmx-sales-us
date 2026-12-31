// THE CHECKLISTS OF DEVELOP AND RETAIN (Bianca's, sent by Andre on 2026-12-30):
// five columns each, every step a card the rep checks off. They replace "past
// Connect nothing is ticked". What the two share is here; develop.ts and
// retain.ts say the steps.
//
// A step is READ whenever the app already has the answer: a visit on the agenda,
// its report, a quote and its result, an order, a call. Only what nobody writes
// down anywhere is ticked by hand (dealer_step_marks).
//
// THE COLUMNS REPEAT by themselves. Visit is about the visit to come, or the
// last one made this month; Quote, about the newest quote still out. A new one
// starts the column again. Samples have nothing to start them, so a round is
// opened by hand.
//
// Pure: what was read in, five columns out.

import type { VisitObjective } from "@/lib/domain/enums";
import { bookedVisit, whenLabel, type Booked } from "./next-up";
import { CHECK_IN_DAYS, type PlayAct } from "./plays";

export type MarkKey =
  | "visit_promised"
  | "quote_requested"
  | "quote_details"
  | "sample_requested"
  | "sample_delivered"
  | "sample_again"
  | "display_agreed"
  | "display_installed"
  | "order_no_extra"
  | "order_fulfilled"
  | "visit_sold"
  | "visit_no_new_staff"
  | "new_product"
  | "display_checked"
  | "display_samples";

export interface Mark {
  id: string;
  step_key: MarkKey;
  photo_path: string | null;
  /** The product a dealer is offered next. */
  note?: string | null;
  created_at: string;
}
export interface Event {
  id: string;
  activity_type: string;
  occurred_at: string;
  by_name: string | null;
}
export interface DevAction extends Booked {
  created_at: string;
  updated_at: string;
  activity_id: string | null;
  opportunity_id: string | null;
  priority: string | null;
  /** Whose it is. A dealer's rep reads what the others have there too. */
  owner_name?: string | null;
  mine?: boolean;
  /** False: only read, it is somebody else's to check off. */
  may_write?: boolean;
}
export interface DevQuote {
  id: string;
  name: string;
  stage: string;
  /** Why it was lost, or is on hold. */
  current_blocker: string | null;
  created_at: string;
  updated_at: string;
}
export interface ChecklistReads {
  /** Newest first. */
  events: readonly Event[];
  actions: readonly DevAction[];
  quotes: readonly DevQuote[];
  marks: readonly Mark[];
  wall: { up: boolean; checked: string | null };
}

export type ContactKind = "FOLLOW_UP" | "QUOTE_FOLLOWUP" | "SAMPLE_FOLLOWUP";

/** The way a step is done. */
export type Doing =
  | { by: "form"; act: PlayAct }
  /** Said or typed, over the page; on the visit that was booked, when there is one. */
  | { by: "say"; label: string; visitId: string | null }
  /** A call or an e-mail, recorded; with `key`, it checks that step too. */
  | { by: "contact"; label: string; kind: ContactKind; ask: string; key?: MarkKey }
  /** Something learned: a note in the dealer's history, and the check. */
  | { by: "note"; label: string; ask: string; key: MarkKey }
  /** More LF that was only mentioned: a next step, with the day to confirm it. */
  | { by: "extra"; label: string }
  /** The product they do not buy yet; it starts the column again. */
  | { by: "product"; label: string }
  | { by: "mark"; label: string; key: MarkKey }
  /** What is on the agenda is deleted. */
  | { by: "cancel"; event: DevAction }
  | { by: "photo"; label: string }
  /** `chased`: a follow-up on it is still booked, so putting it on hold needs no day. */
  | { by: "result"; label: string; quote: DevQuote; chased: boolean };

/**
 * WHAT A STEP IS NOW (Andre, 2026-12-31: "essas coisas não acontecem apenas uma
 * vez"). Only what happens once is done and struck out.
 *   DONE     for good: the display is installed;
 *   CURRENT  up to date, and it comes back: on a day, or with the next round;
 *   NONE     nothing is due there: nothing was promised;
 *   TODO     to do, or late. NOTHING LATE IS EVER ANYTHING ELSE (see step()).
 */
export type StepState = "DONE" | "CURRENT" | "NONE" | "TODO";

export interface Step {
  key: string;
  label: string;
  /** How it is done, in a sentence. */
  what: string;
  state: StepState;
  /** Nothing to do there now, whichever of the first three it is. */
  done: boolean;
  /** YYYY-MM-DD: the day a CURRENT one asks again; null when a next round does. */
  again: string | null;
  /** What is known: "Jan 5, 2027 10:00", "Won". */
  fact: string | null;
  late: boolean;
  /** Ticked by hand: this takes it back. */
  markId: string | null;
  doing: readonly Doing[];
  /** What there is to check off, one by one: promised at the visit, or booked. */
  promised?: readonly DevAction[];
  photo?: string | null;
}
export interface Column {
  key: "visit" | "quote" | "samples" | "display" | "follow" | "order" | "new";
  title: string;
  /** What this round is about: the quote's name. */
  about: string | null;
  steps: readonly Step[];
  done: number;
  /** How many ask for something. */
  todo: number;
  /** What is done there any day, and is no step: recording an order. */
  tool: { fact: string; doing: Doing } | null;
  /** The round is over: what starts the next. */
  again: Doing | null;
}

export const WHY: Record<VisitObjective, string> = {
  RELATIONSHIP_MAINTENANCE: "Keep in touch",
  COLLECT_QUOTE: "Get a quote going",
  FOLLOW_UP_LEAD: "Follow up",
  PK_DELIVERY: "Give a PK",
  MERCHANDISING_CHECK: "Check the display",
  CONVERT_STOCKING_DEALER: "Get them to stock",
  MEET_CONTRACTOR: "Meet a contractor",
  OTHER: "Something else",
};

export const VISITS: ReadonlySet<string> = new Set(["DEALER_VISIT", "JOBSITE_VISIT", "PK_TRAINING"]);
/** Out with a builder: on his site, or meeting him. */
export const BUILDERS: ReadonlySet<string> = new Set(["JOBSITE_VISIT", "CONTRACTOR_MEETING"]);
export const RESULT: Record<string, string> = { WON: "Won", LOST: "Lost", ON_HOLD: "On hold" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAY = 86_400_000;

export function day(iso: string, now: Date): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const after = (a: string, b: string) => Date.parse(a) > Date.parse(b);
export const newestFirst = <T extends { created_at: string }>(rows: readonly T[]) => [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
export const signed = (e: Event, now: Date) => [day(e.occurred_at, now), e.by_name?.trim().split(/\s+/)[0]].filter(Boolean).join(", by ");

/** The first name of whoever else has it; null when it is the reader's own. */
export const heldBy = (a: DevAction) => (a.mine === false ? a.owner_name?.trim().split(/\s+/)[0] || "somebody else" : null);
export const locked = (a: DevAction) => a.may_write === false;

/** "7 still to deliver, with Bianca", or how many of them are when it is not all. */
export function countOf(items: readonly DevAction[], what: string): string {
  const theirs = items.filter((a) => heldBy(a) !== null);
  const names = [...new Set(theirs.map(heldBy))].join(" and ");
  return `${items.length} ${what}${theirs.length === 0 ? "" : `, ${theirs.length < items.length ? `${theirs.length} ` : ""}with ${names}`}`;
}
/** How a list is checked off: by the reader, or by whoever has it. */
export const howToCheck = (items: readonly DevAction[], what: string) =>
  items.length > 0 && items.every(locked) ? "Whoever has it checks it off. Ask them if the dealer is waiting." : what;

interface Draft extends Partial<Omit<Step, "key" | "label" | "what" | "state" | "again">> {
  /** Nothing is due there, though nobody did anything. */
  none?: boolean;
  /** It comes back: the day, or null when a next round brings it. Left out, it is done for good. */
  again?: string | null;
}
export function step(key: string, label: string, what: string, { none = false, again, ...d }: Draft): Step {
  const state: StepState = d.late ? "TODO" : none ? "NONE" : !d.done ? "TODO" : again === undefined ? "DONE" : "CURRENT";
  return {
    key, label, what, fact: null, late: false, markId: null, doing: [], ...d,
    state, done: state !== "TODO", again: state === "CURRENT" ? (again ?? null) : null,
  };
}
/** The day `days` after a moment. */
export const plus = (iso: string, days: number) => isoDay(new Date(Date.parse(iso.length === 10 ? `${iso}T12:00:00` : iso) + days * DAY));
/** "Up to date, again by Jan 20"; null for what is not. */
export const upToDate = (s: Step, now: Date) =>
  s.state !== "CURRENT" ? null : s.again ? `Up to date, again by ${day(`${s.again}T12:00:00`, now)}` : "Up to date";

/** A visit older than this is no longer what the column is about: it is time for another. */
export const VISIT_HOLDS = 30;
export const daysSince = (iso: string, now: Date) => Math.round((Date.parse(isoDay(now)) - Date.parse(isoDay(new Date(iso)))) / DAY);
/** The start of a moment's day: what is checked on the day of a visit is of that visit. */
export const dayStart = (iso: string) => new Date(new Date(iso).setHours(0, 0, 0, 0)).toISOString();

/** What both checklists read first. */
export function facts(r: ChecklistReads, now: Date) {
  const today = isoDay(now);
  const events = [...r.events].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
  const marks = newestFirst(r.marks);
  const mark = (key: MarkKey, since: string | null) =>
    marks.find((m) => m.step_key === key && (since === null || Date.parse(m.created_at) >= Date.parse(since))) ?? null;
  const live = r.actions.filter((a) => a.created_via !== "opening" && a.priority !== "ELIMINATE");
  const open = live
    .filter((a) => !a.completed_at)
    .sort((a, b) => `${a.due_date} ${a.due_time ?? "99"}`.localeCompare(`${b.due_date} ${b.due_time ?? "99"}`));
  const when = (a: Booked) => whenLabel({ action: a.action, date: a.due_date, time: a.due_time ?? null }, today);

  // The visit the column is about: the one to come, or the last one made.
  const coming = (bookedVisit(open, today) as DevAction | null) ?? null;
  const last = events.find((e) => VISITS.has(e.activity_type)) ?? null;
  const made = !coming && last && daysSince(last.occurred_at, now) <= VISIT_HOLDS ? last : null;
  const visitIds = new Set(events.filter((e) => VISITS.has(e.activity_type)).map((e) => e.id));
  const why = coming?.objective ? WHY[coming.objective as VisitObjective] : null;
  // Everything still owed from any visit, and what the last one's were.
  const owed = open.filter((a) => a.activity_id !== null && visitIds.has(a.activity_id));
  const ofLast = made ? live.filter((a) => a.activity_id === made.id) : [];
  return {
    today, events, marks, mark, live, open, when, coming, last, made, owed, ofLast,
    promised: [...owed, ...ofLast.filter((a) => a.completed_at)],
    reason: coming ? [why, coming.action].filter(Boolean).join(": ") : null,
    /** When a visit made is no longer enough. */
    back: made ? plus(made.occurred_at, VISIT_HOLDS) : null,
    visitLate: coming !== null && when(coming).tone === "late",
    /** The visit to come, when the reader may cancel or report it. */
    own: coming && !locked(coming) ? coming : null,
    visitFact: coming ? [when(coming).text, heldBy(coming)].filter(Boolean).join(", by ") : made ? `Visited ${day(made.occurred_at, now)}` : last ? `Last visit ${day(last.occurred_at, now)}` : null,
  };
}

/** A column, and what starts it again once nothing is left to do. */
export function column(key: Column["key"], title: string, steps: Step[], about: string | null = null, again: Doing | null = null, tool: Column["tool"] = null): Column {
  const done = steps.filter((s) => s.done).length;
  return { key, title, about, steps, done, todo: steps.length - done, again: done === steps.length ? again : null, tool };
}

/** Never more than three weeks without a word, in Develop as in Retain. */
export function checkIn(contact: Event | null, now: Date): Step {
  const fresh = contact !== null && daysSince(contact.occurred_at, now) <= CHECK_IN_DAYS;
  return step("check_in", "Check in at least every 3 weeks, always with a reason", "It checks itself for three weeks after every contact you record, and then asks again.", {
    done: fresh,
    again: contact ? plus(contact.occurred_at, CHECK_IN_DAYS) : null,
    fact: contact ? `Last contact ${day(contact.occurred_at, now)}` : "No contact recorded yet",
    late: contact !== null && !fresh,
    doing: [{ by: "contact", label: "Record a check-in", kind: "FOLLOW_UP", ask: "What was the reason, and what did they say?" }],
  });
}

/** The quote a column is about: the newest still out, or else the newest there was. */
export const answered = (q: DevQuote) => RESULT[q.stage] !== undefined;
export const resultFact = (q: DevQuote, now: Date) =>
  `${RESULT[q.stage]}, ${day(q.updated_at, now)}${q.stage !== "WON" && q.current_blocker ? `: ${q.current_blocker}` : ""}`;
