"use client";

// Development and Recurring inside a dealer: the moves that repeat, each with
// what is known and one way to do it (lib/openings/plays.ts, a first draft).

import type { Play } from "@/lib/openings/plays";

export function StagePlays({
  plays,
  goal,
  onNextStep,
  onVisit,
  onQuote,
}: {
  plays: readonly Play[];
  /** "0 of 2 orders": what this stage is working towards. */
  goal: { done: number; goal: number } | null;
  /** With what the step already says; empty for one's own words. */
  onNextStep: (words: string) => void;
  onVisit: (objective: string | null) => void;
  onQuote: () => void;
}) {
  return (
    <div className="plays">
      {goal && (
        <p className="plays-goal">
          <strong>The goal is the second order.</strong> {`${goal.done} of ${goal.goal} so far.`}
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
              onClick={() => {
                if ("visit" in p.act) onVisit(p.act.visit);
                else if ("quote" in p.act) onQuote();
                else onNextStep(p.act.nextStep);
              }}
            >
              {p.act.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
