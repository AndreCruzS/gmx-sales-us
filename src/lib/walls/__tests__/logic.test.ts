import { describe, expect, it } from "vitest";
import {
  canEditGeneral,
  canFinish,
  canStartWall,
  daysInStep,
  filterWalls,
  isOverdue,
  kpis,
  sortWalls,
  stepActions,
  wallState,
} from "../logic";
import type { WallAccess, WallBoardRow, WallStep, WallStepDef } from "../types";

const NOW = new Date("2026-12-10T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

const DEFS: WallStepDef[] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
  step_no: n,
  key: `s${n}`,
  name: `Step ${n}`,
  team_id: `team-${n}`,
  sla_days: 14,
}));

function row(over: Partial<WallBoardRow>): WallBoardRow {
  return {
    id: "w1",
    code: "DW-001",
    legacy_label: null,
    priority: false,
    archived_at: null,
    completed_at: null,
    target_deadline: null,
    created_at: daysAgo(30),
    account_id: "a1",
    account_name: "Ganahl Anaheim",
    account_city: "Anaheim",
    account_state: "CA",
    parent_name: "Ganahl Lumber",
    region: "Southern California",
    sales_rep_id: "m-deon",
    current_step_no: 3,
    current_step_started_at: daysAgo(4),
    current_assignee_id: null,
    steps: [],
    ...over,
  };
}

const access = (over: Partial<WallAccess>): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: true,
  membershipId: "m-me",
  teamIds: [],
  ...over,
});

const step = (over: Partial<WallStep>): WallStep => ({
  step_no: 3,
  status: "in_progress",
  assignee_id: null,
  started_at: daysAgo(4),
  finished_at: null,
  finished_by: null,
  skip_reason: null,
  ...over,
});

describe("wallState", () => {
  it("reads archived before anything else", () => {
    expect(wallState(row({ archived_at: daysAgo(1), completed_at: daysAgo(2) }))).toBe("archived");
  });
  it("is done once an admin finished it", () => {
    expect(wallState(row({ completed_at: daysAgo(2), current_step_no: null }))).toBe("done");
  });
  it("is ready when every step is closed and nobody finished it yet", () => {
    expect(wallState(row({ current_step_no: null, current_step_started_at: null }))).toBe("ready");
  });
  it("is open otherwise", () => {
    expect(wallState(row({}))).toBe("open");
  });
});

describe("daysInStep", () => {
  it("counts whole days since the current step started", () => {
    expect(daysInStep(row({}), NOW)).toBe(4);
  });
  it("is null when the current step has not started (nothing in progress)", () => {
    expect(daysInStep(row({ current_step_started_at: null }), NOW)).toBeNull();
  });
});

describe("isOverdue", () => {
  it("is overdue past the step SLA", () => {
    expect(isOverdue(row({ current_step_started_at: daysAgo(15) }), DEFS, NOW)).toBe(true);
  });
  it("is not overdue on the last day of the SLA", () => {
    expect(isOverdue(row({ current_step_started_at: daysAgo(14) }), DEFS, NOW)).toBe(false);
  });
  it("is overdue once the target deadline has passed", () => {
    expect(isOverdue(row({ target_deadline: "2026-12-09" }), DEFS, NOW)).toBe(true);
  });
  it("is not overdue on the day of the deadline", () => {
    expect(isOverdue(row({ target_deadline: "2026-12-10" }), DEFS, NOW)).toBe(false);
  });
  it("a finished or archived wall is never overdue", () => {
    const late = { current_step_started_at: daysAgo(99), target_deadline: "2026-01-01" };
    expect(isOverdue(row({ ...late, completed_at: daysAgo(1) }), DEFS, NOW)).toBe(false);
    expect(isOverdue(row({ ...late, archived_at: daysAgo(1) }), DEFS, NOW)).toBe(false);
  });
});

describe("kpis", () => {
  const rows = [
    row({ id: "a", priority: true }),
    row({ id: "b", current_step_started_at: daysAgo(20) }),
    row({ id: "c", completed_at: daysAgo(3), current_step_no: null }),
    row({ id: "d", current_step_no: null, current_step_started_at: null }),
    row({ id: "e", archived_at: daysAgo(1) }),
    row({ id: "f", priority: true, completed_at: daysAgo(9), current_step_no: null }),
  ];
  it("leaves archived walls out and splits the rest into done and in progress", () => {
    const k = kpis(rows, DEFS, NOW);
    // "f" is a priority wall that is finished: it counts as done, and no longer
    // as a priority to chase (the sidebar's count says the same).
    expect(k).toEqual({ total: 5, priority: 1, inProgress: 3, done: 2, overdue: 1 });
    expect(k.done + k.inProgress).toBe(k.total);
  });
});

describe("filterWalls", () => {
  const rows = [
    row({ id: "a" }),
    row({
      id: "b",
      code: "DW-020",
      legacy_label: "Display Wall #020",
      account_name: "Dykes Lumber Brooklyn",
      account_city: "Brooklyn",
      parent_name: null,
      region: "Northeast",
      sales_rep_id: "m-peca",
      current_step_no: 5,
      priority: true,
    }),
  ];
  const ids = (r: WallBoardRow[]) => r.map((x) => x.id);
  it("by region", () => expect(ids(filterWalls(rows, { region: "Northeast" }))).toEqual(["b"]));
  it("by dealer: the banner, or the yard itself when it has none", () => {
    expect(ids(filterWalls(rows, { dealer: "Ganahl Lumber" }))).toEqual(["a"]);
    expect(ids(filterWalls(rows, { dealer: "Dykes Lumber Brooklyn" }))).toEqual(["b"]);
  });
  it("by rep", () => expect(ids(filterWalls(rows, { repId: "m-deon" }))).toEqual(["a"]));
  it("by step", () => expect(ids(filterWalls(rows, { stepNo: 5 }))).toEqual(["b"]));
  it("priority only", () => expect(ids(filterWalls(rows, { priorityOnly: true }))).toEqual(["b"]));
  it("by text over the yard, the town, the code and the old label, any case", () => {
    expect(ids(filterWalls(rows, { q: "anaheim" }))).toEqual(["a"]);
    expect(ids(filterWalls(rows, { q: "dw-020" }))).toEqual(["b"]);
    expect(ids(filterWalls(rows, { q: "#020" }))).toEqual(["b"]);
    expect(ids(filterWalls(rows, { q: "  " }))).toEqual(["a", "b"]);
  });
});

