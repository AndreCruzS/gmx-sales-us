import { describe, expect, it } from "vitest";
import { clampToMin, isIsoDate, todayIso } from "@/lib/date-field";

describe("isIsoDate", () => {
  it("takes a real calendar day as YYYY-MM-DD", () => {
    expect(isIsoDate("2026-12-08")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });
  it("refuses a day that does not exist, another shape, or nothing", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-12-8")).toBe(false);
    expect(isIsoDate("12/08/2026")).toBe(false);
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });
});

describe("clampToMin", () => {
  it("lifts a day before the minimum to the minimum", () => {
    expect(clampToMin("2026-12-01", "2026-12-08")).toBe("2026-12-08");
  });
  it("keeps a day on or after the minimum", () => {
    expect(clampToMin("2026-12-08", "2026-12-08")).toBe("2026-12-08");
    expect(clampToMin("2027-01-03", "2026-12-08")).toBe("2027-01-03");
  });
  it("leaves the value alone with no minimum, and keeps an empty value empty", () => {
    expect(clampToMin("2026-12-01")).toBe("2026-12-01");
    expect(clampToMin("2026-12-01", "")).toBe("2026-12-01");
    expect(clampToMin(null, "2026-12-08")).toBeNull();
  });
  it("leaves a value that is not a day alone (the field shows it; the caller refuses it)", () => {
    expect(clampToMin("2026-02-30", "2026-12-08")).toBe("2026-02-30");
  });
});

describe("todayIso", () => {
  const NOW = new Date("2026-12-09T03:30:00Z");
  it("is the day in the zone asked for", () => {
    expect(todayIso(NOW, "America/New_York")).toBe("2026-12-08");
    expect(todayIso(NOW, "UTC")).toBe("2026-12-09");
  });
  it("falls back to the viewer's zone for an unknown zone", () => {
    expect(todayIso(NOW, "Not/AZone")).toBe(todayIso(NOW));
  });
  it("pads month and day", () => {
    expect(todayIso(new Date("2026-03-04T12:00:00Z"), "UTC")).toBe("2026-03-04");
  });
});
