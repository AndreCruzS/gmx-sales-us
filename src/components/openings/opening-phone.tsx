"use client";

// The phone: the rep's dealers as a row of words, the chosen one with the
// stroke, then that dealer's column stacked.

import { useState } from "react";
import { displayAccountName } from "@/lib/format";
import { sortDealers } from "@/lib/openings/view";
import { BoardNotices, type BoardProps } from "./opening-board";
import { OpeningColumn } from "./opening-column";

export function OpeningPhone({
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
  const sorted = sortDealers(dealers, now);
  const [picked, setPicked] = useState<string | null>(null);
  const current = sorted.find((d) => d.opening_id === picked) ?? sorted[0] ?? null;

  return (
    <div className="op-phone">
      <div className="op-dealers" role="group" aria-label="Dealers">
        {sorted.map((d) => (
          <button
            key={d.opening_id}
            type="button"
            className="chip"
            aria-pressed={d.opening_id === current?.opening_id}
            onClick={() => setPicked(d.opening_id)}
          >
            {displayAccountName(d.account_name)}
          </button>
        ))}
      </div>
      <BoardNotices offline={offline} error={error} />
      {current && (
        // Keyed by the dealer: the Next step block's state (its form open, the
        // step just added) belongs to one dealer and must not follow a switch.
        <OpeningColumn
          key={current.opening_id}
          dealer={current}
          now={now}
          disabled={disabled || offline}
          onToggle={onToggle}
          onSetDate={onSetDate}
          onName={onName}
          help={help}
          onNextStepAdded={onNextStepAdded}
          footer={footer?.(current)}
        />
      )}
    </div>
  );
}
