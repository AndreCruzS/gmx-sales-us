"use client";

// ONE DEALER, ONE LINE: who, how far, what to do next and by when. Pressing it
// opens what there is to work: the opening's three cards side by side, what is
// booked, and a way to add a next step — always, whatever is still unticked
// (meeting of 2026-12-29).

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { displayAccountName } from "@/lib/format";
import { rowLine, rowNext, rowWhen, type DealerRowData } from "@/lib/openings/dealer-list";
import type { Booked } from "@/lib/openings/next-up";
import { RANK_LABEL } from "@/lib/openings/priority";
import { STAGES, openingAge, type Stage } from "@/lib/openings/stages";
import { movesOf } from "@/lib/openings/next-moves";
import { talliesOf } from "@/lib/openings/plays";
import { cardsOf, dealerProgress } from "@/lib/openings/view";
import { BookedList } from "./booked-list";
import { DealerComments, commentDay } from "./dealer-comments";
import { useDealerActs } from "./dealer-acts";
import { HeldByOthers } from "./held-by-others";
import { OpeningCard } from "./opening-card";
import { NextMoves } from "./next-moves";
import { StageBoard } from "./stage-board";
import { StageSteps, StageTrack } from "./stage-track";
import { UnstartedCards } from "./unstarted-cards";
import type { HelpActions } from "./help-ask";
import type { SaveName } from "./opening-item";

/** Connect reads its steps, not the agenda. */
const NONE_BOOKED = { all: 0, late: 0 };

function startedLabel(days: number): string {
  if (days === 0) return "Started today";
  return days === 1 ? "Started yesterday" : `Started ${days} days ago`;
}

export function DealerRow({
  dealer,
  now,
  today,
  open,
  disabled,
  onOpen,
  onToggle,
  onName,
  help,
  startFor,
  onStarted,
  onBooked,
  onQuoted,
  onRecorded,
  footer,
  owner = null,
  unread = false,
  lead = false,
  onSeen,
}: {
  dealer: DealerRowData;
  now: Date;
  /** YYYY-MM-DD, the rep's own day. */
  today: string;
  open: boolean;
  disabled: boolean;
  onOpen: () => void;
  onToggle: (itemId: string, done: boolean) => void;
  onName?: SaveName;
  help?: HelpActions;
  /** Whose name the first 8 checks start in, when it is not the reader's. */
  startFor?: string;
  /** The first thing done on them started them: they are read. */
  onStarted?: () => void;
  onBooked: (item: Booked) => void;
  /** A quote was saved here: the figures are read again. */
  onQuoted: () => void;
  /** An order or a look at the stock was saved here: the dealers are read again. */
  onRecorded: () => void;
  /** What only the desk may do with the dealer: move it to another rep. */
  footer?: ReactNode;
  /** Whose dealer it is, where the list is everybody's. */
  owner?: string | null;
  /** Somebody wrote about it, and the reader has not opened it since. */
  unread?: boolean;
  /** In "Do now": it says why it is there. */
  lead?: boolean;
  /** Its comments are on the screen. */
  onSeen?: () => void;
}) {
  // Which part is read: the stage the dealer is in, until another is pressed.
  const [part, setPart] = useState<Stage | null>(null);
  // Something was written on a step: it may have left a comment.
  const [turn, setTurn] = useState(0);
  const reading = part ?? dealer.stage;
  const name = displayAccountName(dealer.name);
  const { opening } = dealer;
  const progress = opening ? dealerProgress(opening) : null;
  const fresh = dealer.stage === "OPENING" && !opening;
  const when = rowWhen(dealer, today);
  const age = openingAge(dealer, now);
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
            {dealer.atRisk && <span className="stage-tag" data-mark="risk">At risk</span>}
            {dealer.high && <span className="stage-tag" data-mark="high">High priority</span>}
          </span>
          <span className="drow-line">{owner ? [owner, line].filter(Boolean).join(" · ") : line}</span>
          {/* Open, the large one under it says the same. */}
          {!open && <StageTrack stage={dealer.stage} named />}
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
          {lead && dealer.priority.rank && <span className="drow-why">{RANK_LABEL[dealer.priority.rank]}</span>}
          <span className="drow-next-what">
            {next.action}
          </span>
          {next.suggested && <span className="drow-when">Suggested, nothing booked yet</span>}
          {when.text && (
            <span className="drow-when" data-tone={when.tone}>
              {when.text}
            </span>
          )}
          {dealer.priority.decide && <span className="drow-decide">{footer === undefined ? "Decide with your manager" : "Decide with the rep"}</span>}
          {dealer.waiting && <span className="op-waiting">{dealer.waiting}</span>}
        </span>
        {/* Open, the comments are at its foot. */}
        {!open && dealer.comment && (
          <span className="drow-comment">
            {unread && <span className="stage-tag">New comment</span>}
            <span className="drow-comment-text">{dealer.comment.body}</span>
            <span className="drow-comment-by">
              {[dealer.comment.mine ? "You" : dealer.comment.by_name?.trim().split(/\s+/)[0], commentDay(dealer.comment.created_at, now)].filter(Boolean).join(", ")}
            </span>
          </span>
        )}
        <ChevronDownIcon size={20} />
      </button>

      {open && (
        <div className="drow-panel" id={panel}>
          <StageSteps
            stage={dealer.stage}
            reading={reading}
            has={(s) => s !== "OPENING" || opening !== null || dealer.stage === "OPENING"}
            note={(s) => (s === "OPENING" && progress ? `${progress.done} of ${progress.total}` : null)}
            name={name}
            onRead={setPart}
          />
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
              unread={<BookedList booked={dealer.booked} today={today} mine={footer === undefined} />}
              onAct={onAct}
              onChanged={() => {
                setTurn((n) => n + 1);
                onRecorded();
              }}
            />
          )}
          {reading === "OPENING" && fresh && (
            <UnstartedCards dealer={dealer} now={now} disabled={disabled || !onStarted} startFor={startFor} help={help} onStarted={() => onStarted?.()} />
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
              <>
                <NextMoves
                  stage={STAGES[0].label}
                  // "Do this next" belongs to the stage the dealer is in; another one,
                  // pressed, is only read.
                  moves={movesOf({ ...dealer, stage: reading }, dealer.facts, NONE_BOOKED, now).map((m) =>
                    reading === dealer.stage ? m : { ...m, now: false },
                  )}
                />
                {reading === dealer.stage && <BookedList booked={dealer.booked} today={today} disabled={disabled} mine={footer === undefined} onChanged={onRecorded} />}
                {reading === dealer.stage && <HeldByOthers dealerId={dealer.id} today={today} />}
              </>
            )}
            <div className="drow-actions">
              {/* Past Connect the Check-in column above has it. */}
              {reading === "OPENING" && (
                <button type="button" className="btn-primary act-btn" onClick={() => onAct({ label: "Add a next step", nextStep: "" })}>
                  Add a next step
                </button>
              )}
              {/* Retain has it on top of Order rhythm. */}
              {reading !== "RECURRING" && (
                <button type="button" className="btn-primary act-btn" onClick={() => onAct({ label: "Record an order", order: true })}>
                  Record an order
                </button>
              )}
              <Link href={`/accounts/${dealer.id}`} className="btn-primary act-btn">
                Open the account
              </Link>
              {footer}
            </div>
          </section>
          <DealerComments dealerId={dealer.id} name={name} now={now} stamp={turn} onSeen={onSeen} onSaved={onRecorded} />
        </div>
      )}
      {panels}
    </li>
  );
}
