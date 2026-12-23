import { describe, expect, it } from "vitest";
import { PLAQUE_SPECIES, PLAQUE_SPECIES_NAMES, PLAQUE_TEXTURES, coatingsOf, plaqueExists } from "../plaques";

describe("the metal plaques there are", () => {
  it("are the sheet's 7,686, the four Natural coatings of the Thermo woods, and Clear Radiata's Nickel Gap", () => {
    const all = PLAQUE_SPECIES_NAMES.reduce(
      (n, s) => n + PLAQUE_SPECIES[s].profiles.length * coatingsOf(s).length * PLAQUE_TEXTURES.length,
      0,
    );
    // 97 Thermo profiles, in seven textures, in four more coatings.
    // And one profile more, in the fifteen Thermo coatings and seven textures.
    expect(all).toBe(7686 + 97 * 7 * 4 + 15 * 7);
  });
  it("include the plain Nickel Gap on Clear Radiata alone", () => {
    const p = { plaque_profile: "Nickel Gap", plaque_coating: "Teak", plaque_texture: "None" };
    expect(PLAQUE_SPECIES_NAMES.filter((s) => plaqueExists({ plaque_species: s, ...p }))).toEqual(["Clear Radiata"]);
  });
  it("come in Natural on a Thermo wood, and not on a hardwood", () => {
    for (const coating of ["Natural", "Ash Natural", "Ayous Natural", "Clear Radiata Natural", "Scandinavian Natural", "Pearl"]) {
      const p = { plaque_profile: "S4S E4E", plaque_coating: coating, plaque_texture: "None" };
      expect(plaqueExists({ plaque_species: "Ayous", ...p })).toBe(true);
      expect(plaqueExists({ plaque_species: "Ipe", ...p })).toBe(false);
    }
  });
});
