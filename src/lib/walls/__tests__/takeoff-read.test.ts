import { describe, expect, it } from "vitest";
import fx from "./fixtures/takeoff-signs.json";
import { plaqueExists } from "../plaques";
import {
  readMeasure,
  readPlaque,
  readProfile,
  readQuantity,
  readSize,
  readSummary,
  readTakeoffSigns,
  type PageText,
} from "../takeoff-read";

// The sign pages of four real take-offs, as pdf.js hands their text over, and
// one take-off of another shape (no "Sign / Size" table).
const pages = fx as unknown as Record<string, PageText[][]>;

describe("a measure as the take-off writes it", () => {
  it("is feet and inches, with a fraction", () => {
    expect(readMeasure("19’ 3/16”")).toBe(228.19);
    expect(readMeasure("2’ 11”")).toBe(35);
    expect(readMeasure("11”")).toBe(11);
    expect(readMeasure("6’")).toBe(72);
    expect(readMeasure("1’3”")).toBe(15);
    expect(readMeasure("8 1/2”")).toBe(8.5);
    expect(readMeasure("3' 5\"")).toBe(41);
  });
  it("is nothing when it is not a measure", () => {
    expect(readMeasure("TBD")).toBeNull();
    expect(readMeasure("Metal Sign")).toBeNull();
    expect(readMeasure("")).toBeNull();
    expect(readMeasure("0”")).toBeNull();
  });
  it("comes in pairs, as written", () => {
    expect(readSize("39’ 9” x 2’ 11”")).toEqual({ width_in: 477, height_in: 35 });
    expect(readSize("1’3”x12’5”")).toEqual({ width_in: 15, height_in: 149 });
    expect(readSize("TBD")).toBeNull();
    expect(readSize("4 diferent pieces")).toBeNull();
  });
});

describe("how many", () => {
  it("is said in pieces, and taken out of the words", () => {
    expect(readQuantity("Maximo Welcome Plate 2 Pcs")).toEqual({ quantity: 2, rest: "Maximo Welcome Plate" });
    expect(readQuantity("3pcs")).toEqual({ quantity: 3, rest: "" });
    expect(readQuantity("4 diferent pieces")).toEqual({ quantity: 4, rest: "" });
    expect(readQuantity("Maximo Pre-Finished")).toEqual({ quantity: null, rest: "Maximo Pre-Finished" });
  });
});

describe("a plaque from its name", () => {
  it("is the species, the coating, and the profile the house means", () => {
    expect(readPlaque("Scandinavian White Oak T&G Nickel Gap")).toEqual({
      plaque_species: "Scandinavian",
      plaque_profile: "T&G V-Joint - Nickel Gap",
      plaque_coating: "White Oak",
      plaque_texture: "None",
      needs_check: false,
    });
    expect(readPlaque("Clear Radiata Conditioner T&G Nickel Gap").plaque_species).toBe("Clear Radiata");
    expect(readPlaque("Ayous T&G Nickel Gap")).toMatchObject({ plaque_coating: "None", needs_check: false });
    expect(readPlaque("Ash Deep Black Shiplap Wire Brushed")).toMatchObject({
      plaque_profile: "Shiplap",
      plaque_coating: "Deep Black",
      plaque_texture: "Wire Brushed",
      needs_check: false,
    });
  });
  it("leaves unsaid a profile the reference has no single name for, and marks it", () => {
    expect(readPlaque("Ayous Ebony Fluted")).toEqual({
      plaque_species: "Ayous",
      plaque_profile: null,
      plaque_coating: "Ebony",
      plaque_texture: "None",
      needs_check: true,
    });
    expect(readProfile("Ayous", "V-Joint")).toEqual({ profile: null, sure: false });
    expect(readProfile("Ipe", "T&G Nickel Gap")).toEqual({ profile: null, sure: false });
    expect(readProfile("Ayous", "nickel gap - square back")).toEqual({ profile: "Nickel Gap - Square Back", sure: true });
  });
  it("marks a plain “Nickel Gap” where the species also has a profile called just that", () => {
    expect(readProfile("Clear Radiata", "Nickel Gap")).toEqual({ profile: "T&G V-Joint - Nickel Gap", sure: false });
    expect(readProfile("Clear Radiata", "T&G Nickel Gap")).toEqual({ profile: "T&G V-Joint - Nickel Gap", sure: true });
    expect(readProfile("Ayous", "Nickel Gap")).toEqual({ profile: "T&G V-Joint - Nickel Gap", sure: true });
  });
  it("reads “Natural” bare, and marks it: it is not one thing", () => {
    expect(readPlaque("Scandinavian Natural T&G Nickel Gap")).toMatchObject({
      plaque_profile: "T&G V-Joint - Nickel Gap",
      plaque_coating: "None",
      needs_check: true,
    });
    expect(readPlaque("Ash Scandinavian Natural Shiplap")).toMatchObject({
      plaque_species: "Ash",
      plaque_coating: "Scandinavian Natural",
      needs_check: false,
    });
    // "Ayous Natural" IS a coating, on another wood.
    expect(readPlaque("Ash Ayous Natural Shiplap")).toMatchObject({
      plaque_species: "Ash",
      plaque_coating: "Ayous Natural",
      needs_check: false,
    });
  });
  it("does not know a wood the reference has not", () => {
    expect(readPlaque("Bamboo T&G").plaque_species).toBeNull();
  });
});

