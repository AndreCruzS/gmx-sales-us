import { describe, expect, it } from "vitest";
import type { BoardDealer, BoardItem } from "../types";
import { bookedVisit, bookedByAccount, byUrgency, doNow, nextUp, whenLabel, type Booked } from "../next-up";
import type { StagedDealer } from "../stages";
import { cardsOf } from "../view";

const now = new Date("2026-12-29T15:00:00Z");
const item = (over: Partial<BoardItem>): BoardItem => ({
  id: "i", step_key: "decision_maker", card: "DEALER", position: 1, label: "Decision maker identified", rule: "PERSON",
  done_at: null, origin: null, done_by_name: null, evidence_kind: null, evidence_label: null, due_at: null,
  task: null, ...over,
});
const opening = (items: BoardItem[]): BoardDealer => ({
  opening_id: "o", account_id: "a", account_name: "Ganahl", city: null, state: null, owner_id: "me",
  pk_activity_id: null, started_at: "2026-12-20T18:00:00Z", opened_at: null, next_step: null, items,
});
const dealer = (over: Partial<StagedDealer> = {}): StagedDealer => ({
  id: "a", name: "Ganahl", city: null, stage: "OPENING", opening: null, quotes: 0, purchases: null, ...over,
});
const booked = (over: Partial<Booked>): Booked => ({
  id: "b", action: "Visit", due_date: "2026-12-30", due_time: null, account_id: "a", completed_at: null, owner_id: "me", ...over,
});

describe("what to do next", () => {
  const checks = opening([
    item({ id: "1" }),
    item({ id: "2", position: 2, step_key: "mail", label: "Email", due_at: "2026-12-22T04:59:00Z", task: { id: "t", due_date: "2026-12-28", due_time: null, time_zone: null } }),
  ]);
  it("is the unticked check due first", () => {
    expect(nextUp(dealer({ opening: checks }), [], now)).toEqual({ action: "Email", date: "2026-12-21", time: null });
  });
  it("leaves the Connect steps of a dealer that keeps ordering pending on their card", () => {
    expect(nextUp(dealer({ stage: "RECURRING", opening: checks }), [], now)).toBeNull();
    expect(nextUp(dealer({ stage: "RECURRING", opening: checks }), [booked({ due_date: "2027-02-01" })], now)?.action).toBe("Visit");
    expect(cardsOf(checks, now, true)[0]).toMatchObject({ status: "Pending", late: false });
  });
  it("is a booked visit when that comes first", () => {
    expect(nextUp(dealer({ opening: checks }), [booked({ due_date: "2026-12-19" })], now)?.action).toBe("Visit");
  });
  it("is nothing when nothing is booked", () => {
    expect(nextUp(dealer({ stage: "RECURRING" }), [], now)).toBeNull();
  });
  it("leaves out the opening's own tasks, done items and other people's", () => {
    const got = bookedByAccount(
      [booked({ id: "t" }), booked({ id: "x", completed_at: "2026-12-01" }), booked({ id: "y", owner_id: "other" }), booked({ id: "z" }), booked({ id: "w", created_via: "opening" })],
      "me",
      [dealer({ opening: checks })],
    );
    expect(got.get("a")?.map((b) => b.id)).toEqual(["z"]);
  });
});

describe("when", () => {
  const w = (date: string | null, time: string | null = null) => whenLabel({ action: "x", date, time }, "2026-12-29");
  it("says it in words", () => {
    expect(w("2026-12-28").text).toBe("1 day late");
    expect(w("2026-10-21")).toEqual({ text: "69 days late", tone: "late" });
    expect(w("2026-12-29", "10:00:00")).toEqual({ text: "Today 10:00", tone: "today" });
    expect(w("2026-12-30").text).toBe("Tomorrow");
    expect(w("2027-01-04").text).toBe("Jan 4, 2027");
    expect(w(null).text).toBe("");
  });
  it("puts the most pressing first and the idle last", () => {
    const rows = [
      { name: "idle", next: null },
      { name: "later", next: { action: "", date: "2027-01-04", time: null } },
      { name: "undated", next: { action: "", date: null, time: null } },
      { name: "late", next: { action: "", date: "2026-12-01", time: null } },
    ];
    expect(byUrgency(rows).map((r) => r.name)).toEqual(["late", "later", "undated", "idle"]);
  });
});

describe("do now", () => {
  const row = (name: string, date: string | null, orderMissed = false) => ({
    name,
    orderMissed,
    next: date ? { action: "", date, time: null } : null,
  });
  it("takes what is late, for today, or an order missed, and repeats nobody", () => {
    const rows = [row("late", "2026-12-01"), row("today", "2026-12-29"), row("later", "2027-01-04"), row("missed", null, true), row("idle", null)];
    const got = doNow(rows, "2026-12-29");
    expect(got.now.map((r) => r.name)).toEqual(["late", "today", "missed"]);
    expect(got.rest.map((r) => r.name)).toEqual(["later", "idle"]);
  });
  it("stops at five; the others are first in line below", () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(`d${i}`, "2026-12-01"));
    const got = doNow(rows, "2026-12-29");
    expect(got.now).toHaveLength(5);
    expect(got.rest.map((r) => r.name)).toEqual(["d5", "d6"]);
  });
});

describe("the visit booked with a dealer", () => {
  const b = (id: string, over = {}) => ({ id, action: id, due_date: "2027-01-05", due_time: null, account_id: "a", completed_at: null, owner_id: null, ...over });
  const at = (...list: ReturnType<typeof b>[]) => bookedVisit(list, "2026-12-30")?.id;
  it("is a visit, not a call or a to-do", () => {
    expect(at(b("call", { kind: "CALL" }), b("v", { kind: "VISIT" }), b("w", { kind: "VISIT" }))).toBe("v");
    expect(at(b("todo"), b("why", { objective: "COLLECT_QUOTE" }))).toBe("why");
    expect(at(b("call", { kind: "CALL", objective: "COLLECT_QUOTE" }))).toBeUndefined();
  });
  it("is the next one; with none to come, the last that went by", () => {
    const old = b("old", { kind: "VISIT", due_date: "2026-11-05" });
    const older = b("older", { kind: "VISIT", due_date: "2026-10-05" });
    expect(at(older, old, b("next", { kind: "VISIT" }))).toBe("next");
    expect(at(older, old)).toBe("old");
  });
});
