import { describe, expect, it } from "vitest";
import type { SellThroughRow } from "@/lib/domain/sell-through";
import type { BoardDealer } from "../types";
import { NO_ORDERS } from "../orders";
import { pulseOf, purchasesByAccount, stageDealers, stageLine, stageOf } from "../stages";

const opening = (over: Partial<BoardDealer> = {}): BoardDealer => ({
  opening_id: "o1", account_id: "a1", account_name: "Ganahl Anaheim", city: "Anaheim", state: "CA",
  owner_id: "me", pk_activity_id: null, started_at: "2026-12-01T18:00:00Z", opened_at: null,
  next_step: null, items: [], ...over,
});
const sale = (over: Partial<SellThroughRow>): SellThroughRow => ({
  period: "2026-10-01", rep_id: null, rep_name: null, region_id: null, region_name: null,
  market_owner_name: null, distributor_id: "d", distributor_name: "Boise", branch_id: "b",
  branch_name: "Riverside", branch_city: null, branch_state: null, dealer_id: "a1",
  dealer_name: "Ganahl Anaheim", dealer_label: "GANAHL", product: null, quantity: 100, unit: "LF",
  value: null, ...over,
});

describe("the stage of a dealer", () => {
  const none = { opening: null, quotes: 0, purchases: null };
  it("opens until something happens", () => {
    expect(stageOf(none)).toBe("OPENING");
    expect(stageOf({ ...none, opening: opening() })).toBe("OPENING");
  });
  it("develops once the opening is done, a quote exists or it bought once", () => {
    expect(stageOf({ ...none, opening: opening({ opened_at: "2026-12-10T18:00:00Z" }) })).toBe("DEVELOPMENT");
    expect(stageOf({ ...none, quotes: 1 })).toBe("DEVELOPMENT");
    expect(stageOf({ ...none, purchases: { months: 1, last: "2026-10-01", periods: [] } })).toBe("DEVELOPMENT");
  });
  it("is in Retain with an order or stock, whatever its checks say (Andre, 2026-12-31: Burton Lumber)", () => {
    expect(stageOf({ opening: opening(), quotes: 0, purchases: null, orders: { ...NO_ORDERS, last: "2026-12-01", active: true } })).toBe("RECURRING");
    expect(stageOf({ opening: opening(), quotes: 0, purchases: { months: 5, last: "2026-10-01", periods: [] } })).toBe("DEVELOPMENT");
    expect(stageOf({ opening: opening(), quotes: 0, purchases: null, orders: { ...NO_ORDERS, last: "2026-12-01" } })).toBe("DEVELOPMENT");
  });
});

describe("purchases", () => {
  it("counts months, not lines, and leaves the current month out", () => {
    const got = purchasesByAccount(
      [sale({}), sale({}), sale({ period: "2026-11-01" }), sale({ period: "2026-12-01" })],
      "2026-12-01",
    );
    expect(got.get("a1")).toMatchObject({ months: 2, last: "2026-11-01", periods: ["2026-10-01", "2026-11-01"] });
  });
});

describe("the list", () => {
  it("has each dealer once, also one known only by its cards", () => {
    const got = stageDealers(
      [{ id: "a1", name: "Ganahl Anaheim", city: null }, { id: "a2", name: "BFS Burbank", city: null }],
      [opening(), opening({ opening_id: "o3", account_id: "a3", account_name: "Burton Lumber" })],
      new Map([["a2", 2]]),
      new Map(),
    );
    expect(got.map((d) => [d.id, d.stage])).toEqual([["a2", "DEVELOPMENT"], ["a3", "OPENING"], ["a1", "OPENING"]]);
    expect(stageLine(got[0])).toBe("");
  });
});

describe("new, active or inactive", () => {
  const now = new Date("2026-12-29T15:00:00Z");
  const base = { id: "a1", name: "Ganahl", city: null, quotes: 0, purchases: null };
  const seen = { created: "2026-08-01T00:00:00Z", lastActivity: null };
  it("is new for two weeks after its cards start", () => {
    const d = { ...base, stage: "OPENING" as const, opening: opening({ started_at: "2026-12-20T18:00:00Z" }) };
    expect(pulseOf(d, seen, now).pulse).toBe("NEW");
  });
  it("stops when nothing happens, and a visit wakes it", () => {
    const d = { ...base, stage: "OPENING" as const, opening: opening({ started_at: "2026-11-01T18:00:00Z" }) };
    expect(pulseOf(d, seen, now)).toEqual({ pulse: "INACTIVE", idle: 57 });
    expect(pulseOf(d, { ...seen, lastActivity: "2026-12-27T18:00:00Z" }, now)).toEqual({ pulse: "ACTIVE", idle: 1 });
  });
  it("reads an order as movement until its month's file is overdue", () => {
    const d = { ...base, stage: "RECURRING" as const, opening: null };
    expect(pulseOf({ ...d, purchases: { months: 3, last: "2026-11-01", periods: [] } }, seen, now).pulse).toBe("ACTIVE");
    expect(pulseOf({ ...d, purchases: { months: 3, last: "2026-10-01", periods: [] } }, seen, now).pulse).toBe("INACTIVE");
  });
});
