"use client";

// The desk: one column per dealer, side by side, late first, opened last;
// sideways when they do not fit.

import type { ReactNode } from "react";
import { sortDealers } from "@/lib/openings/view";
import type { BoardDealer } from "@/lib/openings/types";
import type { SaveDate } from "./item-date";
import { OpeningColumn } from "./opening-column";
import type { HelpActions } from "./help-ask";
import type { SaveName } from "./opening-item";

export type BoardProps = {
  dealers: BoardDealer[];
  now: Date;
  /** The viewer may not tick these cards (a rep reading another's). No line is shown. */
  disabled?: boolean;
  /** No connection: the boxes are off and a line says why. */
  offline?: boolean;
  /** The last tick's refusal, as the database worded it. */
  error?: string | null;
  onToggle: (itemId: string, done: boolean) => void;
  /** Give an open item a day (its task follows); resolves false when refused. */
  onSetDate?: SaveDate;
  /** Name the person a step asks for. */
  onName?: SaveName;
  /** Ask for help on a step: a rep, or the support member who works for them. */
  help?: HelpActions;
  onNextStepAdded?: () => void;
  /** Hung under each column: Give to…, for the dealers with no rep yet. */
  footer?: (dealer: BoardDealer) => ReactNode;
};

/** The offline line and the tick's refusal, above the cards. */
export function BoardNotices({ offline, error }: { offline?: boolean; error?: string | null }) {
  return (
    <>
      {offline && <p className="op-offline">You are offline. Ticks need a connection.</p>}
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function OpeningBoard({
  dealers,
  now,
  disabled = false,
  offline = false,
  error,
  onToggle,
  onSetDate,
  onName,
  help,
  onNextStepAdded,
  footer,
}: BoardProps) {
  return (
    <div className="op-board-wrap">
      <BoardNotices offline={offline} error={error} />
      <div className="op-board">
        {sortDealers(dealers, now).map((d) => (
          <OpeningColumn
            key={d.opening_id}
            dealer={d}
            now={now}
            disabled={disabled || offline}
            onToggle={onToggle}
            onSetDate={onSetDate}
            onName={onName}
            help={help}
            onNextStepAdded={onNextStepAdded}
            footer={footer?.(d)}
          />
        ))}
      </div>
    </div>
  );
}
