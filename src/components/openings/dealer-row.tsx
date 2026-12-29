"use client";

// ONE DEALER, ONE LINE: who, how far, what to do next and by when. Pressing it
// opens what there is to work: the opening's three cards side by side, what is
// booked, and a way to add a next step — always, whatever is still unticked
// (meeting of 2026-12-29).

import Link from "next/link";
import { useState } from "react";
import { DealForm } from "@/components/deal-form";
import { DealerItemForm } from "@/components/dealer-item-form";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { PlanVisit } from "@/components/plan-visit";
import { SidePanel } from "@/components/side-panel";
import { displayAccountName } from "@/lib/format";
import { whenLabel, type Booked, type NextUp } from "@/lib/openings/next-up";
import { STAGES, openingAge, stageLine, type Pulse, type Stage, type StagedDealer } from "@/lib/openings/stages";
import { lastOf, ordersToGo, playsOf, suggestionOf, talliesOf, type PlayFacts } from "@/lib/openings/plays";
import { cardsOf, dealerProgress } from "@/lib/openings/view";
import { OpeningCard } from "./opening-card";
import { StagePlays } from "./stage-plays";
import type { HelpActions } from "./help-ask";
import type { SaveName } from "./opening-item";

export type DealerRowData = StagedDealer & {
  next: NextUp | null;
  booked: readonly Booked[];
  pulse: Pulse;
  /** "Waiting on Bianca": help asked for and not answered yet. */
  waiting: string | null;
  facts: PlayFacts;
  /** It orders at a rhythm, and the last one it should have placed is missing. */
  orderMissed: boolean;
  /** Days since anything happened there. */
  idle: number;
};

function startedLabel(days: number): string {
  if (days === 0) return "Started today";
  return days === 1 ? "Started yesterday" : `Started ${days} days ago`;
}

