"use client";

// HOW THIS WORKS — the guide to a rep's Home, opened over it from the "?" on
// the line of filters and kept whole at /help (Andre, 2026-12-29: "uma página
// mais bem elaborada, que tenha print, que explique direitinho cada coisa").
//
// THE PICTURES ARE THE SCREEN'S OWN PIECES with made-up dealers, not images:
// they look exactly like the app and change with it. They are inert and hidden
// from a screen reader, which reads the words beside them.
//
// The work after a PK is Bianca's SOP (1 Dec 2026), in her words.

import type { ReactNode } from "react";
import { DealerRow } from "@/components/openings/dealer-row";
import { DealerStages } from "@/components/openings/dealer-stages";
import { NextMoves } from "@/components/openings/next-moves";
import { OpeningCard } from "@/components/openings/opening-card";
import { StageColumns, StageGoal } from "@/components/openings/stage-board";
import type { DealerRowData } from "@/lib/openings/dealer-list";
import type { ChecklistReads } from "@/lib/openings/checklist";
import { developOf } from "@/lib/openings/develop";
import type { ItemHelp } from "@/lib/openings/help";
import { movesOf } from "@/lib/openings/next-moves";
import { NO_ORDERS } from "@/lib/openings/orders";
import type { PlayFacts } from "@/lib/openings/plays";
import { retainOf } from "@/lib/openings/retain";
import type { BoardDealer, BoardItem } from "@/lib/openings/types";
import { cardsOf } from "@/lib/openings/view";

// ── The made-up dealers ──────────────────────────────────────────────────────

const NOW = new Date("2027-01-13T17:00:00Z");
const TODAY = "2027-01-13";
const NO_FACTS: PlayFacts = {
  lastVisit: null,
  lastContact: null,
  lastBuilder: null,
  lastQuote: null,
  lastSample: null,
  visits: 0,
  samples: 0,
  followUps: 0,
  displayWall: false,
  displayChecked: null,
  orderMonths: [],
  orders: NO_ORDERS,
};

const STEPS: [key: string, card: BoardItem["card"], label: string, rule: BoardItem["rule"]][] = [
  ["decision_maker", "DEALER", "Decision maker identified", "CONTACT_DECISION_MAKER"],
  ["legend", "DEALER", "Legend identified", "CONTACT_LEGEND"],
  ["mail_decision_maker", "DEALER", "Email the decision maker: the 4 steps of the program", "EMAIL"],
  ["mail_legend", "DEALER", "Email the legend: visit, PK with builders, projects", "EMAIL"],
  ["mail_distributor", "DISTRIBUTOR", "Email the distributor's rep and manager: where the account stands", "EMAIL"],
  ["mail_distributor_next", "DISTRIBUTOR", "Next steps written in that email", "EMAIL"],
  ["portal_registered", "MARKETING", "Registered in the dealer portal", "PERSON"],
  ["marketing_presented", "MARKETING", "Marketing tools presented, or support turned on", "PERSON"],
];

const ASKED: ItemHelp = {
  id: "h",
  reason: "DECIDER_UNREACHABLE",
  note: null,
  asked_at: "2027-01-13T14:00:00Z",
  asked_by_name: "You",
  taken_by_name: "Bianca",
  answer: null,
  answered_by_name: null,
  closed_at: null,
};

function sampleOpening(name: string, people: string[], over: { due: string; help?: ItemHelp }): BoardDealer {
  return {
    opening_id: name,
    account_id: name,
    account_name: name,
    city: null,
    state: null,
    owner_id: "me",
    pk_activity_id: "pk",
    started_at: "2027-01-11T18:00:00Z",
    opened_at: null,
    next_step: null,
    items: STEPS.map(([key, card, label, rule], i) => ({
      id: `${name}-${key}`,
      step_key: key,
      card,
      position: i + 1,
      label,
      rule,
      done_at: i < people.length ? "2027-01-12T18:00:00Z" : null,
      origin: i < people.length ? "PERSON" : null,
      done_by_name: i < people.length ? "You" : null,
      evidence_kind: i < people.length ? "CONTACT" : null,
      evidence_label: people[i] ? `contact ${people[i]}` : null,
      due_at: card === "DEALER" ? over.due : null,
      help: key === "mail_decision_maker" ? (over.help ?? null) : null,
      task: null,
    })),
  };
}

