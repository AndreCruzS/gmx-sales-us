import { describe, expect, it } from "vitest";
import {
  itemsOfOrder,
  orderCode,
  orderLine,
  orderPieces,
  orderState,
  ordersMissing,
  ordersOfPiece,
  parsePrice,
  piecesForKind,
  piecesLabel,
  priceLabel,
  unordered,
} from "../orders";
import type { WallOrder, WallSignageItem } from "../types";

const order = (over: Partial<WallOrder> = {}): WallOrder => ({
  id: "o1",
  order_no: 1,
  kind: "metal",
  name: null,
  pieces: null,
  sent_on: null,
  quote_no: null,
  ready_on: null,
  arrived_on: null,
  price: null,
  items: [],
  created_by: null,
  created_at: "2026-12-24T12:00:00Z",
  ...over,
});
const item = (id: string, over: Partial<WallSignageItem> = {}) =>
  ({ id, position: 1, quantity: 1, arrival: "in_production", ...over }) as WallSignageItem;
const plaque = item("p", { plaque_species: "Ayous", plaque_profile: "Shiplap", quantity: 4 });
const sign = item("b", { content: "MAXIMO" });

describe("where an order stands is read from what was said of it", () => {
  it("not sent, awaiting its quote, quoted, arrived", () => {
    expect(orderState(order())).toBe("draft");
    expect(orderState(order({ sent_on: "2026-12-10" }))).toBe("awaiting");
    expect(orderState(order({ sent_on: "2026-12-10", quote_no: "14316" }))).toBe("awaiting");
    expect(orderState(order({ sent_on: "2026-12-10", quote_no: "14316", ready_on: "2026-12-18" }))).toBe("quoted");
    expect(orderState(order({ sent_on: "2026-12-04", arrived_on: "2026-12-11" }))).toBe("arrived");
  });
});

describe("what step 6 still needs", () => {
  it("an order, and every one of them quoted, one that arrived included", () => {
    expect(ordersMissing("DW-007", [])).toBe("Say the print orders first: none is listed yet.");
    const quoted = order({ sent_on: "2026-12-10", quote_no: "14316", ready_on: "2026-12-18" });
    expect(ordersMissing("DW-007", [quoted, order({ order_no: 2 }), order({ order_no: 3, arrived_on: "2026-12-18" })])).toBe(
      "Not quoted yet: DW-007-2, DW-007-3.",
    );
    expect(ordersMissing("DW-007", [quoted])).toBeNull();
  });
});

describe("an order's pieces", () => {
  it("are counted by how many of each, else by what was said", () => {
    expect(orderPieces(order({ items: [{ id: "a", quantity: 4 }, { id: "b", quantity: 1 }], pieces: 9 }))).toBe(5);
    expect(orderPieces(order({ pieces: 16 }))).toBe(16);
    expect(piecesLabel(orderPieces(order()))).toBe("How many pieces is not said");
    expect(piecesLabel(1)).toBe("1 piece");
  });
  it("carry the order's own quantity, not the checklist's", () => {
    expect(itemsOfOrder(order({ items: [{ id: "p", quantity: 1 }, { id: "gone", quantity: 2 }] }), [plaque, sign])).toEqual([
      { ...plaque, quantity: 1 },
    ]);
  });
  it("are plaques for a metal order, the rest for a black one, any for another", () => {
    expect(piecesForKind("metal", [plaque, sign])).toEqual([plaque]);
    expect(piecesForKind("black", [plaque, sign])).toEqual([sign]);
    expect(piecesForKind("other", [plaque, sign])).toEqual([plaque, sign]);
  });
  it("the ones in no order, and the orders one is in", () => {
    const orders = [order({ items: [{ id: "p", quantity: 4 }] }), order({ order_no: 3, items: [{ id: "p", quantity: 1 }] })];
    expect(unordered(orders, [plaque, sign])).toEqual([sign]);
    expect(ordersOfPiece("DW-004", orders, "p")).toBe("DW-004-1, DW-004-3");
    expect(ordersOfPiece("DW-004", orders, "b")).toBe("");
  });
});

describe("an order's words", () => {
  it("say its number, its quote and its day, and never its price", () => {
    expect(orderCode("DW-007", order({ order_no: 2 }))).toBe("DW-007-2");
    expect(orderLine(order())).toBe("Not sent yet");
    expect(orderLine(order({ sent_on: "2026-12-10", ready_on: "2026-12-18", price: 99 }))).toBe(
      "Ready 18 Dec 2026, sent 10 Dec 2026, awaiting the quote",
    );
  });
  it("read a price however it is typed", () => {
    expect(parsePrice("$1,221.53")).toBe("1221.53");
    expect(parsePrice("145,52")).toBe("145.52");
    expect(parsePrice("1,221")).toBe("1221");
    expect(parsePrice(" 74 ")).toBe("74");
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("about 80")).toBeUndefined();
    expect(parsePrice("-5")).toBeUndefined();
    expect(priceLabel(1221.5)).toBe("$1,221.50");
    expect(priceLabel(null)).toBe("—");
  });
});
