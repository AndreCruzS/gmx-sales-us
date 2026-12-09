import { describe, expect, it } from "vitest";
import { approverNames, checklistApproved, checklistState } from "../checklist";
import { documents } from "../files";
import type { WallFile, WallPerson } from "../types";

const file = (id: string, over: Partial<WallFile> = {}): WallFile => ({
  id,
  doc_id: id,
  version_no: 1,
  kind: "checklist",
  surface_id: null,
  file_name: `${id}.xlsx`,
  mime_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  size_bytes: 10,
  storage_path: `o/w/${id}/original.xlsx`,
  view_path: null,
  thumb_path: null,
  width_px: null,
  height_px: null,
  created_by: "m1",
  created_at: "2026-12-09T10:00:00Z",
  approved_at: null,
  approved_by: null,
  approved_name: null,
  ...over,
});
const yes = { approved_at: "2026-12-09T15:00:00Z", approved_by: "m-alex", approved_name: "Alexandra" };
const person = (id: string, full_name: string | null, over: Partial<WallPerson> = {}): WallPerson => ({
  membership_id: id,
  full_name,
  role: "wall",
  active: true,
  is_member: true,
  is_admin: false,
  team_ids: [],
  ...over,
});

describe("checklistState — what stands beside a checklist", () => {
  it("is approved when the version in view is", () => {
    const [doc] = documents([file("c1", yes)]);
    expect(checklistState(doc)).toEqual({
      approved: { name: "Alexandra", at: "2026-12-09T15:00:00Z", by: "m-alex" },
      before: null,
    });
  });

  it("is not approved when nothing was recorded", () => {
    const [doc] = documents([file("c1")]);
    expect(checklistState(doc)).toEqual({ approved: null, before: null });
  });

  it("says a version before it was approved when a new one is not", () => {
    const [doc] = documents([file("c1", yes), file("c2", { doc_id: "c1", version_no: 2 })]);
    expect(checklistState(doc)).toEqual({
      approved: null,
      before: { version: 1, name: "Alexandra", at: "2026-12-09T15:00:00Z" },
    });
  });

  it("names the newest of the versions that were approved", () => {
    const [doc] = documents([
      file("c1", yes),
      file("c2", { doc_id: "c1", version_no: 2, ...yes, approved_name: "Keicyane", approved_at: "2026-12-10T09:00:00Z" }),
      file("c3", { doc_id: "c1", version_no: 3 }),
    ]);
    expect(checklistState(doc).before).toEqual({ version: 2, name: "Keicyane", at: "2026-12-10T09:00:00Z" });
  });
});

describe("checklistApproved — for the word before completing Marketing", () => {
  it("needs a checklist, with the version that stands approved", () => {
    expect(checklistApproved([])).toBe(false);
    expect(checklistApproved([file("c1")])).toBe(false);
    expect(checklistApproved([file("c1", yes)])).toBe(true);
    expect(checklistApproved([file("c1", yes), file("c2", { doc_id: "c1", version_no: 2 })])).toBe(false);
  });

  it("needs every checklist approved when there are several", () => {
    expect(checklistApproved([file("c1", yes), file("d1")])).toBe(false);
    expect(checklistApproved([file("c1", yes), file("d1", yes)])).toBe(true);
  });

  it("does not take another kind of document for a checklist", () => {
    expect(checklistApproved([file("m1", { kind: "marketing" })])).toBe(false);
  });
});

describe("approverNames — the names one tap away", () => {
  const people = [
    person("m-alex", "Alex Mattos", { is_admin: true }),
    person("m-gabi", "Gabriela Sousa", { is_admin: true }),
    person("m-left", "Somebody Gone", { active: false }),
    person("m-rep", "A Rep", { is_member: false }),
    person("m-blank", "  "),
  ];

  it("puts whoever is recording first, then names used on the project, then the module's people", () => {
    const files = [file("c1", yes), file("c0", { ...yes, approved_name: "keicyane" })];
    expect(approverNames("Gabriela Sousa", people, files)).toEqual([
      "Gabriela Sousa",
      "Alexandra",
      "keicyane",
      "Alex Mattos",
    ]);
  });

  it("offers a name once, whatever its capitals, and nobody who left or is not in the module", () => {
    const files = [file("c1", { ...yes, approved_name: "ALEX MATTOS" })];
    expect(approverNames("Alex Mattos", people, files)).toEqual(["Alex Mattos", "Gabriela Sousa"]);
    expect(approverNames(null, people, [])).toEqual(["Alex Mattos", "Gabriela Sousa"]);
  });
});
