"use client";

// ONE DEALER, ONE LINE: who, how far, what to do next and by when. Pressing it
// opens what there is to work: the opening's three cards side by side, what is
// booked, and a way to add a next step — always, whatever is still unticked
// (meeting of 2026-12-29).

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { displayAccountName } from "@/lib/format";
import { rowLine, rowNext, type DealerRowData } from "@/lib/openings/dealer-list";
import { whenLabel, type Booked } from "@/lib/openings/next-up";
import { STAGES, openingAge, type Stage } from "@/lib/openings/stages";
import { movesOf } from "@/lib/openings/next-moves";
import { talliesOf } from "@/lib/openings/plays";
import { cardsOf, dealerProgress } from "@/lib/openings/view";
import { useDealerActs } from "./dealer-acts";
import { OpeningCard } from "./opening-card";
import { NextMoves } from "./next-moves";
import { StageBoard } from "./stage-board";
import type { HelpActions } from "./help-ask";
import type { SaveName } from "./opening-item";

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
  onRecorded,
  footer,
  owner = null,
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
  /** An order or a look at the stock was saved here: the dealers are read again. */
  onRecorded: () => void;
  /** What only the desk may do with the dealer: move it to another rep. */
  footer?: ReactNode;
  /** Whose dealer it is, where the list is everybody's. */
  owner?: string | null;
}) {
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
  const next = rowNext(dealer, now);
  const line = rowLine(dealer, now);
  const panel = `dealer-${dealer.id}`;
  const { act: onAct, panels } = useDealerActs({ dealer, onBooked, onQuoted, onRecorded });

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
            {dealer.atRisk && <span className="stage-tag" data-mark="risk">At risk</span>}
            {dealer.high && <span className="stage-tag" data-mark="high">High priority</span>}
          </span>
          <span className="drow-line">{owner ? [owner, line].filter(Boolean).join(" · ") : line}</span>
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
            {next.action}
          </span>
          {next.suggested && <span className="drow-when">Suggested, nothing booked yet</span>}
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
            <StageBoard
              key={reading}
              stage={reading}
              facts={dealer.facts}
              dealer={dealer}
              now={now}
              disabled={disabled}
              mine={footer === undefined}
              stamp={`${dealer.booked.map((b) => b.id).join()} ${dealer.quotes} ${dealer.facts.lastContact} ${dealer.facts.orders.last}`}
              unread={dealer.booked.length > 0 && <NextMoves stage={null} moves={[]} booked={dealer.booked} today={today} onAct={onAct} />}
              onAct={onAct}
              onChanged={onRecorded}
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
            {/* Develop and Retain say it all in their columns (Andre, 2026-12-30). */}
            {reading === "OPENING" && (
              <NextMoves
                stage={STAGES[0].label}
                // "Do this next" belongs to the stage the dealer is in; another one,
                // pressed, is only read.
                moves={movesOf({ ...dealer, stage: reading }, dealer.facts, booked, now).map((m) =>
                  reading === dealer.stage ? m : { ...m, now: false },
                )}
                booked={reading === dealer.stage ? dealer.booked : []}
                today={today}
                onAct={onAct}
                onCancelled={onRecorded}
              />
            )}
            <div className="drow-actions">
              {/* Past Connect the Follow-up card above has it. */}
              {reading === "OPENING" && (
                <button type="button" className="btn-primary act-btn" onClick={() => onAct({ label: "Add a next step", nextStep: "" })}>
                  Add a next step
                </button>
              )}
              <button type="button" className="btn-primary act-btn" onClick={() => onAct({ label: "Record an order", order: true })}>
                Record an order
              </button>
              <Link href={`/accounts/${dealer.id}`} className="btn-primary act-btn">
                Open the account
              </Link>
              {footer}
            </div>
          </section>
        </div>
      )}
      {panels}
    </li>
  );
}
