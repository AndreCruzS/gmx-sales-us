import { describe, expect, it } from "vitest";
import { THUMB_MAX, VIEW_MAX, viewSize } from "../image";

describe("viewSize", () => {
  it("brings the longest side down to the limit and keeps the shape", () => {
    expect(viewSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(viewSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(viewSize(8000, 500)).toEqual({ width: 1600, height: 100 });
    expect(viewSize(1601, 1)).toEqual({ width: 1600, height: 1 });
  });

  it("never enlarges", () => {
    expect(viewSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(viewSize(300, 200, THUMB_MAX)).toEqual({ width: 300, height: 200 });
  });

  it("makes the thumbnail from the same rule, smaller", () => {
    expect(VIEW_MAX).toBe(1600);
    expect(THUMB_MAX).toBe(480);
    expect(viewSize(4032, 3024, THUMB_MAX)).toEqual({ width: 480, height: 360 });
  });

  it("never gives a side of zero", () => {
    expect(viewSize(10000, 2, THUMB_MAX)).toEqual({ width: 480, height: 1 });
  });
});
