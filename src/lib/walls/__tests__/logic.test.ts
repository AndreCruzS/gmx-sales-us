import { describe, expect, it } from "vitest";
import {
  canEditGeneral,
  canFinish,
  canStartWall,
  closingAct,
  daysInStep,
  deadlineStanding,
  filterWalls,
  installationOpen,
  isNewWall,
  isOverdue,
  emptyListNote,
  kpis,
  nextToStart,
  railFigure,
  readyToFinish,
  sortFor,
  sortWalls,
  stepActions,
  wallState,
  wallsByStat,
  wallsInView,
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
    owner_id: "m-deon",
    current_step_no: 3,
    current_step_started_at: daysAgo(4),
    current_people: [],
    current_step_due: null,
    steps: [],
    with_me: false,
    last_change_at: daysAgo(4),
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
  people: [],
  started_at: daysAgo(4),
  finished_at: null,
  finished_by: null,
  skip_reason: null,
  due_date: null,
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
  it("is late by the step's own date once that has passed, whatever the stopwatch says", () => {
    expect(isOverdue(row({ current_step_started_at: daysAgo(2), current_step_due: "2026-12-09" }), DEFS, NOW)).toBe(
      true,
    );
  });
  it("is on time until the step's own date, even past the SLA: the team said when", () => {
    expect(isOverdue(row({ current_step_started_at: daysAgo(30), current_step_due: "2026-12-10" }), DEFS, NOW)).toBe(
      false,
    );
    expect(isOverdue(row({ current_step_started_at: daysAgo(30), current_step_due: "2026-12-20" }), DEFS, NOW)).toBe(
      false,
    );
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
    expect(k).toEqual({ total: 5, fresh: 0, priority: 1, inProgress: 3, done: 2, overdue: 1 });
    expect(k.fresh + k.done + k.inProgress).toBe(k.total);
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
      owner_id: "m-peca",
      current_step_no: 5,
      priority: true,
      with_me: true,
    }),
  ];
  const ids = (r: WallBoardRow[]) => r.map((x) => x.id);
  it("by region", () => expect(ids(filterWalls(rows, { region: "Northeast" }))).toEqual(["b"]));
  it("by dealer: the banner, or the yard itself when it has none", () => {
    expect(ids(filterWalls(rows, { dealer: "Ganahl Lumber" }))).toEqual(["a"]);
    expect(ids(filterWalls(rows, { dealer: "Dykes Lumber Brooklyn" }))).toEqual(["b"]);
  });
  it("by owner", () => expect(ids(filterWalls(rows, { ownerId: "m-deon" }))).toEqual(["a"]));
  it("with me: the projects where the person is with an open step", () => {
    expect(ids(filterWalls(rows, { withMe: true }))).toEqual(["b"]);
    expect(ids(filterWalls(rows, { withMe: false }))).toEqual(["a", "b"]);
  });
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

  // Six projects: two finished, one priority, a tie on the deadline, codes out of order.
  const six = [
    row({ id: "d1", code: "DW-003", completed_at: daysAgo(9), current_step_no: null, last_change_at: daysAgo(9), account_name: "Zed Lumber" }),
    row({ id: "p", code: "DW-012", priority: true, target_deadline: "2026-12-20", current_step_started_at: daysAgo(2), last_change_at: daysAgo(2), account_name: "Meeks Vacaville" }),
    row({ id: "a", code: "DW-101", target_deadline: "2026-12-15", current_step_started_at: daysAgo(30), last_change_at: daysAgo(1), account_name: "alpine Yard" }),
    row({ id: "b", code: "DW-009", target_deadline: null, current_step_started_at: daysAgo(5), last_change_at: daysAgo(12), account_name: "Boise Yard" }),
    row({ id: "c", code: "DW-020", target_deadline: "2026-12-15", current_step_started_at: null, last_change_at: daysAgo(3), account_name: "Castle Rock" }),
    row({ id: "d2", code: "DW-050", completed_at: daysAgo(1), current_step_no: null, last_change_at: daysAgo(1), account_name: "Able Lumber" }),
  ];
  const order = (sort: Parameters<typeof sortWalls>[2]) => sortWalls(six, NOW, sort).map((r) => r.id);

  it("priority first is the order when none is asked", () => {
    expect(sortWalls(six, NOW).map((r) => r.id)).toEqual(order("priority"));
    expect(order("priority")).toEqual(["p", "a", "b", "c", "d2", "d1"]);
  });
  it("newest number: the highest code first, by its number and not its letters", () => {
    expect(order("newest")).toEqual(["a", "c", "p", "b", "d2", "d1"]);
  });
  it("oldest number: the order they arrived", () => {
    expect(order("oldest")).toEqual(["b", "p", "c", "a", "d2", "d1"]);
  });
  it("last change: the most recent movement first", () => {
    expect(order("changed")).toEqual(["a", "p", "c", "b", "d2", "d1"]);
  });
  it("deadline: the nearest first, a tie by the older number, none last", () => {
    expect(order("deadline")).toEqual(["c", "a", "p", "b", "d2", "d1"]);
  });
  it("dealer: by the yard's name, whatever its capitals", () => {
    expect(order("dealer")).toEqual(["a", "b", "c", "p", "d2", "d1"]);
  });
  it("longest on the step: most days first, a step not started last", () => {
    expect(order("onStep")).toEqual(["a", "b", "p", "c", "d2", "d1"]);
  });
  it("finished projects are last in every order, the newest finished first, and the priority lifts nothing outside its own", () => {
    for (const s of ["newest", "oldest", "changed", "deadline", "dealer", "onStep"] as const) {
      expect(order(s).slice(4).sort()).toEqual(["d1", "d2"]);
    }
    expect(order("newest")[0]).not.toBe("p");
  });
  it("leaves the rows it was given as they were", () => {
    const before = six.map((r) => r.id);
    sortWalls(six, NOW, "dealer");
    expect(six.map((r) => r.id)).toEqual(before);
  });
});

