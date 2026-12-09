import { describe, expect, it } from "vitest";
import { VIEW_MAX } from "../image";
import { PAGE_MAX_AREA, PAGE_MAX_PX, isPdf, pageAt, pdfPageScale, pdfScale } from "../pdf";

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

describe("pdfPageScale", () => {
  it("draws a page as wide as its place on screen, in the screen's own pixels", () => {
    // a letter page in a column 700 px wide, on a screen with two pixels to the point
    expect(Math.round(612 * pdfPageScale(612, 792, 700, 2))).toBe(1400);
  });

  it("never draws coarser than one and a half pixels, so a zoom still reads", () => {
    expect(Math.round(612 * pdfPageScale(612, 792, 700, 1))).toBe(1050);
  });

  it("stops at the widest page worth drawing", () => {
    expect(Math.round(612 * pdfPageScale(612, 792, 1200, 3))).toBe(PAGE_MAX_PX);
  });

  it("brings a very long page down to what a canvas can hold", () => {
    // a roll of drawing: 1 ft wide, 20 ft long
    const k = pdfPageScale(864, 17280, 700, 2);
    expect(864 * k * 17280 * k).toBeLessThanOrEqual(PAGE_MAX_AREA + 1);
    expect(k).toBeGreaterThan(0);
  });

  it("has nothing to draw with no page or no place", () => {
    expect(pdfPageScale(0, 792, 700, 2)).toBe(0);
    expect(pdfPageScale(612, 792, 0, 2)).toBe(0);
    expect(pdfPageScale(612, Number.NaN, 700, 2)).toBe(0);
  });
});

describe("pageAt", () => {
  // three pages 1000 px tall, 12 px apart
  const tops = [0, 1012, 2024];

  it("is the first page at the top", () => {
    expect(pageAt(tops, 0, 800)).toBe(1);
  });

  it("is the page that holds the middle of what is in view", () => {
    expect(pageAt(tops, 500, 800)).toBe(1);
    expect(pageAt(tops, 700, 800)).toBe(2);
    expect(pageAt(tops, 2100, 800)).toBe(3);
  });

  it("is the last page at the very end, and the first before anything is laid out", () => {
    expect(pageAt(tops, 99999, 800)).toBe(3);
    expect(pageAt([], 0, 800)).toBe(1);
  });
});
