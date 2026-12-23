// Display Walls — THE METAL PLAQUES THERE ARE (Marketing's own reference, the
// sheet "SIGN REFERENCE 3x4in" Gabriela Traya keeps: 7,686 plaques, one for
// every species × profile × coating × texture that exists).
//
// The sheet is a product of four short lists, whole: every profile a species
// is made in comes in every coating of its collection and every texture. So
// what is kept here is the lists, not the rows — and a plaque is chosen by
// four words, each offered only where it exists. This is NOT the product
// catalogue (that one lives elsewhere): it is which plaque artworks exist.
//
// Generated from the sheet as it stood on 23 Dec 2026, and the four NATURAL
// coatings of the Thermo woods, which the sheet leaves out and which are right
// (Andre, the same day): their art is in the folder beside the others'. Pearl
// is new and has no art yet; it is offered, and the screens say it has none.
// Clear Radiata's plain "Nickel Gap" is not on the sheet either: its art is in the
// folder (smooth only) and was printed in order 84617, so it is in (Andre, the
// same day; to take it out again, drop its line below). A profile or a coating
// added to the sheet is added here.

export type PlaqueCollection = "Thermo" | "Accoya" | "Hardwood";

/** The coatings a collection's plaques come in. "None" is the bare wood. */
export const PLAQUE_COATINGS: Record<PlaqueCollection, readonly string[]> = {
  Thermo: ["None", "Natural", "Ash Natural", "Ayous Natural", "Clear Radiata Natural", "Scandinavian Natural", "Bangkirai", "Conditioner", "Deep Black", "Ebony", "Oak", "Pearl", "Teak", "Walnut", "White Oak"],
  Accoya: ["None", "Conditioner", "Natural", "Ash Natural", "Ayous Natural", "Clear Radiata Natural", "Scandinavian Natural"],
  Hardwood: ["None"],
};

/** The textures every plaque comes in. "None" is smooth. */
export const PLAQUE_TEXTURES: readonly string[] = ["None", "Charred", "Hemline", "Rough Sawn", "Wire Brushed", "Wire Brushed Pronounced", "Wire Brushed Subtle"];

/** Each species: its collection and the profiles it is made in, as the sheet names them. */
export const PLAQUE_SPECIES: Record<string, { collection: PlaqueCollection; profiles: readonly string[] }> = {
  "Ash": {
    collection: "Thermo",
    profiles: [
      "Capriccio",
      "Concave",
      "Elevato Duo",
      "Elevato Trio",
      "Enduro D",
      "Fluteline",
      "Flutetone",
      "Nature Line",
      "Nickel Gap - Square Back",
      "Profile #1",
      "Profile #2",
      "Profile #3",
      "Profile #5 5/4",
      "Rondo",
      "Rondo Plus",
      "S4S E4E",
      "Shiplap",
      "Skyline",
      "T&G V-Joint - 2 Sides",
      "T&G V-Joint - Nickel Gap",
      "Volluto",
      "Volluto Max",
      "Wave",
      "Wave Plus",
      "Wood Line",
    ],
  },
  "Ayous": {
    collection: "Thermo",
    profiles: [
      "Capriccio",
      "Concave",
      "Elevato Duo",
      "Elevato Trio",
      "Fluteline",
      "Flutetone",
      "Nature Line",
      "Nickel Gap - Square Back",
      "Profile #1",
      "Profile #2",
      "Profile #3",
      "Profile #5 3/4",
      "Rondo",
      "Rondo Plus",
      "S4S E4E",
      "Shiplap",
      "Skyline",
      "T&G V-Joint - 2 Sides",
      "T&G V-Joint - Nickel Gap",
      "T&G V-Joint - Square Back",
      "Volluto",
      "Volluto Max",
      "Wave",
      "Wave Plus",
    ],
  },
  "Clear Radiata": {
    collection: "Thermo",
    profiles: [
      "Capriccio",
      "Concave",
      "Elevato Trio",
      "Enduro D",
      "Fluteline",
      "Flutetone",
      "Nature Line",
      "Nickel Gap",
      "Profile #1",
      "Profile #2",
      "Profile #3",
      "Profile #5 3/4",
      "Profile #5 5/4",
      "Rondo",
      "Rondo Plus",
      "S4S E4E",
      "Shiplap",
      "Skyline",
      "T&G V-Joint - 2 Sides",
      "T&G V-Joint - Nickel Gap",
      "Volluto",
      "Volluto Max",
      "Wave",
      "Wave Plus",
      "Wood Line",
    ],
  },
  "Scandinavian": {
    collection: "Thermo",
    profiles: [
      "Capriccio",
      "Concave",
      "Enduro D",
      "Fluteline",
      "Flutetone",
      "Nature Line",
      "Nickel Gap - Square Back",
      "Profile #1",
      "Profile #2",
      "Profile #3",
      "Profile #5 3/4",
      "Profile #5 5/4",
      "Rondo",
      "Rondo Plus",
      "S4S E4E",
      "Shiplap",
      "T&G V-Joint - 2 Sides",
      "T&G V-Joint - Nickel Gap",
      "T&G V-Joint - Square Back",
      "Volluto",
      "Volluto Max",
      "Wave",
      "Wave Plus",
      "Wood Line",
    ],
  },
  "Accoya Grey": {
    collection: "Accoya",
    profiles: [
      "S4S E4E",
    ],
  },
  "Accoya Ipe-Brown": {
    collection: "Accoya",
    profiles: [
      "S4S E4E",
    ],
  },
  "Accoya Natural": {
    collection: "Accoya",
    profiles: [
      "S4S E4E",
    ],
  },
  "Balata Wood": {
    collection: "Hardwood",
    profiles: [
      "Pre-Grooved",
      "S4S E4E",
    ],
  },
  "Bulletwood": {
    collection: "Hardwood",
    profiles: [
      "Pre-Grooved",
      "S4S E4E",
    ],
  },
  "Cumaru": {
    collection: "Hardwood",
    profiles: [
      "Pre-Grooved",
      "S4S E4E",
    ],
  },
  "Garapa": {
    collection: "Hardwood",
    profiles: [
      "Pre-Grooved",
      "S4S E4E",
    ],
  },
  "Ipe": {
    collection: "Hardwood",
    profiles: [
      "Pre-Grooved",
      "S4S E4E",
    ],
  },
};