describe("stepActions for somebody with the step", () => {
  const def = DEFS[2];
  const wall = { archived_at: null, completed_at: null };
  it("completes it and passes it on, and does not skip, start or reopen", () => {
    const mine = access({ stepNos: [3] });
    expect(stepActions(step({}), def, mine, wall)).toEqual(["complete", "assign"]);
    expect(stepActions(step({ status: "pending" }), def, mine, wall)).toEqual(["assign"]);
    expect(stepActions(step({ status: "completed" }), def, mine, wall)).toEqual([]);
  });
  it("is nothing on a step the person is not with", () => {
    expect(stepActions(step({}), def, access({ stepNos: [5] }), wall)).toEqual([]);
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
    // … and whoever is with step 1 of this project, and nobody with another step.
    expect(canEditGeneral(access({ stepNos: [1] }), DEFS, open)).toBe(true);
    expect(canEditGeneral(access({ stepNos: [3] }), DEFS, open)).toBe(false);
    expect(canEditGeneral(access({ admin: true }), DEFS, { ...open, completed_at: daysAgo(1) })).toBe(false);
    expect(canEditGeneral(access({ admin: true }), DEFS, { ...open, archived_at: daysAgo(1) })).toBe(false);
  });
  it("the team of step 1 and admins start walls", () => {
    expect(canStartWall(access({ teamIds: ["team-1"] }), DEFS)).toBe(true);
    expect(canStartWall(access({ admin: true }), DEFS)).toBe(true);
    expect(canStartWall(access({ teamIds: ["team-3"] }), DEFS)).toBe(false);
  });
});

describe("railFigure", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  it("a step not started shows a dash", () => {
    expect(railFigure("pending", null, null, now)).toBe("—");
  });
  it("a step in progress counts its days up to now", () => {
    expect(railFigure("in_progress", "2026-12-01T12:00:00Z", null, now)).toBe("● 2d");
  });
  it("a completed step shows how long it took", () => {
    expect(railFigure("completed", "2026-11-20T12:00:00Z", "2026-11-25T12:00:00Z", now)).toBe("✓ 5d");
  });
  it("a completed step with no start on record shows the tick alone, never an invented 0d", () => {
    expect(railFigure("completed", null, "2026-11-25T12:00:00Z", now)).toBe("✓");
  });
});

