import { describe, expect, it } from "vitest";
import {
  filterOrders,
  monthLabel,
  monthsOf,
  orderFigures,
  ordersFoot,
  ordersInScope,
  readyNote,
  seesOrders,
  sortOrders,
  standOf,
  toOrderRows,
  type OrderRow,
} from "../order-list";
import type { WallAccess, WallBoardRow, WallStepDef } from "../types";

const today = "2026-12-26";
const row = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: "o",
  order_no: 1,
  kind: "metal",
  name: null,
  pieces: 4,
  sent_on: "2026-12-10",
  quote_no: "14316",
  ready_on: "2026-12-30",
  arrived_on: null,
  price: 10,
  items: [],
  wall_id: "w",
  code: "DW-007-1",
  project: "San Lorenzo",
  finished: false,
  ...over,
});
const late = row({ id: "late", ready_on: "2026-12-18" });
const older = row({ id: "older", ready_on: "2026-12-16" });
const waits = row({ id: "waits", quote_no: null, ready_on: null, price: null, sent_on: "2026-12-22" });
const draft = row({ id: "draft", sent_on: null, quote_no: null, ready_on: null, price: null });
const coming = row({ id: "coming" });
const came = row({ id: "came", arrived_on: "2026-12-20", kind: "black", sent_on: "2026-11-30" });

describe("where an order stands in the list", () => {
  it("past its day only once the day has gone by", () => {
    expect(standOf(late, today)).toBe("late");
    expect(standOf(row({ ready_on: today }), today)).toBe("coming");
  });
  it("past its day even when its quote was never said", () => {
    expect(standOf(row({ quote_no: null, ready_on: "2026-12-17" }), today)).toBe("late");
  });
  it("awaiting, not sent, arrived", () => {
    expect([waits, draft, came].map((o) => standOf(o, today))).toEqual(["awaiting", "draft", "arrived"]);
  });
  it("a finished project's order is never late: nobody can write it any more", () => {
    expect(standOf({ ...late, finished: true }, today)).toBe("closed");
    expect(standOf({ ...came, finished: true }, today)).toBe("arrived");
  });
});

describe("the order of the list and its figures", () => {
  const all = [came, coming, draft, waits, late, older];
  it("what needs a hand comes first, the oldest day before", () => {
    expect(sortOrders(all, today).map((o) => o.id)).toEqual(["older", "late", "waits", "draft", "coming", "came"]);
  });
  it("counts, and every figure is the length of the list it narrows to", () => {
    const f = orderFigures(all, today);
    expect(f).toEqual({ all: 6, open: 5, late: 2, awaiting: 1, arrived: 1 });
    for (const k of ["all", "open", "late", "awaiting", "arrived"] as const) {
      expect(filterOrders(all, k, "", today)).toHaveLength(f[k]);
    }
  });
  it("an order late and with no quote is in both figures", () => {
    const o = row({ quote_no: null, ready_on: "2026-12-17" });
    expect(orderFigures([o], today)).toMatchObject({ late: 1, awaiting: 1 });
  });
});

describe("narrowing", () => {
  it("finds a project, an order, a quote and Marketing's own number", () => {
    const o = row({ name: "Marketing's order 84617" });
    for (const q of ["san lor", "dw-007", "14316", "84617", " San  "]) {
      expect(filterOrders([o], "all", q, today)).toHaveLength(1);
    }
    expect(filterOrders([o], "all", "zzz", today)).toHaveLength(0);
  });
  it("by the month it was sent, and by kind; what was not sent has no month", () => {
    const all = [came, coming, draft];
    expect(monthsOf(all)).toEqual(["2026-12", "2026-11"]);
    expect(monthLabel("2026-12")).toBe("December 2026");
    expect(ordersInScope(all, "2026-11", "").map((o) => o.id)).toEqual(["came"]);
    expect(ordersInScope(all, "", "black").map((o) => o.id)).toEqual(["came"]);
    expect(ordersInScope(all, "", "")).toHaveLength(3);
  });
});

describe("what the page says", () => {
  it("how far the ready day is", () => {
    expect(readyNote(late, today)).toBe("8 days ago");
    expect(readyNote(row({ ready_on: "2026-12-25" }), today)).toBe("1 day ago");
    expect(readyNote(row({ ready_on: today }), today)).toBe("today");
    expect(readyNote(row({ ready_on: "2026-12-27" }), today)).toBe("in 1 day");
    expect(readyNote(came, today)).toBe("");
    expect(readyNote(waits, today)).toBe("");
  });
  it("adds in cents, and says what has no price", () => {
    expect(ordersFoot([row({ price: 0.1 }), row({ price: 0.2 }), waits])).toEqual({ count: 3, total: 0.3, unpriced: 1 });
  });
});

describe("what the database answers becomes lines", () => {
  const board = [
    { id: "w", code: "DW-007", account_name: "San Lorenzo", archived_at: null, completed_at: null },
    { id: "gone", code: "DW-001", account_name: "Old", archived_at: "2026-12-01", completed_at: null },
  ] as WallBoardRow[];
  const raw = {
    id: "o", wall_id: "w", order_no: 2, kind: "black", name: null, pieces: null, sent_on: null, quote_no: null,
    ready_on: null, arrived_on: null, price: "311.98", created_by: null, created_at: "",
    quote: { storage_path: "a/b/c.pdf", file_name: "c.pdf" },
    items: [{ item_id: "i", quantity: null, item: { quantity: 3 } }, { item_id: "j", quantity: 2, item: { quantity: 9 } }],
  };
  it("names it, counts its pieces, and leaves archived projects out", () => {
    const rows = toOrderRows([raw, { ...raw, id: "x", wall_id: "gone" }], board);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      code: "DW-007-2", project: "San Lorenzo", price: 311.98, finished: false,
      quote: { path: "a/b/c.pdf", file_name: "c.pdf" },
      items: [{ id: "i", quantity: 3 }, { id: "j", quantity: 2 }],
    });
  });
});

describe("who sees it", () => {
  const defs = [{ step_no: 6, key: "signage", team_id: "mkt" }] as WallStepDef[];
  const me = (over: Partial<WallAccess>): WallAccess =>
    ({ member: true, admin: false, wallOnly: true, membershipId: "m", teamIds: [], ...over }) as WallAccess;
  it("step 6's team and the admins", () => {
    expect(seesOrders(me({ admin: true }), defs)).toBe(true);
    expect(seesOrders(me({ teamIds: ["mkt"] }), defs)).toBe(true);
    expect(seesOrders(me({ teamIds: ["other"] }), defs)).toBe(false);
    expect(seesOrders(me({ member: false, admin: true }), defs)).toBe(false);
  });
});
