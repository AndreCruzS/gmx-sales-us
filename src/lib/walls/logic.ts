// Display Walls — what the screens work out from what the database hands them.
//
// The RULES live in the database (wall_step_action and friends refuse whatever
// is not allowed). What is here decides only what is worth OFFERING: a button
// the database would refuse is a button that should not be drawn. Keep the two
// in step — 20261202130000_display_walls_functions.sql has the table.

import { mineStep } from "./with";
import type {
  StepAction,
  StepStatus,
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
export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Past the target deadline, or the current step is late — while the wall is
 * still open. A step is late by ITS OWN date when its team said one (Andre, 3
 * Dec: whoever produces something says when it will deliver); only a step with
 * no date is judged by the stopwatch, days open against its SLA.
 */
export function isOverdue(w: WallBoardRow, defs: WallStepDef[], now: Date): boolean {
  const state = wallState(w);
  if (state === "archived" || state === "done") return false;
  // A date with no time is a whole day, and it is over when it is over WHERE
  // THE READER IS: the UTC date flagged a wall the evening before in California.
  if (w.target_deadline && w.target_deadline < localDay(now)) return true;
  if (w.current_step_due) return w.current_step_due < localDay(now);
  const days = daysInStep(w, now);
  const sla = defs.find((d) => d.step_no === w.current_step_no)?.sla_days;
  return days !== null && sla !== undefined && days > sla;
}

export interface WallKpis {
  total: number;
  priority: number;
  /** Opened, and nobody has taken it up yet (isNewWall). */
  fresh: number;
  /** Taken up and not finished: the new ones are counted apart. */
  inProgress: number;
  done: number;
  overdue: number;
}

/**
 * NEW (Andre, 3 Dec; widened by Alex, 16 Dec): a project is new from the moment
 * it is opened until somebody takes it up. It is new on the very first step
 * (the lowest step number the organisation has), and still new on Design &
 * Rendering while nobody is with that step: the information is in, and no one
 * has started. The first name put there moves it to "In progress".
 */
export function isNewWall(
  w: Lifecycle & Pick<WallBoardRow, "current_step_no" | "current_people">,
  defs: readonly Pick<WallStepDef, "step_no" | "key">[],
): boolean {
  if (defs.length === 0 || wallState(w) !== "open") return false;
  if (w.current_step_no === Math.min(...defs.map((d) => d.step_no))) return true;
  const key = defs.find((d) => d.step_no === w.current_step_no)?.key;
  return key === "renderings" && w.current_people.length === 0;
}

export type WallStat = keyof WallKpis;

/**
 * What each figure counts. ONE table for the count and for the filter a
 * pressed figure applies (Andre, 3 Dec: "os stats podem performar como
 * filtros"), so the list under a figure can never hold a different number of
 * projects than the figure says.
 */
const STAT_TEST: Record<WallStat, (r: WallBoardRow, defs: WallStepDef[], now: Date) => boolean> = {
  total: () => true,
  fresh: (r, defs) => isNewWall(r, defs),
  // the priorities still to chase: a finished one is done, not waiting
  priority: (r) => r.priority && !r.completed_at,
  // a project is new OR in progress, never both (Alex, 16 Dec)
  inProgress: (r, defs) => !r.completed_at && !isNewWall(r, defs),
  done: (r) => !!r.completed_at,
  overdue: (r, defs, now) => isOverdue(r, defs, now),
};

/** The line of figures above the list. Archived walls count nowhere. */
export function kpis(rows: WallBoardRow[], defs: WallStepDef[], now: Date): WallKpis {
  const live = rows.filter((r) => !r.archived_at);
  const count = (stat: WallStat) => live.filter((r) => STAT_TEST[stat](r, defs, now)).length;
  return {
    total: count("total"),
    fresh: count("fresh"),
    priority: count("priority"),
    inProgress: count("inProgress"),
    done: count("done"),
    overdue: count("overdue"),
  };
}

/** The projects a figure counts, out of the ones in play. */
export function wallsByStat(
  rows: readonly WallBoardRow[],
  stat: WallStat,
  defs: WallStepDef[],
  now: Date,
): WallBoardRow[] {
  return rows.filter((r) => !r.archived_at && STAT_TEST[stat](r, defs, now));
}

/** The dealer a wall is filed under: its banner, or the yard when it has none. */
export function dealerOf(w: Pick<WallBoardRow, "parent_name" | "account_name">): string {
  return w.parent_name ?? w.account_name;
}

export interface WallFilter {
  region?: string;
  dealer?: string;
  ownerId?: string;
  /** Only the projects where the signed-in person is with an open step. */
  withMe?: boolean;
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
    if (f.ownerId && r.owner_id !== f.ownerId) return false;
    if (f.withMe && !r.with_me) return false;
    if (f.stepNo !== undefined && r.current_step_no !== f.stepNo) return false;
    if (!q) return true;
    return [r.account_name, r.parent_name, r.account_city, r.code, r.legacy_label].some((v) =>
      v?.toLowerCase().includes(q),
    );
  });
}

