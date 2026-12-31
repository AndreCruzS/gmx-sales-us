import { describe, expect, it } from "vitest";
import {
  canDate,
  canStart,
  canWork,
  cardsOf,
  dateAction,
  dueDraft,
  dealerProgress,
  dueLabel,
  nextStepLabel,
  columnLine,
  nextStepFromItem,
  originLabel,
  repLine,
  sortDealers,
  startLabel,
  taskLabel,
  totals,
  NO_REP_PICK,
  boardScope,
  headLinks,
} from "../view";
import type { BoardDealer, BoardItem, CardKey } from "../types";

const NOW = new Date("2026-12-08T12:00:00Z");
const H = 3_600_000;
const at = (hours: number) => new Date(NOW.getTime() + hours * H).toISOString();

let seq = 0;
function item(card: CardKey, o: Partial<BoardItem> = {}): BoardItem {
  seq += 1;
  return {
    id: `i${seq}`,
    step_key: `step_${seq}`,
    card,
    position: seq,
    label: `Step ${seq}`,
    rule: "PERSON",
    done_at: null,
    origin: null,
    done_by_name: null,
    evidence_kind: null,
    evidence_label: null,
    due_at: null,
    task: null,
    ...o,
  };
}
const ticked = (card: CardKey, o: Partial<BoardItem> = {}) =>
  item(card, { done_at: "2026-12-01T10:00:00Z", origin: "PERSON", done_by_name: "Anthony Peca", ...o });

function dealer(items: BoardItem[], o: Partial<BoardDealer> = {}): BoardDealer {
  seq += 1;
  return {
    opening_id: `o${seq}`,
    account_id: `a${seq}`,
    account_name: `Dealer ${seq}`,
    city: null,
    state: null,
    owner_id: null,
    pk_activity_id: null,
    started_at: "2026-12-01T00:00:00Z",
    opened_at: null,
    next_step: null,
    items,
    ...o,
  };
}

describe("dueLabel", () => {
  it("says today and tomorrow", () => {
    expect(dueLabel(at(6), NOW)).toEqual({ text: "Due today", late: false });
    expect(dueLabel(at(24), NOW)).toEqual({ text: "Due tomorrow", late: false });
  });
  it("counts days after that", () => {
    expect(dueLabel(at(72), NOW)).toEqual({ text: "Due in 3 days", late: false });
  });
  it("says how late", () => {
    expect(dueLabel(at(-0.2), NOW)).toEqual({ text: "Late today", late: true });
    expect(dueLabel(at(-24), NOW)).toEqual({ text: "1 day late", late: true });
    expect(dueLabel(at(-48), NOW)).toEqual({ text: "2 days late", late: true });
  });
  it("past two days, counts calendar days, as the task line does", () => {
    // Due Oct 22, 11:00 in New York; NOW is Dec 8, 07:00 there: 46 whole
    // 24-hour periods, 47 calendar days.
    const task = { id: "t", due_date: "2026-10-22", due_time: "11:00:00", time_zone: "America/New_York" };
    const head = dueLabel("2026-10-22T15:00:00Z", NOW, task);
    expect(head).toEqual({ text: "47 days late", late: true });
    expect(taskLabel(task, NOW).text).toBe("Task · 47 days late");
    // With no task, the deadline's own day in New York.
    expect(dueLabel("2026-10-22T15:00:00Z", NOW).text).toBe("47 days late");
  });
  it("on a card, the head and the item's task line give the same count", () => {
    const task = { id: "t", due_date: "2026-10-22", due_time: null, time_zone: null };
    const d = dealer([
      item("DEALER", { due_at: "2026-10-23T03:59:00Z", task }),
      item("DISTRIBUTOR"),
      item("MARKETING"),
    ]);
    const head = cardsOf(d, NOW)[0].status;
    const days = taskLabel(task, NOW).text.match(/(\d+) days late/)?.[1];
    expect(days).toBeDefined();
    expect(head).toBe(`${days} days late`);
  });
});

describe("dueLabel, when the task was moved on its own (from /tasks)", () => {
  it("a task moved later does not shorten how late the item is", () => {
    // The item was due Dec 1 in New York; its task was moved to Dec 20.
    const task = { id: "t", due_date: "2026-12-20", due_time: null, time_zone: null };
    expect(dueLabel("2026-12-01T15:00:00Z", NOW, task)).toEqual({
      text: "7 days late",
      late: true,
    });
  });
  it("a task moved earlier does not turn the count around", () => {
    // Due Dec 15 in New York; the task was moved back to Dec 5 (already past).
    const task = { id: "t", due_date: "2026-12-05", due_time: "09:00:00", time_zone: "America/New_York" };
    expect(dueLabel("2026-12-15T15:00:00Z", NOW, task)).toEqual({ text: "Due in 7 days", late: false });
  });
  it("a task on the deadline's own day in its zone still sets the count", () => {
    const task = { id: "t", due_date: "2026-12-15", due_time: "10:00:00", time_zone: "America/New_York" };
    expect(dueLabel("2026-12-15T15:00:00Z", NOW, task)).toEqual({ text: "Due in 7 days", late: false });
  });
});

