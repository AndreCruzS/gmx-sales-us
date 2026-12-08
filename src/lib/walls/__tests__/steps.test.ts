import { describe, expect, it } from "vitest";
import {
  RENDERING_STATUSES,
  addedSince,
  canWriteStep,
  lockedFor,
  printOrderMissing,
  renderingStatusLabel,
} from "../steps";
import type { WallAccess, WallFile, WallStepDef } from "../types";

const defs: WallStepDef[] = [
  { step_no: 1, key: "general", name: "General & Intake", team_id: "t-sales", sla_days: 14 },
  { step_no: 3, key: "renderings", name: "Photos & Renderings", team_id: "t-design", sla_days: 14 },
  { step_no: 9, key: "installation", name: "Installation", team_id: "t-inst", sla_days: 14 },
];
const access = (over: Partial<WallAccess>): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: true,
  membershipId: "m1",
  teamIds: [],
  ...over,
});
const open = { archived_at: null, completed_at: null };

let n = 0;
const file = (over: Partial<WallFile>): WallFile => {
  n += 1;
  const id = over.id ?? `f${n}`;
  return {
    id,
    doc_id: id,
    version_no: 1,
    kind: "rendering",
    surface_id: null,
    file_name: `${id}.png`,
    mime_type: "image/png",
    size_bytes: 1000,
    storage_path: `o/w/${id}/original.png`,
    view_path: null,
    thumb_path: null,
    width_px: null,
    height_px: null,
    created_by: "m1",
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  };
};

describe("canWriteStep", () => {
  it("is the step's team and the module's admins, while the wall is open", () => {
    expect(canWriteStep(access({ teamIds: ["t-design"] }), defs, "renderings", open)).toBe(true);
    expect(canWriteStep(access({ admin: true }), defs, "renderings", open)).toBe(true);
    expect(canWriteStep(access({ teamIds: ["t-inst"] }), defs, "renderings", open)).toBe(false);
    expect(canWriteStep(access({ member: false, admin: true }), defs, "renderings", open)).toBe(false);
  });

  it("is nobody on a finished or archived wall", () => {
    const admin = access({ admin: true });
    expect(canWriteStep(admin, defs, "renderings", { archived_at: null, completed_at: "2026-12-01" })).toBe(false);
    expect(canWriteStep(admin, defs, "renderings", { archived_at: "2026-12-01", completed_at: null })).toBe(false);
  });

  it("is admins only for a step this organisation does not have", () => {
    expect(canWriteStep(access({ teamIds: ["t-design"] }), defs, "signage", open)).toBe(false);
    expect(canWriteStep(access({ admin: true }), defs, "signage", open)).toBe(true);
  });
});

describe("the dealer's response", () => {
  it("is one of four, in the order they happen", () => {
    expect(RENDERING_STATUSES.map((s) => s.key)).toEqual(["not_sent", "sent", "approved", "changes_requested"]);
    expect(renderingStatusLabel("changes_requested")).toBe("Changes requested");
    expect(renderingStatusLabel("not_sent")).toBe("Not sent");
    expect(renderingStatusLabel("something_else")).toBe("something_else");
    expect(renderingStatusLabel(null)).toBe("—");
  });
});

describe("addedSince", () => {
  const at = "2026-12-03T12:00:00Z";

  it("counts the documents that received a file after the moment", () => {
    const files = [
      file({ id: "a", created_at: "2026-12-02T09:00:00Z" }),
      file({ id: "b", created_at: "2026-12-04T09:00:00Z" }),
      file({ id: "c", kind: "final_rendering", created_at: "2026-12-05T09:00:00Z" }),
    ];
    expect(addedSince(files, ["rendering", "final_rendering"], at)).toBe(2);
    expect(addedSince(files, ["rendering"], at)).toBe(1);
  });

  it("counts a document once, however many versions came after", () => {
    const files = [
      file({ id: "a", created_at: "2026-12-02T09:00:00Z" }),
      file({ id: "a2", doc_id: "a", version_no: 2, created_at: "2026-12-04T09:00:00Z" }),
      file({ id: "a3", doc_id: "a", version_no: 3, created_at: "2026-12-05T09:00:00Z" }),
    ];
    expect(addedSince(files, ["rendering"], at)).toBe(1);
  });

  it("leaves the other drawers out, and is nothing when no moment was recorded", () => {
    const files = [file({ kind: "takeoff", created_at: "2026-12-04T09:00:00Z" })];
    expect(addedSince(files, ["rendering", "final_rendering"], at)).toBe(0);
    expect(addedSince([file({ created_at: "2026-12-04T09:00:00Z" })], ["rendering"], null)).toBe(0);
  });
});

describe("a finished project is open for Installation alone (9 Dec)", () => {
  const done = { archived_at: null, completed_at: "2026-12-09T10:00:00Z" };
  it("lockedFor: every step's things but Installation's are locked once finished; all of them once archived", () => {
    expect(lockedFor(open, "shipping")).toBe(false);
    expect(lockedFor(done, "shipping")).toBe(true);
    expect(lockedFor(done, "installation")).toBe(false);
    expect(lockedFor(done, null)).toBe(true);
    expect(lockedFor({ archived_at: "2026-12-09T10:00:00Z", completed_at: null }, "installation")).toBe(true);
  });
  it("canWriteStep follows it", () => {
    expect(canWriteStep(access({ admin: true }), defs, "renderings", done)).toBe(false);
    expect(canWriteStep(access({ admin: true }), defs, "installation", done)).toBe(true);
    expect(canWriteStep(access({ teamIds: ["t-inst"] }), defs, "installation", done)).toBe(true);
    expect(canWriteStep(access({ teamIds: ["t-design"] }), defs, "installation", done)).toBe(false);
  });
});

describe("printOrderMissing — what step 6 still needs before it can be completed", () => {
  it("names what is missing", () => {
    expect(printOrderMissing({ print_order_no: null, print_expected_on: null })).toBe(
      "Say the print order first: its number and its expected delivery.",
    );
    expect(printOrderMissing({ print_order_no: "1730", print_expected_on: null })).toBe(
      "Say the print order first: its expected delivery.",
    );
    expect(printOrderMissing({ print_order_no: " ", print_expected_on: "2026-12-16" })).toBe(
      "Say the print order first: its number.",
    );
  });
  it("is nothing once both are said", () => {
    expect(printOrderMissing({ print_order_no: "1730", print_expected_on: "2026-12-16" })).toBeNull();
  });
});
