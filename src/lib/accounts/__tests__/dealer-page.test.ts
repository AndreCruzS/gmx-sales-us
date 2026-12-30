import { describe, expect, it } from "vitest";
import { dealerRows, type DealerReads } from "@/lib/openings/dealer-list";
import type { FileMonth, RecordedOrder } from "@/lib/openings/orders";
import type { BoardDealer } from "@/lib/openings/types";
import { bookRows } from "../book";
import { standingOf, wallBrief, type WallBrief, type WallRow } from "../standing";
import { eventDay, inTimeline, timelineOf, type TimelineSources } from "../timeline";

const now = new Date(2026, 11, 29, 12);
const NAMES = new Map([[1, "General & Intake"], [2, "Design & Rendering"], [3, "Dealer Approval"]]);

function reads(over: Partial<DealerReads> = {}, acc: Record<string, unknown> = {}): DealerReads {
  return {
    accounts: [{ id: "a", name: "Dykes", city: "Brooklyn", owner_id: "rep", created_at: "2026-01-01T00:00:00Z", has_display_wall: false, display_last_verified_at: null, ...acc }],
    purchases: new Map(),
    lastSeen: new Map(),
    lastDone: new Map(),
    today: "2026-12-29",
    ...over,
  };
}
function figures(r: DealerReads, wall?: WallBrief | null, mine?: ReadonlySet<string>) {
  const own = { openings: [], quotes: [] };
  const row = dealerRows(r, { ...own, agenda: [] }, null, now)[0];
  const line = bookRows(r, { ...own, tiers: new Map(), mine }, now)[0];
  return Object.fromEntries(standingOf(line, row, now, wall).map((f) => [f.key, f]));
}
const months = (...m: [string, number][]): FileMonth[] => m.map(([period, lf]) => ({ period, lf, houses: ["h"] }));
const bought = (byMonth: FileMonth[]) =>
  new Map([["a", { months: byMonth.length, last: byMonth.at(-1)!.period, periods: byMonth.map((m) => m.period), byMonth }]]);

describe("where a dealer stands", () => {
  it("says what is missing instead of leaving it out", () => {
    const f = figures(reads());
    expect(f.stage).toMatchObject({ value: "Connect", note: "The first 8 checks not started" });
    expect(f.last).toMatchObject({ value: "Nothing yet", empty: true });
    expect(f.bought).toMatchObject({ value: "Nothing yet", empty: true });
    expect(f.wall).toMatchObject({ value: "None yet", empty: true });
  });

  it("adds up a year of the files, and counts an order that is in both once", () => {
    const recorded: RecordedOrder[] = [{ account_id: "a", ordered_on: "2026-10-12", kind: "STOCK", lf: 500 }];
    const f = figures(reads({ purchases: bought(months(["2026-02-01", 1000], ["2026-10-01", 400])), recorded: new Map([["a", recorded]]) }));
    expect(f.bought).toMatchObject({ value: "1,500 LF", note: "2 orders, last Oct 12" });
  });

  it("does not call another rep's dealer quiet: its rep has the history", () => {
    expect(figures(reads(), undefined, new Set(["somebody"])).last).toMatchObject({ note: "Its rep has the history" });
  });

  it("speaks of a wall project only to whoever is given one", () => {
    const wall: WallBrief = { id: "w", code: "DW-017", step: { no: 1, name: "General & Intake" }, total: 9, others: 0, createdAt: "", completedAt: null };
    expect(figures(reads(), wall).wall).toMatchObject({ value: "Step 1 of 9", note: "General & Intake · DW-017", href: "/walls/w" });
    expect(figures(reads()).wall.href).toBeUndefined();
  });

  it("asks to look at a display nobody checked in six months", () => {
    expect(figures(reads({}, { has_display_wall: true, display_last_verified_at: "2026-03-01T00:00:00Z" })).wall).toMatchObject({ value: "On the floor", late: true });
    expect(figures(reads({}, { has_display_wall: true, display_last_verified_at: "2026-12-20T00:00:00Z" })).wall).toMatchObject({ note: "Checked this month", late: false });
  });

  it("holds a banner read by itself to the group's 5,000 LF", () => {
    const purchases = bought(months(["2026-10-01", 3000]));
    const own = { openings: [], quotes: [], agenda: [] };
    expect(dealerRows(reads({ purchases }), own, null, now)[0].high).toBe(true);
    expect(dealerRows(reads({ purchases, groups: new Set(["a"]) }), own, null, now)[0].high).toBe(false);
  });
});

