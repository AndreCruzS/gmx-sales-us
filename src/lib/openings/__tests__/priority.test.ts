import { describe, expect, it } from "vitest";
import { NO_ORDERS, type OrderBook } from "../orders";
import type { PlayFacts } from "../plays";
import { byPriority, doNow, priorityOf, type Owed } from "../priority";
import type { BoardDealer } from "../types";

const TODAY = "2026-12-31";
type Row = Parameters<typeof priorityOf>[0];
type Around = Parameters<typeof priorityOf>[1];
const facts = (over: Partial<PlayFacts> = {}, orders: Partial<OrderBook> = {}): PlayFacts => ({
  lastVisit: null, lastContact: null, lastBuilder: null, lastQuote: null, lastSample: null, visits: 0, samples: 0, followUps: 0,
  displayWall: false, displayChecked: null, orderMonths: [], orders: { ...NO_ORDERS, ...orders }, ...over,
});
const row = (over: Partial<Row> = {}): Row => ({
  id: "a", name: "Dealer", city: null, stage: "DEVELOPMENT", opening: null, quotes: 0, purchases: null, next: null, facts: facts(), orderMissed: false, atRisk: false, ...over,
});
const owed = (over: Partial<Owed> = {}): Owed => ({ late: 0, since: null, holders: [], samples_since: null, display_since: null, ...over });
const at = (r: Partial<Row>, around: Partial<Around> = {}) => priorityOf(row(r), { owed: null, booked: [], quote: null, quoteTalk: null, ...around }, TODAY);
const pk = (started_at: string, reopened_at: string | null = null) => ({ started_at, reopened_at, items: [] }) as unknown as BoardDealer;
const step = (date: string) => ({ action: "Email", date, time: null });

describe("Bianca's order (2026-12-31)", () => {
  it("1: what we owe, whoever has it, with how long and with whom", () => {
    const burton = at({}, { owed: owed({ late: 7, since: "2026-11-06", holders: ["Bianca Watanabe"] }) });
    expect(burton).toEqual({ rank: 1, what: "7 promises late, with Bianca", since: "2026-11-06", decide: true });
    // The reader's own single one is said as it is.
    expect(at({}, { owed: owed({ late: 1, since: "2026-12-29" }), booked: [{ due_date: "2026-12-29" }] })).toMatchObject({ rank: 1, what: null, decide: false });
    expect(at({}, { booked: [{ due_date: TODAY }] }).rank).toBe(1);
    expect(at({}, { booked: [{ due_date: "2027-01-05" }] }).rank).toBeNull();
  });
  it("2: a buyer that went quiet, or whose stock does not move", () => {
    expect(at({ orderMissed: true, facts: facts({}, { quiet: 62, alarm: "CONFIRM_STOCK", last: "2026-10-30" }) })).toMatchObject({ rank: 2, what: "62 days without an order" });
    expect(at({ atRisk: true })).toMatchObject({ rank: 2, what: "The stock is not moving" });
  });
  it("3: a quote with no answer, samples nobody asked about, a display that is not up", () => {
    const quote = { created_at: "2026-12-01T00:00:00Z" };
    expect(at({}, { quote })).toMatchObject({ rank: 3, what: "Quote with no answer for 30 days" });
    expect(at({}, { quote, quoteTalk: "2026-12-20T00:00:00Z" }).rank).toBeNull();
    expect(at({}, { owed: owed({ samples_since: "2026-12-20T00:00:00Z" }) }).rank).toBe(3);
    expect(at({}, { owed: owed({ samples_since: "2026-12-28T00:00:00Z" }) }).rank).toBeNull();
    expect(at({}, { owed: owed({ display_since: "2026-11-01T00:00:00Z" }) }).rank).toBe(3);
  });
  it("4: Connect while the PK is fresh; long after it, the manager decides", () => {
    const connect = { stage: "OPENING" as const, next: step("2026-12-30") };
    expect(at({ ...connect, opening: pk("2026-12-29T00:00:00Z") })).toMatchObject({ rank: 4, what: null });
    // Heber: 69 days late, and no orders.
    expect(at({ ...connect, next: step("2026-10-23"), opening: pk("2026-10-22T00:00:00Z") })).toMatchObject({ rank: null, decide: true });
    // A later PK makes it fresh again.
    expect(at({ ...connect, opening: pk("2026-08-01T00:00:00Z", "2026-12-28T00:00:00Z") }).rank).toBe(4);
  });
  it("5: the check-in every 3 weeks, once past Connect", () => {
    const quiet = facts({ lastContact: "2026-12-01T00:00:00Z" });
    expect(at({ facts: quiet })).toMatchObject({ rank: 5, what: "Check in, with a reason" });
    expect(at({ facts: quiet, stage: "OPENING" }).rank).toBeNull();
    expect(at({ facts: facts({ lastContact: "2026-12-12T00:00:00Z" }) }).rank).toBeNull();
  });
});

describe("the list", () => {
  const line = (name: string, rank: 1 | 2 | 3 | 4 | 5 | null, lf6 = 0, since: string | null = null) => ({ name, facts: facts({}, { lf6 }), priority: { rank, what: null, since, decide: false } });
  it("goes by rank, then by LF, then by how long; the rest keeps its order", () => {
    const rows = [line("rest b", null), line("rest a", null), line("new", 4), line("owed, no LF, old", 1, 0, "2026-11-01"), line("owed, no LF", 1, 0, "2026-12-01"), line("owed, LF", 1, 2977, "2026-12-20"), line("risk", 2, 9000)];
    expect(byPriority(rows).map((r) => r.name)).toEqual(["owed, LF", "owed, no LF, old", "owed, no LF", "risk", "new", "rest b", "rest a"]);
  });
  it("is never more than five now, nor nearly all of a short list", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => line(`d${i}`, 1));
    expect([many(40), many(9), many(8), many(5), many(2)].map((l) => doNow(l).now.length)).toEqual([5, 5, 4, 3, 2]);
    const got = doNow([line("a", 1), line("b", null)]);
    expect([got.now, got.rest].map((l) => l.map((r) => r.name))).toEqual([["a"], ["b"]]);
  });
});
