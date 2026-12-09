import { describe, expect, it } from "vitest";
import { canAddYard, stateCode, stateName, yardDraft, yardNote, yardProblem } from "../yard";
import type { WallAccess, WallStepDef } from "../types";

const defs = [{ step_no: 1, team_id: "sales" }, { step_no: 2, team_id: "arch" }] as WallStepDef[];
const access = (over: Partial<WallAccess>): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: false,
  membershipId: "m1",
  teamIds: [],
  ...over,
});

describe("stateCode", () => {
  it("takes the two letters, however they are typed", () => {
    expect(stateCode(" ca ")).toBe("CA");
    expect(stateCode("Tx")).toBe("TX");
  });
  it("takes the state's name too", () => {
    expect(stateCode("California")).toBe("CA");
    expect(stateCode("  new   york ")).toBe("NY");
    expect(stateCode("district of columbia")).toBe("DC");
  });
  it("takes nothing that is not a state", () => {
    expect(stateCode("")).toBeNull();
    expect(stateCode("ZZ")).toBeNull();
    expect(stateCode("Calif")).toBeNull();
  });
  it("names a state back", () => {
    expect(stateName("HI")).toBe("Hawaii");
    expect(stateName("ZZ")).toBe("");
  });
});

describe("yardProblem", () => {
  it("passes a name, a town and a state", () => {
    expect(yardProblem({ name: "Ganahl Anaheim", city: "Anaheim", state: "ca" })).toBeNull();
  });
  it("asks for a name of more than a letter", () => {
    expect(yardProblem({ name: " A ", city: "Anaheim", state: "CA" })).toBe(
      "Give the yard its name: the company and its town",
    );
    expect(yardProblem({ name: "--", city: "Anaheim", state: "CA" })).toBe(
      "Give the yard its name: the company and its town",
    );
  });
  it("asks for the town, then the state", () => {
    expect(yardProblem({ name: "Ganahl Anaheim", city: "  ", state: "CA" })).toBe("Say the town the yard is in");
    expect(yardProblem({ name: "Ganahl Anaheim", city: "Anaheim", state: "Cali" })).toBe(
      "Say the state: its two letters, or its name",
    );
  });
});

describe("canAddYard", () => {
  it("is the module admin's, wall-only or not", () => {
    expect(canAddYard(access({ admin: true, wallOnly: true }), defs)).toBe(true);
  });
  it("is a rep's on the Sales team, who keeps accounts in the app already", () => {
    expect(canAddYard(access({ teamIds: ["sales"] }), defs)).toBe(true);
  });
  it("is a wall-only person's on the Sales team too: whoever asks for walls starts her own (8 Dec)", () => {
    expect(canAddYard(access({ teamIds: ["sales"], wallOnly: true }), defs)).toBe(true);
  });
  it("is nobody else's", () => {
    expect(canAddYard(access({ teamIds: ["arch"] }), defs)).toBe(false);
    expect(canAddYard(access({ member: false, admin: true }), defs)).toBe(false);
  });
});

describe("yardNote", () => {
  it("says a new yard went into Accounts", () => {
    expect(yardNote("created", "Aloha Lumber Hilo")).toBe("“Aloha Lumber Hilo” was added to Accounts.");
  });
  it("says a name already there was used as it is", () => {
    expect(yardNote("existing", "Aloha Lumber Hilo")).toBe(
      "“Aloha Lumber Hilo” was already in Accounts: the project starts on that account.",
    );
  });
});

describe("yardDraft", () => {
  it("reads the town off a name typed the prototype's way", () => {
    expect(yardDraft("Meeks Building Solutions - Vacaville")).toEqual({
      name: "Meeks Building Solutions Vacaville",
      city: "Vacaville",
      state: "",
    });
  });
  it("reads a state after the town", () => {
    expect(yardDraft("  Dykes Lumber – Brooklyn, ny ")).toEqual({
      name: "Dykes Lumber Brooklyn",
      city: "Brooklyn",
      state: "NY",
    });
  });
  it("leaves a plain name as it is, and guesses no town", () => {
    expect(yardDraft("Ganahl  Anaheim")).toEqual({ name: "Ganahl Anaheim", city: "", state: "" });
    expect(yardDraft("Lowe's - ")).toEqual({ name: "Lowe's", city: "", state: "" });
  });
  it("keeps a hyphen that is part of a word", () => {
    expect(yardDraft("Wilson-Smith Lumber")).toEqual({ name: "Wilson-Smith Lumber", city: "", state: "" });
  });
});
