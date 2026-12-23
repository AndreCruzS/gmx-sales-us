import { describe, expect, it } from "vitest";
import { PLAQUE_SPECIES, PLAQUE_SPECIES_NAMES, PLAQUE_TEXTURES, coatingsOf, plaqueExists } from "../plaques";

describe("the metal plaques there are", () => {
  it("are the sheet's 7,686 and the four Natural coatings of the Thermo woods", () => {
    const all = PLAQUE_SPECIES_NAMES.reduce(
      (n, s) => n + PLAQUE_SPECIES[s].profiles.length * coatingsOf(s).length * PLAQUE_TEXTURES.length,
      0,
    );
    // 97 Thermo profiles, in seven textures, in four more coatings.
    expect(all).toBe(7686 + 97 * 7 * 4);
  });
  it("come in Natural on a Thermo wood, and not on a hardwood", () => {
    for (const coating of ["Natural", "Ash Natural", "Ayous Natural", "Clear Radiata Natural", "Scandinavian Natural", "Pearl"]) {
      const p = { plaque_profile: "S4S E4E", plaque_coating: coating, plaque_texture: "None" };
      expect(plaqueExists({ plaque_species: "Ayous", ...p })).toBe(true);
      expect(plaqueExists({ plaque_species: "Ipe", ...p })).toBe(false);
    }
  });
});
