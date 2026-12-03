"use client";

// The eight steps, drawn. Two sizes of the same thing: a row of eight marks on
// a line of the list, and the rail at the top of a project, which is also that
// page's menu — pick a step and its section is what the page shows.

import type { StepStatus, WallStep, WallStepDef, WallTeam } from "@/lib/walls/types";

const STATUS_WORD: Record<StepStatus, string> = {
  pending: "not started",
  in_progress: "in progress",
  completed: "completed",
  skipped: "skipped",
};

/** Eight marks: filled = done, yellow = in progress, dashed = skipped. */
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

function days(from: string | null, to: string | null, now: Date): number | null {
  if (!from) return null;
  const end = to ? Date.parse(to) : now.getTime();
  return Math.max(0, Math.floor((end - Date.parse(from)) / 86_400_000));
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
        const n = days(s?.started_at ?? null, s?.finished_at ?? null, now);
        const figure =
          status === "pending" ? "—" : `${status === "completed" ? "✓" : "●"} ${n ?? 0}d`;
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
            <span className="dw-rail-team">{teams.find((t) => t.id === d.team_id)?.name ?? ""}</span>
          </button>
        );
      })}
    </nav>
  );
}
