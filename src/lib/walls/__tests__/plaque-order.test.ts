import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { artByKey, mergePlaques, plaqueFileName, plaqueKey, plaqueOrder } from "../plaque-order";
import type { WallSignageItem } from "../types";

const plaque = (coating: string | null, quantity = 1, profile: string | null = "Shiplap") =>
  ({ plaque_species: "Ayous", plaque_profile: profile, plaque_coating: coating, plaque_texture: null, quantity }) as WallSignageItem;
const art = artByKey([
  { species: "Ayous", profile: "Shiplap", coating: "Ebony", texture: "None", art_path: "e.pdf", thumb_path: "e.webp" },
  { species: "Ayous", profile: "Shiplap", coating: "None", texture: "None", art_path: "n.pdf", thumb_path: "n.webp" },
]);

describe("a plaque's key", () => {
  it("reads an unsaid coating or texture as None, and is none without a profile", () => {
    expect(plaqueKey(plaque(null))).toBe("Ayous|Shiplap|None|None");
    expect(plaqueKey(plaque("Ebony", 1, null))).toBeNull();
  });
});

describe("the printer's order", () => {
  it("is one page a piece, in the list's order, and names what has no art", () => {
    const store = { content: "Banner", quantity: 4 } as WallSignageItem;
    expect(plaqueOrder([plaque("Ebony", 2), store, plaque("Pearl", 3), plaque(null), plaque("Teak", 1, null)], art)).toEqual({
      pages: [
        { path: "e.pdf", count: 2 },
        { path: "n.pdf", count: 1 },
      ],
      pieces: 7,
      covered: 3,
      missing: ["Ayous · Shiplap · Pearl (3)", "Ayous · Teak, its profile not chosen"],
    });
  });
  it("is named by the project, with nothing a computer refuses", () => {
    expect(plaqueFileName("DW-004", "Lowe's / Houston")).toBe("DW-004 Lowe's Houston - metal plaques.pdf");
  });
});

describe("the one PDF", () => {
  it("holds each art as many times as asked, with its size and its trim kept", async () => {
    const make = async (w: number) => {
      const d = await PDFDocument.create();
      const p = d.addPage([w, 282]);
      p.setTrimBox(33, 33, 288, 216);
      p.drawRectangle({ x: 40, y: 40, width: 50, height: 20 });
      return d.save();
    };
    const out = await PDFDocument.load(
      await mergePlaques([
        { bytes: await make(354), count: 2 },
        { bytes: await make(300), count: 1 },
      ]),
    );
    expect(out.getPages().map((p) => p.getWidth())).toEqual([354, 354, 300]);
    expect(out.getPage(1).getTrimBox()).toEqual({ x: 33, y: 33, width: 288, height: 216 });
  });
});