describe("the Archived view", () => {
  const rows = [
    row({ id: "a" }),
    row({ id: "b", archived_at: "2026-11-30T12:00:00Z" }),
    row({ id: "c", priority: true }),
  ];
  it("off: the walls in play, none of the archived", () => {
    expect(wallsInView(rows, false).map((r) => r.id)).toEqual(["a", "c"]);
  });
  it("on: the archived walls and nothing else", () => {
    expect(wallsInView(rows, true).map((r) => r.id)).toEqual(["b"]);
  });
  it("says there is none yet when nothing was ever archived", () => {
    const live = wallsInView([rows[0]], true);
    expect(emptyListNote({ rows: [rows[0]], live, archivedView: true, priorityOnly: false })).toBe(
      "No archived project for now.",
    );
  });
  it("tells an empty archive from filters that hide what is in it", () => {
    const live = wallsInView(rows, true);
    expect(emptyListNote({ rows, live, archivedView: true, priorityOnly: false })).toBe(
      "No archived project matches these filters.",
    );
  });
  it("keeps the other three notes as they were", () => {
    expect(emptyListNote({ rows: [], live: [], archivedView: false, priorityOnly: false })).toBe(
      "No display wall yet.",
    );
    const noPrio = [rows[0]];
    expect(emptyListNote({ rows: noPrio, live: noPrio, archivedView: false, priorityOnly: true })).toBe(
      "No wall is marked as priority.",
    );
    expect(emptyListNote({ rows, live: wallsInView(rows, false), archivedView: false, priorityOnly: false })).toBe(
      "No wall matches these filters.",
    );
  });
});

describe("a new project", () => {
  // DEFS starts at step 1; a wall is new for as long as it has not left it.
  const first = Math.min(...DEFS.map((d) => d.step_no));
  it("is new while it stands on the very first step", () => {
    expect(isNewWall(row({ current_step_no: first }), DEFS)).toBe(true);
  });
  describe("on Design & Rendering", () => {
    const defs = DEFS.map((d) => (d.step_no === 2 ? { ...d, key: "renderings" } : d));
    const on = (over: Partial<WallBoardRow>) => row({ current_step_no: 2, ...over });
    it("is still new while nobody is with the step", () => {
      expect(isNewWall(on({}), defs)).toBe(true);
    });
    it("is in progress, not new, from the first name put there", () => {
      const rows = [on({ id: "untouched" }), on({ id: "taken", current_people: ["m-alex"] })];
      expect(wallsByStat(rows, "fresh", defs, NOW).map((r) => r.id)).toEqual(["untouched"]);
      expect(wallsByStat(rows, "inProgress", defs, NOW).map((r) => r.id)).toEqual(["taken"]);
    });
    it("is not new further on, with nobody on the step", () => {
      expect(isNewWall(row({ current_step_no: 3 }), defs)).toBe(false);
    });
  });
  it("is not new on any other step it moves to", () => {
    expect(isNewWall(row({ current_step_no: first + 1 }), DEFS)).toBe(false);
  });
  it("is not new once finished, archived, or waiting only to be finished", () => {
    expect(isNewWall(row({ current_step_no: first, completed_at: daysAgo(1) }), DEFS)).toBe(false);
    expect(isNewWall(row({ current_step_no: first, archived_at: daysAgo(1) }), DEFS)).toBe(false);
    expect(isNewWall(row({ current_step_no: null }), DEFS)).toBe(false);
  });
  it("goes by the lowest step number, never by a step's name", () => {
    const defs = DEFS.map((d) => ({ ...d, step_no: d.step_no + 10, name: "Renamed" }));
    expect(isNewWall(row({ current_step_no: first + 10 }), defs)).toBe(true);
    expect(isNewWall(row({ current_step_no: first }), defs)).toBe(false);
  });
  it("is counted on the line of figures", () => {
    const rows = [
      row({ id: "a", current_step_no: first }),
      row({ id: "b", current_step_no: first, priority: true }),
      row({ id: "c", current_step_no: first + 1 }),
      row({ id: "d", current_step_no: first, archived_at: daysAgo(1) }),
    ];
    expect(kpis(rows, DEFS, NOW).fresh).toBe(2);
  });
});

