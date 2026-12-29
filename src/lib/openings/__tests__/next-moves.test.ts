import { describe, expect, it } from "vitest";
import { inOrder, movesOf, suggestionOf } from "../next-moves";
import type { Booked } from "../next-up";
import type { PlayFacts } from "../plays";
import type { StagedDealer } from "../stages";
import type { BoardDealer, BoardItem } from "../types";

const NOW = new Date("2026-12-29T15:00:00Z");
const facts = (over: Partial<PlayFacts> = {}): PlayFacts => ({
  lastVisit: null, lastContact: null, lastBuilder: null, lastQuote: null, lastSample: null, visits: 0, samples: 0, followUps: 0,
  displayWall: false, displayChecked: null, orderMonths: [], ...over,
});
const dealer = (over: Partial<StagedDealer> = {}): StagedDealer => ({
  id: "a", name: "Ganahl", city: null, stage: "DEVELOPMENT", opening: null, quotes: 0, purchases: null, ...over,
});
const FREE = { all: 0, late: 0 };
const now = (d: StagedDealer, f = facts(), booked = FREE) => movesOf(d, f, booked, NOW).filter((m) => m.now).map((m) => m.key);

describe("Connect: read off the steps", () => {
  const KEYS = ["decision_maker", "legend", "mail_decision_maker", "mail_legend", "mail_distributor", "mail_distributor_next"];
  const connect = (done: string[], waiting: string[] = []) =>
    dealer({
      stage: "OPENING",
      opening: {
        items: KEYS.map((k) => ({
          id: k, step_key: k, done_at: done.includes(k) ? "2026-12-28T00:00:00Z" : null,
          help: waiting.includes(k) ? { closed_at: null, taken_by_name: "Bianca Lima" } : null,
        })) as unknown as BoardItem[],
      } as BoardDealer,
    });
  it("marks what is done and the first that is not", () => {
    const d = connect(["decision_maker"]);
    expect(movesOf(d, facts(), FREE, NOW).map((m) => `${m.key} ${m.done} ${m.fact}`)).toEqual(["people false 1 left", "decides true ", "email false ", "recap false "]);
    expect(now(d)).toEqual(["people"]);
    expect(now(connect(["decision_maker", "legend"]))).toEqual(["email"]);
    expect(now(connect(KEYS))).toEqual([]);
  });
  it("passes over what somebody else owes an answer to", () => {
    const d = connect(["decision_maker"], ["legend"]);
    expect(movesOf(d, facts(), FREE, NOW)[0].fact).toBe("Waiting on Bianca");
    expect(now(d)).toEqual(["email"]);
  });
  it("has nothing to do now before the cards are started", () => {
    expect(now(dealer({ stage: "OPENING" }))).toEqual([]);
  });
});

describe("Develop: one thing at a time, and no order", () => {
  const seen = { lastContact: "2026-12-20T18:00:00Z" };
  it("what was promised and is late comes first; what is booked ahead leaves nothing else to do", () => {
    expect(now(dealer(), facts(), { all: 2, late: 1 })).toEqual(["promised"]);
    expect(now(dealer(), facts(), { all: 1, late: 0 })).toEqual([]);
  });
  it("a contact every 2 weeks, then the display, a builder and a quote", () => {
    expect(now(dealer(), facts({ lastContact: "2026-12-14T00:00:00Z" }))).toEqual(["follow"]);
    expect(now(dealer(), facts(seen))).toEqual(["display"]);
    expect(now(dealer(), facts({ ...seen, displayWall: true }))).toEqual(["builder"]);
    expect(now(dealer(), facts({ ...seen, displayWall: true, lastBuilder: seen.lastContact }))).toEqual(["request"]);
  });
  it("suggests the same thing on the row, and a quote nobody spoke about is the reason", () => {
    expect(suggestionOf(dealer(), facts(), NOW)).toBe("Follow up, with a reason");
    expect(suggestionOf(dealer(), facts(seen), NOW)).toBe("Get the display wall up");
    expect(suggestionOf(dealer({ quotes: 1 }), facts({ lastQuote: "2026-12-21T00:00:00Z", ...seen }), NOW)).toBe("Follow up on the quote");
    const all = facts({ ...seen, displayWall: true, lastBuilder: seen.lastContact, lastQuote: "2026-12-01T00:00:00Z" });
    expect(suggestionOf(dealer({ quotes: 1 }), all, NOW)).toBe("Follow up, with a reason");
  });
});

describe("Retain", () => {
  const r = dealer({ stage: "RECURRING", purchases: { months: 2, last: "2026-11-01", periods: [] } });
  const months = ["2026-10-01", "2026-11-01"];
  it("the order that did not come goes first", () => {
    const late = facts({ orderMonths: ["2026-08-01", "2026-09-01"] });
    expect(now(r, late)).toEqual(["order"]);
    expect(suggestionOf(r, late, NOW)).toBe("Ask why the order did not come");
  });
  it("asks about the last order until somebody spoke to them since, then keeps nurturing", () => {
    expect(now(r, facts({ orderMonths: months }))).toEqual(["fulfilled"]);
    expect(suggestionOf(r, facts({ orderMonths: months }), NOW)).toBe("Confirm the last order was fulfilled correctly");
    expect(now(r, facts({ orderMonths: months, lastContact: "2026-12-15T00:00:00Z" }))).toEqual(["nurture"]);
    expect(now(r, facts({ orderMonths: months, lastContact: "2026-12-15T00:00:00Z", lastVisit: "2026-12-15T00:00:00Z" }))).toEqual([]);
  });
});

describe("the cards, in the order they are read", () => {
  const step = (id: string, due_date: string): Booked => ({ id, action: id, due_date, due_time: null, account_id: "a", completed_at: null, owner_id: "me" });
  const read = (d: StagedDealer, f: PlayFacts, booked: Booked[]) => {
    const late = booked.filter((b) => b.due_date < "2026-12-29").length;
    return inOrder(movesOf(d, f, { all: booked.length, late }, NOW), booked, "2026-12-29").map((c) => `${c.key}${c.now ? "*" : ""}`);
  };
  it("puts the thing to do now first, wherever it is on the list", () => {
    expect(read(dealer(), facts({ lastContact: "2026-12-20T00:00:00Z" }), [])).toEqual(["display*", "promised", "follow", "builder", "request"]);
  });
  it("a booked step that is late or for today is the thing to do now", () => {
    expect(read(dealer(), facts(), [step("late", "2026-12-20"), step("later", "2027-01-08")]).slice(0, 3)).toEqual(["late*", "later", "promised"]);
    expect(read(dealer(), facts(), [step("today", "2026-12-29")])[0]).toBe("today*");
  });
  it("what is booked ahead comes first, with nothing marked", () => {
    expect(read(dealer(), facts(), [step("later", "2027-01-08")])).toEqual(["later", "promised", "follow", "display", "builder", "request"]);
  });
});
