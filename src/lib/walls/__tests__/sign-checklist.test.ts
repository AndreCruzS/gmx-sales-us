import { describe, expect, it } from "vitest";
import { countLine, rowTrouble, signFromFile, signedState, splitSigns } from "../sign-checklist";
import type { WallSignageItem, WallTakeoffLine } from "../types";

const piece = (over: Partial<WallSignageItem>): WallSignageItem => ({
  id: "i",
  position: 1,
  store_label: null,
  render_no: null,
  type_id: null,
  type: null,
  width_in: null,
  height_in: null,
  content: null,
  arrival: "in_production",
  quantity: 1,
  created_by: null,
  created_at: "2026-12-23T12:00:00Z",
  ...over,
});
const plaque = (over: Partial<WallSignageItem> = {}) =>
  piece({
    plaque_species: "Ayous",
    plaque_profile: "T&G V-Joint - Nickel Gap",
    plaque_coating: "Ebony",
    plaque_texture: "None",
    ...over,
  });

describe("the checklist's two lists", () => {
  it("are the plaques and the store's signs", () => {
    const items = [plaque({ id: "a" }), piece({ id: "b", content: "Banner" }), plaque({ id: "c", quantity: 3 })];
    const { plaques, signs } = splitSigns(items);
    expect(plaques.map((i) => i.id)).toEqual(["a", "c"]);
    expect(signs.map((i) => i.id)).toEqual(["b"]);
    expect(countLine(plaques)).toBe("2 kinds · 4 pieces");
    expect(countLine(signs)).toBe("1 kind · 1 piece");
    expect(countLine([])).toBe("none yet");
  });
});

describe("what stands between a row and the printer", () => {
  it("is nothing for a plaque of the reference", () => {
    expect(rowTrouble(plaque())).toBeNull();
  });
  it("is the profile, when none is chosen", () => {
    expect(rowTrouble(plaque({ plaque_profile: null, needs_check: true }))).toBe("Choose the profile");
  });
  it("is a plaque the reference has not", () => {
    expect(rowTrouble(plaque({ plaque_species: "Ipe" }))).toBe("Not a plaque of the reference");
  });
  it("is a reading still to be looked at", () => {
    expect(rowTrouble(plaque({ plaque_coating: "None", needs_check: true }))).toBe("Check against the take-off");
  });
  it("is a sign's size", () => {
    expect(rowTrouble(piece({ content: "Banner" }))).toBe("No size yet");
    expect(rowTrouble(piece({ content: "Banner", needs_check: true }))).toBe("Check the size");
    expect(rowTrouble(piece({ content: "Banner", width_in: 240, height_in: 12 }))).toBeNull();
  });
});

describe("the signatures", () => {
  const line = (checked: boolean): WallTakeoffLine =>
    ({ id: "l", position: 1, action: "Approved by", label: "x", member_id: null, checked_at: checked ? "2026-12-07" : null, checked_by: null, checked_name: null }) as WallTakeoffLine;
  it("are all given only when there is a line and none is open", () => {
    expect(signedState([])).toEqual({ of: 0, signed: 0, all: false });
    expect(signedState([line(true), line(false)])).toEqual({ of: 2, signed: 1, all: false });
    expect(signedState([line(true), line(true)])).toEqual({ of: 2, signed: 2, all: true });
  });
});

describe("a sign from the file Design made for it", () => {
  it("takes its size from the name, when the name says it", () => {
    expect(signFromFile("260116_MAXIMO_PDV_GANAHL_8ft-3in-x-1ft-8in_v1_FL.png")).toEqual({
      content: "GANAHL",
      width_in: 99,
      height_in: 20,
    });
    expect(signFromFile("260116_MAXIMO_PDV_GANAHL_3ft-7in-x-14ft_v1_FL.png")).toMatchObject({ width_in: 43, height_in: 168 });
    expect(signFromFile("261202_PRINT_MAXIMO_SIGNS_DELIGHT DECKING_20ft x 1ft 2,9375in_v1_FL.pdf")).toEqual({
      content: "DELIGHT DECKING",
      width_in: 240,
      height_in: 14.94,
    });
  });
  it("is named by its file when the name says no size", () => {
    expect(signFromFile("261214_MAXIMO_SIGN_BFS LOS ANGELES_01_v1_FL.png")).toEqual({
      content: "BFS LOS ANGELES 01",
      width_in: null,
      height_in: null,
    });
    expect(signFromFile("v1.png").content).toBe("v1");
  });
});
