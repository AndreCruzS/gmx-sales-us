import { describe, expect, it } from "vitest";
import { favoriteSpecies } from "@/lib/catalog/search";
import { renderWallEvent } from "../events";
import { addSpecies, canEditSpecies, removeSpecies, speciesChange, speciesProblem, suggestSpecies } from "../species";
import type { WallAccess, WallStepDef } from "../types";

describe("a project's species", () => {
  it("adds a name tidied, once whatever its letters", () => {
    expect(addSpecies(["Ipe"], "  Thermo   Ayous ")).toEqual(["Ipe", "Thermo Ayous"]);
    expect(addSpecies(["Ipe"], "IPE")).toEqual(["Ipe"]);
    expect(addSpecies(["Ipe"], "   ")).toEqual(["Ipe"]);
    expect(addSpecies(["Ipe"], "a".repeat(41))).toEqual(["Ipe"]);
    expect(addSpecies(Array.from({ length: 20 }, (_, i) => `S${i}`), "One more")).toHaveLength(20);
    expect(removeSpecies(["Ipe", "Cumaru"], "ipe")).toEqual(["Cumaru"]);
  });

  it("says why a name cannot be added", () => {
    expect(speciesProblem(["Ipe"], "")).toBeNull();
    expect(speciesProblem(["Ipe"], "Garapa")).toBeNull();
    expect(speciesProblem(["Ipe"], "ipe ")).toBe("Ipe is already on the project.");
    expect(speciesProblem([], "a".repeat(41))).toBe("A species' name has forty characters at most.");
  });

  it("offers the catalog's names not on the project: those that start with what was typed first", () => {
    const catalog = ["Accoya", "Ayous", "Cumaru", "Garapa", "Ipe", "Thermo Ayous"];
    expect(suggestSpecies(catalog, ["Ipe"], "ay")).toEqual(["Ayous", "Thermo Ayous"]);
    expect(suggestSpecies(catalog, ["Ayous"], "AY")).toEqual(["Thermo Ayous"]);
    expect(suggestSpecies(catalog, [], "", 3)).toEqual(["Accoya", "Ayous", "Cumaru"]);
    expect(suggestSpecies(catalog, [], "zz")).toEqual([]);
  });

  it("offers the species of the quote's favourites first, read off that one list", () => {
    expect(favoriteSpecies()).toEqual(["Ayous", "Scandi Pine", "Ash", "Radiata"]);
    expect(favoriteSpecies([{ label: "Ash 5/4x6 · S4S" }, { label: "Ash 1x6 · S4S" }, { label: "Cumaru" }])).toEqual(["Ash", "Cumaru"]);
    // Offered in the list's own order when nothing is typed.
    expect(suggestSpecies(["Ayous", "Scandi Pine", "Ash", "Radiata", "Accoya"], ["Ash"], "", 3)).toEqual(["Ayous", "Scandi Pine", "Radiata"]);
  });

  it("is said by step 1 and by Design & Rendering, on a project still open", () => {
    const defs = [
      { step_no: 1, key: "general", team_id: "sales" },
      { step_no: 2, key: "renderings", team_id: "design" },
      { step_no: 9, key: "installation", team_id: "install" },
    ] as unknown as WallStepDef[];
    const who = (teamIds: string[], admin = false) => ({ member: true, admin, teamIds, stepNos: [] }) as unknown as WallAccess;
    const open = { archived_at: null, completed_at: null };
    expect(canEditSpecies(who(["sales"]), defs, open)).toBe(true);
    expect(canEditSpecies(who(["design"]), defs, open)).toBe(true);
    expect(canEditSpecies(who(["install"]), defs, open)).toBe(false);
    expect(canEditSpecies(who([], true), defs, { archived_at: "2026-12-01", completed_at: null })).toBe(false);
  });

  it("writes the change in the history", () => {
    expect(speciesChange(["Garapa", "Ipe"], ["Cumaru"])).toBe("added Garapa and Ipe, took out Cumaru");
    expect(speciesChange([], ["Cumaru"])).toBe("took out Cumaru");
    const e = { id: "e", wall_id: "w", step_no: 1, kind: "species_set", params: { added: ["Garapa"], removed: [] }, actor_id: "m", created_at: "2026-12-12T10:00:00Z", seq: 1 };
    const ctx = { people: [{ membership_id: "m", full_name: "Deon Carter" }], defs: [] };
    expect(renderWallEvent(e as never, ctx as never)).toBe("Deon Carter added Garapa · species");
  });
});
