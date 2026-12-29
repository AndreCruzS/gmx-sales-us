import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { findAlreadyHere, takenBy, type AlreadyHere } from "../already-here";

const row = (over: Partial<AlreadyHere> = {}): AlreadyHere => ({
  name: "Ganahl Anaheim", city: "Anaheim", state: "CA", rep_name: "Deonn Deford", mine: false, ...over,
});
/** A client whose answer is `reply`, and that notes what was asked. */
function client(reply: (signal: AbortSignal) => Promise<unknown>, asked: unknown[] = []) {
  return {
    rpc: (name: string, args: unknown) => {
      asked.push([name, args]);
      return { abortSignal: reply };
    },
  } as unknown as SupabaseClient;
}

describe("what is said", () => {
  const line = (rows: AlreadyHere[], admin = false) => takenBy("ganahl-anaheim", rows, admin)?.line;
  it("says who has it and what to do", () => {
    expect(line([row()])).toBe("Ganahl Anaheim is already in the system, with Deonn Deford. Ask an admin to move it to you.");
    expect(line([row({ rep_name: null })])).toBe("Ganahl Anaheim is already in the system. Ask an admin to move it to you.");
    expect(line([row()], true)).toContain("You can move it from its page.");
  });
  it("puts the caller's own first, and says nothing when nobody has it", () => {
    expect(line([row(), row({ mine: true })])).toBe("You already have Ganahl Anaheim.");
    expect(takenBy("X", [])).toBeNull();
  });
  it("asks for another name when it is spelled exactly the same", () => {
    expect(takenBy(" Ganahl Anaheim ", [row()])).toMatchObject({ sameName: true });
    expect(takenBy(" Ganahl Anaheim ", [row()])!.line).toContain("give it its own name");
    expect(takenBy("GANAHL Anaheim", [row()])).toMatchObject({ sameName: false });
  });
});

describe("asking", () => {
  it("asks for the place, and for the same spelling anywhere", async () => {
    const asked: unknown[] = [];
    const answers = [[], [row({ city: "Fresno" }), row({ name: "GANAHL ANAHEIM" })]];
    const db = client(async () => ({ data: answers.shift(), error: null }), asked);
    const got = await findAlreadyHere(db, { name: " Ganahl Anaheim ", city: " ", state: "CA" });
    expect(got.map((r) => [r.name, r.city])).toEqual([["Ganahl Anaheim", "Fresno"]]);
    expect(asked).toEqual([
      ["account_already_here", { p_name: "Ganahl Anaheim", p_city: undefined, p_state: "CA" }],
      ["account_already_here", { p_name: "Ganahl Anaheim", p_city: undefined, p_state: undefined }],
    ]);
  });
  it("never stands in the way: a refusal, a failure and silence are all nothing", async () => {
    expect(await findAlreadyHere(client(async () => ({ data: null, error: { message: "no" } })), { name: "X" })).toEqual([]);
    expect(await findAlreadyHere(client(() => Promise.reject(new Error("offline"))), { name: "X" })).toEqual([]);
    const silent = client((signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))));
    expect(await findAlreadyHere(silent, { name: "X" }, 10)).toEqual([]);
    expect(await findAlreadyHere(client(async () => ({ data: [row()], error: null })), { name: "  " })).toEqual([]);
  });
});