describe("a figure pressed is a filter", () => {
  const rows = [
    row({ id: "new", current_step_no: 1, current_step_started_at: daysAgo(1) }),
    row({ id: "prio", priority: true }),
    row({ id: "late", current_step_started_at: daysAgo(20) }),
    row({ id: "done", completed_at: daysAgo(3), current_step_no: null }),
    row({ id: "done-prio", priority: true, completed_at: daysAgo(9), current_step_no: null }),
  ];
  const ids = (stat: Parameters<typeof wallsByStat>[1]) =>
    wallsByStat(rows, stat, DEFS, NOW).map((r) => r.id);
  it("Total narrows nothing", () => {
    expect(ids("total")).toEqual(["new", "prio", "late", "done", "done-prio"]);
  });
  it("each figure keeps the projects it counts", () => {
    expect(ids("fresh")).toEqual(["new"]);
    expect(ids("priority")).toEqual(["prio"]);
    expect(ids("inProgress")).toEqual(["prio", "late"]);
    expect(ids("done")).toEqual(["done", "done-prio"]);
    expect(ids("overdue")).toEqual(["late"]);
  });
  it("never shows a different number of projects than the figure says", () => {
    const k = kpis(rows, DEFS, NOW);
    for (const stat of ["total", "fresh", "priority", "inProgress", "done", "overdue"] as const) {
      expect(ids(stat)).toHaveLength(k[stat]);
    }
  });
});

describe("the deadline set at the start", () => {
  // read on the reader's own calendar, as isOverdue reads it
  const now = new Date(2026, 11, 3, 15, 0, 0);
  it("says how far ahead it is", () => {
    expect(deadlineStanding("2026-12-07", now, false)).toEqual({ state: "ahead", note: "in 4 days" });
    expect(deadlineStanding("2026-12-04", now, false)).toEqual({ state: "ahead", note: "tomorrow" });
  });
  it("is today on its own day, not late", () => {
    expect(deadlineStanding("2026-12-03", now, false)).toEqual({ state: "today", note: "today" });
  });
  it("says how late once the day is over", () => {
    expect(deadlineStanding("2026-12-02", now, false)).toEqual({ state: "late", note: "1 day late" });
    expect(deadlineStanding("2026-11-30", now, false)).toEqual({ state: "late", note: "3 days late" });
  });
  it("a finished or archived project keeps the date and stops counting", () => {
    expect(deadlineStanding("2026-11-30", now, true)).toEqual({ state: "closed", note: "" });
  });
  it("none was set", () => {
    expect(deadlineStanding(null, now, false)).toEqual({ state: "none", note: "" });
  });
});

describe("nextToStart — the step that starts by itself when one is closed", () => {
  const st = (plan: string) =>
    plan.split("").map((c, i) => ({
      step_no: i + 1,
      status: ({ C: "completed", S: "skipped", I: "in_progress", P: "pending" } as const)[c as "C" | "S" | "I" | "P"],
    }));
  it("is the next one when it waits", () => expect(nextToStart(st("CIPPP"), 2)).toBe(3));
  it("jumps the steps already closed", () => expect(nextToStart(st("CISSP"), 2)).toBe(5));
  it("is nothing when the next unclosed step is already open", () => expect(nextToStart(st("CIIPP"), 2)).toBeNull());
  it("is nothing while a step before it is still open", () => {
    // 3 open, an admin skips 4 further on: 5 waits for 3.
    expect(nextToStart(st("CCIPP"), 4)).toBeNull();
    // 4 and 5 open: closing 5 first starts nothing, then closing 4 starts 6.
    expect(nextToStart(st("CCCIIP"), 5)).toBeNull();
    expect(nextToStart(st("CCCICP"), 4)).toBe(6);
  });
  it("is nothing after the last step", () => expect(nextToStart(st("CCI"), 3)).toBeNull());
});

