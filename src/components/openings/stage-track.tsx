// WHERE A DEALER IS, as three dots on a line (meeting of 2026-12-30): behind it
// filled, where it stands in yellow, ahead of it empty. The three circles at the
// top of Home are the same line, for all of them.

import { STAGES, type Stage } from "@/lib/openings/stages";

export function StageTrack({ stage, named = false }: { stage: Stage; /** With the stage's name beside it. */ named?: boolean }) {
  const at = STAGES.findIndex((s) => s.key === stage);
  return (
    <span className="track">
      <span className="track-dots" aria-hidden="true">
        {STAGES.map((s, i) => (
          <span key={s.key} data-at={i < at ? "past" : i === at ? "here" : undefined} />
        ))}
      </span>
      {named && <span className="track-name">{STAGES[at].label}</span>}
    </span>
  );
}

/** The same line, large, to read one stage or another of an open dealer. */
export function StageSteps({
  stage,
  reading,
  has,
  note,
  name,
  onRead,
}: {
  stage: Stage;
  reading: Stage;
  /** Whether there is anything to read there. */
  has: (s: Stage) => boolean;
  note: (s: Stage) => string | null;
  /** The dealer's. */
  name: string;
  onRead: (s: Stage) => void;
}) {
  const at = STAGES.findIndex((s) => s.key === stage);
  return (
    <div className="steps" role="group" aria-label={`Stages of ${name}`}>
      {STAGES.map((s, i) => (
        <button
          key={s.key}
          type="button"
          className="steps-one"
          data-at={i < at ? "past" : i === at ? "here" : undefined}
          aria-pressed={reading === s.key}
          disabled={!has(s.key)}
          onClick={() => onRead(s.key)}
        >
          <span className="steps-dot" aria-hidden="true" />
          <span className="steps-name">
            <span className={reading === s.key ? "hl" : undefined}>{s.label}</span>
            {note(s.key) && <span className="steps-note">{note(s.key)}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One dot a step: filled when it is done or up to date, faint when nothing is due, open when there is something to do. */
export function StepDots({ dots }: { dots: readonly ("done" | "none" | "todo" | "late")[] }) {
  return (
    <span className="dots" aria-hidden="true">
      {dots.map((d, i) => (
        <span key={i} data-dot={d} />
      ))}
    </span>
  );
}