export function DealerRow({
  dealer,
  now,
  today,
  tagged,
  open,
  disabled,
  starting,
  onOpen,
  onToggle,
  onName,
  help,
  onStart,
  onBooked,
  onQuoted,
}: {
  dealer: DealerRowData;
  now: Date;
  /** YYYY-MM-DD, the rep's own day. */
  today: string;
  /** Say the stage beside the name: the list holds more than one. */
  tagged: boolean;
  open: boolean;
  disabled: boolean;
  /** The cards of this dealer are being started. */
  starting: boolean;
  onOpen: () => void;
  onToggle: (itemId: string, done: boolean) => void;
  onName?: SaveName;
  help?: HelpActions;
  /** Start the eight checks; absent when it cannot be done now. */
  onStart?: () => void;
  onBooked: (item: Booked) => void;
  /** A quote was saved here: the figures are read again. */
  onQuoted: () => void;
}) {
  // The next-step form: the words it opens with, or closed.
  const [adding, setAdding] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  // The visit form, opened over the page: why it opened, or nothing yet.
  const [visiting, setVisiting] = useState<{ objective: string | null } | null>(null);
  // Which part is read: the stage the dealer is in, until another is pressed.
  const [part, setPart] = useState<Stage | null>(null);
  const reading = part ?? dealer.stage;
  const name = displayAccountName(dealer.name);
  const { opening } = dealer;
  const progress = opening ? dealerProgress(opening) : null;
  const fresh = dealer.stage === "OPENING" && !opening;
  const when = whenLabel(dealer.next, today);
  const age = openingAge(dealer, now);
  const booked = { all: dealer.booked.length, late: dealer.booked.filter((b) => b.due_date < today).length };
  // An order that did not come speaks before a check with no date.
  const next = dealer.orderMissed && !dealer.next?.date ? null : dealer.next;
  const suggested = !next && !fresh && !dealer.waiting;
  const line = [stageLine(dealer), dealer.stage === "OPENING" ? null : lastOf(dealer, dealer.facts, now)]
    .filter(Boolean)
    .join(" · ");
  const panel = `dealer-${dealer.id}`;

  return (
    <li className="drow" id={`dealer-row-${dealer.id}`} data-open={open || undefined}>
      <button type="button" className="drow-head" aria-expanded={open} aria-controls={panel} onClick={onOpen}>
        <span className="drow-who">
          <span className="drow-title">
            <span className="drow-name">{name}</span>
            {tagged && (
              <span className="stage-tag" data-stage={dealer.stage}>
                {STAGES.find((s) => s.key === dealer.stage)!.label}
              </span>
            )}
          </span>
          <span className="drow-line">{line}</span>
        </span>
        {dealer.stage === "OPENING" ? (
          // The opening is a checklist: how far along the eight.
          <span className="drow-stage">
            <span className="drow-age">
              {dealer.pulse === "NEW" ? "New" : age !== null ? startedLabel(age) : "Not started"}
            </span>
            <span className="drow-progress">
              <span className="drow-steps" aria-hidden="true">
                {Array.from({ length: progress?.total ?? 8 }, (_, i) => (
                  <span key={i} data-done={i < (progress?.done ?? 0) || undefined} />
                ))}
              </span>
              <span className="drow-count">{`${progress?.done ?? 0} of ${progress?.total ?? 8}`}</span>
            </span>
          </span>
        ) : (
          // Past it the work repeats and has no order: all there is to do, side
          // by side, and how many times. No bar and no total.
          <span className="drow-tallies">
            {talliesOf(dealer, dealer.facts).map((t) => (
              <span key={t.key} className="drow-tally" data-none={!t.there || undefined}>
                <span className="drow-tally-label">{t.label}</span>
                <span className="drow-tally-n">
                  {t.count ?? (t.there ? <CheckIcon size={16} /> : <span aria-label="none">–</span>)}
                </span>
              </span>
            ))}
          </span>
        )}
        <span className="drow-next">
          <span className="drow-next-what">
            {next?.action ??
              (fresh
                ? "Start the first 8 checks"
                : dealer.waiting
                  ? "Nothing else until the answer"
                  : suggestionOf(dealer, dealer.facts, now))}
          </span>
          {suggested && <span className="drow-when">Suggested, nothing booked yet</span>}
          {when.text && (
            <span className="drow-when" data-tone={when.tone}>
              {when.text}
            </span>
          )}
          {dealer.waiting && <span className="op-waiting">{dealer.waiting}</span>}
        </span>
        <ChevronDownIcon size={20} />
      </button>

      {open && (
        <div className="drow-panel" id={panel}>
          <div className="chip-row drow-parts" role="group" aria-label={`Stages of ${name}`}>
            {STAGES.filter((s) => s.key !== "OPENING" || opening !== null || dealer.stage === "OPENING").map((s) => (
              <button
                key={s.key}
                type="button"
                className="chip"
                aria-pressed={reading === s.key}
                onClick={() => setPart(s.key)}
              >
                {s.label}
                {s.key === "OPENING" && progress && (
                  <span className="chip-count">{` ${progress.done}/${progress.total}`}</span>
                )}
              </button>
            ))}
          </div>
          {reading !== "OPENING" && (
            <StagePlays
              plays={playsOf({ ...dealer, stage: reading }, dealer.facts, booked, now)}
              goal={reading === "DEVELOPMENT" ? ordersToGo(dealer.facts) : null}
              onNextStep={setAdding}
              onVisit={(objective) => setVisiting({ objective })}
              onQuote={() => setQuoting(true)}
            />
          )}
          {reading === "OPENING" && fresh && (
            <button type="button" className="btn-primary drow-start" disabled={!onStart || starting} onClick={onStart}>
              {starting ? "Starting…" : "Start the first 8 checks"}
            </button>
          )}
          {reading === "OPENING" && opening && (
            <div className="drow-cards">
              {cardsOf(opening, now, dealer.stage === "RECURRING").map((card) => (
                <OpeningCard
                  key={card.key}
                  card={card}
                  dealer={opening}
                  now={now}
                  disabled={disabled}
                  pending={dealer.stage === "RECURRING"}
                  onToggle={onToggle}
                  onName={onName}
                  help={help}
                />
              ))}
            </div>
          )}
          <section className="drow-booked">
            <h3 className="drow-booked-title">Next steps</h3>
            {dealer.booked.length > 0 ? (
              <ul>
                {dealer.booked.map((b) => {
                  const w = whenLabel({ action: b.action, date: b.due_date, time: b.due_time ?? null }, today);
                  return (
                    <li key={b.id} className="drow-booked-item">
                      <span>{b.action}</span>
                      <span className="drow-when" data-tone={w.tone}>
                        {w.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="t-sub">Nothing booked with {name}.</p>
            )}
            <div className="drow-actions">
              <button type="button" className="btn-primary act-btn" onClick={() => setAdding("")}>
                Add a next step
              </button>
              <Link href={`/accounts/${dealer.id}`} className="btn-primary act-btn">
                Open the account
              </Link>
            </div>
          </section>
        </div>
      )}
      {adding !== null && (
        <SidePanel title="Add a next step" crumb={name} onClose={() => setAdding(null)}>
          <DealerItemForm
            accountId={dealer.id}
            accountName={name}
            words={adding}
            onDone={() => setAdding(null)}
            onSaved={(item) =>
              onBooked({
                id: item.id,
                action: item.action,
                due_date: item.due_date,
                due_time: null,
                account_id: item.account_id,
                completed_at: null,
                owner_id: item.owner_id,
              })
            }
          />
        </SidePanel>
      )}
      {quoting && (
        <SidePanel wide title="Create a quote" crumb={name} onClose={() => setQuoting(false)}>
          <DealForm accountId={dealer.id} stage="QUOTE" onSaved={() => { setQuoting(false); onQuoted(); }} />
        </SidePanel>
      )}
      {visiting && (
        <PlanVisit
          account={{ id: dealer.id, name: dealer.name }}
          objective={visiting.objective}
          onClose={() => setVisiting(null)}
          onPlanned={(v) => {
            onBooked({
              id: v.id,
              action: v.action,
              due_date: v.due_date,
              due_time: v.due_time,
              account_id: v.account_id,
              completed_at: null,
              owner_id: null,
            });
            setVisiting(null);
          }}
        />
      )}
    </li>
  );
}