describe("cardsOf", () => {
  it("2/4, 0/2, 0/2: the first card is current and shows its earliest deadline", () => {
    const d = dealer([
      ticked("DEALER"),
      ticked("DEALER"),
      item("DEALER", { due_at: at(30) }),
      item("DEALER", { due_at: at(6) }),
      item("DISTRIBUTOR"),
      item("DISTRIBUTOR"),
      item("MARKETING"),
      item("MARKETING"),
    ]);
    const cards = cardsOf(d, NOW);
    expect(cards.map((c) => c.title)).toEqual(["Dealer", "Distributor", "Marketing"]);
    expect(cards.map((c) => c.step)).toEqual(["First step", "Second step", "Third step"]);
    expect(cards.map((c) => c.status)).toEqual(["Due today", "Later", "Later"]);
    expect(cards.map((c) => c.current)).toEqual([true, false, false]);
    expect(cards[0]).toMatchObject({ done: 2, total: 4, pct: 50, late: false });
  });
  it("flags the current card late when its earliest deadline has passed", () => {
    const d = dealer([item("DEALER", { due_at: at(-5) }), item("DISTRIBUTOR"), item("MARKETING")]);
    expect(cardsOf(d, NOW)[0]).toMatchObject({ status: "Late today", late: true });
  });
  it("4/4, 1/2, 0/2: Done, Now, Later", () => {
    const d = dealer([
      ...[1, 2, 3, 4].map(() => ticked("DEALER")),
      ticked("DISTRIBUTOR"),
      item("DISTRIBUTOR"),
      item("MARKETING"),
      item("MARKETING"),
    ]);
    const cards = cardsOf(d, NOW);
    expect(cards.map((c) => c.status)).toEqual(["Done", "Now", "Later"]);
    expect(cards.map((c) => c.current)).toEqual([false, true, false]);
  });
  it("8/8: every card Done, none current, the dealer Connected at 100%", () => {
    const d = dealer([
      ...[1, 2, 3, 4].map(() => ticked("DEALER")),
      ticked("DISTRIBUTOR"),
      ticked("DISTRIBUTOR"),
      ticked("MARKETING"),
      ticked("MARKETING"),
    ]);
    expect(cardsOf(d, NOW).map((c) => c.status)).toEqual(["Done", "Done", "Done"]);
    expect(cardsOf(d, NOW).some((c) => c.current)).toBe(false);
    expect(dealerProgress(d)).toEqual({ done: 8, total: 8, pct: 100, state: "Connected" });
  });
  it("a tick in a later card counts while the first is incomplete: 5 of 8 is 63%", () => {
    const d = dealer([
      ticked("DEALER"),
      ticked("DEALER"),
      item("DEALER"),
      item("DEALER"),
      ticked("DISTRIBUTOR"),
      ticked("DISTRIBUTOR"),
      ticked("MARKETING"),
      item("MARKETING"),
    ]);
    expect(dealerProgress(d)).toEqual({ done: 5, total: 8, pct: 63, state: "Connecting" });
    expect(cardsOf(d, NOW)[1]).toMatchObject({ status: "Done", done: 2, pct: 100 });
    expect(cardsOf(d, NOW)[2]).toMatchObject({ status: "Later", done: 1, pct: 50 });
  });
  it("never calls an empty card Done", () => {
    const d = dealer([ticked("DEALER"), item("MARKETING")]);
    const cards = cardsOf(d, NOW);
    expect(cards[1]).toMatchObject({ total: 0, status: "Now", current: true });
    expect(dealerProgress(dealer([])).state).toBe("Connecting");
  });
  it("orders each card's items by position", () => {
    const b = item("DEALER", { position: 2 });
    const a = item("DEALER", { position: 1 });
    expect(cardsOf(dealer([b, a]), NOW)[0].items.map((i) => i.id)).toEqual([a.id, b.id]);
  });
  it("says whether each card and each item is done", () => {
    const d = dealer([ticked("DEALER"), item("DEALER"), ticked("DISTRIBUTOR"), ticked("DISTRIBUTOR")]);
    const cards = cardsOf(d, NOW);
    expect(cards.map((c) => c.complete)).toEqual([false, true, false]);
    expect(cards[0].items.map((i) => i.done)).toEqual([true, false]);
  });
});

