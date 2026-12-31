import { describe, expect, it } from "vitest";
import { coveredFor, isHighPriority, readOrders, type FileMonth, type RecordedOrder, type StockCheck } from "../orders";

const TODAY = "2026-12-29";
const wrote = (ordered_on: string, kind: "STOCK" | "PROJECT" = "STOCK", lf: number | null = 1000): RecordedOrder => ({ account_id: "a", ordered_on, kind, lf });
const file = (month: string, lf = 800): FileMonth => ({ period: `${month}-01`, lf, houses: ["boise"] });
const look = (checked_on: string, outcome: StockCheck["outcome"], reorder_on: string | null = null): StockCheck => ({ account_id: "a", checked_on, outcome, reorder_on, note: "x" });
const read = (o: { files?: FileMonth[]; recorded?: RecordedOrder[]; checks?: StockCheck[]; coveredTo?: string | null }) =>
  readOrders({ files: [], recorded: [], checks: [], coveredTo: null, today: TODAY, ...o });

describe("the habit: 3 orders in 6 months, one for stock, no gap over 60 days", () => {
  it("orders written down", () => {
    expect(read({ recorded: [wrote("2026-10-10"), wrote("2026-11-15", "PROJECT"), wrote("2026-12-20")] })).toMatchObject({ habit: true, in6: 3, quiet: 9, alarm: null });
    expect(read({ recorded: [wrote("2026-11-15"), wrote("2026-12-20")] }).habit).toBe(false);
    expect(read({ recorded: ["2026-10-10", "2026-11-15", "2026-12-20"].map((d) => wrote(d, "PROJECT")) }).habit).toBe(false);
    expect(read({ recorded: [wrote("2026-07-05"), wrote("2026-09-20"), wrote("2026-11-10")] }).habit).toBe(false);
  });
  it("a month of a file is one order, of unknown kind, until orders of that month are written down", () => {
    expect(read({ files: [file("2026-07"), file("2026-08"), file("2026-09")], coveredTo: "2026-09-01" })).toMatchObject({ habit: true, in6: 3, lastMonthOnly: true, last: "2026-09-30" });
    expect(read({ files: [file("2026-12")], recorded: [wrote("2026-12-02"), wrote("2026-12-20")] }).in6).toBe(2);
  });
  it("two months are as close as they can have been", () => {
    // July and September: at the closest, 31 days apart.
    expect(read({ files: [file("2026-07"), file("2026-09"), file("2026-10")], coveredTo: "2026-10-01" }).habit).toBe(true);
    expect(read({ files: [file("2026-05"), file("2026-09"), file("2026-10")], coveredTo: "2026-10-01" }).habit).toBe(false);
  });
});

describe("silence is held against nobody the files have not reached", () => {
  const files = [file("2026-07"), file("2026-08"), file("2026-09")];
  it("counts the days up to the last file, not up to today", () => {
    expect(read({ files, coveredTo: "2026-09-01" })).toMatchObject({ quiet: 0, alarm: null });
    expect(read({ files, coveredTo: "2026-11-01" })).toMatchObject({ quiet: 61, alarm: "CONFIRM_STOCK" });
  });
  it("counts up to today once orders are written down", () => {
    const recorded = ["2026-08-20", "2026-09-25", "2026-11-10"].map((d) => wrote(d));
    expect(read({ recorded })).toMatchObject({ quiet: 49, alarm: "CHECK_IN" });
  });
  it("takes the slowest of the dealer's houses", () => {
    const two = [{ ...file("2026-08"), houses: ["boise", "hardwoods"] }];
    expect(coveredFor(two, new Map([["boise", "2026-10-01"], ["hardwoods", "2026-08-01"]]))).toBe("2026-08-01");
    expect(coveredFor(two, new Map([["boise", "2026-10-01"]]))).toBeNull();
    expect(coveredFor([], new Map())).toBeNull();
  });
});

