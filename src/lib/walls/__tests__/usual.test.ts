import { describe, expect, it } from "vitest";
import type { WallDetail, WallFile, WallSurface } from "../types";
import { USUAL, missingUsual } from "../usual";

const detail = (over: Record<string, unknown> = {}): WallDetail =>
  ({
    wall: { contact_name: null, contact_phone: null, contact_email: null },
    steps: [],
    surfaces: [],
    files: [],
    services: [],
    installation: null,
    takeoff: { status: "revising", status_at: null, status_by: null, status_note: null, lines: [] },
    delivery: null,
    signage: [],
    rounds: [],
    ...over,
  }) as unknown as WallDetail;

const surface = (id: string, over: Partial<WallSurface> = {}): WallSurface =>
  ({ id, position: 1, name: id, kind: "wall", width_in: 100, height_in: 90, depth_in: null, notes: null, ...over }) as WallSurface;
const file = (kind: string, over: Partial<WallFile> = {}): WallFile =>
  ({ id: kind, doc_id: kind, kind, surface_id: null, ...over }) as WallFile;

describe("missingUsual — what a step usually has, asked before it is completed", () => {
  it("step 1: the point of contact, a surface, its measures and its photo", () => {
    expect(missingUsual("general", detail())).toEqual(["the store's point of contact", "a surface"]);
    const bare = detail({
      wall: { contact_phone: "808 555 0199" },
      surfaces: [surface("s1", { height_in: null }), surface("s2")],
      files: [file("surface_photo", { surface_id: "s2" })],
    });
    expect(missingUsual("general", bare)).toEqual(["every surface's width and height", "a photo of every surface"]);
    const full = detail({
      wall: { contact_name: "Tony" },
      surfaces: [surface("s1")],
      files: [file("surface_photo", { surface_id: "s1" })],
    });
    expect(missingUsual("general", full)).toEqual([]);
  });
  it("step 2: a technical drawing (the rendering is a rule, not a word)", () => {
    expect(missingUsual("renderings", detail({ files: [file("rendering")] }))).toEqual(["a technical drawing or sketch"]);
    expect(missingUsual("renderings", detail({ files: [file("drawing")] }))).toEqual([]);
  });
  it("Marketing, the take-off, the signs, Production", () => {
    // With no checklist at all it asks for one; it does not speak of approving what is not there.
    expect(missingUsual("marketing", detail())).toEqual(["marketing material", "a checklist"]);
    expect(missingUsual("marketing", detail({ files: [file("final_marketing")] }))).toEqual(["a checklist"]);
    // A checklist that is there and not approved is still asked about.
    expect(missingUsual("marketing", detail({ files: [file("final_marketing"), file("checklist")] }))).toEqual([
      "the checklist approved",
    ]);
    expect(
      missingUsual(
        "marketing",
        detail({ files: [file("final_marketing"), file("checklist", { version_no: 1, approved_at: "2026-12-09T15:00:00Z" })] }),
      ),
    ).toEqual([]);
    expect(missingUsual("takeoff", detail())).toEqual(["a take-off file", "the take-off approved"]);
    expect(missingUsual("signage", detail())).toEqual(["a sign piece"]);
    expect(missingUsual("production", detail())).toEqual(["Production's notes"]);
    expect(missingUsual("production", detail(), true)).toEqual([]);
  });
  it("Shipping: how it travels, where to, and its documents", () => {
    expect(missingUsual("shipping", detail())).toEqual([
      "the carrier",
      "the BOL number",
      "the PRO Tracking Number",
      "the date shipped",
      "where it ships to",
      "a pallet photo or the BOL",
    ]);
    const done = detail({
      delivery: { carrier: "Estes", bol_number: "1", tracking_number: "2", shipped_on: "2026-12-10", city: "Anaheim" },
      files: [file("shipping")],
    });
    expect(missingUsual("shipping", done)).toEqual([]);
  });
  it("Installation: its day and a photo of the display", () => {
    expect(missingUsual("installation", detail())).toEqual(["the installation date", "a photo of the completed display"]);
  });
  it("asks nothing of a step it has no list for", () => {
    expect(missingUsual("approval", detail())).toEqual([]);
    expect(missingUsual("nonsense", detail())).toEqual([]);
  });
  it("is one list, readable in one place", () => {
    expect(Object.keys(USUAL).sort()).toEqual(
      ["general", "installation", "marketing", "production", "renderings", "shipping", "signage", "takeoff"].sort(),
    );
  });
});
