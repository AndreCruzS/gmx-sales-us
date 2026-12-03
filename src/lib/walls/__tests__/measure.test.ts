import { describe, expect, it } from "vitest";
import { formatMeasure, parseMeasure } from "../measure";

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
