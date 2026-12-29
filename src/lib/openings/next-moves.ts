// WHAT TO DO NEXT WITH A DEALER, BY ITS STAGE — Bianca's own lists (2026-12-29),
// under the cards of an open dealer: "it should tell the rep what to do next,
// based on the account's stage".
//
//   CONNECT  from her "After a PK" SOP: read off the steps, in their order.
//   DEVELOP  from her nurturing SOP, until the dealer has the habit of ordering.
//   RETAIN   from her rules on recurrence, the same day.
//
// Past Connect nothing is ticked and nothing has an order (Andre, same day):
// each line says what is known, and at most ONE is the thing to do now.

import { waitingLabel, isWaiting } from "./help";
import { whenLabel, type Booked } from "./next-up";
import { orderDay, orderFact, type PlayAct, type PlayFacts } from "./plays";
import type { StagedDealer } from "./stages";

export interface Move {
  key: string;
  text: string;
  /** What is known: "Last contact Dec 3". Empty when nothing is. */
  fact: string;
  /** Connect only: its steps are done. */
  done: boolean;
  /** The one thing to do now. */
  now: boolean;
  /** Opens over the page; null when the cards above are where it is done. */
  act: PlayAct | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000;
/** "Follow up at least every 2 weeks". */
const CONTACT_DAYS = 14;
/** In Retain, "at least once a month". */
const MONTH_DAYS = 30;

const daysAgo = (iso: string, now: Date) => Math.floor((now.getTime() - Date.parse(iso)) / DAY);
const older = (iso: string | null, days: number, now: Date) => !iso || daysAgo(iso, now) > days;
function day(iso: string, now: Date): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}

const CONNECT: readonly { key: string; text: string; steps: readonly string[] }[] = [
  { key: "people", text: "Identify the branch leader and the legend", steps: ["decision_maker", "legend"] },
  { key: "decides", text: "Confirm who decides on the program", steps: ["decision_maker"] },
  // Her words are "within 24 hours"; the steps are due by the next business day.
  { key: "email", text: "Email both by the end of the next business day", steps: ["mail_decision_maker", "mail_legend"] },
  { key: "recap", text: "Send the recap to the distributor", steps: ["mail_distributor", "mail_distributor_next"] },
];

type Draft = Omit<Move, "done" | "now"> & { due: boolean };

function develop(f: PlayFacts, booked: { all: number; late: number }, now: Date): Draft[] {
  const quiet = older(f.lastContact, CONTACT_DAYS, now);
  // A price nobody spoke about since is a reason by itself.
  const quoted = f.lastQuote !== null && (!f.lastContact || f.lastContact < f.lastQuote) && older(f.lastQuote, 7, now);
  return [
    {
      key: "promised",
      text: "Deliver what was promised",
      fact: booked.late > 0 ? `${booked.late} late` : booked.all > 0 ? `${booked.all} booked` : "Nothing open",
      due: booked.late > 0,
      act: null,
    },
    {
      key: "follow",
      text: "Follow up at least every 2 weeks, with a reason",
      fact: f.lastContact ? `Last contact ${day(f.lastContact, now)}` : "No contact recorded yet",
      due: quiet || quoted,
      act: { label: "Plan a follow-up", nextStep: quoted ? "Follow up on the quote" : "Follow up: " },
    },
    {
      key: "display",
      text: "Get the display wall up",
      fact: f.displayWall ? "On the floor" : "No display wall yet",
      due: !f.displayWall,
      act: f.displayWall ? null : { label: "Talk about a display", nextStep: "Talk about a display wall" },
    },
    {
      key: "builder",
      text: "Visit a builder with the dealer",
      fact: f.lastBuilder ? `Last one ${day(f.lastBuilder, now)}` : "None recorded yet",
      due: !f.lastBuilder,
      act: { label: "Plan it", nextStep: "Visit a builder with the dealer" },
    },
    {
      key: "request",
      text: "Help the dealer request a quote from the distributor",
      fact: f.lastQuote ? `Last quote ${day(f.lastQuote, now)}` : "No quote yet",
      due: !f.lastQuote,
      act: { label: "Plan it", nextStep: "Help the dealer request a quote from the distributor" },
    },
  ];
}

/** The stock: what the days without an order ask for, or the plan of one that does not move. */
function stock(f: PlayFacts, now: Date): Draft {
  const b = f.orders;
  const act: PlayAct = { label: "Check the stock", stock: true };
  if (b.atRisk) return { key: "stock", text: "At risk: win them back", fact: b.check?.note ?? "", due: true, act };
  if (b.alarm === "REORDER_DUE")
    return { key: "stock", text: "Ask about the order that was expected", fact: `Expected ${day(`${b.check!.reorder_on}T12:00:00Z`, now)}`, due: true, act };
  if (b.alarm === "CONFIRM_STOCK")
    return { key: "stock", text: "Confirm how much stock is left", fact: `${b.quiet} days without an order`, due: true, act };
  if (b.alarm === "CHECK_IN")
    return { key: "stock", text: "Check in: look at the stock, ask what is moving", fact: `${b.quiet} days without an order`, due: true, act };
  const seen = b.check
    ? b.check.reorder_on
      ? `Selling, next order around ${day(`${b.check.reorder_on}T12:00:00Z`, now)}`
      : `Selling, checked ${day(`${b.check.checked_on}T12:00:00Z`, now)}`
    : orderFact(b, now);
  return { key: "stock", text: "Check the stock", fact: seen, due: false, act };
}

