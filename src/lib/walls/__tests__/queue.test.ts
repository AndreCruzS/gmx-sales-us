import { describe, expect, it } from "vitest";
import { serialQueue } from "../queue";

const later = <T,>(ms: number, value: T) => new Promise<T>((r) => setTimeout(() => r(value), ms));

describe("serialQueue", () => {
  it("runs what is handed over while another is in flight, in the order it arrived", async () => {
    const run = serialQueue();
    const seen: string[] = [];
    const a = run(async () => {
      await later(20, null);
      seen.push("width");
    });
    // Typed and tabbed before the first save came back: it must not be dropped.
    const b = run(async () => {
      seen.push("height");
    });
    await Promise.all([a, b]);
    expect(seen).toEqual(["width", "height"]);
  });

  it("keeps going after one fails, and hands each caller its own outcome", async () => {
    const run = serialQueue();
    const a = run(async () => {
      throw new Error("refused");
    });
    const b = run(async () => "saved");
    await expect(a).rejects.toThrow("refused");
    await expect(b).resolves.toBe("saved");
  });
});
