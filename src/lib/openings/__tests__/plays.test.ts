import { describe, expect, it } from "vitest";
import { lastOf, orderRhythm, ordersToGo, talliesOf, type PlayFacts } from "../plays";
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

describe("the habit", () => {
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