export const PLAQUE_SPECIES_NAMES: readonly string[] = Object.keys(PLAQUE_SPECIES);

export function collectionOf(species: string | null | undefined): PlaqueCollection | null {
  return (species && PLAQUE_SPECIES[species]?.collection) || null;
}

/** The profiles a species is made in; none for a species the sheet does not know. */
export function profilesOf(species: string | null | undefined): readonly string[] {
  return (species && PLAQUE_SPECIES[species]?.profiles) || [];
}

/** The coatings a species' plaques come in. */
export function coatingsOf(species: string | null | undefined): readonly string[] {
  const c = collectionOf(species);
  return c ? PLAQUE_COATINGS[c] : [];
}

export interface PlaqueWords {
  plaque_species: string | null;
  plaque_profile: string | null;
  plaque_coating: string | null;
  plaque_texture: string | null;
}

/** Is this piece a metal plaque: one that says its species? */
export function isPlaque(item: { plaque_species?: string | null }): boolean {
  return !!item.plaque_species;
}

/** Does the reference hold this very plaque? A word that is missing, or one the sheet has not, is a no. */
export function plaqueExists(p: PlaqueWords): boolean {
  return (
    !!p.plaque_species &&
    !!p.plaque_profile &&
    profilesOf(p.plaque_species).includes(p.plaque_profile) &&
    coatingsOf(p.plaque_species).includes(p.plaque_coating ?? "None") &&
    PLAQUE_TEXTURES.includes(p.plaque_texture ?? "None")
  );
}

/** What is still to be said of a plaque before it can be ordered. */
export function plaqueMissing(p: PlaqueWords): string[] {
  const out: string[] = [];
  if (!p.plaque_species) out.push("species");
  if (!p.plaque_profile) out.push("profile");
  return out;
}

/**
 * When a species changes, what was chosen stays where the new species has it
 * too, and is cleared where it has not: a profile Ash is made in and Ipe is
 * not must not ride along unseen.
 */
export function plaqueAfterSpecies(p: PlaqueWords, species: string): PlaqueWords {
  return {
    plaque_species: species,
    plaque_profile: p.plaque_profile && profilesOf(species).includes(p.plaque_profile) ? p.plaque_profile : null,
    plaque_coating: p.plaque_coating && coatingsOf(species).includes(p.plaque_coating) ? p.plaque_coating : "None",
    plaque_texture: p.plaque_texture && PLAQUE_TEXTURES.includes(p.plaque_texture) ? p.plaque_texture : "None",
  };
}

/** "Ayous · T&G V-Joint - Nickel Gap · Ebony": a plaque in one line, the bare ones left unsaid. */
export function plaqueName(p: PlaqueWords): string {
  return [
    p.plaque_species,
    p.plaque_profile,
    p.plaque_coating && p.plaque_coating !== "None" ? p.plaque_coating : null,
    p.plaque_texture && p.plaque_texture !== "None" ? p.plaque_texture : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
