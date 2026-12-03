import { describe, expect, it, vi } from "vitest";
import { loadWallAccess } from "../access-cache";
import type { WallAccess } from "../types";

const access: WallAccess = { member: true, admin: false, wallOnly: true, membershipId: "m1", teamIds: [] };

describe("loadWallAccess", () => {
  it("asks once and remembers the answer for that person", async () => {
    const ask = vi.fn().mockResolvedValue(access);
    expect(await loadWallAccess("user-a", ask)).toEqual(access);
    expect(await loadWallAccess("user-a", ask)).toEqual(access);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("shares one question between callers who ask at the same moment", async () => {
    const ask = vi.fn().mockResolvedValue(access);
    await Promise.all([loadWallAccess("user-b", ask), loadWallAccess("user-b", ask)]);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("does not remember a failure: the next ask goes out again (review, 2026-12-03)", async () => {
    const ask = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(access);
    expect(await loadWallAccess("user-c", ask)).toBeNull();
    expect(await loadWallAccess("user-c", ask)).toEqual(access);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it("never hands one person another person's answer", async () => {
    const ask = vi.fn().mockResolvedValue({ ...access, admin: true });
    await loadWallAccess("user-d", vi.fn().mockResolvedValue(access));
    expect((await loadWallAccess("user-e", ask))?.admin).toBe(true);
  });
});
