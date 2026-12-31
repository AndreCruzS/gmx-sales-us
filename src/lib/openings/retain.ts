// RETAIN, step by step (checklist.ts): the dealer orders or has stock, and
// this makes a habit of it. How often it orders and when its stock is looked at are Bianca's 45 and 60
// days (orders.ts).
//
// MORE LF THE CLIENT MENTIONS goes in two places (her rule, 2026-12-30): while it
// is only a promise, a next step with the day to confirm it; once it is placed,
// an order with only the new LF. "Something new" is for products they do not buy.

import {
  after, answered, checkIn, column, countOf, day, dayStart, daysSince, facts, heldBy, howToCheck, newestFirst, plus, resultFact, signed, step,
  type ChecklistReads, type Column, type Doing, type Step,
} from "./checklist";
import { CHECK_HOLDS, CHECK_IN_DAYS, type OrderBook } from "./orders";
import { orderFact, orderRhythm } from "./plays";

/** "Check that the display is up, clean and current". */
const DISPLAY_DAYS = 180;
/** Nobody mentioned more: good for a month. */
const EXTRA_HOLDS = 30;
/** What an extra LF is called on the agenda, and known by. */
export const EXTRA_WORDS = "Confirm the extra LF";
const isExtra = (action: string) => action.toLowerCase().startsWith(EXTRA_WORDS.toLowerCase());
const SAMPLES = /\bsamples?\b/i;

