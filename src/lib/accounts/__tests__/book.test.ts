import { describe, expect, it } from "vitest";
import { seenByAccount, type AccountRow, type DealerReads } from "@/lib/openings/dealer-list";
import type { BoardDealer } from "@/lib/openings/types";
import { bookRows, inFigure, moveDay, quietLabel, sortBook } from "../book";

const NOW = new Date("2026-12-29T18:00:00Z");
const acc = (id: string, over: Partial<AccountRow> = {}): AccountRow => ({
  id, name: `Dealer ${id}`, city: "Boise", state: "ID", owner_id: "me", territory_id: "r1", parent_account_id: null,
  created_at: "2026-03-01T00:00:00Z", has_display_wall: false, display_last_verified_at: null, ...over,
});
const reads = (over: Partial<DealerReads> = {}): DealerReads => ({
  accounts: [acc("a")], purchases: new Map(), lastSeen: new Map(), lastDone: new Map(), ...over,
});
const none = { openings: [], quotes: [], tiers: new Map() };
const did = (activity_type: string, occurred_at: string, account_id = "a") => ({ account_id, activity_type, occurred_at });
const bought = (...months: string[]) =>
  new Map([["a", { months: months.length, last: months.at(-1)!, periods: months, byMonth: months.map((period) => ({ period, lf: 1000, houses: ["h"] })) }]]);

describe("the line of a dealer", () => {
  it("names the last thing that moved there, and counts the days since", () => {
    const [r] = bookRows(reads({ lastSeen: seenByAccount([did("PHONE_CALL", "2026-12-19T18:00:00Z"), did("DEALER_VISIT", "2026-12-01T18:00:00Z")]) }), none, NOW);
    expect(r).toMatchObject({ stage: "OPENING", last: { what: "Call" }, quiet: 10, stopped: false, state: "ID", regionId: "r1" });
    expect(moveDay(r.last!, NOW)).toBe("Dec 19");
    expect(quietLabel(r)).toBe("10 days");
  });
  it("reads an order by its month, and the newest thing wins", () => {
    const [r] = bookRows(reads({ purchases: bought("2026-07-01", "2026-08-01", "2026-09-01"), lastSeen: seenByAccount([did("DEALER_VISIT", "2026-08-01T00:00:00Z")]) }), none, NOW);
    expect(r).toMatchObject({ stage: "RECURRING", last: { what: "Order", monthOnly: true }, quiet: 90, stopped: true, high: true, atRisk: false });
    expect(moveDay(r.last!, NOW)).toBe("Sep 2026");
  });
  it("counts a quote, a kept promise and a Connect step", () => {
    const at = "2026-12-27T00:00:00Z";
    expect(bookRows(reads(), { ...none, quotes: [{ account_id: "a", created_at: "2026-10-01T00:00:00Z", updated_at: at }] }, NOW)[0]).toMatchObject({ stage: "DEVELOPMENT", last: { what: "Quote", at } });
    expect(bookRows(reads({ lastDone: new Map([["a", at]]) }), none, NOW)[0].last?.what).toBe("Next step done");
    const opening = { opening_id: "o", account_id: "a", owner_id: "me", started_at: "2026-10-01T00:00:00Z", opened_at: null, items: [{ done_at: at }, { done_at: null }] } as unknown as BoardDealer;
    expect(bookRows(reads(), { ...none, openings: [opening] }, NOW)[0]).toMatchObject({ checks: { done: 1, total: 2 }, last: { what: "Connect step" }, quiet: 2 });
  });
  it("nothing recorded is said as such; an e-mail alone is not nothing", () => {
    const [r] = bookRows(reads(), none, NOW);
    expect(r).toMatchObject({ last: null, quiet: null });
    expect(inFigure(r, "NOTHING")).toBe(true);
    expect(quietLabel(r)).toBe("");
    const [m] = bookRows(reads({ lastSeen: seenByAccount([did("EMAIL", "2026-12-20T00:00:00Z")]) }), none, NOW);
    expect(m).toMatchObject({ last: { what: "E-mail" }, stopped: true });
    expect(inFigure(m, "NOTHING")).toBe(false);
  });
  it("a colleague's dealer is not called empty nor stopped: its history is not seen", () => {
    const read = (mine?: Set<string>, openings: BoardDealer[] = []) =>
      bookRows(reads({ accounts: [acc("a", { owner_id: "other" })] }), { ...none, openings, mine }, NOW)[0];
    expect(read(new Set(["me"]))).toMatchObject({ elsewhere: true, stopped: false });
    expect(inFigure(read(new Set(["me"])), "NOTHING")).toBe(false);
    expect(inFigure(read(), "NOTHING")).toBe(true);
    const cards = { opening_id: "o", account_id: "a", owner_id: "me", started_at: "2026-10-01T00:00:00Z", opened_at: null, items: [] } as unknown as BoardDealer;
    expect(read(new Set(["me"]), [cards]).elsewhere).toBe(false);
  });
  it("is there whoever has the dealer, once", () => {
    const rows = bookRows(reads({ accounts: [acc("a", { owner_id: "other" }), acc("b")] }), { ...none, quotes: [{ account_id: "a", created_at: "2026-12-01T00:00:00Z" }] }, NOW);
    expect(rows.map((r) => r.id).sort()).toEqual(["a", "b"]);
  });
});

describe("the order", () => {
  const rows = bookRows(
    reads({
      accounts: [acc("a"), acc("b"), acc("c"), acc("d")],
      lastSeen: seenByAccount([did("DEALER_VISIT", "2026-12-20T00:00:00Z", "b"), did("DEALER_VISIT", "2026-11-01T00:00:00Z", "c")]),
    }),
    none,
    NOW,
  );
  it("the quietest first, and what never moved last either way", () => {
    expect(sortBook(rows, "QUIET").map((r) => r.id)).toEqual(["c", "b", "a", "d"]);
    expect(sortBook(rows, "RECENT").map((r) => r.id)).toEqual(["b", "c", "a", "d"]);
    expect(sortBook(rows, "NAME").map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
  });
});
