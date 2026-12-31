// The words and numbers the account-opening cards show, from the board JSON.
// Pure: the caller passes `now`; nothing here reads the clock.

import { manages } from "@/lib/domain/roles";
import { isWaiting, waitingLabel } from "./help";
import type { BoardDealer, BoardItem, BoardTask, CardKey, NextStep, SummaryRep } from "./types";

export type Label = { text: string; late: boolean };

/** An item as a card shows it: the board's row, and whether it is ticked. */
export type ItemView = BoardItem & { done: boolean };

export type CardView = {
  key: CardKey;
  /** "First step": which of the three it is, in words (Bianca, 2026-12-29). */
  step: string;
  title: string;
  done: number;
  total: number;
  pct: number;
  status: string;
  late: boolean;
  current: boolean;
  /** Every item ticked (an empty card never is). */
  complete: boolean;
  items: ItemView[];
};

const CARDS: { key: CardKey; step: string; title: string }[] = [
  { key: "DEALER", step: "First step", title: "Dealer" },
  { key: "DISTRIBUTOR", step: "Second step", title: "Distributor" },
  { key: "MARKETING", step: "Third step", title: "Marketing" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];


const DAY = 86_400_000;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
const pct = (done: number, total: number) =>
  total === 0 ? 0 : Math.round((done / total) * 100);

/** The zone the server books an opening's deadlines and tasks in. */
const OPENING_ZONE = "America/New_York";

/**
 * The days to or past a deadline, by the calendar, the way the item's task
 * line counts them (taskLabel): by the task's own date and zone when the task
 * is on the deadline's day (in the task's zone, the office zone for an all-day
 * task), so the card's head and its task line agree. A task moved to another
 * day on its own (from /tasks) says nothing about the item's deadline: the
 * count is then the deadline's own day in the office zone, as for an item with
 * no task.
 */
export function dueLabel(dueAt: string, now: Date, task: BoardTask | null = null): Label {
  const due = new Date(dueAt);
  const late = due.getTime() < now.getTime();
  const sameDay = task !== null && task.due_date === dateIn(due, task.time_zone ?? OPENING_ZONE);
  const days = sameDay
    ? dayNumber(task.due_date) - dayNumber(dateIn(now, task.time_zone))
    : dayNumber(dateIn(due, OPENING_ZONE)) - dayNumber(dateIn(now, OPENING_ZONE));
  if (late) return { text: days < 0 ? `${plural(-days, "day")} late` : "Late today", late };
  if (days <= 0) return { text: "Due today", late };
  return { text: days === 1 ? "Due tomorrow" : `Due in ${days} days`, late };
}

const isOpenLate = (item: BoardItem, now: Date) =>
  item.done_at === null &&
  item.due_at !== null &&
  !isWaiting(item) &&
  new Date(item.due_at).getTime() < now.getTime();

/** An e-mail a later PK asked for again: it has a deadline whatever the stage. */
export const asksAgain = (dealer: BoardDealer, item: BoardItem) => !!dealer.reopened_at && item.rule === "EMAIL";

/** `pending`: what is unticked has no deadline (a dealer already ordering again and again). */
export function cardsOf(dealer: BoardDealer, now: Date, pending = false): CardView[] {
  const built = CARDS.map(({ key, step, title }) => {
    const items: ItemView[] = dealer.items
      .filter((i) => i.card === key)
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ ...i, done: i.done_at !== null }));
    const done = items.filter((i) => i.done_at !== null).length;
    return { key, step, title, items, done, total: items.length, complete: items.length > 0 && done === items.length };
  });
  const currentKey = built.find((c) => !c.complete)?.key;

  return built.map((c) => {
    const current = c.key === currentKey;
    let status = "Later";
    let late = false;
    if (c.complete) {
      status = "Done";
    } else if (current) {
      const due = c.items
        .filter((i) => i.done_at === null && i.due_at !== null && !isWaiting(i) && !(pending && !asksAgain(dealer, i)))
        .sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime())[0];
      if (due) {
        const label = dueLabel(due.due_at!, now, due.task);
        status = label.text;
        late = label.late;
      } else if (pending) {
        status = "Pending";
      } else {
        // Nothing left but what somebody else owes an answer to.
        const open = c.items.filter((i) => i.done_at === null);
        const asked = open.find(isWaiting);
        status = asked && open.every(isWaiting) ? waitingLabel(asked.help!) : "Now";
      }
    }
    return { ...c, pct: pct(c.done, c.total), status, late, current };
  });
}

