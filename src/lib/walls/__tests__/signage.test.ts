import { describe, expect, it } from "vitest";
import { SIGN_ARRIVALS, arrivalLabel, countersLine, signCounters, signName } from "../signage";
import type { WallSignageItem } from "../types";

const item = (over: Partial<WallSignageItem>): WallSignageItem => ({
  id: "s1",
  position: 1,
  store_label: null,
  render_no: null,
  type_id: null,
  type: null,
  width_in: null,
  height_in: null,
  content: null,
  arrival: "in_production",
  created_by: "m1",
  created_at: "2026-12-05T10:00:00Z",
  ...over,
});

describe("a piece's arrival", () => {
  it("is one of five, in the order a piece goes through them", () => {
    expect(SIGN_ARRIVALS.map((a) => a.key)).toEqual([
      "in_production",
      "not_arrived",
      "arrived",
      "arrived_with_error",
      "shipped_to_client",
    ]);
    expect(arrivalLabel("arrived_with_error")).toBe("Arrived with error");
    expect(arrivalLabel("shipped_to_client")).toBe("Shipped to client");
    expect(arrivalLabel("lost")).toBe("lost");
    expect(arrivalLabel(null)).toBe("—");
  });
});

describe("signName", () => {
  it("is the label the store gave it, else its type, else its place in the list", () => {
    expect(signName(item({ store_label: "Decking aisle", type: "Metal Plaque" }))).toBe("Decking aisle");
    expect(signName(item({ type: "Metal Plaque" }))).toBe("Metal Plaque");
    expect(signName(item({ position: 3 }))).toBe("Piece 3");
    expect(signName(item({ store_label: "  " }))).toBe("Piece 1");
  });
});

describe("the counters", () => {
  const items = [
    item({ id: "a", arrival: "in_production" }),
    item({ id: "b", arrival: "not_arrived" }),
    item({ id: "c", arrival: "arrived" }),
    item({ id: "d", arrival: "shipped_to_client" }),
    item({ id: "e", arrival: "arrived_with_error" }),
  ];

  it("count the pieces, the ones that arrived, the ones still out and the ones with an error", () => {
    expect(signCounters(items)).toEqual({ pieces: 5, arrived: 2, notArrived: 2, withError: 1 });
    expect(signCounters([])).toEqual({ pieces: 0, arrived: 0, notArrived: 0, withError: 0 });
  });

  it("read as one line, leaving out what is nil", () => {
    expect(countersLine(items)).toBe("5 pieces · 2 arrived · 2 not arrived · 1 with an error");
    expect(countersLine([item({ arrival: "arrived" })])).toBe("1 piece · 1 arrived");
    expect(countersLine([item({})])).toBe("1 piece · 1 not arrived");
    expect(countersLine([])).toBe("No piece yet");
  });
});
