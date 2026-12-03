"use client";

// The steps, drawn (nine since Production was added). Two sizes of the same thing: a row of marks on
// a line of the list, and the rail at the top of a project, which is also that
// page's menu — pick a step and its section is what the page shows.

import { shortDate } from "@/lib/walls/format";
import { localDay, railFigure } from "@/lib/walls/logic";
import type { StepStatus, WallStep, WallStepDef, WallTeam } from "@/lib/walls/types";

const STATUS_WORD: Record<StepStatus, string> = {
  pending: "not started",
  in_progress: "in progress",
  completed: "completed",
  skipped: "skipped",
};

/** One mark a step: filled = done, yellow = in progress, dashed = skipped. */
export function WallRailMini({ steps }: { steps: { no: number; status: StepStatus }[] }) {
  const label = steps.map((s) => `${s.no} ${STATUS_WORD[s.status]}`).join(", ");
  return (
    <span className="dw-mini" role="img" aria-label={`Steps: ${label}`}>
      {steps.map((s) => (
        <span key={s.no} className="dw-mini-mark" data-status={s.status} />
      ))}
    </span>
  );
}

export function WallRail({
  defs,
  steps,
  teams,
  selected,
  onSelect,
  now,
}: {
  defs: WallStepDef[];
  steps: WallStep[];
  teams: WallTeam[];
  selected: number;
  onSelect: (stepNo: number) => void;
  now: Date;
}) {
  return (
    <nav className="dw-rail" aria-label="Steps">
      {defs.map((d) => {
        const s = steps.find((x) => x.step_no === d.step_no);
        const status: StepStatus = s?.status ?? "pending";
        const figure = railFigure(status, s?.started_at ?? null, s?.finished_at ?? null, now);
        return (
          <button
            key={d.step_no}
            type="button"
            className="dw-rail-step"
            data-status={status}
            data-active={selected === d.step_no}
            aria-current={selected === d.step_no ? "step" : undefined}
            aria-label={`Step ${d.step_no}, ${d.name}, ${STATUS_WORD[status]}`}
            onClick={() => onSelect(d.step_no)}
          >
            <span className="dw-rail-no">{d.step_no}</span>
            <span className="dw-rail-name">{d.name}</span>
            <span className="dw-rail-fig">
              {status === "skipped" ? (
                // a phone column is 45px wide: "skip" there, the whole word above it
                <>
                  skip<span className="dw-rail-wide">ped</span>
                </>
              ) : (
                figure
              )}
            </span>
            {/* The step's own date, while it is open: when its team said it delivers. */}
            {s?.due_date && status !== "completed" && status !== "skipped" && (
              <span className="dw-rail-due" data-late={s.due_date < localDay(now) || undefined}>
                by {shortDate(s.due_date, now)}
              </span>
            )}
            <span className="dw-rail-team">{teams.find((t) => t.id === d.team_id)?.name ?? ""}</span>
          </button>
        );
      })}
    </nav>
  );
}