describe("sortWalls", () => {
  it("priority first, then the longest on its step, finished walls last", () => {
    const rows = [
      row({ id: "done", completed_at: daysAgo(1), current_step_no: null }),
      row({ id: "fresh", current_step_started_at: daysAgo(1) }),
      row({ id: "stale", current_step_started_at: daysAgo(20) }),
      row({ id: "prio", priority: true, current_step_started_at: daysAgo(2) }),
    ];
    expect(sortWalls(rows, NOW).map((r) => r.id)).toEqual(["prio", "stale", "fresh", "done"]);
  });
});

describe("stepActions", () => {
  const def = DEFS[2];
  const wall = { archived_at: null, completed_at: null };
  it("the team of the step completes and assigns a step in progress", () => {
    expect(stepActions(step({}), def, access({ teamIds: ["team-3"] }), wall)).toEqual(["complete", "assign"]);
  });
  it("another team gets nothing", () => {
    expect(stepActions(step({}), def, access({ teamIds: ["team-5"] }), wall)).toEqual([]);
  });
  it("an admin also skips a step in progress", () => {
    expect(stepActions(step({}), def, access({ admin: true }), wall)).toEqual(["complete", "assign", "skip"]);
  });
  it("a pending step: the team assigns, an admin starts or skips it", () => {
    const s = step({ status: "pending", started_at: null });
    expect(stepActions(s, def, access({ teamIds: ["team-3"] }), wall)).toEqual(["assign"]);
    expect(stepActions(s, def, access({ admin: true }), wall)).toEqual(["start", "assign", "skip"]);
  });
  it("a closed step: only an admin reopens it", () => {
    const s = step({ status: "completed", finished_at: daysAgo(1) });
    expect(stepActions(s, def, access({ teamIds: ["team-3"] }), wall)).toEqual([]);
    expect(stepActions(s, def, access({ admin: true }), wall)).toEqual(["reopen"]);
    expect(stepActions(step({ status: "skipped" }), def, access({ admin: true }), wall)).toEqual(["reopen"]);
  });
  it("a finished wall offers an admin nothing but reopening a closed step", () => {
    const done = { archived_at: null, completed_at: daysAgo(1) };
    expect(stepActions(step({ status: "completed" }), def, access({ admin: true }), done)).toEqual(["reopen"]);
    expect(stepActions(step({}), def, access({ admin: true }), done)).toEqual([]);
  });
  it("an archived wall offers nothing", () => {
    const arch = { archived_at: daysAgo(1), completed_at: null };
    expect(stepActions(step({}), def, access({ admin: true }), arch)).toEqual([]);
  });
  it("someone outside the module gets nothing", () => {
    expect(stepActions(step({}), def, access({ member: false, admin: true }), wall)).toEqual([]);
  });
});

describe("canFinish / canStartWall", () => {
  const closed = [step({ status: "completed" }), step({ step_no: 4, status: "skipped" })];
  it("an admin finishes a wall whose steps are all closed", () => {
    expect(canFinish({ archived_at: null, completed_at: null }, closed, access({ admin: true }))).toBe(true);
  });
  it("not with a step open, not twice, not archived, not a team member", () => {
    const open = [...closed, step({ step_no: 5 })];
    expect(canFinish({ archived_at: null, completed_at: null }, open, access({ admin: true }))).toBe(false);
    expect(canFinish({ archived_at: null, completed_at: daysAgo(1) }, closed, access({ admin: true }))).toBe(false);
    expect(canFinish({ archived_at: daysAgo(1), completed_at: null }, closed, access({ admin: true }))).toBe(false);
    expect(canFinish({ archived_at: null, completed_at: null }, closed, access({ teamIds: ["team-8"] }))).toBe(false);
  });
  it("the general fields are the Sales team's and the admins', while the wall is open", () => {
    const open = { archived_at: null, completed_at: null };
    expect(canEditGeneral(access({ teamIds: ["team-1"] }), DEFS, open)).toBe(true);
    expect(canEditGeneral(access({ admin: true }), DEFS, open)).toBe(true);
    expect(canEditGeneral(access({ teamIds: ["team-3"] }), DEFS, open)).toBe(false);
    expect(canEditGeneral(access({ admin: true }), DEFS, { ...open, completed_at: daysAgo(1) })).toBe(false);
    expect(canEditGeneral(access({ admin: true }), DEFS, { ...open, archived_at: daysAgo(1) })).toBe(false);
  });
  it("the team of step 1 and admins start walls", () => {
    expect(canStartWall(access({ teamIds: ["team-1"] }), DEFS)).toBe(true);
    expect(canStartWall(access({ admin: true }), DEFS)).toBe(true);
    expect(canStartWall(access({ teamIds: ["team-3"] }), DEFS)).toBe(false);
  });
});
