// DEVELOP, step by step (checklist.ts). The goal is 2,500 LF in 6 months.

import {
  BUILDERS, after, answered, checkIn, column, countOf, day, dayStart, daysSince, facts, howToCheck, locked, newestFirst, plus, resultFact, signed, step,
  type ChecklistReads, type Column, type Doing, type Step,
} from "./checklist";

/** A quote that is out is asked about at least this often. */
const QUOTE_DAYS = 14;
const BUILDER_DAYS = 90;

export function developOf(r: ChecklistReads, now: Date): Column[] {
  const f = facts(r, now);
  const { today, events, marks, mark, live, open, when, coming, made, owed, ofLast, promised, own, back } = f;

  // ── Visit: the one to come, or the last one made ──
  const plan: Doing = { by: "form", act: { label: "Plan a visit", visit: null } };
  const nothingOwed = made ? mark("visit_promised", dayStart(made.occurred_at)) : null;
  const followed = made ? (events.filter((e) => after(e.occurred_at, made.occurred_at) && e.id !== made.id).at(-1) ?? null) : null;
  const visit: Step[] = [
    step("visit_planned", "Plan the visit: date and who you are meeting", "Pick the day, and who you are meeting there.", {
      done: coming !== null || made !== null,
      again: back,
      fact: f.visitFact,
      late: f.visitLate,
      doing: coming ? [{ by: "form", act: { label: "Plan another", visit: null } }, ...(own ? [{ by: "cancel", event: own } as const] : [])] : [plan],
    }),
    step("visit_reason", "Write the reason for the visit", "It is part of the plan: why you are going, and what you will do there.", {
      done: made !== null || !!coming?.objective,
      again: back,
      fact: f.reason,
      doing: coming || made ? [] : [plan],
    }),
    step("visit_report", "Log a short report: who you met, what happened, what was promised", "Say it or type it in one go. What you promised becomes a next step.", {
      done: made !== null,
      again: back,
      fact: made ? signed(made, now) : null,
      late: f.visitLate,
      doing: [{ by: "say", label: "Say how it went", visitId: own?.id ?? null }],
    }),
    step("visit_follow", "Follow up with the dealer", "A call or an e-mail after the visit, with a reason.", {
      done: followed !== null,
      again: back,
      fact: followed ? signed(followed, now) : null,
      doing: [{ by: "contact", label: "Record a follow-up", kind: "FOLLOW_UP", ask: "What was it about, and what did they say?" }],
    }),
    step("visit_promised", "Complete every promised item", promised.length > 0 ? howToCheck(owed, "Check each one off as you deliver it.") : "What the report says you promised shows here.", {
      done: made !== null && owed.length === 0 && (ofLast.length > 0 || nothingOwed !== null),
      // Before a visit nobody promised anything.
      none: made === null && owed.length === 0,
      again: back,
      fact: owed.length > 0 ? countOf(owed, "still to deliver") : ofLast.length > 0 ? `${ofLast.length} delivered` : nothingOwed ? "Nothing was promised" : null,
      late: owed.some((a) => a.due_date < today),
      markId: owed.length === 0 && ofLast.length === 0 ? (nothingOwed?.id ?? null) : null,
      promised,
      doing: made && promised.length === 0 ? [{ by: "mark", label: "Nothing was promised", key: "visit_promised" }] : [],
    }),
  ];

  // ── Quote: the newest still out, else the newest there was ──
  const quotes = newestFirst(r.quotes);
  const q = quotes.find((x) => !answered(x)) ?? quotes[0] ?? null;
  const closed = q !== null && answered(q);
  const out = quotes.filter((x) => !answered(x)).length;
  const details = q ? mark("quote_details", q.created_at) : null;
  // The last word about it, and whether two weeks went by since; a quote nobody
  // spoke about counts them from its own day.
  const chased = q ? (events.find((e) => e.activity_type === "QUOTE_FOLLOWUP" && after(e.occurred_at, q.created_at)) ?? null) : null;
  const chaseDone = q ? (live.filter((a) => a.opportunity_id === q.id && a.completed_at).sort((a, b) => Date.parse(b.completed_at!) - Date.parse(a.completed_at!))[0] ?? null) : null;
  const spoken = [chased?.occurred_at, chaseDone?.completed_at].filter((t): t is string => !!t).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  const stale = q !== null && daysSince(spoken ?? q.created_at, now) > QUOTE_DAYS;
  const chase = q ? (open.find((a) => a.opportunity_id === q.id) ?? null) : null;
  const quoteForm: Doing = { by: "form", act: { label: "Create a quote", quote: true } };
  const requested = mark("quote_requested", null);
  const quote: Step[] = [
    // A quote there is says it was asked for.
    step("quote_requested", "Help the dealer request a quote from the distributor", "Sit with them and write it: product, sizes, LF, and for when.", {
      done: q !== null || requested !== null,
      again: null,
      fact: q === null && requested ? day(requested.created_at, now) : null,
      markId: q === null ? (requested?.id ?? null) : null,
      doing: [
        { by: "mark", label: "They asked for it", key: "quote_requested" },
        { by: "form", act: { label: "Plan it", nextStep: "Help the dealer request a quote from the distributor" } },
      ],
    }),
    step("quote_registered", "Register the quote: product, quantity, price, distributor", "Every quote you give, even through a distributor.", {
      done: q !== null,
      again: null,
      fact: q ? day(q.created_at, now) : null,
      doing: [quoteForm],
    }),
    step("quote_details", "Get any additional information the client requests", "Data sheets, lead times, a price for another size. Check it when they have it all.", {
      done: closed || details !== null,
      again: null,
      fact: details && !closed ? day(details.created_at, now) : null,
      markId: closed ? null : (details?.id ?? null),
      doing: q && !closed ? [{ by: "mark", label: "They have it all", key: "quote_details" }] : [],
    }),
    step("quote_follow", "Follow up on the quote at least every 2 weeks", "While it is open: ask where the decision stands, and what is in the way.", {
      done: closed || (spoken !== null && !stale),
      again: closed || !spoken ? null : plus(spoken, QUOTE_DAYS),
      fact:
        chase && (stale || !spoken)
          ? `Booked: ${when(chase).text}`
          : chased && spoken === chased.occurred_at
            ? signed(chased, now)
            : spoken
              ? day(spoken, now)
              : null,
      // One booked ahead is on its way.
      late: !closed && (chase ? when(chase).tone === "late" && (stale || !spoken) : stale),
      doing: q && !closed ? [{ by: "contact", label: "Record a follow-up", kind: "QUOTE_FOLLOWUP", ask: "What did they say about the quote?" }] : [],
    }),
    step("quote_result", "Record the result: won, lost (why) or on hold", "Won, lost or on hold. When it is lost, say why.", {
      done: closed,
      again: null,
      fact: closed ? resultFact(q, now) : null,
      doing: q ? [{ by: "result", label: closed ? "Change the result" : "Record the result", quote: q, chased: chase !== null }] : [],
    }),
  ];

  // ── Samples: a round is opened by hand ──
  const round = mark("sample_again", null)?.created_at ?? null;
  const thought = events.find((e) => e.activity_type === "SAMPLE_FOLLOWUP" && (round === null || after(e.occurred_at, round))) ?? null;
  const delivered = mark("sample_delivered", round);
  const asked = mark("sample_requested", round);
  const planned = newestFirst(live).find(
    (a) => (a.kind === "SAMPLE_FOLLOW_UP" || /\bsamples?\b/i.test(a.action)) && (round === null || after(a.created_at, round)),
  );
  const samples: Step[] = [
    // What they thought says they had them; and having them, that they were asked for.
    step("sample_requested", "Request the samples", "Ask the office or the distributor, and write down for when.", {
      done: !!(asked || planned || delivered || thought),
      again: null,
      fact: planned ? (planned.completed_at ? `Sent ${day(planned.completed_at, now)}` : `Booked: ${when(planned).text}`) : asked ? day(asked.created_at, now) : null,
      late: !delivered && !thought && !!planned && !planned.completed_at && when(planned).tone === "late",
      markId: !planned && !delivered && !thought ? (asked?.id ?? null) : null,
      doing: [
        { by: "form", act: { label: "Send samples", nextStep: "Send samples" } },
        ...(asked || planned ? [] : [{ by: "mark", label: "Already requested", key: "sample_requested" } as const]),
      ],
    }),
    step("sample_delivered", "Confirm delivery with the client", "Call and make sure they arrived, all of them.", {
      done: !!(delivered || thought),
      again: null,
      fact: delivered ? day(delivered.created_at, now) : null,
      markId: thought ? null : (delivered?.id ?? null),
      doing: [{ by: "mark", label: "They arrived", key: "sample_delivered" }],
    }),
    step("sample_thoughts", "Ask what they thought, and log the next step", "Which one they liked, who else saw it, and what comes next.", {
      done: thought !== null,
      again: null,
      fact: thought ? signed(thought, now) : null,
      doing: [{ by: "contact", label: "Record what they said", kind: "SAMPLE_FOLLOWUP", ask: "What did they think of the samples?" }],
    }),
  ];

  // ── Display: once ──
  const agreed = mark("display_agreed", null);
  const photo = marks.find((m) => m.step_key === "display_installed") ?? null;
  const display: Step[] = [
    step("display_agreed", "Agree on the display wall with the dealer", "Where it goes, how big it is, and who puts it up.", {
      done: r.wall.up || agreed !== null,
      fact: agreed ? day(agreed.created_at, now) : null,
      markId: r.wall.up ? null : (agreed?.id ?? null),
      doing: [
        { by: "mark", label: "They agreed", key: "display_agreed" },
        { by: "form", act: { label: "Talk about a display", nextStep: "Talk about a display wall" } },
      ],
    }),
    step("display_installed", "Confirm it is installed, with a photo", r.wall.up && !photo ? "It is on the floor. A photo is still missing." : "Take a photo of the whole wall.", {
      done: r.wall.up,
      fact: r.wall.up ? (r.wall.checked ? `On the floor, checked ${day(r.wall.checked, now)}` : "On the floor") : null,
      markId: photo?.id ?? null,
      photo: photo?.photo_path ?? null,
      doing: [{ by: "photo", label: photo ? "Take a new photo" : "Add the photo" }],
    }),
  ];

  // ── Check-in: never without a next step, never three weeks without a word ──
  const others = open.filter((a) => a !== coming);
  const behind = others.filter((a) => a.due_date < today).length;
  // Out with a builder: on his site, or meeting him.
  const builder = events.find((e) => BUILDERS.has(e.activity_type)) ?? null;
  const recent = builder !== null && daysSince(builder.occurred_at, now) <= BUILDER_DAYS;
  const going = open.find((a) => a.objective === "MEET_CONTRACTOR") ?? null;
  const follow: Step[] = [
    step("follow_builder", "Visit a builder with the dealer at least every 3 months", "The dealer opens the door, and the builder asks them for the product.", {
      done: recent,
      again: builder ? plus(builder.occurred_at, BUILDER_DAYS) : null,
      fact: going && !recent ? `Booked: ${when(going).text}` : builder ? signed(builder, now) : null,
      late: !recent && (going ? when(going).tone === "late" : builder !== null),
      doing: [
        { by: "form", act: { label: "Plan it", visit: "MEET_CONTRACTOR" } },
        { by: "say", label: "Say how it went", visitId: going && !locked(going) ? going.id : null },
      ],
    }),
    step("follow_item", "Add any other item needed to develop the dealer, with a due date", others.length > 0 ? howToCheck(others, "Check each one off when it is done.") : "A price list to send, somebody to train.", {
      done: others.length > 0,
      none: others.length === 0,
      again: others[0]?.due_date ?? null,
      fact:
        others.length === 0
          ? "Nothing booked"
          : `${countOf(others, "booked")}, ${behind > 0 ? `${behind} late` : `next: ${when(others[0]).tone === "later" ? when(others[0]).text : "today"}`}`,
      late: behind > 0,
      promised: others,
      doing: [{ by: "form", act: { label: "Add an item", nextStep: "" } }],
    }),
    checkIn(events[0] ?? null, now),
  ];

  return [
    column("visit", "Visit", visit, null, { by: "form", act: { label: "Plan the next visit", visit: null } }),
    column("quote", "Quote", quote, q ? (out > 1 ? `${q.name}, the newest of ${out} out` : q.name) : null, { by: "form", act: { label: "Create another quote", quote: true } }),
    column("samples", "Samples", samples, null, { by: "mark", label: "Send samples again", key: "sample_again" }),
    column("display", "Display", display),
    column("follow", "Check-in", follow),
  ];
}
