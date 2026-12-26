import { describe, expect, it } from "vitest";
import { quoteFound, startingPrices } from "../quote";
import type { QuoteReading } from "../quote-schema";

const line = (price: number | null, po: string | null, description = "Polyestyrene Cal 030") => ({ description, price, po });
/** Invoice 83345, as the printer sent it: two POs, 7% tax. */
const two = (over: Partial<QuoteReading> = {}): QuoteReading => ({
  number: "83345",
  quote_date: "2026-12-11",
  ready_date: "2026-12-16",
  subtotal: 695.74,
  shipping: 0,
  postage: 0,
  tax: 48.7,
  total: 744.44,
  lines: [
    line(69.16, "226081", 'Signs 2" x 2" Silver brush maxmetal signs'),
    line(34.48, "814714"),
    line(74.31, "814714"),
    line(44.01, "814714"),
    line(340.28, "814714"),
    line(133.5, "814714"),
  ],
  ...over,
});
/** Invoice 83348: one PO, and a pickup two days before its own date. */
const one = (over: Partial<QuoteReading> = {}): QuoteReading =>
  two({ number: "83348", ready_date: "2026-12-09", subtotal: 50, tax: 3.5, total: 53.5, lines: [line(50, "697350")], ...over });
const metal = { id: "m", kind: "metal" as const };
const black = { id: "b", kind: "black" as const };

describe("the pickup day", () => {
  it("is taken when it can be right", () => {
    const f = quoteFound(two(), "2026-12-09");
    expect(f.readyOn).toBe("2026-12-16");
    expect(f.warnings).toEqual([]);
  });
  it("is taken on the quote's own day", () => {
    expect(quoteFound(two({ ready_date: "2026-12-11" }), "2026-12-11").readyOn).toBe("2026-12-11");
  });
  it("is left empty, and says why, before the quote's own date", () => {
    const f = quoteFound(one(), "2026-12-03");
    expect(f.readyOn).toBe("");
    expect(f.warnings).toHaveLength(1);
    expect(f.warnings[0]).toMatch(/before its own date/);
  });
  it("is left empty before the day the order was sent", () => {
    const f = quoteFound(two(), "2026-12-18");
    expect(f.readyOn).toBe("");
    expect(f.warnings[0]).toMatch(/before the order was sent/);
  });
  it("is left empty when what was read is no day", () => {
    expect(quoteFound(two({ ready_date: "2026-02-30" }), null).readyOn).toBe("");
    expect(quoteFound(two({ ready_date: "12/16/2026" }), null).readyOn).toBe("");
    expect(quoteFound(two({ ready_date: null }), null).warnings).toEqual([]);
  });
});

describe("the price", () => {
  it("is the total, tax included", () => {
    const f = quoteFound(one(), null);
    expect(f.totalCents).toBe(5350);
    expect(startingPrices(f, [metal])).toEqual({ m: "53.50" });
  });
  it("is left empty when the amounts do not add up to it", () => {
    const f = quoteFound(two({ total: 774.44 }), null);
    expect(f.totalCents).toBeNull();
    expect(f.parts).toEqual([]);
    expect(f.warnings[0]).toMatch(/do not add up/);
    expect(startingPrices(f, [metal])).toEqual({ m: "" });
  });
  it("is taken when the paper prints no subtotal", () => {
    expect(quoteFound(two({ subtotal: null, tax: null }), null).totalCents).toBe(74444);
  });
});

describe("one paper for two orders", () => {
  it("gives each PO what Marketing's sheet has for it", () => {
    expect(quoteFound(two(), null).parts).toEqual([
      { po: "226081", kind: "metal", cents: 7400 },
      { po: "814714", kind: "black", cents: 67044 },
    ]);
  });
  it("puts each part on the order of its kind", () => {
    expect(startingPrices(quoteFound(two(), null), [metal, black])).toEqual({ m: "74.00", b: "670.44" });
  });
  it("puts nothing where two orders could be meant", () => {
    expect(startingPrices(quoteFound(two(), null), [metal, black, { id: "b2", kind: "black" }])).toEqual({
      m: "74.00",
      b: "",
      b2: "",
    });
  });
  it("the parts are always the total, to the cent", () => {
    const f = quoteFound(two({ subtotal: 30, tax: 0.01, total: 30.01, lines: [line(10, "1"), line(10, "2"), line(10, "3")] }), null);
    expect(f.parts.reduce((n, p) => n + p.cents, 0)).toBe(3001);
  });
  it("says no parts when a line names no PO, or the lines are not the subtotal", () => {
    const lines = two().lines;
    expect(quoteFound(two({ lines: [...lines.slice(1), line(69.16, null)] }), null).parts).toEqual([]);
    expect(quoteFound(two({ lines: lines.slice(1) }), null).parts).toEqual([]);
  });
});
