import { describe, expect, it } from "vitest";
import {
  TAKEOFF_STATUSES,
  canTick,
  canUntick,
  lineName,
  statusLine,
  takeoffStatusLabel,
  tickedCount,
} from "../takeoff";
import type { WallAccess, WallTakeoffLine } from "../types";

const access = (over: Partial<WallAccess>): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: true,
  membershipId: "m1",
  teamIds: [],
  ...over,
});

const line = (over: Partial<WallTakeoffLine>): WallTakeoffLine => ({
  id: "l1",
  position: 1,
  action: "Approved by",
  label: "Architecture",
  member_id: null,
  checked_at: null,
  checked_by: null,
  checked_name: null,
  ...over,
});

describe("the take-off's status", () => {
  it("is being revised or approved", () => {
    expect(TAKEOFF_STATUSES.map((s) => s.key)).toEqual(["revising", "approved"]);
    expect(takeoffStatusLabel("approved")).toBe("Approved");
    expect(takeoffStatusLabel("revising")).toBe("Revising");
    expect(takeoffStatusLabel(undefined)).toBe("—");
  });
});

describe("an approval line", () => {
  it("is named by what is done and by whom", () => {
    expect(lineName(line({}))).toBe("Approved by · Architecture");
    expect(lineName(line({ action: "Sent to Produce by", label: "Marketing" }))).toBe("Sent to Produce by · Marketing");
    expect(lineName({ action: "", label: "Leadership" })).toBe("Leadership");
  });

  it("is counted: how many are ticked, of how many", () => {
    expect(tickedCount([])).toEqual({ ticked: 0, of: 0 });
    expect(
      tickedCount([line({}), line({ id: "l2", checked_at: "2026-12-04T10:00:00Z" }), line({ id: "l3" })]),
    ).toEqual({ ticked: 1, of: 3 });
  });

  it("is ticked by the person named on it, or by an admin of the module", () => {
    expect(canTick(line({ member_id: "m1" }), access({}))).toBe(true);
    expect(canTick(line({ member_id: "m2" }), access({}))).toBe(false);
    expect(canTick(line({}), access({}))).toBe(false);
    expect(canTick(line({}), access({ admin: true }))).toBe(true);
    expect(canTick(line({ member_id: "m1" }), access({ member: false }))).toBe(false);
  });

  it("is not ticked twice", () => {
    expect(canTick(line({ member_id: "m1", checked_at: "2026-12-04T10:00:00Z" }), access({}))).toBe(false);
  });

  it("is taken back by who ticked it, or by an admin", () => {
    const ticked = line({ checked_at: "2026-12-04T10:00:00Z", checked_by: "m1" });
    expect(canUntick(ticked, access({}))).toBe(true);
    expect(canUntick(ticked, access({ membershipId: "m2" }))).toBe(false);
    expect(canUntick(ticked, access({ membershipId: "m2", admin: true }))).toBe(true);
    expect(canUntick(line({}), access({ admin: true }))).toBe(false);
  });

  it("brought over ticked from the prototype is nobody's here: only an admin takes it back", () => {
    const imported = line({ checked_at: "2026-11-20T00:00:00Z", checked_by: null, checked_name: "Keicy" });
    expect(canUntick(imported, access({}))).toBe(false);
    expect(canUntick(imported, access({ admin: true }))).toBe(true);
  });
});

describe("the line under the take-off's status", () => {
  it("says since when and who said it", () => {
    expect(statusLine("approved", "1 Dec", "Kelcy Batista", 0)).toBe("Approved since 1 Dec by Kelcy Batista");
    expect(statusLine("revising", "3 Dec", "Kelcy Batista", 0)).toBe("Revising since 3 Dec by Kelcy Batista");
  });

  it("names nobody for a status brought over from the prototype: nobody here said it", () => {
    expect(statusLine("approved", "1 Dec", null, 0)).toBe("Approved since 1 Dec");
  });

  it("says when take-off files were added after the approval", () => {
    expect(statusLine("approved", "1 Dec", "Kelcy Batista", 1)).toBe(
      "Approved since 1 Dec by Kelcy Batista · 1 take-off file added since",
    );
    expect(statusLine("approved", "1 Dec", null, 2)).toBe("Approved since 1 Dec · 2 take-off files added since");
  });
});