describe("finishing with Installation still open (9 Dec)", () => {
  const defs9: WallStepDef[] = [
    ...DEFS,
    { step_no: 9, key: "installation", name: "Installation", team_id: "team-9", sla_days: 14 },
  ];
  const plan = (s: string) =>
    s.split("").map((c, i) =>
      step({
        step_no: i + 1,
        status: ({ C: "completed", S: "skipped", I: "in_progress", P: "pending" } as const)[c as "C" | "S" | "I" | "P"],
      }),
    );
  const open = { archived_at: null, completed_at: null };
  const done = { archived_at: null, completed_at: daysAgo(1) };

  it("an admin finishes once every step but Installation is closed", () => {
    expect(canFinish(open, plan("CCCSCCCCI"), access({ admin: true }), defs9)).toBe(true);
    expect(canFinish(open, plan("CCCSCCCCP"), access({ admin: true }), defs9)).toBe(true);
    expect(canFinish(open, plan("CCCSCCCCC"), access({ admin: true }), defs9)).toBe(true);
  });
  it("not with another step open, and not somebody who is no admin", () => {
    expect(canFinish(open, plan("CCCSCCCIP"), access({ admin: true }), defs9)).toBe(false);
    expect(canFinish(open, plan("CCCSCCCCI"), access({ teamIds: ["team-9"] }), defs9)).toBe(false);
  });
  it("readyToFinish is the same for the page and the list, whoever looks", () => {
    expect(readyToFinish(plan("CCCSCCCCI"), defs9)).toBe(true);
    expect(readyToFinish(plan("CCCSCCCCC"), defs9)).toBe(true);
    expect(readyToFinish(plan("CCCSCCCIP"), defs9)).toBe(false);
    expect(readyToFinish([], defs9)).toBe(false);
  });
  it("installationOpen says whether it still is", () => {
    expect(installationOpen(plan("CCCSCCCCI"), defs9)).toBe(true);
    expect(installationOpen(plan("CCCSCCCCP"), defs9)).toBe(true);
    expect(installationOpen(plan("CCCSCCCCC"), defs9)).toBe(false);
    expect(installationOpen(plan("CCCSCCCCS"), defs9)).toBe(false);
    expect(installationOpen(plan("CCC"), DEFS)).toBe(false);
  });
  it("on the finished project Installation is still completed and passed on by who may work it", () => {
    const inst = defs9[8];
    const s = step({ step_no: 9, status: "in_progress" });
    expect(stepActions(s, inst, access({ teamIds: ["team-9"] }), done)).toEqual(["complete", "assign"]);
    // It happened out of sight: nobody "started" it here, and it is completed all the same.
    expect(stepActions(step({ step_no: 9, status: "pending" }), inst, access({ stepNos: [9] }), done)).toEqual([
      "complete",
      "assign",
    ]);
    // An admin may also say there will be none by us.
    expect(stepActions(s, inst, access({ admin: true }), done)).toEqual(["complete", "assign", "skip"]);
    expect(stepActions(s, inst, access({ teamIds: ["team-3"] }), done)).toEqual([]);
    // Any other step of a finished project takes nothing but an admin's reopening.
    expect(stepActions(step({ step_no: 3, status: "in_progress" }), DEFS[2], access({ admin: true }), done)).toEqual([]);
    expect(stepActions(step({ step_no: 9, status: "completed" }), inst, access({ admin: true }), done)).toEqual(["reopen"]);
  });
});

describe("closingAct — how each step is closed by whoever works it (the flow of 8 Dec)", () => {
  const defs = [
    { step_no: 1, key: "general" },
    { step_no: 2, key: "renderings" },
    { step_no: 3, key: "approval" },
    { step_no: 4, key: "marketing" },
  ];
  const steps = (two: WallStep["status"], three: WallStep["status"]) => [
    { step_no: 1, status: "completed" as const },
    { step_no: 2, status: two },
    { step_no: 3, status: three },
    { step_no: 4, status: "pending" as const },
  ];
  it("Design & Rendering is sent for approval while the dealer has not answered", () => {
    expect(closingAct(defs[1], steps("in_progress", "pending"), defs)).toBe("send");
    expect(closingAct(defs[1], steps("in_progress", "in_progress"), defs)).toBe("send");
  });
  it("and is completed like any step once Dealer Approval is closed", () => {
    expect(closingAct(defs[1], steps("in_progress", "completed"), defs)).toBe("complete");
    expect(closingAct(defs[1], steps("in_progress", "skipped"), defs)).toBe("complete");
  });
  it("Dealer Approval closes by the dealer's answer", () => {
    expect(closingAct(defs[2], steps("completed", "in_progress"), defs)).toBe("answer");
  });
  it("every other step is completed", () => {
    expect(closingAct(defs[0], steps("pending", "pending"), defs)).toBe("complete");
    expect(closingAct(defs[3], steps("completed", "completed"), defs)).toBe("complete");
  });
  it("an organisation with no approval step completes its renderings", () => {
    const two = defs.filter((d) => d.key !== "approval");
    expect(closingAct(two[1], steps("in_progress", "pending"), two)).toBe("complete");
  });
});

describe("sortFor — the order a view of the list comes in", () => {
  it("shows the new projects newest first, unless another order was chosen", () => {
    expect(sortFor("fresh", "priority")).toBe("newest");
    expect(sortFor("fresh", "dealer")).toBe("dealer");
  });

  it("leaves every other view in the order chosen", () => {
    expect(sortFor("total", "priority")).toBe("priority");
    expect(sortFor("overdue", "changed")).toBe("changed");
  });
});