function retain(f: PlayFacts, now: Date): Draft[] {
  const b = f.orders;
  return [
    stock(f, now),
    {
      key: "fulfilled",
      text: "Make sure the last order was fulfilled well",
      fact: b.last ? `Last order ${orderDay(b, now)}` : "",
      due: b.last !== null && (!f.lastContact || f.lastContact.slice(0, 10) < b.last),
      act: { label: "Plan a call", nextStep: "Make sure the last order was fulfilled well" },
    },
    {
      key: "follow",
      text: "Follow up at least once a month, with a reason",
      fact: f.lastContact ? `Last contact ${day(f.lastContact, now)}` : "No contact recorded yet",
      due: older(f.lastContact, MONTH_DAYS, now),
      act: { label: "Plan a follow-up", nextStep: "Follow up: " },
    },
    {
      key: "train",
      text: "Train the new staff",
      fact: f.lastVisit ? `Last visit ${day(f.lastVisit, now)}` : "No visit recorded yet",
      due: false,
      act: { label: "Plan a training", visit: "PK_DELIVERY" },
    },
    {
      key: "builder",
      text: "Bring in builders",
      fact: f.lastBuilder ? `Last one ${day(f.lastBuilder, now)}` : "None recorded yet",
      due: !f.lastBuilder,
      act: { label: "Plan it", nextStep: "Visit a builder with the dealer" },
    },
    {
      key: "profiles",
      text: "Add profiles they do not buy yet",
      fact: f.lastQuote ? `Last quote ${day(f.lastQuote, now)}` : "No quote yet",
      due: false,
      act: { label: "Create a quote", quote: true },
    },
  ];
}

/** The list of the stage `d` is read in, with the one thing to do now, when there is one. */
export function movesOf(d: StagedDealer, f: PlayFacts, booked: { all: number; late: number }, now: Date): Move[] {
  if (d.stage === "OPENING") {
    const items = d.opening?.items ?? [];
    const rows = CONNECT.map((c) => {
      const own = items.filter((i) => c.steps.includes(i.step_key));
      const left = own.filter((i) => i.done_at === null);
      const asked = left.find(isWaiting);
      return {
        key: c.key,
        text: c.text,
        fact: asked ? waitingLabel(asked.help!) : own.length > 1 && left.length > 0 && left.length < own.length ? `${left.length} left` : "",
        done: own.length > 0 && left.length === 0,
        // A step somebody owes an answer on is not the rep's to do now.
        free: left.some((i) => !isWaiting(i)),
        act: null,
      };
    });
    const first = rows.find((r) => r.free)?.key;
    return rows.map(({ key, text, fact, done, act }) => ({ key, text, fact, done, act, now: key === first }));
  }
  const drafts = d.stage === "RECURRING" ? retain(f, now) : develop(f, booked, now);
  // The stock speaks first (it heads the list). With something booked ahead and
  // nothing late, that is what comes next, and nothing here calls for more.
  const calm = booked.all > 0 && booked.late === 0;
  const first = calm ? undefined : drafts.find((x) => x.due);
  return drafts.map(({ key, text, fact, act }) => ({ key, text, fact, act, done: false, now: key === first?.key }));
}

/** One card of the strip: a line of the stage's list, or something booked. */
export type MoveCard = Move & { booked?: Booked };

/**
 * The cards in the order they are read: what to do now first, then what is
 * booked, then the rest, and what is done at the end. Something booked that is
 * late or for today is itself the thing to do now, ahead of the line that only
 * says promises are late; a Connect step keeps its place when it is due first.
 */
export function inOrder(moves: readonly Move[], booked: readonly Booked[], today: string): MoveCard[] {
  const own = moves.find((m) => m.now);
  const tone = booked[0] ? whenLabel({ action: "", date: booked[0].due_date, time: null }, today).tone : "none";
  const pressing = (tone === "late" || tone === "today") && (!own || own.key === "promised");
  const agenda: MoveCard[] = booked.map((b, i) => ({
    key: b.id, text: b.action, fact: "", done: false, now: pressing && i === 0, act: null, booked: b,
  }));
  const rest: MoveCard[] = moves.map((m) => (pressing ? { ...m, now: false } : m));
  const rank = (c: MoveCard) => (c.now ? 0 : c.booked ? 1 : c.done ? 3 : 2);
  return [...agenda, ...rest].sort((a, b) => rank(a) - rank(b));
}

/** What the stage suggests when nothing is booked with a dealer: the one thing of its list. */
export function suggestionOf(d: StagedDealer, f: PlayFacts, now: Date): string {
  const moves = movesOf(d, f, { all: 0, late: 0 }, now);
  const pick = moves.find((m) => m.now) ?? moves.find((m) => m.key === "follow");
  if (pick?.key === "follow" && pick.act && "nextStep" in pick.act && !pick.act.nextStep.endsWith(": ")) return pick.act.nextStep;
  return pick?.key === "follow" ? "Follow up, with a reason" : (pick?.text ?? "Set the next step");
}
