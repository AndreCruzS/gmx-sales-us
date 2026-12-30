import { describe, expect, it } from "vitest";
import { dealerRows, type AccountRow, type DealerReads } from "../dealer-list";
import { ownersBeside } from "../team";

const NOW = new Date("2026-12-30T18:00:00Z");
const acc = (id: string, owner_id: string): AccountRow => ({
  id, name: id, city: null, owner_id, created_at: "2026-03-01T00:00:00Z", has_display_wall: false, display_last_verified_at: null,
});
const reads: DealerReads = {
  accounts: [acc("d1", "deon"), acc("t1", "tj"), acc("b1", "bia"), acc("b2", "bia")],
  purchases: new Map(), lastSeen: new Map(), lastDone: new Map(), today: "2026-12-30",
};

describe("the team's dealers", () => {
  it("whoever has dealers and is not a rep is offered too, once", () => {
    expect(ownersBeside(["deon", "tj"], { reads, agenda: [], names: new Map([["bia", "Bianca"]]) })).toEqual([{ id: "bia", name: "Bianca" }]);
    expect(ownersBeside(["deon", "tj", "bia"], { reads, agenda: [], names: new Map() })).toEqual([]);
  });
  it("everybody's list has every dealer, and a step anybody planned", () => {
    const step = { id: "s", action: "Call", due_date: "2027-01-02", due_time: null, account_id: "t1", completed_at: null, owner_id: null };
    const rows = dealerRows(reads, { openings: [], quotes: [], agenda: [step] }, null, NOW);
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.id === "t1")?.next?.action).toBe("Call");
  });
});