function sampleRow(over: Partial<DealerRowData> & Pick<DealerRowData, "name" | "stage">): DealerRowData {
  return {
    id: over.name,
    city: null,
    opening: null,
    quotes: 0,
    purchases: null,
    next: null,
    booked: [],
    pulse: "ACTIVE",
    idle: 0,
    waiting: null,
    facts: NO_FACTS,
    orderMissed: false,
    atRisk: false,
    high: false,
    priority: { rank: null, what: null, since: null, decide: false },
    late: 0,
    ...over,
  };
}

const LATE = "2027-01-13T04:59:00Z";
const OPENING = sampleRow({
  name: "Oak Street Lumber",
  city: "Riverside",
  stage: "OPENING",
  pulse: "NEW",
  opening: sampleOpening("Oak Street Lumber", ["Ana Reyes, General Manager", "Joe Park, Yard Lead"], { due: LATE }),
  next: { action: "Email the decision maker: the 4 steps of the program", date: "2027-01-12", time: null },
});
const DEVELOPMENT = sampleRow({
  name: "Harbor Building Supply",
  city: "Long Beach",
  stage: "DEVELOPMENT",
  quotes: 2,
  facts: { ...NO_FACTS, visits: 1, lastVisit: "2026-12-04T18:00:00Z", lastQuote: "2027-01-08T18:00:00Z" },
  next: { action: "Walk the yard with the buyer", date: TODAY, time: "10:00" },
});
const RECURRING = sampleRow({
  name: "Mission Hardwoods",
  city: "San Diego",
  high: true,
  stage: "RECURRING",
  purchases: { months: 3, last: "2026-12-01", periods: ["2026-10-01", "2026-11-01", "2026-12-01"] },
  facts: {
    ...NO_FACTS,
    visits: 3,
    lastVisit: "2026-12-02T18:00:00Z",
    displayWall: true,
    displayChecked: "2026-12-02T18:00:00Z",
    orderMonths: ["2026-10-01", "2026-11-01", "2026-12-01"],
    orders: { ...NO_ORDERS, in6: 3, in12: 3, lf6: 3200, last: "2026-12-10", quiet: 34, active: true, habit: true },
  },
});
const CHECKLIST: ChecklistReads = {
  events: [{ id: "e", activity_type: "DEALER_VISIT", occurred_at: "2027-01-04T18:00:00Z", by_name: "You" }],
  actions: [
    {
      id: "v", action: "Walk the yard, with Ana Reyes", due_date: "2027-01-19", due_time: "10:00", account_id: "a", completed_at: null, owner_id: null,
      kind: "VISIT", objective: "RELATIONSHIP_MAINTENANCE", created_at: "2027-01-08T18:00:00Z", updated_at: "2027-01-08T18:00:00Z",
      activity_id: null, opportunity_id: null, priority: null,
    },
  ],
  quotes: [
    { id: "q", name: "Decking for the marina", stage: "QUOTE", current_blocker: null, created_at: "2027-01-08T18:00:00Z", updated_at: "2027-01-08T18:00:00Z" },
  ],
  marks: [],
  wall: { up: false, checked: null },
};
const WAITING = sampleOpening("Canyon Lumber", ["Ana Reyes, General Manager", "Joe Park, Yard Lead"], { due: LATE, help: ASKED });

const nothing = () => undefined;

// ── The pieces of the guide ──────────────────────────────────────────────────

