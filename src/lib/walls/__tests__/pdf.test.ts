import { describe, expect, it } from "vitest";
import { VIEW_MAX } from "../image";
import { isPdf, pdfScale } from "../pdf";

describe("pdfScale", () => {
  it("enlarges a letter page so its longest side is the light copy's", () => {
    // 8.5 x 11 in at 72 points to the inch
    const k = pdfScale(612, 792);
    expect(Math.round(792 * k)).toBe(VIEW_MAX);
    expect(Math.round(612 * k)).toBe(1236);
  });

  it("reads a landscape sheet by its width", () => {
    expect(Math.round(1224 * pdfScale(1224, 792))).toBe(VIEW_MAX);
  });

  it("brings a huge drawing down, as it brings a small page up", () => {
    expect(pdfScale(7200, 3600)).toBeCloseTo(VIEW_MAX / 7200);
    expect(pdfScale(72, 72, 480)).toBeCloseTo(480 / 72);
  });

  it("has nothing to draw for a page with no size", () => {
    expect(pdfScale(0, 792)).toBe(0);
    expect(pdfScale(612, Number.NaN)).toBe(0);
  });
});

describe("isPdf", () => {
  it("knows a PDF by its type", () => {
    expect(isPdf("application/pdf")).toBe(true);
    expect(isPdf("image/png")).toBe(false);
    expect(isPdf("application/vnd.ms-excel")).toBe(false);
  });
});