describe("the look at the stock", () => {
  const recorded = ["2026-08-20", "2026-09-25", "2026-10-20"].map((d) => wrote(d));
  it("60 days asks for it, and the answer quiets it", () => {
    expect(read({ recorded })).toMatchObject({ quiet: 70, alarm: "CONFIRM_STOCK" });
    expect(read({ recorded, checks: [look("2026-12-22", "SELLING", "2027-01-20")] })).toMatchObject({ habit: true, alarm: null, atRisk: false });
    expect(read({ recorded, checks: [look("2026-12-22", "SELLING")] }).alarm).toBeNull();
    expect(read({ recorded, checks: [look("2026-11-20", "SELLING")] }).alarm).toBe("CONFIRM_STOCK");
  });
  it("the day it was expected came and went", () => {
    expect(read({ recorded, checks: [look("2026-12-01", "SELLING", "2026-12-20")] }).alarm).toBe("REORDER_DUE");
  });
  it("selling, it keeps its place even when the orders thin out", () => {
    const old = ["2026-05-20", "2026-06-25", "2026-07-20"].map((d) => wrote(d));
    expect(read({ recorded: old }).habit).toBe(false);
    expect(read({ recorded: old, checks: [look("2026-10-01", "SELLING", "2027-01-10")] }).habit).toBe(true);
  });
  it("not moving is at risk, until it orders again or a later look says otherwise", () => {
    const stuck = look("2026-12-10", "NOT_MOVING");
    expect(read({ recorded, checks: [stuck] })).toMatchObject({ atRisk: true, alarm: null });
    expect(read({ recorded: [...recorded, wrote("2026-12-20")], checks: [stuck] })).toMatchObject({ atRisk: false, check: null });
    expect(read({ recorded, checks: [stuck, look("2026-12-20", "SELLING", "2027-01-10")] }).atRisk).toBe(false);
  });
});

describe("priority by volume", () => {
  it("2,500 LF in 6 months for a yard, 5,000 for a group", () => {
    const b = read({ recorded: [wrote("2026-12-01", "STOCK", 1600), wrote("2026-11-01", "STOCK", 900)] });
    expect(b.lf6).toBe(2500);
    expect([isHighPriority(b, false), isHighPriority(b, true)]).toEqual([true, false]);
  });
  it("does not add an order to the file that already has it", () => {
    expect(read({ files: [file("2026-12", 2000)], recorded: [wrote("2026-12-05", "STOCK", 1500)] }).lf6).toBe(2000);
    expect(read({ files: [file("2026-05", 9000), file("2026-10", 100)], coveredTo: "2026-11-01" }).lf6).toBe(100);
  });
  it("a dealer with nothing is not anything", () => {
    expect(read({})).toMatchObject({ habit: false, lf6: 0, last: null, quiet: null, atRisk: false, alarm: null });
  });
});

describe("active: 2,500 LF in 6 months, the habit, or stock (Andre, 2026-12-31)", () => {
  it("one real purchase in a distributor's file is enough; a small one is not", () => {
    // Burton Lumber: 2,977 LF in August, and no file of that house since.
    expect(read({ files: [file("2026-08", 2977)], coveredTo: "2026-08-01" })).toMatchObject({ active: true, habit: false, in6: 1, alarm: null });
    expect(read({ files: [file("2026-08", 6)], coveredTo: "2026-08-01" })).toMatchObject({ active: false, in6: 1 });
    expect([2499, 2500].map((lf) => read({ recorded: [wrote("2026-12-20", "PROJECT", lf)] }).active)).toEqual([false, true]);
  });
  it("adds up what they bought in the 6 months; an order with no LF adds nothing", () => {
    expect(read({ recorded: [wrote("2026-12-20", "STOCK", 1300), wrote("2026-10-20", "STOCK", 1200)] }).active).toBe(true);
    expect(read({ recorded: [wrote("2026-12-20", "STOCK", null)] }).active).toBe(false);
  });
  it("the habit is enough, whatever the LF", () => {
    expect(read({ recorded: ["2026-10-10", "2026-11-15", "2026-12-20"].map((d) => wrote(d, "STOCK", 100)) })).toMatchObject({ active: true, habit: true });
  });
  it("6 months with nothing, and it is not", () => {
    expect(read({ recorded: [wrote("2026-06-20", "STOCK", 9000)] }).active).toBe(false);
    expect(read({ files: [file("2026-02", 9000)], coveredTo: "2026-10-01" }).active).toBe(false);
    expect(read({}).active).toBe(false);
  });
  it("stock on the yard is, moving or not, for as long as an order would be", () => {
    expect(read({ checks: [look("2026-12-01", "SELLING")] }).active).toBe(true);
    expect(read({ checks: [look("2026-12-01", "NOT_MOVING")] })).toMatchObject({ active: true, atRisk: true });
    expect(read({ checks: [look("2026-05-01", "SELLING")] }).active).toBe(false);
  });
  it("the 45 and 60 days are counted from the first real order", () => {
    expect(read({ recorded: [wrote("2026-11-10", "STOCK", 3000)] })).toMatchObject({ quiet: 49, alarm: "CHECK_IN" });
    expect(read({ recorded: [wrote("2026-11-10", "STOCK", 300)] })).toMatchObject({ quiet: 49, alarm: null });
  });
});