/** A piece of the screen, as a picture: it cannot be pressed. */
function Shot({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <figure className="help-shot">
      <div className="help-shot-frame" inert aria-hidden="true">
        {children}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function SampleRows({ rows }: { rows: DealerRowData[] }) {
  return (
    <ul className="drows">
      {rows.map((d) => (
        <DealerRow
          key={d.id}
          dealer={d}
          now={NOW}
          today={TODAY}
          open={false}
          disabled
          onOpen={nothing}
          onToggle={nothing}
          onBooked={nothing}
          onQuoted={nothing}
          onRecorded={nothing}
        />
      ))}
    </ul>
  );
}

const PARTS = [
  ["stages", "The three circles"],
  ["line", "Reading a dealer"],
  ["now", "Do now and the filters"],
  ["opening", "Connect: after a PK"],
  ["help", "When you are stuck"],
  ["growing", "Develop and Retain"],
  ["quotes", "Your quotes"],
] as const;

export function HelpGuide({ idPrefix = "help" }: { idPrefix?: string }) {
  const id = (key: string) => `${idPrefix}-${key}`;
  return (
    <div className="help-guide">
      <p className="help-lead">
        This page answers two questions for every dealer you have: <strong>where do I stand</strong>, and{" "}
        <strong>what do I do next</strong>.
      </p>
      <nav className="help-index" aria-label="In this guide">
        <ol>
          {PARTS.map(([key, label]) => (
            <li key={key}>
              <a
                href={`#${id(key)}`}
                onClick={(e) => {
                  // The address keeps the dealer that is open behind the guide.
                  e.preventDefault();
                  document.getElementById(id(key))?.scrollIntoView({ block: "start" });
                }}
              >
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <section className="help-part" id={id("stages")}>
        <h2>The three circles</h2>
        <Shot caption="The yellow shows how many of your dealers are in each stage.">
          <DealerStages counts={{ OPENING: 3, DEVELOPMENT: 5, RECURRING: 4 }} late={{ OPENING: 1, DEVELOPMENT: 0, RECURRING: 0 }} value="DEVELOPMENT" onChange={nothing} />
        </Shot>
        <dl className="help-terms">
          <div>
            <dt>Connect</dt>
            <dd>You met them. The first 8 steps are not finished.</dd>
          </div>
          <div>
            <dt>Develop</dt>
            <dd>The 8 steps are done, or there is a quote, but they bought less than 2,500 LF in the last 6 months and have no stock. You are working towards a real order.</dd>
          </div>
          <div>
            <dt>Retain</dt>
            <dd>They bought 2,500 LF or more in the last 6 months, or have stock on their yard. You make it a habit, 3 orders in 6 months, and then protect and grow the account.</dd>
          </div>
        </dl>
        <p>Press a circle to see only its dealers. Press it again to see everybody.</p>
        <p className="help-note">A dealer moves by itself: you never change the stage by hand. An order counts when you record it. The distributors&rsquo; files help too: a month with a purchase counts as one order until you record the real ones, but they arrive a month late or more.</p>
      </section>

      <section className="help-part" id={id("line")}>
        <h2>Reading a dealer</h2>
        <Shot caption="Who it is, what has happened, and what to do next.">
          <SampleRows rows={[OPENING, DEVELOPMENT, RECURRING]} />
        </Shot>
        <ul>
          <li>
            <strong>On the left,</strong> the dealer, the last thing that happened, and three dots: Connect, Develop, Retain. The yellow one is where the dealer stands.
          </li>
          <li>
            <strong>In the middle,</strong> what has been done. In Connect, how many of the 8 steps. After that, everything there is to do with a dealer, and how many times you did it in the last 12 months.
          </li>
          <li>
            <strong>On the right,</strong> what to do next and by when. With nothing booked, the app suggests something.
          </li>
        </ul>
        <p>Press the dealer to open it. Everything you do there opens over this page, so you never lose your place.</p>
      </section>

      <section className="help-part" id={id("now")}>
        <h2>Do now and the filters</h2>
        <p>
          <strong>Do now</strong> is the top of your list, never more than five dealers. Start there every morning. It puts first what the dealer is waiting for and what protects or creates an order, not what is most days late:
        </p>
        <ol>
          <li>What we owe them: something promised that is late or for today, even when it is with somebody else.</li>
          <li>Buyers at risk: 45 or 60 days without an order, or stock that does not move.</li>
          <li>Open opportunities: a quote with no answer for 2 weeks, samples nobody asked about, a display agreed on and not up.</li>
          <li>New dealers after a PK: the Connect steps, in the first 30 days.</li>
          <li>The routine: the check-in every 3 weeks.</li>
        </ol>
        <p>
          Between two alike, the one that bought more LF in 6 months comes first. Something more than 30 days late is not yours alone: decide with your manager to do it, move it or drop it.
        </p>
        <dl className="help-terms">
          <div>
            <dt>Late</dt>
            <dd>A step, a visit or a to-do is past its day.</dd>
          </div>
          <div>
            <dt>Waiting for help</dt>
            <dd>You asked for help and somebody owes you the answer.</dd>
          </div>
          <div>
            <dt>New</dt>
            <dd>Started in the last 14 days.</dd>
          </div>
          <div>
            <dt>Active</dt>
            <dd>Something moved there lately: a visit, a call, a meeting, a PK, a sample or quote followed up, a promise kept, a quote made or changed, or an order. A next step that is only booked does not count.</dd>
          </div>
          <div>
            <dt>Inactive</dt>
            <dd>Nothing moved for 14 days in Connect, 30 days in Develop or 45 days in Retain.</dd>
          </div>
        </dl>
      </section>

      <section className="help-part" id={id("opening")}>
        <h2>Connect: after a PK</h2>
        <p>A PK session is just the beginning. After every PK the work has three steps: the dealer, the distributor and marketing.</p>
        <Shot caption="The first step: two people named, two e-mails to send.">
          <OpeningCard card={cardsOf(OPENING.opening!, NOW)[0]} dealer={OPENING.opening!} now={NOW} disabled onToggle={nothing} />
        </Shot>
        <h3>First step: the dealer</h3>
        <p>By the end of the next business day. At the PK, identify two people:</p>
        <ul>
          <li>
            <strong>The decision maker.</strong> The owner, GM, branch manager or sales manager: the person who is in charge of purchasing, or can influence it. If they were not at the PK, ask our distribution partner who we need to convince.
          </li>
          <li>
            <strong>The legend.</strong> The person who will take the lead and drive Maximo sales. The one we want and need pushing for it.
          </li>
        </ul>
        <p>Then send two e-mails:</p>
        <ul>
          <li>
            <strong>To the decision maker.</strong> Reinforce the 4 steps of the Maximo program: everyday product, display, stock, product champion.
          </li>
          <li>
            <strong>To the legend.</strong> Keep the relationship going: schedule a visit, schedule a PK with their builders, keep in touch, ask about future projects.
          </li>
        </ul>
        <h3>Second step: the distributor</h3>
        <p>At the end of the week, or after a blitz. E-mail the distributor&rsquo;s sales rep and their manager. For each dealer you visited, say where the account stands and what the next steps are.</p>
        <h3>Third step: marketing</h3>
        <ul>
          <li>Register the dealer in the dealer portal.</li>
          <li>Once the dealer says yes to the program, turn on marketing support. If they need more before they order, schedule a meeting to present our marketing tools.</li>
        </ul>
        <h3>How to mark a step</h3>
        <ul>
          <li>Press the words of a step to read what it asks for. Tick its box when it is done.</li>
          <li>
            The decision maker and the legend are done by <strong>naming the person</strong>, not by ticking a box.
          </li>
          <li>
            <strong>Auto</strong> means the app ticked it for you, because that person is already in your contacts. If it is wrong, untick it.
          </li>
          <li>The app sets the deadlines. Only the office moves one. They count from the PK, or from the first step you do. Another PK at the same dealer asks for the e-mails again.</li>
        </ul>
        <p className="help-rule">Never leave a PK without a next step.</p>
      </section>

      <section className="help-part" id={id("help")}>
        <h2>When you are stuck</h2>
        <p>
          Open the step, press <strong>Stuck? Need help</strong> and say what is stopping you. Bianca and João are told right away.
        </p>
        <Shot caption="Somebody has it. The step does not count as late while you wait.">
          <OpeningCard card={cardsOf(WAITING, NOW)[0]} dealer={WAITING} now={NOW} disabled onToggle={nothing} />
        </Shot>
        <p>The answer shows on the same step, and you get one more business day to do it.</p>
      </section>

      <section className="help-part" id={id("growing")}>
        <h2>Develop and Retain</h2>
        <p>
          <strong>In Develop</strong> the goal is 2,500 LF in 6 months, or stock on their yard. There are five columns, and each step is a card you check off, in any order.
        </p>
        <Shot caption="A visit is on the agenda, so its first two steps are up to date.">
          <StageGoal stage="DEVELOPMENT" facts={DEVELOPMENT.facts} />
          <StageColumns columns={developOf(CHECKLIST, NOW)} dealerId="" disabled mine now={NOW} hands={null} />
        </Shot>
        <ul>
          <li>What you record checks itself: a visit on the agenda, its report, a quote and its result, a call.</li>
          <li>The rest you check yourself. Press the words to see what a step asks for.</li>
          <li>
            Most of it comes back, so it is not struck out: <strong>Up to date</strong> says by when it asks again, and a dash means nothing is due. Only what happens once, like a display installed, is done for good. Nothing late ever looks done.
          </li>
          <li>
            What was promised to your dealer shows here even when it is with somebody else, for example <strong>With Bianca</strong>. They check it off; ask them if the dealer is waiting.
          </li>
          <li>A new visit or a new quote starts its column again. Three weeks without a contact, two weeks without a word on an open quote, or three months without a builder, and it asks again.</li>
        </ul>
        <p>
          <strong>In Retain</strong> it works the same way, and how often they order comes first.
        </p>
        <Shot caption="They order every month, so nothing about the orders is due.">
          <StageColumns columns={retainOf({ ...CHECKLIST, quotes: [], wall: { up: true, checked: RECURRING.facts.displayChecked } }, RECURRING.facts.orders, RECURRING.facts.orderMonths, NOW)} dealerId="" disabled mine now={NOW} hands={null} />
        </Shot>
        <ul>
          <li>
            Check in at least every 3 weeks. After 45 days without an order the app asks you to look at the stock, and after 60 to confirm how much is left.
          </li>
        </ul>
        <h3>Orders and stock</h3>
        <dl className="help-terms">
          <div>
            <dt>Extra LF</dt>
            <dd>The client says they will need more. While it is only a promise, log it with the day to confirm it. Once they place it, record an order with only the new LF.</dd>
          </div>
          <div>
            <dt>Record an order</dt>
            <dd>Every order the dealer places, even through a distributor. Say if it was for stock or for a project, and how many LF: without the LF it does not count towards the 2,500.</dd>
          </div>
          <div>
            <dt>Check the stock</dt>
            <dd>If it is selling, say when the next order should come, and the dealer keeps its place. If it is not moving, write the plan to win them back.</dd>
          </div>
          <div>
            <dt>At risk</dt>
            <dd>The stock is not moving. It ends with the next order, or when you check again and it is selling.</dd>
          </div>
          <div>
            <dt>High priority</dt>
            <dd>2,500 LF or more in 6 months for a yard, 5,000 LF for a group with several yards.</dd>
          </div>
        </dl>
        <h3>What to do next</h3>
        <p>
          Under a dealer in Connect are the things to do, side by side. The first one is marked <strong>Do this next</strong>. Swipe, or press the arrows, to see the rest. What you book yourself is under it, in <strong>Next steps</strong>: check it off when it is done. In Develop and Retain the columns say it.
        </p>
        <Shot caption="Both people are known, so the e-mails to them come next.">
          <NextMoves stage="Connect" moves={movesOf(OPENING, OPENING.facts, { all: 0, late: 0 }, NOW)} />
        </Shot>
        <h3>Comments</h3>
        <p>At the foot of every open dealer. For what no step asks: how they pace their orders, who to be careful with. The last one shows on the dealer&rsquo;s closed line, marked <strong>New comment</strong> until you open the dealer. Everybody has their own mark. They are the same notes the account has in its history.</p>
        <p className="help-note">What you record is what counts. A visit nobody wrote down does not show here.</p>
      </section>

      <section className="help-part" id={id("quotes")}>
        <h2>Your quotes</h2>
        <p>The three figures beside the title come from the quotes you record here. Press them to see the whole picture at the foot of the page.</p>
        <dl className="help-terms">
          <div>
            <dt>Quotes won</dt>
            <dd>The value of the quotes that became sales.</dd>
          </div>
          <div>
            <dt>Quotes out</dt>
            <dd>The value still waiting for an answer.</dd>
          </div>
          <div>
            <dt>Win rate</dt>
            <dd>Quotes won, divided by quotes answered (won or lost). One still waiting does not count, and neither does its value. 3 won and 1 lost is 75%.</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