/** A tick's day, in the viewer's local time: "today", "Nov 10", or "Nov 10, 2025" in another year. */
function tickDay(doneAt: string, now: Date): string {
  const d = new Date(doneAt);
  if (Number.isNaN(d.getTime())) return doneAt;
  const sameYear = d.getFullYear() === now.getFullYear();
  if (sameYear && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
    return "today";
  }
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${sameYear ? "" : `, ${d.getFullYear()}`}`;
}

/** A step done by naming somebody, not by a tick alone. */
export function namesPerson(item: BoardItem): boolean {
  return item.rule === "CONTACT_DECISION_MAKER" || item.rule === "CONTACT_LEGEND";
}

/** "Mike Torres, Store Manager": who a done step names. */
export function personLabel(item: BoardItem): string | null {
  if (item.evidence_kind !== "CONTACT" || !item.evidence_label) return null;
  return item.evidence_label.replace(/^contact /, "");
}

export function originLabel(item: BoardItem, now: Date): string {
  if (item.done_at === null) return "";
  if (item.origin === "AUTO") {
    if (personLabel(item)) return "Auto · read from contacts";
    return item.evidence_label ? `Auto · ${item.evidence_label}` : "Auto";
  }
  const first = item.done_by_name?.trim().split(/\s+/)[0] ?? "";
  const day = tickDay(item.done_at, now);
  return first ? `${first} · ${day}` : day;
}

// ── Tasks ────────────────────────────────────────────────────────────────────

/** A moment's calendar date in a zone, as YYYY-MM-DD (the viewer's own zone if none or unknown). */
function dateIn(at: Date, timeZone: string | null): string {
  const pick = (tz?: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(at);
  try {
    return pick(timeZone ?? undefined);
  } catch {
    return pick();
  }
}

function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}

function clock(hhmmss: string): string {
  const [h, m] = hhmmss.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

export function taskLabel(task: BoardTask, now: Date): Label {
  const today = dateIn(now, task.time_zone);
  const gap = dayNumber(task.due_date) - dayNumber(today);
  if (gap < 0) {
    return { text: `Task · ${plural(-gap, "day")} late`, late: true };
  }
  if (gap === 0) {
    const at = task.due_time ? `, ${clock(task.due_time)}` : "";
    return { text: `Task · due today${at}`, late: false };
  }
  const [y, m, d] = task.due_date.split("-").map(Number);
  const year = y === Number(today.slice(0, 4)) ? "" : `, ${y}`;
  return { text: `Task · due ${MONTHS[m - 1]} ${d}${year}`, late: false };
}

// ── Who works the cards ──────────────────────────────────────────────────────

/**
 * The viewer may tick and date this dealer's items: its rep, an admin or a
 * manager (the board holds only what they see), or a support member on a
 * dealer with a rep (the board gives support only the reps they support;
 * Andre, 2026-12-08). The database decides again on every write.
 */
export function canWork(dealer: BoardDealer, role: string | null, me: string | null): boolean {
  if (manages(role)) return true;
  if (role === "support") return dealer.owner_id !== null;
  return me !== null && dealer.owner_id === me;
}

/**
 * The viewer may start the cards of a dealer that has none, and so is shown
 * them: a manager or an admin, or the rep whose dealer it is (or nobody's yet).
 * On a colleague's, a tick would start them in the wrong name.
 */
export function canStart(ownerId: string | null, role: string | null, me: string | null): boolean {
  if (manages(role)) return true;
  return role === "rep" && me !== null && (ownerId === null || ownerId === me);
}

// ── A date from the card ─────────────────────────────────────────────────────

/**
 * The item can be given a day from its card: it is open, and its opening has a
 * rep (the database books the task to the rep, and refuses an opening with
 * none). Who may press it is the page's business, as for a tick.
 */
export function canDate(item: BoardItem, dealer: BoardDealer): boolean {
  return item.done_at === null && dealer.owner_id !== null;
}

/** The quiet button under an open item: its first date, or a move of its task's. */
export function dateAction(item: BoardItem): "Set a date" | "Change date" {
  return item.task ? "Change date" : "Set a date";
}

/** What the date editor opens with: the task's day and time (HH:MM), or nothing. */
export function dueDraft(item: BoardItem): { date: string | null; time: string | null } {
  if (!item.task) return { date: null, time: null };
  return { date: item.task.due_date, time: item.task.due_time ? item.task.due_time.slice(0, 5) : null };
}

// ── The dealer and the board ─────────────────────────────────────────────────

export function dealerProgress(dealer: BoardDealer): {
  done: number;
  total: number;
  pct: number;
  state: "Connecting" | "Connected";
} {
  const total = dealer.items.length;
  const done = dealer.items.filter((i) => i.done_at !== null).length;
  const opened = dealer.opened_at !== null || (total > 0 && done === total);
  return { done, total, pct: pct(done, total), state: opened ? "Connected" : "Connecting" };
}

const isOpened = (d: BoardDealer) => dealerProgress(d).state === "Connected";
const isLate = (d: BoardDealer, now: Date) =>
  !isOpened(d) && d.items.some((i) => isOpenLate(i, now));

export function sortDealers(dealers: BoardDealer[], now: Date): BoardDealer[] {
  const rank = (d: BoardDealer) => (isOpened(d) ? 2 : isLate(d, now) ? 0 : 1);
  return [...dealers].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      new Date(a.started_at).getTime() - new Date(b.started_at).getTime(),
  );
}

export function totals(
  dealers: BoardDealer[],
  now: Date,
): { done: number; total: number; pct: number; opening: number; opened: number; late: number } {
  let done = 0;
  let total = 0;
  let opened = 0;
  let late = 0;
  for (const d of dealers) {
    const p = dealerProgress(d);
    done += p.done;
    total += p.total;
    if (p.state === "Connected") opened += 1;
    if (isLate(d, now)) late += 1;
  }
  return { done, total, pct: pct(done, total), opening: dealers.length - opened, opened, late };
}

// ── The column's head, the next step, the summary row ───────────────────────

/** "PK Dec 4", or "Started Dec 4" when the cards were started by hand. */
export function startLabel(dealer: BoardDealer, now: Date): string {
  return `${dealer.pk_activity_id ? "PK" : "Started"} ${tickDay(dealer.started_at, now)}`;
}

/** "PK with their builders · Dec 16"; the day alone when the action cannot be read. */
export function nextStepLabel(step: NextStep, now: Date): string {
  const [y, m, d] = step.due_date.split("-").map(Number);
  const day = `${MONTHS[m - 1]} ${d}${y === now.getFullYear() ? "" : `, ${y}`}`;
  return step.action ? `${step.action} · ${day}` : day;
}

/** The column's eyebrow: "PK Dec 4 · Opening · 3 of 8 checks". */
export function columnLine(dealer: BoardDealer, now: Date): string {
  const p = dealerProgress(dealer);
  return `${startLabel(dealer, now)} · ${p.state} · ${p.done} of ${p.total} checks`;
}

/**
 * A to-do just written from the Next step block, read as the dealer's next
 * step until the board has it. The board's own rule applies: this dealer, due
 * today or later (the viewer's day).
 */
export function nextStepFromItem(
  item: { id: string; action: string; due_date: string; account_id: string | null },
  accountId: string,
  now: Date,
): NextStep | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (item.account_id !== accountId || item.due_date < today) return null;
  return { id: item.id, action: item.action, due_date: item.due_date, due_time: null };
}

/** One rep's row on the summary: the share of checks done and the three counts. */
export function repLine(rep: SummaryRep): { pct: number; line: string } {
  return {
    pct: pct(rep.checks_done, rep.checks_total),
    line: `${rep.opening} connecting · ${rep.opened} connected · ${rep.late} late`,
  };
}

// ── Whose board, and the ways out of the screen ──────────────────────────────

/** The word for the dealers with no rep yet; never a membership id. */
export const NO_REP_PICK = "no-rep";

export interface BoardScope {
  /** A role that reads other people's boards: the row of names is drawn. */
  desk: boolean;
  /** Whose cards: a membership id, the no-rep word, or null for everyone. */
  at: string | null;
  /** What the board is asked for; null asks for no board (the summary). */
  query: { ownerId?: string; unassigned?: boolean } | null;
}

/**
 * Whose board the screen asks for. A rep is never the desk: whatever was
 * picked, the question is the empty one, which the database answers with the
 * rep's own dealers. Only a manager is offered the dealers with no rep.
 * `pick` undefined means nobody chose yet.
 */
export function boardScope(
  role: string | null,
  pick: string | null | undefined,
  myDefault: string | null,
): BoardScope {
  const desk = manages(role) || role === "support";
  if (!desk) return { desk, at: myDefault, query: {} };
  const at = pick === undefined || (pick === NO_REP_PICK && !manages(role)) ? null : pick;
  if (at === NO_REP_PICK) return { desk, at, query: { unassigned: true } };
  return { desk, at, query: at ? { ownerId: at } : null };
}

export interface HeadLink {
  href: string;
  label: string;
}

/**
 * The links under the screen's title. "Today" is the day a rep or a support
 * member had as Home before the cards took its place, so it is offered only
 * there; the help page is offered to everybody, everywhere.
 */
export function headLinks(role: string | null, home: boolean): HeadLink[] {
  const help = { href: "/help", label: "How this works" };
  // A rep reads the day on the dealers themselves (Andre, 2026-12-29); support
  // still has it apart.
  if (home && role === "rep") return []; // the "?" on the line of filters
  return home && role === "support" ? [{ href: "/today", label: "Today" }, help] : [help];
}
