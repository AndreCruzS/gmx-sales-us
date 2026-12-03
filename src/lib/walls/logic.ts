// Display Walls — what the screens work out from what the database hands them.
//
// The RULES live in the database (wall_step_action and friends refuse whatever
// is not allowed). What is here decides only what is worth OFFERING: a button
// the database would refuse is a button that should not be drawn. Keep the two
// in step — 20261202130000_display_walls_functions.sql has the table.

import type {
  StepAction,
  WallAccess,
  WallBoardRow,
  WallStep,
  WallStepDef,
} from "./types";

const DAY = 86_400_000;

type Lifecycle = Pick<WallBoardRow, "archived_at" | "completed_at">;

/** Where a wall stands, in one word. */
export function wallState(
  w: Lifecycle & Pick<WallBoardRow, "current_step_no">,
): "archived" | "done" | "ready" | "open" {
  if (w.archived_at) return "archived";
  if (w.completed_at) return "done";
  // Every step closed, waiting for Gabriela or Alex to finish it.
  if (w.current_step_no === null) return "ready";
  return "open";
}

/** Whole days the wall has sat on its current step; null when none has started. */
export function daysInStep(
  w: Pick<WallBoardRow, "current_step_started_at">,
  now: Date,
): number | null {
  if (!w.current_step_started_at) return null;
  return Math.max(0, Math.floor((now.getTime() - Date.parse(w.current_step_started_at)) / DAY));
}

/** "2026-12-10", on the reader's own calendar. */
function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Over the step's SLA, or past the target deadline — while the wall is still open. */
export function isOverdue(w: WallBoardRow, defs: WallStepDef[], now: Date): boolean {
  const state = wallState(w);
  if (state === "archived" || state === "done") return false;
  // A date with no time is a whole day, and it is over when it is over WHERE
  // THE READER IS: the UTC date flagged a wall the evening before in California.
  if (w.target_deadline && w.target_deadline < localDay(now)) return true;
  const days = daysInStep(w, now);
  const sla = defs.find((d) => d.step_no === w.current_step_no)?.sla_days;
  return days !== null && sla !== undefined && days > sla;
}

export interface WallKpis {
  total: number;
  priority: number;
  inProgress: number;
  done: number;
  overdue: number;
}

/** The line of figures above the list. Archived walls count nowhere. */
export function kpis(rows: WallBoardRow[], defs: WallStepDef[], now: Date): WallKpis {
  const live = rows.filter((r) => !r.archived_at);
  const done = live.filter((r) => r.completed_at).length;
  return {
    total: live.length,
    // the priorities still to chase: a finished one is done, not waiting
    priority: live.filter((r) => r.priority && !r.completed_at).length,
    inProgress: live.length - done,
    done,
    overdue: live.filter((r) => isOverdue(r, defs, now)).length,
  };
}

/** The dealer a wall is filed under: its banner, or the yard when it has none. */
export function dealerOf(w: Pick<WallBoardRow, "parent_name" | "account_name">): string {
  return w.parent_name ?? w.account_name;
}

export interface WallFilter {
  region?: string;
  dealer?: string;
  repId?: string;
  stepNo?: number;
  q?: string;
  priorityOnly?: boolean;
}

export function filterWalls(rows: WallBoardRow[], f: WallFilter): WallBoardRow[] {
  const q = f.q?.trim().toLowerCase() ?? "";
  return rows.filter((r) => {
    if (f.priorityOnly && !r.priority) return false;
    if (f.region && r.region !== f.region) return false;
    if (f.dealer && dealerOf(r) !== f.dealer) return false;
    if (f.repId && r.sales_rep_id !== f.repId) return false;
    if (f.stepNo !== undefined && r.current_step_no !== f.stepNo) return false;
    if (!q) return true;
    return [r.account_name, r.parent_name, r.account_city, r.code, r.legacy_label].some((v) =>
      v?.toLowerCase().includes(q),
    );
  });
}

/** Priority first, then the wall that has waited longest; finished ones last. */
export function sortWalls(rows: WallBoardRow[], now: Date): WallBoardRow[] {
  const rank = (r: WallBoardRow) => (r.completed_at ? 2 : r.priority ? 0 : 1);
  return [...rows].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    if (a.completed_at && b.completed_at) return b.completed_at.localeCompare(a.completed_at);
    return (daysInStep(b, now) ?? -1) - (daysInStep(a, now) ?? -1);
  });
}

/** What this person may do to this step — the buttons worth drawing. */
export function stepActions(
  step: WallStep,
  def: WallStepDef,
  access: WallAccess,
  wall: Lifecycle,
): StepAction[] {
  if (!access.member || wall.archived_at) return [];
  const closed = step.status === "completed" || step.status === "skipped";
  if (wall.completed_at) return access.admin && closed ? ["reopen"] : [];
  const mine = access.admin || access.teamIds.includes(def.team_id);
  if (closed) return access.admin ? ["reopen"] : [];
  const out: StepAction[] = [];
  if (step.status === "in_progress" && mine) out.push("complete");
  if (step.status === "pending" && access.admin) out.push("start");
  if (mine) out.push("assign");
  if (access.admin) out.push("skip");
  return out;
}

/** Only an admin finishes a wall, and only with every step closed. */
export function canFinish(wall: Lifecycle, steps: WallStep[], access: WallAccess): boolean {
  return (
    access.admin &&
    !wall.archived_at &&
    !wall.completed_at &&
    steps.length > 0 &&
    steps.every((s) => s.status === "completed" || s.status === "skipped")
  );
}

/** The general fields: whoever starts walls, while the wall is open. A finished
 *  or archived wall takes no edit (wall_update refuses it). */
export function canEditGeneral(access: WallAccess, defs: WallStepDef[], wall: Lifecycle): boolean {
  return canStartWall(access, defs) && !wall.archived_at && !wall.completed_at;
}

/** Step 1 is the Sales team's, so starting a wall and its general fields are too. */
export function canStartWall(access: WallAccess, defs: WallStepDef[]): boolean {
  if (!access.member) return false;
  const first = defs.find((d) => d.step_no === 1);
  return access.admin || (first !== undefined && access.teamIds.includes(first.team_id));
}