export function retainOf(r: ChecklistReads, book: OrderBook, orderMonths: readonly string[], now: Date): Column[] {
  const f = facts(r, now);
  const { today, events, mark, live, open, when, coming, made, owed, promised, own, back } = f;
  const agoIso = (days: number) => dayStart(new Date(now.getTime() - days * 86_400_000).toISOString());

  // ── Order rhythm ──
  const rhythm = orderRhythm(orderMonths, now);
  const lastOrder = book.last ? dayStart(`${book.last}T12:00:00`) : null;
  const extras = open.filter((a) => isExtra(a.action));
  const noExtra = mark("order_no_extra", agoIso(EXTRA_HOLDS));
  const fulfilled = lastOrder ? mark("order_fulfilled", lastOrder) : null;
  const quiet = book.alarm !== null || book.atRisk;
  // Somebody looked, and it still answers.
  const looked = quiet ? null : book.check;
  const record: Doing = { by: "form", act: { label: "Record an order", order: true } };
  const order: Step[] = [
    step(
      "order_extra",
      "Log any additional LF the client mentions, with a date to confirm",
      extras.length > 0 ? "Once they place it, record an order with only the new LF, then check it off here." : "While it is only a promise it is a next step, with the day to confirm it.",
      {
        done: extras.length > 0 || noExtra !== null,
        again: extras[0]?.due_date ?? (noExtra ? plus(noExtra.created_at, EXTRA_HOLDS) : null),
        fact: extras.length > 0 ? `${extras.length === 1 ? "1 to confirm" : `${extras.length} to confirm`}: ${when(extras[0]).text}` : noExtra ? "None mentioned" : null,
        late: extras.some((a) => a.due_date < today),
        markId: extras.length === 0 ? (noExtra?.id ?? null) : null,
        promised: extras,
        doing: [
          { by: "extra", label: "Log the extra LF" },
          ...(extras.length > 0 ? [record] : noExtra ? [] : [{ by: "mark", label: "None mentioned", key: "order_no_extra" } as const]),
        ],
      },
    ),
    step("order_fulfilled", "Confirm the last order was fulfilled well", "Did all of it arrive, on time and in good shape?", {
      done: fulfilled !== null,
      none: lastOrder === null,
      again: null,
      fact: fulfilled ? `Confirmed ${day(fulfilled.created_at, now)}` : lastOrder === null ? "No order yet" : null,
      markId: fulfilled?.id ?? null,
      doing: lastOrder ? [{ by: "contact", label: "Confirm it", kind: "FOLLOW_UP", ask: "What did they say about the last order?", key: "order_fulfilled" }] : [],
    }),
    step("order_stock", "Check the stock at 45 and 60 days without an order", "Look at how much is left on their yard, and ask what is moving.", {
      done: looked !== null,
      none: looked === null,
      again: looked ? (looked.reorder_on ?? plus(looked.checked_on, CHECK_HOLDS)) : null,
      fact: book.atRisk
        ? "At risk: not moving"
        : book.check && !quiet
          ? book.check.reorder_on
            ? `Selling, next order around ${day(`${book.check.reorder_on}T12:00:00`, now)}`
            : `Selling, checked ${day(`${book.check.checked_on}T12:00:00`, now)}`
          : quiet
            ? `${book.quiet} days without an order`
            : book.last !== null && !book.lastMonthOnly
              ? `Not due before ${day(`${plus(book.last, CHECK_IN_DAYS)}T12:00:00`, now)}`
              : "Not due yet",
      late: quiet,
      doing: [{ by: "form", act: { label: "Check the stock", stock: true } }],
    }),
  ];

  // ── Visit ──
  const since = made ? dayStart(made.occurred_at) : null;
  const sold = since ? mark("visit_sold", since) : null;
  const noStaff = since ? mark("visit_no_new_staff", since) : null;
  const pk = made ? (events.find((e) => e.activity_type === "PK_TRAINING" && Date.parse(e.occurred_at) >= Date.parse(since!)) ?? null) : null;
  const visit: Step[] = [
    step("visit_planned", "Plan the visit and write the reason", "Pick the day, who you are meeting, and why you are going.", {
      done: made !== null || !!coming?.objective,
      again: back,
      fact: [f.visitFact, f.reason].filter(Boolean).join(" · ") || null,
      late: f.visitLate,
      doing: coming
        ? [{ by: "form", act: { label: "Plan another", visit: null } }, ...(own ? [{ by: "cancel", event: own } as const] : [])]
        : [{ by: "form", act: { label: "Plan a visit", visit: null } }],
    }),
    step("visit_sold", "Ask what sold, what didn't and to whom", made ? "It is kept in the dealer's history." : "Ask it at the visit.", {
      done: sold !== null,
      again: back,
      fact: sold ? day(sold.created_at, now) : null,
      markId: sold?.id ?? null,
      doing: made ? [{ by: "note", label: "Write it down", ask: "What sold, what didn't, and to whom?", key: "visit_sold" }] : [],
    }),
    step("visit_staff", "Train any new staff", "Somebody who was not at the last PK has to know the product too.", {
      done: pk !== null || noStaff !== null,
      again: back,
      fact: pk ? `Trained ${signed(pk, now)}` : noStaff ? "Nobody new" : null,
      markId: pk ? null : (noStaff?.id ?? null),
      doing: [
        { by: "form", act: { label: "Plan a training", visit: "PK_DELIVERY" } },
        ...(made && !noStaff ? [{ by: "mark", label: "Nobody new", key: "visit_no_new_staff" } as const] : []),
      ],
    }),
    step("visit_report", "Log a short report and complete promised items", promised.length > 0 ? howToCheck(owed, "Check each one off as you deliver it.") : "Who you met, what happened, what was promised.", {
      done: made !== null && owed.length === 0,
      again: back,
      fact: [made ? signed(made, now) : null, owed.length > 0 ? countOf(owed, "still to deliver") : null].filter(Boolean).join(" · ") || null,
      late: f.visitLate || owed.some((a) => a.due_date < today),
      promised,
      doing: [{ by: "say", label: made ? "Add another report" : "Say how it went", visitId: own?.id ?? null }],
    }),
  ];

  // ── Something new: a round for each product ──
  const product = mark("new_product", null);
  const round = product?.created_at ?? null;
  const q = round ? (newestFirst(r.quotes).filter((x) => after(x.created_at, round)).at(0) ?? null) : null;
  const sample = round ? (newestFirst(live).find((a) => (a.kind === "SAMPLE_FOLLOW_UP" || SAMPLES.test(a.action)) && after(a.created_at, round)) ?? null) : null;
  const said = round ? (events.find((e) => (e.activity_type === "SAMPLE_FOLLOWUP" || e.activity_type === "QUOTE_FOLLOWUP") && after(e.occurred_at, round)) ?? null) : null;
  const chase = q ? (open.find((a) => a.opportunity_id === q.id) ?? null) : null;
  const fresh: Step[] = [
    step("new_product", "Choose one product they don't buy yet", product ? "Choosing another one starts this column again." : "One is enough. Look at what they sell from others.", {
      done: product !== null,
      again: null,
      fact: product?.note ?? null,
      markId: q || sample || said ? null : (product?.id ?? null),
      doing: [{ by: "product", label: product ? "Choose another" : "Choose it" }],
    }),
    step("new_sent", "Send a sample or quote", product ? `Put ${product.note} in front of them.` : "Choose the product first.", {
      done: !!(q || sample || said),
      again: null,
      fact: q ? `Quote, ${day(q.created_at, now)}` : sample ? (sample.completed_at ? `Sample sent ${day(sample.completed_at, now)}` : `Sample booked: ${when(sample).text}`) : null,
      late: !q && !said && !!sample && !sample.completed_at && when(sample).tone === "late",
      doing: product
        ? [
            { by: "form", act: { label: "Send a sample", nextStep: `Send a sample: ${product.note}` } },
            { by: "form", act: { label: "Create a quote", quote: true } },
          ]
        : [],
    }),
    step("new_result", "Follow up and record the result", "Ask what they thought. A quote ends won, lost or on hold.", {
      done: q ? answered(q) : said !== null,
      again: null,
      fact: q && answered(q) ? resultFact(q, now) : said ? signed(said, now) : null,
      doing: q
        ? [{ by: "result", label: "Record the result", quote: q, chased: chase !== null }]
        : product
          ? [{ by: "contact", label: "Record what they said", kind: "SAMPLE_FOLLOWUP", ask: "What did they say about it?" }]
          : [],
    }),
  ];

  // ── Display ──
  const checked = r.wall.up && r.wall.checked !== null && daysSince(r.wall.checked, now) <= DISPLAY_DAYS;
  const photo = f.marks.find((m) => m.step_key === "display_installed") ?? null;
  const stocked = mark("display_samples", agoIso(DISPLAY_DAYS));
  const display: Step[] = [
    step("display_checked", "Check that the display is up, clean and current", r.wall.up ? "Complete, clean, in the right place, with what we sell today. It asks again after 6 months." : "They have no display wall yet.", {
      done: checked,
      // Retain does not depend on a display (meeting of 2026-12-30).
      none: !r.wall.up,
      again: r.wall.checked ? plus(r.wall.checked, DISPLAY_DAYS) : null,
      fact: r.wall.up ? (r.wall.checked ? `Checked ${day(r.wall.checked, now)}` : "Never checked") : "No display wall yet",
      late: r.wall.up && !checked,
      photo: photo?.photo_path ?? null,
      doing: r.wall.up
        ? [
            { by: "mark", label: "I checked it", key: "display_checked" },
            { by: "photo", label: photo ? "Take a new photo" : "Add a photo" },
            { by: "form", act: { label: "Plan a check", visit: "MERCHANDISING_CHECK" } },
          ]
        : [
            { by: "form", act: { label: "Talk about a display", nextStep: "Talk about a display wall" } },
            { by: "photo", label: "It is up: add the photo" },
          ],
    }),
    step("display_samples", "Replace old or missing samples", "Bring new ones, or ask for them today.", {
      done: stocked !== null,
      none: !r.wall.up && stocked === null,
      again: stocked ? plus(stocked.created_at, DISPLAY_DAYS) : null,
      fact: stocked ? day(stocked.created_at, now) : r.wall.up ? null : "No display wall yet",
      markId: stocked?.id ?? null,
      doing: [
        { by: "mark", label: "All in place", key: "display_samples" },
        { by: "form", act: { label: "Ask for new ones", nextStep: "Replace the display samples" } },
      ],
    }),
  ];

  // ── Check-in ──
  const debts = open.filter((a) => a.activity_id !== null);
  // One that went by is not a next step: it is late, until it is dealt with.
  const next = open[0] ?? null;
  // A visit is not checked off: it is reported, in its own column.
  const todo = open.filter((a) => a !== coming && a.kind !== "VISIT" && a.activity_id === null);
  const follow: Step[] = [
    step("follow_promised", "Deliver what was promised", debts.length > 0 ? howToCheck(debts, "Check each one off as you deliver it.") : "Nothing is owed right now.", {
      none: debts.length === 0,
      fact: debts.length > 0 ? countOf(debts, "still to deliver") : "Nothing owed",
      late: debts.some((a) => a.due_date < today),
      promised: debts,
    }),
    checkIn(events[0] ?? null, now),
    step("follow_next", "Always leave with a next step booked", todo.length > 0 ? howToCheck(todo, "Check each one off when it is done.") : "A visit, a call, something to send: with a day.", {
      done: next !== null,
      again: next?.due_date ?? null,
      fact: next ? `${next.action}: ${when(next).text}${heldBy(next) ? `, with ${heldBy(next)}` : ""}` : "Nothing booked",
      late: next !== null && next.due_date < today,
      promised: todo,
      doing: [{ by: "form", act: { label: "Add a next step", nextStep: "" } }],
    }),
  ];

  const every = rhythm ? (rhythm.every === 1 ? "Orders every month" : `Orders about every ${rhythm.every} months`) : null;
  return [
    column("order", "Order rhythm", order, every, null, { fact: orderFact(book, now), doing: record }),
    column("visit", "Visit", visit, null, { by: "form", act: { label: "Plan the next visit", visit: null } }),
    column("new", "Something new", fresh, product?.note ?? null, { by: "product", label: "Choose another product" }),
    column("display", "Display", display),
    column("follow", "Check-in", follow),
  ];
}
