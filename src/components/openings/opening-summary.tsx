"use client";

// "Everyone": one row per rep — name, bar, percentage, and how many dealers
// are opening, opened and late. A row opens that rep's board.

import { repLine } from "@/lib/openings/view";
import type { OpeningSummary as Summary } from "@/lib/openings/types";

export function OpeningSummary({
  summary,
  onPick,
}: {
  summary: Summary;
  onPick: (membershipId: string) => void;
}) {
  return (
    <ul className="op-summary">
      {summary.reps.map((rep) => {
        const { pct, line } = repLine(rep);
        return (
          <li key={rep.membership_id}>
            <button type="button" className="op-summary-row" onClick={() => onPick(rep.membership_id)}>
              <span className="op-summary-name">{rep.name ?? "A rep"}</span>
              <span className="op-bar op-bar-lg" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="op-fig">{pct}%</span>
              <span className="op-summary-line">{line}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