describe("originLabel", () => {
  // Local-time noon, so the calendar day is the same in any zone the suite runs in.
  const now = new Date(2026, 11, 8, 12, 0, 0);
  const by = (when: Date) => ticked("DEALER", { done_at: when.toISOString() });
  it("names the evidence of an automatic tick", () => {
    const i = ticked("DEALER", {
      origin: "AUTO",
      done_by_name: null,
      evidence_label: "Gmail, Dec 2, 3:10 PM",
    });
    expect(originLabel(i, now)).toBe("Auto · Gmail, Dec 2, 3:10 PM");
  });
  it("says today for a tick made on the same calendar day", () => {
    expect(originLabel(by(new Date(2026, 11, 8, 0, 5)), now)).toBe("Anthony · today");
  });
  it("gives the date for another day this year, never a relative word", () => {
    expect(originLabel(by(new Date(2026, 10, 10, 18)), now)).toBe("Anthony · Nov 10");
    expect(originLabel(by(new Date(2026, 11, 5, 9)), now)).toBe("Anthony · Dec 5");
  });
  it("adds the year when it differs from now's", () => {
    expect(originLabel(by(new Date(2025, 10, 10, 18)), now)).toBe("Anthony · Nov 10, 2025");
  });
  it("is empty while the item is open", () => {
    expect(originLabel(item("DEALER"), now)).toBe("");
  });
});

describe("taskLabel", () => {
  const base = { id: "t", time_zone: "America/Los_Angeles" };
  // 2026-12-08 12:00Z is 04:00 on Dec 8 in Los Angeles.
  it("reads a task due today with its time", () => {
    expect(taskLabel({ ...base, due_date: "2026-12-08", due_time: "22:00:00" }, NOW)).toEqual({
      text: "Task · due today, 10 PM",
      late: false,
    });
  });
  it("reads a task due today with no time", () => {
    expect(taskLabel({ ...base, due_date: "2026-12-08", due_time: null }, NOW).text).toBe(
      "Task · due today",
    );
  });
  it("reads a later day by date", () => {
    expect(taskLabel({ ...base, due_date: "2026-12-11", due_time: null }, NOW)).toEqual({
      text: "Task · due Dec 11",
      late: false,
    });
  });
  it("counts days late", () => {
    expect(taskLabel({ ...base, due_date: "2026-12-06", due_time: null }, NOW)).toEqual({
      text: "Task · 2 days late",
      late: true,
    });
    expect(taskLabel({ ...base, due_date: "2026-12-07", due_time: "09:30:00" }, NOW).text).toBe(
      "Task · 1 day late",
    );
  });
  it("judges the day in the task's own zone", () => {
    // 2026-12-09 03:00Z is still Dec 8 in Los Angeles, already Dec 9 in UTC.
    const late = new Date("2026-12-09T03:00:00Z");
    expect(taskLabel({ ...base, due_date: "2026-12-08", due_time: null }, late).late).toBe(false);
    expect(
      taskLabel({ id: "t", time_zone: "UTC", due_date: "2026-12-08", due_time: null }, late).late,
    ).toBe(true);
  });
});

describe("sortDealers", () => {
  it("puts late first, then on time by start, opened last", () => {
    const opened = dealer([ticked("DEALER")], { opened_at: "2026-12-05T00:00:00Z", started_at: "2026-11-01T00:00:00Z" });
    const onTime = dealer([item("DEALER", { due_at: at(5) })], { started_at: "2026-12-02T00:00:00Z" });
    const late = dealer([item("DEALER", { due_at: at(-5) })], { started_at: "2026-12-03T00:00:00Z" });
    const input = [opened, onTime, late];
    expect(sortDealers(input, NOW)).toEqual([late, onTime, opened]);
    expect(input).toEqual([opened, onTime, late]);
  });
  it("breaks ties by the earliest start", () => {
    const a = dealer([item("DEALER")], { started_at: "2026-12-04T00:00:00Z" });
    const b = dealer([item("DEALER")], { started_at: "2026-12-02T00:00:00Z" });
    expect(sortDealers([a, b], NOW)).toEqual([b, a]);
  });
});