describe("the signs of a take-off", () => {
  it("Lowe's Houston: the twelve plaques of Marketing's own checklist, two banners, two signs to be sized", () => {
    const rows = readTakeoffSigns(pages.lowes);
    const plaques = rows.filter((r) => r.plaque_species);
    expect(rows).toHaveLength(16);
    expect(plaques).toHaveLength(12);
    expect(readSummary(rows)).toBe("12 metal plaques and 4 signs");
    expect(plaques.map((r) => `${r.plaque_species} ${r.plaque_coating}`)).toEqual([
      "Ayous Ebony",
      "Ayous Teak",
      "Scandinavian Oak",
      "Scandinavian Teak",
      "Scandinavian White Oak",
      "Scandinavian None",
      "Ayous White Oak",
      "Ayous Teak",
      "Ayous Deep Black",
      "Ayous Ebony",
      "Ayous Walnut",
      "Ayous Conditioner",
    ]);
    // A name written on three lines around its size is one row.
    expect(rows[6]).toMatchObject({ said: "Scandinavian White Oak T&G Nickel Gap — Metal Sign", quantity: 1 });
    // The two "Fluted" and the "Natural" are for a person to settle; the rest are plaques the reference holds.
    expect(plaques.filter((r) => r.needs_check).map((r) => r.said)).toEqual([
      "Ayous Ebony Fluted — Metal Sign",
      "Ayous Teak Fluted — Metal Sign",
      "Scandinavian Natural T&G Nickel Gap — Metal Sign",
    ]);
    expect(plaques.filter((r) => !r.needs_check).every((r) => plaqueExists(r))).toBe(true);
    expect(rows[1]).toMatchObject({ content: "Maximo Banner", width_in: 477, height_in: 35, needs_check: false });
    expect(rows.slice(-2).map((r) => [r.content, r.width_in, r.needs_check])).toEqual([
      ["Ayous Nickel Gap", null, true],
      ["Scandinavian Nickel Gap", null, true],
    ]);
    // The rows of wood above the table's head are not signs.
    expect(rows.some((r) => /1x6/.test(r.said))).toBe(false);
  });

  it("Golden State: one of each, but two where the take-off says “2 Pcs”", () => {
    const rows = readTakeoffSigns(pages.golden);
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.quantity)).toEqual([1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(rows[1]).toMatchObject({ content: "Maximo Welcome Plate", width_in: 72, height_in: 19, quantity: 2 });
    // "3’ 5” x 1”": a sign one inch high is the take-off's slip, and is looked at.
    expect(rows[0]).toMatchObject({ content: "Maximo Pre-Finished", height_in: 1, needs_check: true });
  });

  it("Montana: words where a size should be are kept, and looked at", () => {
    const rows = readTakeoffSigns(pages.montana);
    expect(rows.filter((r) => r.plaque_species)).toHaveLength(12);
    const odd = rows.find((r) => /diferent pieces/.test(r.said));
    expect(odd).toMatchObject({ quantity: 4, width_in: null, needs_check: true });
  });

  it("San Lorenzo: a table that runs over three pages", () => {
    const rows = readTakeoffSigns(pages.sanlorenzo);
    expect(rows).toHaveLength(25);
    expect(rows.filter((r) => r.plaque_species)).toHaveLength(17);
    expect(rows[7]).toMatchObject({ content: "Maximo Plate Beam", width_in: 15, height_in: 149 });
  });

  it("is empty for a take-off with no “Sign / Size” table", () => {
    expect(readTakeoffSigns(pages.dykes)).toEqual([]);
    expect(readTakeoffSigns([])).toEqual([]);
    expect(readSummary([])).toBe("");
  });
});
