import { describe, expect, it } from "vitest";
import { lastOf, orderRhythm, ordersToGo, playsOf, talliesOf, type PlayFacts } from "../plays";
import { NO_ORDERS } from "../orders";
import type { StagedDealer } from "../stages";

const NOW = new Date("2026-12-29T15:00:00Z");
const facts = (over: Partial<PlayFacts> = {}): PlayFacts => ({
  lastVisit: null, lastContact: null, lastBuilder: null, lastQuote: null, lastSample: null, visits: 0, samples: 0, followUps: 0, displayWall: false, displayChecked: null, orderMonths: [], orders: NO_ORDERS, ...over,
});
const dealer = (over: Partial<StagedDealer> = {}): StagedDealer => ({
  id: "a", name: "Ganahl", city: null, stage: "DEVELOPMENT", opening: null, quotes: 0, purchases: null, ...over,
});

describe("the order rhythm", () => {
  it("is the usual gap between the months with an order", () => {
    expect(orderRhythm(["2026-05-01", "2026-07-01", "2026-09-01", "2026-10-01", "2026-12-01"], NOW)).toMatchObject({ every: 2, last: "Dec 2026" });
    expect(orderRhythm(["2026-10-01"], NOW)).toBeNull();
  });
  it("is overdue only once the month's file should be in", () => {
    expect(orderRhythm(["2026-09-01", "2026-10-01"], NOW)).toMatchObject({ every: 1, next: "Nov 2026", overdue: false });
    expect(orderRhythm(["2026-08-01", "2026-09-01"], NOW)).toMatchObject({ next: "Oct 2026", overdue: true });
  });
});

describe("the moves", () => {
  it("development: five moves; one never made is not a debt", () => {
    const plays = playsOf(dealer(), facts(), { all: 0, late: 0 }, NOW);
    expect(plays.map((p) => p.key)).toEqual(["visit", "quote", "sample", "display", "next"]);
    expect(plays.every((p) => !p.done)).toBe(true);
    expect(plays.filter((p) => p.due).map((p) => p.key)).toEqual(["visit", "next"]);
  });
  it("reads what was done, and asks for a visit again after a month", () => {
    const f = facts({ lastVisit: "2026-12-20T18:00:00Z", displayWall: true, displayChecked: "2026-12-01T18:00:00Z" });
    const by = (key: string, g = f) => playsOf(dealer({ quotes: 2 }), g, { all: 1, late: 0 }, NOW).find((p) => p.key === key)!;
    expect(by("visit")).toMatchObject({ done: true, due: false, fact: "Last visit Dec 20" });
    expect(by("visit", facts({ lastVisit: "2026-11-01T18:00:00Z" }))).toMatchObject({ done: true, due: true });
    expect(by("quote").fact).toBe("2 quotes");
    expect(by("display").due).toBe(false);
    expect(by("next").fact).toBe("1 next step booked");
    expect(playsOf(dealer(), f, { all: 2, late: 1 }, NOW).at(-1)).toMatchObject({ fact: "2 next steps booked, 1 late", due: true });
  });
  it("recurring opens with the orders, and asks for the stock when they stop", () => {
    const orders = { ...NO_ORDERS, in6: 3, in12: 4, last: "2026-09-30", lastMonthOnly: true, habit: true };
    const first = (over = {}) => playsOf(dealer({ stage: "RECURRING" }), facts({ orderMonths: ["2026-08-01", "2026-09-01"], orders: { ...orders, ...over } }), { all: 0, late: 0 }, NOW)[0];
    expect(first()).toMatchObject({ key: "order", due: false, what: "Orders every month.", fact: "3 orders in 6 months, last Sep 2026", act: { order: true } });
    expect(first({ alarm: "CHECK_IN" })).toMatchObject({ due: true, act: { stock: true } });
    expect(first({ atRisk: true }).due).toBe(true);
  });
  it("counts towards the habit", () => {
    expect(ordersToGo(facts({ orders: { ...NO_ORDERS, in6: 1 } }))).toEqual({ done: 1, goal: 3 });
    expect(ordersToGo(facts({ orders: { ...NO_ORDERS, in6: 5 } }))).toEqual({ done: 3, goal: 3 });
  });
});

describe("all there is to do, side by side", () => {
  it("is always five, in the same places, with how many times", () => {
    const f = facts({ visits: 3, followUps: 1, displayWall: true });
    const say = (d: StagedDealer) => talliesOf(d, f).map((t) => `${t.count ?? t.there} ${t.label}`);
    expect(say(dealer({ quotes: 2 }))).toEqual(["0 Samples", "3 Visits", "2 Quotes", "1 Follow-ups", "true Display"]);
    const g = facts({ orders: { ...NO_ORDERS, in12: 4 } });
    expect(talliesOf(dealer({ stage: "RECURRING" }), g)[0]).toMatchObject({ label: "Orders", count: 4 });
  });
  it("names the last thing that happened", () => {
    expect(lastOf(dealer(), facts({ lastVisit: "2026-11-03T18:00:00Z", lastQuote: "2026-11-04T18:00:00Z" }), NOW)).toBe("Last: Quote Nov 4");
    expect(lastOf(dealer({ stage: "RECURRING" }), facts({ orders: { ...NO_ORDERS, last: "2026-10-31", lastMonthOnly: true } }), NOW)).toBe("Last: Order Oct 2026");
    expect(lastOf(dealer(), facts({ orders: { ...NO_ORDERS, last: "2026-12-04" } }), NOW)).toBe("Last: Order Dec 4");
    expect(lastOf(dealer(), facts(), NOW)).toBeNull();
  });
});