describe("totals", () => {
  it("adds checks, counts dealers by state and the late ones", () => {
    const opened = dealer([ticked("DEALER"), ticked("DEALER")], { opened_at: "2026-12-05T00:00:00Z" });
    const late = dealer([ticked("DEALER"), item("DEALER", { due_at: at(-5) })]);
    const onTime = dealer([item("DEALER", { due_at: at(5) }), item("DEALER")]);
    expect(totals([opened, late, onTime], NOW)).toEqual({
      done: 3,
      total: 6,
      pct: 50,
      opening: 2,
      opened: 1,
      late: 1,
    });
  });
  it("is zero for an empty board", () => {
    expect(totals([], NOW)).toEqual({ done: 0, total: 0, pct: 0, opening: 0, opened: 0, late: 0 });
  });
});

describe("startLabel", () => {
  it("says PK and the day when a PK started it", () => {
    const d = dealer([], { pk_activity_id: "pk1", started_at: "2026-12-04T15:00:00Z" });
    expect(startLabel(d, NOW)).toBe("PK Dec 4");
  });
  it("says Started when it was started by hand", () => {
    expect(startLabel(dealer([], { started_at: "2026-12-04T15:00:00Z" }), NOW)).toBe("Started Dec 4");
  });
  it("adds the year when it is another year", () => {
    const d = dealer([], { pk_activity_id: "pk1", started_at: "2025-11-20T15:00:00Z" });
    expect(startLabel(d, NOW)).toBe("PK Nov 20, 2025");
  });
});

describe("nextStepLabel", () => {
  const step = { id: "t1", action: "PK with their builders", due_date: "2026-12-16", due_time: null };
  it("reads the action and the day", () => {
    expect(nextStepLabel(step, NOW)).toBe("PK with their builders · Dec 16");
  });
  it("shows the day alone when the action cannot be read", () => {
    expect(nextStepLabel({ ...step, action: null }, NOW)).toBe("Dec 16");
  });
  it("adds the year when it is another year", () => {
    expect(nextStepLabel({ ...step, due_date: "2027-01-05" }, NOW)).toBe("PK with their builders · Jan 5, 2027");
  });
});

describe("repLine", () => {
  it("gives the percentage and the three counts", () => {
    const rep = { membership_id: "m1", name: "Anthony Peca", checks_done: 11, checks_total: 32, opening: 3, opened: 1, late: 1 };
    expect(repLine(rep)).toEqual({ pct: 34, line: "3 connecting · 1 connected · 1 late" });
  });
  it("is zero percent with no checks", () => {
    const rep = { membership_id: "m1", name: null, checks_done: 0, checks_total: 0, opening: 0, opened: 0, late: 0 };
    expect(repLine(rep)).toEqual({ pct: 0, line: "0 connecting · 0 connected · 0 late" });
  });
});

describe("columnLine", () => {
  it("reads when it started, the state and the checks", () => {
    const d = dealer([ticked("DEALER"), ticked("DEALER"), item("DEALER")], {
      pk_activity_id: "pk1",
      started_at: "2026-12-04T15:00:00Z",
    });
    expect(columnLine(d, NOW)).toBe("PK Dec 4 · Connecting · 2 of 3 checks");
  });
  it("says Connected when every check is done", () => {
    const d = dealer([ticked("DEALER")], { started_at: "2026-12-04T15:00:00Z" });
    expect(columnLine(d, NOW)).toBe("Started Dec 4 · Connected · 1 of 1 checks");
  });
});

describe("nextStepFromItem", () => {
  const saved = { id: "t9", action: "Visit the yard", due_date: "2026-12-21", account_id: "a1" };
  it("turns a to-do just written for this dealer into its next step", () => {
    expect(nextStepFromItem(saved, "a1", NOW)).toEqual({
      id: "t9",
      action: "Visit the yard",
      due_date: "2026-12-21",
      due_time: null,
    });
  });
  it("counts one due today", () => {
    expect(nextStepFromItem({ ...saved, due_date: "2026-12-08" }, "a1", NOW)).not.toBeNull();
  });
  it("ignores one in the past or for another dealer, as the board does", () => {
    expect(nextStepFromItem({ ...saved, due_date: "2026-12-07" }, "a1", NOW)).toBeNull();
    expect(nextStepFromItem(saved, "a2", NOW)).toBeNull();
  });
});

describe("canDate", () => {
  const owned = (items: BoardItem[]) => dealer(items, { owner_id: "m1" });
  it("an open item of an opening with a rep can be given a date", () => {
    const i = item("DEALER");
    expect(canDate(i, owned([i]))).toBe(true);
  });
  it("so can one that already has a task (the date moves)", () => {
    const i = item("DEALER", { task: { id: "t", due_date: "2026-12-09", due_time: null, time_zone: null } });
    expect(canDate(i, owned([i]))).toBe(true);
  });
  it("never a done item", () => {
    const i = ticked("DEALER");
    expect(canDate(i, owned([i]))).toBe(false);
  });
  it("never on an opening with no rep (the database refuses it)", () => {
    const i = item("DEALER");
    expect(canDate(i, dealer([i]))).toBe(false);
  });
});

