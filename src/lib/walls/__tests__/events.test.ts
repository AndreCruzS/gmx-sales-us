import { describe, expect, it } from "vitest";
import { personName, renderWallEvent } from "../events";
import type { WallEvent, WallPerson, WallStepDef } from "../types";

const person = (id: string, full_name: string | null): WallPerson => ({
  membership_id: id,
  full_name,
  role: "wall",
  active: true,
  is_member: true,
  is_admin: false,
  team_ids: [],
});
const people = [
  person("m-alex", "Alex Mattos"),
  person("m-gabi", "Gabriela Sousa"),
  person("m-blank", "  "),
];
const defs: WallStepDef[] = [
  { step_no: 2, key: "measurements", name: "Surfaces & Measurements", team_id: "t2", sla_days: 14 },
  { step_no: 6, key: "signage", name: "Plaques & Signage", team_id: "t6", sla_days: 14 },
];
const ctx = { people, defs };

const ev = (kind: string, over: Partial<WallEvent> = {}): WallEvent => ({
  id: "e1",
  wall_id: "w1",
  step_no: null,
  kind,
  params: {},
  actor_id: "m-alex",
  created_at: "2026-11-28T14:02:00Z",
  seq: 1,
  ...over,
});

describe("personName", () => {
  it("uses the name the database hands over (it never sends an address)", () => {
    expect(personName("m-alex", people)).toBe("Alex Mattos");
    expect(personName("m-blank", people)).toBe("Someone");
    expect(personName(null, people)).toBe("The system");
    expect(personName("m-gone", people)).toBe("Someone");
  });
});

describe("renderWallEvent", () => {
  const line = (e: WallEvent) => renderWallEvent(e, ctx);
  it("wall_created", () => expect(line(ev("wall_created"))).toBe("Alex Mattos started this wall"));
  it("wall_imported names what the prototype called it and the stage it was in", () => {
    expect(
      line(
        ev("wall_imported", {
          actor_id: null,
          params: { label: "Display Wall #014", stage: "Measurements received" },
        }),
      ),
    ).toBe("Brought over from the prototype (Display Wall #014), where it was at “Measurements received”");
    expect(line(ev("wall_imported", { actor_id: null }))).toBe("Brought over from the prototype");
  });
  it("step_started by itself", () => {
    expect(line(ev("step_started", { step_no: 2, params: { auto: true } }))).toBe(
      "2 · Surfaces & Measurements started",
    );
  });
  it("step_started out of order", () => {
    expect(line(ev("step_started", { step_no: 6, params: { auto: false } }))).toBe(
      "Alex Mattos started 6 · Plaques & Signage out of order",
    );
  });
  it("step_completed with how long it took", () => {
    expect(line(ev("step_completed", { step_no: 2, params: { days: 5 } }))).toBe(
      "Alex Mattos completed 2 · Surfaces & Measurements (5 days)",
    );
    expect(line(ev("step_completed", { step_no: 2, params: { days: 1.2 } }))).toBe(
      "Alex Mattos completed 2 · Surfaces & Measurements (1 day)",
    );
    expect(line(ev("step_completed", { step_no: 2, params: { days: 0.3 } }))).toBe(
      "Alex Mattos completed 2 · Surfaces & Measurements (under a day)",
    );
  });
  it("step_skipped with the reason", () => {
    expect(
      line(ev("step_skipped", { step_no: 6, actor_id: "m-gabi", params: { reason: "No signage" } })),
    ).toBe("Gabriela Sousa skipped 6 · Plaques & Signage — “No signage”");
  });
  it("step_reopened", () => {
    expect(line(ev("step_reopened", { step_no: 6 }))).toBe("Alex Mattos reopened 6 · Plaques & Signage");
  });
  it("step_assigned, and cleared", () => {
    expect(line(ev("step_assigned", { step_no: 2, params: { assignee_id: "m-gabi" } }))).toBe(
      "Alex Mattos gave 2 · Surfaces & Measurements to Gabriela Sousa",
    );
    expect(line(ev("step_assigned", { step_no: 2, params: { assignee_id: null } }))).toBe(
      "Alex Mattos cleared who has 2 · Surfaces & Measurements",
    );
  });
  it("wall_completed, wall_reopened", () => {
    expect(line(ev("wall_completed"))).toBe("Alex Mattos finished the wall");
    expect(line(ev("wall_reopened"))).toBe("The wall is open again");
  });
  it("wall_archived, wall_unarchived", () => {
    expect(line(ev("wall_archived"))).toBe("Alex Mattos archived the wall");
    expect(line(ev("wall_unarchived"))).toBe("Alex Mattos restored the wall");
  });
  it("priority_set both ways", () => {
    expect(line(ev("priority_set", { params: { value: true } }))).toBe("Alex Mattos marked the wall as priority");
    expect(line(ev("priority_set", { params: { value: false } }))).toBe("Alex Mattos removed the priority");
  });
  it("field_changed: set, changed, cleared, and a person by name", () => {
    expect(line(ev("field_changed", { params: { field: "next_action", from: null, to: "Call the yard" } }))).toBe(
      "Alex Mattos set Next action to “Call the yard”",
    );
    expect(
      line(ev("field_changed", { params: { field: "target_deadline", from: "2026-12-15", to: "2027-01-15" } })),
    ).toBe("Alex Mattos changed Target deadline from “2026-12-15” to “2027-01-15”");
    expect(line(ev("field_changed", { params: { field: "display_type", from: "Wall", to: null } }))).toBe(
      "Alex Mattos cleared Display type",
    );
    expect(line(ev("field_changed", { params: { field: "sales_rep_id", from: null, to: "m-gabi" } }))).toBe(
      "Alex Mattos set Sales rep to “Gabriela Sousa”",
    );
  });
  it("a step that is no longer defined still reads", () => {
    expect(line(ev("step_reopened", { step_no: 9 }))).toBe("Alex Mattos reopened step 9");
  });
  it("an unknown kind is shown as its words, never hidden", () => {
    expect(line(ev("drive_folder_synced"))).toBe("drive folder synced");
  });
});