describe("the project spoken of", () => {
  const wall = (id: string, over: Partial<WallRow>): WallRow => ({
    id, code: id, created_at: "2026-12-01", completed_at: null,
    steps: [{ step_no: 1, status: "completed" }, { step_no: 2, status: "pending" }, { step_no: 3, status: "in_progress" }], ...over,
  });
  it("is the newest one open, at the lowest step in progress", () => {
    const w = wallBrief([wall("old", { created_at: "2026-11-01" }), wall("new", {}), wall("done", { created_at: "2026-12-20", completed_at: "2026-12-21" })], NAMES);
    expect(w).toMatchObject({ code: "new", step: { no: 3, name: "Dealer Approval" }, others: 1 });
  });
  it("is the lowest one waiting when none is in progress, and none when there is no project", () => {
    expect(wallBrief([wall("w", { steps: [{ step_no: 2, status: "pending" }, { step_no: 3, status: "pending" }] })], NAMES)!.step!.no).toBe(2);
    expect(wallBrief([], NAMES)).toBeNull();
  });
});

describe("what happened, in one line of time", () => {
  const none: TimelineSources = { activities: [], notes: [], buying: [], quotes: [], kept: [], emails: [], months: [], houses: new Map(), opening: null };
  const item = (id: string, label: string, done_at: string | null, by: string | null = "Bianca") => ({ id, label, done_at, done_by_name: by });

  it("puts everything in one list, newest first, each under its own word", () => {
    const list = timelineOf({
      ...none,
      activities: [{ id: "1", activity_type: "DEALER_VISIT", occurred_at: "2026-11-05T15:00:00Z", what_happened: "Met Amby", key_information: null, mine: false, by_name: "Bianca" }],
      notes: [{ id: "2", body: "By appointment", created_at: "2026-12-04T15:00:00Z", author: "You" }],
      quotes: [{ id: "3", name: "Decking", stage: "QUOTE", created_at: "2026-11-20T15:00:00Z", value: "$12,500" }],
      months: [{ period: "2026-08-01", lf: 1200, houses: ["h"] }],
      houses: new Map([["h", "Boise Cascade"]]),
    });
    expect(list.map((e) => e.kind)).toEqual(["NOTE", "QUOTE", "VISIT", "ORDER"]);
    expect(list[2]).toMatchObject({ who: "Bianca", text: "Met Amby" });
    expect(list[3]).toMatchObject({ title: "Bought 1,200 LF", text: "Through Boise Cascade, from the monthly file" });
    expect(list.filter((e) => inTimeline(e, "VISIT"))).toHaveLength(1);
    expect(list.filter((e) => inTimeline(e, "ALL"))).toHaveLength(4);
  });

  it("reads the checks ticked in one day as one line", () => {
    const opening = {
      started_at: "2026-12-01T15:00:00Z",
      items: [
        item("a", "Decision maker identified", "2026-12-03T15:00:00Z"),
        item("b", "Legend identified", "2026-12-03T16:00:00Z"),
        item("c", "Registered in the dealer portal", "2026-12-10T15:00:00Z", null),
        item("d", "Marketing", null),
      ],
    } as unknown as BoardDealer;
    expect(timelineOf({ ...none, opening }).map((e) => [e.title, e.who ?? null])).toEqual([
      ["Registered in the dealer portal", null],
      ["2 Connect checks done", "Bianca"],
      ["First 8 checks started", null],
    ]);
  });

  it("gives a month out of a file no day", () => {
    const [m] = timelineOf({ ...none, months: [{ period: "2026-08-01", lf: 0, houses: [] }] });
    expect(eventDay(m, now)).toEqual({ day: "Aug", year: "2026" });
    const [visit] = timelineOf({ ...none, notes: [{ id: "n", body: "x", created_at: "2025-12-04T15:00:00Z", author: null }] });
    expect(eventDay(visit, now)).toEqual({ day: "Dec 4", year: "2025" });
  });
});