describe("dateAction", () => {
  it("is Set a date with no task, Change date with one", () => {
    expect(dateAction(item("DEALER"))).toBe("Set a date");
    expect(
      dateAction(item("DEALER", { task: { id: "t", due_date: "2026-12-09", due_time: null, time_zone: null } })),
    ).toBe("Change date");
  });
});

describe("dueDraft", () => {
  it("is empty for an item with no task", () => {
    expect(dueDraft(item("DEALER"))).toEqual({ date: null, time: null });
  });
  it("is the task's day and its time as HH:MM", () => {
    const task = { id: "t", due_date: "2026-12-09", due_time: "09:30:00", time_zone: "America/New_York" };
    expect(dueDraft(item("DEALER", { task }))).toEqual({ date: "2026-12-09", time: "09:30" });
    expect(dueDraft(item("DEALER", { task: { ...task, due_time: null } }))).toEqual({
      date: "2026-12-09",
      time: null,
    });
  });
});

describe("canStart (who is shown the cards of a dealer that has none)", () => {
  it("its rep, or a rep when nobody has it yet; never a colleague's", () => {
    expect(canStart("deon", "rep", "deon")).toBe(true);
    expect(canStart(null, "rep", "deon")).toBe(true);
    expect(canStart("deon", "rep", "tj")).toBe(false);
    expect(canStart(null, "rep", null)).toBe(false);
  });
  it("an admin or a manager on anybody's, support on none", () => {
    expect(canStart("deon", "admin", "bianca")).toBe(true);
    expect(canStart("deon", "manager", "joao")).toBe(true);
    expect(canStart("deon", "support", "ana")).toBe(false);
  });
});

describe("canWork (who may tick and date a dealer's items)", () => {
  const tj = dealer([], { owner_id: "tj" });
  const noRep = dealer([]);
  it("the owner works his own, not another rep's", () => {
    expect(canWork(tj, "rep", "tj")).toBe(true);
    expect(canWork(tj, "rep", "deon")).toBe(false);
    expect(canWork(noRep, "rep", "tj")).toBe(false);
  });
  it("an admin or a manager works any dealer on the board, with a rep or not", () => {
    expect(canWork(tj, "admin", "bianca")).toBe(true);
    expect(canWork(noRep, "manager", "joao")).toBe(true);
  });
  it("support works a dealer with a rep (the board shows only the reps they support), never one with none", () => {
    expect(canWork(tj, "support", "eric")).toBe(true);
    expect(canWork(noRep, "support", "eric")).toBe(false);
  });
  it("nobody signed in works nothing", () => {
    expect(canWork(tj, null, null)).toBe(false);
  });
});

describe("whose board the screen asks for", () => {
  it("a rep asks the empty question whatever was picked, and gets no row of names", () => {
    for (const pick of [undefined, null, "other-rep", NO_REP_PICK]) {
      const s = boardScope("rep", pick, "me");
      expect(s.desk).toBe(false);
      expect(s.at).toBe("me");
      expect(s.query).toEqual({});
    }
  });
  it("a support member reads a rep they picked, never the dealers with no rep", () => {
    expect(boardScope("support", undefined, null).query).toBeNull();
    expect(boardScope("support", "rep-1", null).query).toEqual({ ownerId: "rep-1" });
    expect(boardScope("support", NO_REP_PICK, null)).toEqual({ desk: true, at: null, query: null });
  });
  it("a manager reads everyone, a rep, or the dealers with no rep", () => {
    expect(boardScope("manager", undefined, null).query).toBeNull();
    expect(boardScope("admin", "rep-1", null).query).toEqual({ ownerId: "rep-1" });
    expect(boardScope("admin", NO_REP_PICK, null).query).toEqual({ unassigned: true });
  });
});

describe("the links under the title", () => {
  it("offers Today only on the Home of a rep or a support member", () => {
    expect(headLinks("rep", true)).toEqual([]);
    expect(headLinks("support", true).map((l) => l.href)).toEqual(["/today", "/help"]);
    expect(headLinks("rep", false).map((l) => l.href)).toEqual(["/help"]);
    expect(headLinks("admin", true).map((l) => l.href)).toEqual(["/help"]);
    expect(headLinks("manager", false).map((l) => l.href)).toEqual(["/help"]);
  });
});
