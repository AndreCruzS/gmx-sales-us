import { describe, expect, it } from "vitest";
import { formatMeasure, parseMeasure, parseSize, sizeLabel } from "../measure";

describe("parseMeasure", () => {
  it("reads plain inches", () => {
    expect(parseMeasure("115")).toBe(115);
    expect(parseMeasure(" 115.5 ")).toBe(115.5);
    expect(parseMeasure('115"')).toBe(115);
    expect(parseMeasure("115 in")).toBe(115);
    expect(parseMeasure("115,5")).toBe(115.5);
  });

  it("reads feet, and feet with inches, the way people write them", () => {
    expect(parseMeasure("9'")).toBe(108);
    expect(parseMeasure("9' 7\"")).toBe(115);
    expect(parseMeasure("9’ 7”")).toBe(115);
    expect(parseMeasure("9ft 7.5in")).toBe(115.5);
    expect(parseMeasure("7 ft")).toBe(84);
    expect(parseMeasure("9' 7")).toBe(115);
  });

  it("gives nothing for what is not a measure", () => {
    expect(parseMeasure("")).toBeNull();
    expect(parseMeasure("   ")).toBeNull();
    expect(parseMeasure("0")).toBeNull();
    expect(parseMeasure("-3")).toBeNull();
    expect(parseMeasure("wide")).toBeNull();
    expect(parseMeasure("9' wide")).toBeNull();
    expect(parseMeasure("100000")).toBeNull(); // over what the column holds
  });

  it("keeps two decimals at most", () => {
    expect(parseMeasure("11.456")).toBe(11.46);
  });
});

describe("formatMeasure", () => {
  it("says inches, and feet beside them once there is a foot", () => {
    expect(formatMeasure(115)).toBe("115″ · 9′ 7″");
    expect(formatMeasure(42)).toBe("42″ · 3′ 6″");
    expect(formatMeasure(108)).toBe("108″ · 9′");
    expect(formatMeasure(115.5)).toBe("115.5″ · 9′ 7.5″");
    expect(formatMeasure(11.5)).toBe("11.5″");
  });

  it("is a dash when there is no measure", () => {
    expect(formatMeasure(null)).toBe("—");
  });
});

describe("parseSize — a sign piece's size, typed the way the team writes it", () => {
  it("reads two measures either side of an x", () => {
    expect(parseSize("20 x 30")).toEqual({ width_in: 20, height_in: 30 });
    expect(parseSize("20x30")).toEqual({ width_in: 20, height_in: 30 });
    expect(parseSize("20 X 30")).toEqual({ width_in: 20, height_in: 30 });
    expect(parseSize("20 × 30")).toEqual({ width_in: 20, height_in: 30 });
    expect(parseSize("20 by 30")).toEqual({ width_in: 20, height_in: 30 });
  });
  it("reads each side as a measure is read anywhere: inches, feet, both", () => {
    expect(parseSize('20" x 30"')).toEqual({ width_in: 20, height_in: 30 });
    expect(parseSize("9ft x 2ft")).toEqual({ width_in: 108, height_in: 24 });
    expect(parseSize("20ft x 1ft 2.9375in")).toEqual({ width_in: 240, height_in: 14.94 });
    expect(parseSize("14,5 x 30 in")).toEqual({ width_in: 14.5, height_in: 30 });
  });
  it("is empty for nothing typed: a piece may have no size", () => {
    expect(parseSize("")).toBe("empty");
    expect(parseSize("   ")).toBe("empty");
  });
  it("is not a size when it is not two measures, and never guesses", () => {
    for (const t of ["20", "x 30", "20 x", "20 x 30 x 4", "big", "20 x thirty", "0 x 30", "-20 x 30"]) {
      expect(parseSize(t)).toBeNull();
    }
  });
});

describe("sizeLabel — the size said back", () => {
  it("is width by height in inches", () => {
    expect(sizeLabel(20, 30)).toBe("20″ × 30″");
    expect(sizeLabel(240, 14.94)).toBe("240″ × 14.94″");
  });
  it("is what there is when one side is missing, and nothing when both are", () => {
    expect(sizeLabel(20, null)).toBe("20″ × —");
    expect(sizeLabel(null, null)).toBe("");
  });
});
