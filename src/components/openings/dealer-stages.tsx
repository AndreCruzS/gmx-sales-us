"use client";

// THE THREE GROUPS under "My dealers" (Andre, 2026-12-29): how many dealers are
// opening, in development and recurring, drawn as one line a dealer travels.
// Each ring is filled by its share of all the rep's dealers, so where most of
// them stand is seen before a number is read. Pressing a group keeps only its
// dealers; pressing it again brings everybody back.

import { STAGES, type Stage } from "@/lib/openings/stages";

const R = 46;
const AROUND = 2 * Math.PI * R;

export function DealerStages({
  counts,
  late,
  value,
  onChange,
}: {
  counts: Record<Stage, number>;
  /** Dealers whose next thing to do is past its date. */
  late: Record<Stage, number>;
  /** Null: everybody is shown. */
  value: Stage | null;
  onChange: (stage: Stage | null) => void;
}) {
  const total = STAGES.reduce((n, s) => n + counts[s.key], 0);
  return (
    <div className="stage-line" role="group" aria-label="My dealers by stage">
      {STAGES.map((s) => {
        const share = total === 0 ? 0 : counts[s.key] / total;
        const on = value === s.key;
        return (
          <button
            key={s.key}
            type="button"
            className="stage-step"
            aria-pressed={on}
            onClick={() => onChange(on ? null : s.key)}
          >
            <span className="stage-ring">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle className="stage-ring-track" cx="50" cy="50" r={R} />
                {share > 0 && (
                  <circle
                    className="stage-ring-share"
                    cx="50"
                    cy="50"
                    r={R}
                    strokeDasharray={`${share * AROUND} ${AROUND}`}
                    transform="rotate(-90 50 50)"
                  />
                )}
              </svg>
              <span className="stage-count">{counts[s.key]}</span>
            </span>
            <span className="stage-name">
              <span className={on ? "hl" : undefined}>{s.label}</span>
            </span>
            <span className="stage-note">
              {`of ${total} dealers`}
              {late[s.key] > 0 && <span className="stage-late">{`${late[s.key]} late`}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