/** The orders the list can be put in (Andre, 8 Dec: by number, by last change, "and others"). */
export type WallSort = "priority" | "newest" | "oldest" | "changed" | "deadline" | "dealer" | "onStep";

export const WALL_SORTS: readonly { key: WallSort; label: string }[] = [
  { key: "priority", label: "Priority first" },
  { key: "newest", label: "Newest number" },
  { key: "oldest", label: "Oldest number" },
  { key: "changed", label: "Last change" },
  { key: "deadline", label: "Deadline" },
  { key: "dealer", label: "Dealer A–Z" },
  { key: "onStep", label: "Longest on the step" },
];

/**
 * The order a view of the list comes in. The NEW projects come newest first
 * (Alex, 10 Dec: one added today sat at the end of page 2, behind the ones
 * that have waited longest) unless the person chose an order themselves; every
 * other view keeps the order chosen.
 */
export function sortFor(stat: string, chosen: WallSort): WallSort {
  return stat === "fresh" && chosen === "priority" ? "newest" : chosen;
}

export function isWallSort(v: unknown): v is WallSort {
  return WALL_SORTS.some((s) => s.key === v);
}

/** "DW-024" is 24: codes are compared by their number, so DW-101 comes after DW-020. */
function codeNo(code: string): number {
  const n = Number(code.replace(/\D+/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * The list in the order asked. "priority" is the order it always had: priority
 * first, then the wall that has waited longest. In every order the finished
 * projects come last (newest finished first), and outside "priority" the
 * priority lifts nothing — its tag still shows. Ties fall to the older number.
 */
export function sortWalls(rows: WallBoardRow[], now: Date, sort: WallSort = "priority"): WallBoardRow[] {
  const onStep = (a: WallBoardRow, b: WallBoardRow) => (daysInStep(b, now) ?? -1) - (daysInStep(a, now) ?? -1);
  const byCode = (a: WallBoardRow, b: WallBoardRow) => codeNo(a.code) - codeNo(b.code);
  const open: Record<WallSort, (a: WallBoardRow, b: WallBoardRow) => number> = {
    priority: (a, b) => Number(b.priority) - Number(a.priority) || onStep(a, b),
    newest: (a, b) => byCode(b, a),
    oldest: byCode,
    changed: (a, b) => b.last_change_at.localeCompare(a.last_change_at),
    deadline: (a, b) => (a.target_deadline ?? "9999").localeCompare(b.target_deadline ?? "9999"),
    dealer: (a, b) => a.account_name.localeCompare(b.account_name, "en", { sensitivity: "base" }),
    onStep,
  };
  return [...rows].sort((a, b) => {
    if (a.completed_at || b.completed_at) {
      if (a.completed_at && b.completed_at) return b.completed_at.localeCompare(a.completed_at);
      return a.completed_at ? 1 : -1;
    }
    return open[sort](a, b) || byCode(a, b);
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
  // Its team, an admin, or whoever is with it on this project (with.ts).
  const mine = mineStep(access, def);
  if (wall.completed_at) {
    // A finished project is open for Installation alone (9 Dec): it is
    // completed, and passed on, when it happens.
    // It happens out of sight, so it is completed straight from waiting too;
    // and an admin may say there will be none by us.
    if (def.key === "installation" && !closed && mine) {
      return access.admin ? ["complete", "assign", "skip"] : ["complete", "assign"];
    }
    return access.admin && closed ? ["reopen"] : [];
  }
  if (closed) return access.admin ? ["reopen"] : [];
  const out: StepAction[] = [];
  if (step.status === "in_progress" && mine) out.push("complete");
  if (step.status === "pending" && access.admin) out.push("start");
  if (mine) out.push("assign");
  if (access.admin) out.push("skip");
  return out;
}

/**
 * The step that starts by itself when this one is closed, or null: the first
 * step after it that is not closed, when it is waiting and no step before it is
 * still open. The database's own rule (private.wall_advance), read here to say
 * beforehand who will be told.
 */
export function nextToStart(
  steps: readonly Pick<WallStep, "step_no" | "status">[],
  closing: number,
): number | null {
  const isClosed = (s: Pick<WallStep, "status">) => s.status === "completed" || s.status === "skipped";
  const next = steps
    .filter((s) => s.step_no > closing && !isClosed(s))
    .sort((a, b) => a.step_no - b.step_no)[0];
  if (!next || next.status !== "pending") return null;
  const openBefore = steps.some(
    (s) => s.step_no < next.step_no && s.step_no !== closing && s.status === "in_progress",
  );
  return openBefore ? null : next.step_no;
}

/** How a step is closed by whoever works it. */
export type ClosingAct = "complete" | "send" | "answer";

/**
 * THE FLOW OF 8 DEC: Dealer Approval closes by the dealer's ANSWER, and while
 * it is not closed Design & Rendering closes by being SENT for approval. Once
 * the dealer answered, or an admin skipped the asking, step 2 is completed
 * like any step (wall_step_action agrees, and refuses the rest).
 */
export function closingAct(
  def: Pick<WallStepDef, "key">,
  steps: readonly Pick<WallStep, "step_no" | "status">[],
  defs: readonly Pick<WallStepDef, "step_no" | "key">[],
): ClosingAct {
  if (def.key === "approval") return "answer";
  if (def.key === "renderings") {
    const no = defs.find((d) => d.key === "approval")?.step_no;
    const approval = steps.find((s) => s.step_no === no);
    if (approval && approval.status !== "completed" && approval.status !== "skipped") return "send";
  }
  return "complete";
}

/** Is Installation still to be done (waiting or under way)? False where there is no such step. */
export function installationOpen(
  steps: readonly { step_no?: number; no?: number; status: StepStatus }[],
  defs: readonly Pick<WallStepDef, "step_no" | "key">[],
): boolean {
  const no = defs.find((d) => d.key === "installation")?.step_no;
  const s = steps.find((x) => (x.step_no ?? x.no) === no);
  return !!s && s.status !== "completed" && s.status !== "skipped";
}

/**
 * Only an admin finishes a wall, once every step BUT INSTALLATION is closed
 * (9 Dec): Installation is optional — it may be waiting or under way, and is
 * said when it is known (wall_finish agrees).
 */
export function canFinish(
  wall: Lifecycle,
  steps: WallStep[],
  access: WallAccess,
  defs: readonly Pick<WallStepDef, "step_no" | "key">[] = [],
): boolean {
  return access.admin && !wall.archived_at && !wall.completed_at && readyToFinish(steps, defs);
}

/** Every step but Installation is closed: the project can be finished. The same for the page and the list. */
export function readyToFinish(
  steps: readonly { step_no?: number; no?: number; status: StepStatus }[],
  defs: readonly Pick<WallStepDef, "step_no" | "key">[],
): boolean {
  const installNo = defs.find((d) => d.key === "installation")?.step_no;
  return (
    steps.length > 0 &&
    steps.every((s) => (s.step_no ?? s.no) === installNo || s.status === "completed" || s.status === "skipped")
  );
}

/** The general fields are step 1's: its team, an admin, or whoever is with step
 *  1 of this project — while the wall is open. A finished or archived wall
 *  takes no edit (wall_update refuses it). */
export function canEditGeneral(access: WallAccess, defs: WallStepDef[], wall: Lifecycle): boolean {
  const first = defs.find((d) => d.step_no === 1);
  return first !== undefined && mineStep(access, first) && !wall.archived_at && !wall.completed_at;
}

/** Step 1 is the Sales team's, so starting a wall and its general fields are too. */
export function canStartWall(access: WallAccess, defs: WallStepDef[]): boolean {
  if (!access.member) return false;
  const first = defs.find((d) => d.step_no === 1);
  return access.admin || (first !== undefined && access.teamIds.includes(first.team_id));
}

/**
 * What the rail writes under a step: a dash before it starts, the days it has
 * been open, the days it took. A step completed with no start on record (a
 * wall brought over from the prototype) shows the tick alone — the prototype
 * never recorded how long it took, and "0d" would be a number nobody measured.
 */
export function railFigure(
  status: StepStatus,
  startedAt: string | null,
  finishedAt: string | null,
  now: Date,
): string {
  if (status === "pending") return "—";
  const mark = status === "completed" ? "✓" : "●";
  if (!startedAt) return status === "completed" ? mark : `${mark} 0d`;
  const end = finishedAt ? Date.parse(finishedAt) : now.getTime();
  return `${mark} ${Math.max(0, Math.floor((end - Date.parse(startedAt)) / DAY))}d`;
}

/**
 * The Archived chip is a VIEW, not an addition (Andre, 3 Dec): on, the list is
 * the archive and nothing else; off, the walls in play.
 */
export function wallsInView<T extends Pick<WallBoardRow, "archived_at">>(
  rows: readonly T[],
  archivedView: boolean,
): T[] {
  return rows.filter((r) => (archivedView ? !!r.archived_at : !r.archived_at));
}

/** What an empty list says, so that "none yet" is never mistaken for "hidden by a filter". */
export function emptyListNote(a: {
  rows: readonly Pick<WallBoardRow, "archived_at">[];
  live: readonly Pick<WallBoardRow, "priority">[];
  archivedView: boolean;
  priorityOnly: boolean;
}): string {
  if (a.archivedView) {
    return a.live.length === 0
      ? "No archived project for now."
      : "No archived project matches these filters.";
  }
  if (a.rows.length === 0) return "No display wall yet.";
  if (a.priorityOnly && a.live.every((r) => !r.priority)) return "No wall is marked as priority.";
  return "No wall matches these filters.";
}

export interface DeadlineStanding {
  state: "none" | "ahead" | "today" | "late" | "closed";
  /** "in 4 days", "tomorrow", "today", "3 days late"; empty when there is nothing to count. */
  note: string;
}

/**
 * THE DEADLINE SET WHEN THE PROJECT WAS OPENED, read against today (Andre, 3
 * Dec: it must stay in sight on every step, not only in step 1's fields). A
 * bare date is a whole day on the reader's own calendar, as isOverdue reads it.
 */
export function deadlineStanding(deadline: string | null, now: Date, closed: boolean): DeadlineStanding {
  if (!deadline) return { state: "none", note: "" };
  if (closed) return { state: "closed", note: "" };
  const [y, m, d] = deadline.slice(0, 10).split("-").map(Number);
  const due = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((due - today) / DAY);
  if (days === 0) return { state: "today", note: "today" };
  if (days > 0) return { state: "ahead", note: days === 1 ? "tomorrow" : `in ${days} days` };
  return { state: "late", note: days === -1 ? "1 day late" : `${-days} days late` };
}
