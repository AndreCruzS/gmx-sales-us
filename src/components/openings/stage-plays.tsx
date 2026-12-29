"use client";

// Development and Recurring inside a dealer: the moves that repeat, each with
// what is known and one way to do it (lib/openings/plays.ts, a first draft).

import type { Play, PlayAct } from "@/lib/openings/plays";

export function StagePlays({
  plays,
  goal,
  onAct,
}: {
  plays: readonly Play[];
  /** "0 of 2 orders": what this stage is working towards. */
  goal: { done: number; goal: number } | null;
  onAct: (act: PlayAct) => void;
}) {
  return (
    <div className="plays">
      {goal && (
        <p className="plays-goal">
          <strong>The goal is the habit: 3 orders in 6 months.</strong> {`${goal.done} of ${goal.goal} so far.`}
        </p>
      )}
      <ul className="plays-grid">
        {plays.map((p) => (
          <li key={p.key} className="play" data-due={p.due || undefined}>
            <h3 className="play-title">
              <span className={p.due ? "hl" : undefined}>{p.title}</span>
            </h3>
            <p className="play-fact">{p.fact}</p>
            <p className="play-what">{p.what}</p>
            <button
              type="button"
              className="btn-primary act-btn"
              onClick={() => onAct(p.act)}
            >
              {p.act.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
