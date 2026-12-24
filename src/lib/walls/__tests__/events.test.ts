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
  it("step_started by hand, by who then has it", () => {
    expect(line(ev("step_started", { step_no: 6, params: { auto: false, took: true } }))).toBe(
      "Alex Mattos started 6 · Plaques & Signage out of order and has it",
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
  it("step_people_set: who was given the step, who was taken off, or both", () => {
    expect(line(ev("step_people_set", { step_no: 2, params: { added: ["m-gabi"], removed: [] } }))).toBe(
      "Alex Mattos gave 2 · Surfaces & Measurements to Gabriela Sousa",
    );
    expect(line(ev("step_people_set", { step_no: 2, params: { added: [], removed: ["m-gabi"] } }))).toBe(
      "Alex Mattos took Gabriela Sousa off 2 · Surfaces & Measurements",
    );
    expect(
      line(ev("step_people_set", { step_no: 2, params: { added: ["m-gabi", "m-alex"], removed: ["m-x"] } })),
    ).toBe("Alex Mattos gave 2 · Surfaces & Measurements to Gabriela Sousa and Alex Mattos and took Someone off it");
  });
  it("the e-mails that went: the step given, the step started, the project's owner", () => {
    expect(line(ev("step_given_mail", { step_no: 2, params: { to: ["m-gabi"] } }))).toBe(
      "Gabriela Sousa was told by e-mail that 2 · Surfaces & Measurements is with them",
    );
    expect(line(ev("step_turn_mail", { step_no: 2, params: { to: ["m-gabi", "m-alex"] } }))).toBe(
      "Gabriela Sousa and Alex Mattos were told by e-mail that 2 · Surfaces & Measurements started",
    );
    expect(line(ev("owner_mail", { params: { to: ["m-gabi"] } }))).toBe(
      "Gabriela Sousa was told by e-mail that the project is theirs",
    );
  });
  it("the print orders (24 Dec): what was made, sent, quoted and arrived, and never how much", () => {
    const o = (kind: string, params: Record<string, unknown>) => line(ev(kind, { step_no: 6, params: { order: "DW-007-1", ...params } }));
    expect(
      o("orders_made", {
        orders: [
          { order: "DW-007-1", kind: "metal", pieces: 16 },
          { order: "DW-007-2", kind: "black", pieces: 1 },
        ],
      }),
    ).toBe(
      "Alex Mattos made the print orders from the sign checklist: DW-007-1 (metal plaques, 16 pieces) and DW-007-2 (black signs, 1 piece)",
    );
    expect(o("order_added", { kind: "black", name: null, pieces: null, sent_on: null })).toBe(
      "Alex Mattos added the print order DW-007-1: Black signs",
    );
    expect(o("order_added", { kind: "metal", name: "The broken one", pieces: 1, sent_on: "2026-12-20" })).toBe(
      "Alex Mattos added the print order DW-007-1: The broken one, 1 piece, sent 20 Dec 2026",
    );
    expect(o("order_changed", { fields: { sent_on: { from: null, to: "2026-12-10" } } })).toBe(
      "Alex Mattos sent DW-007-1 to the printer, 10 Dec 2026",
    );
    expect(o("order_changed", { fields: { sent_on: { from: "2026-12-10", to: null } } })).toBe(
      "Alex Mattos said DW-007-1 was not sent to the printer after all",
    );
    expect(
      o("order_changed", {
        fields: { quote_no: { from: null, to: "14316" }, ready_on: { from: null, to: "2026-12-18" }, price: { said: true } },
      }),
    ).toBe("Alex Mattos changed the print order DW-007-1: quote “14316”, ready 18 Dec 2026, its price said");
    expect(o("order_arrived", { on: "2026-12-18" })).toBe("Alex Mattos said DW-007-1 arrived 18 Dec 2026");
    expect(o("order_arrived", { on: null })).toBe("Alex Mattos said DW-007-1 has not arrived after all");
    expect(o("order_removed", {})).toBe("Alex Mattos removed the print order DW-007-1, which was not sent");
  });
  it("the end of the line (9 Dec): the print order, Production's note, a finish before Installation", () => {
    expect(
      line(
        ev("print_order_set", {
          step_no: 6,
          params: { fields: { print_order_no: { from: null, to: "1730" }, print_expected_on: { from: null, to: "2026-12-16" } } },
        }),
      ),
    ).toBe("Alex Mattos said the print order: number “1730”, expected 16 Dec 2026");
    expect(
      line(ev("print_order_set", { step_no: 6, params: { fields: { print_expected_on: { from: "2026-12-16", to: null } } } })),
    ).toBe("Alex Mattos said the print order: expected —");
    expect(line(ev("production_note_set", { step_no: 7, params: { cleared: false } }))).toBe(
      "Alex Mattos wrote Production’s note",
    );
    expect(line(ev("production_note_set", { step_no: 7, params: { cleared: true } }))).toBe(
      "Alex Mattos cleared Production’s note",
    );
    expect(line(ev("wall_completed", { params: { installation_open: true } }))).toBe(
      "Alex Mattos finished the wall, with Installation still open",
    );
    expect(
      line(ev("installation_changed", { step_no: 9, params: { fields: { notes: { from: null, to: "Jorge in January" } } } })),
    ).toBe("Alex Mattos changed the installation: note — → “Jorge in January”");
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
  it("the request notes are written, changed or cleared, without the text in the line", () => {
    expect(line(ev("field_changed", { params: { field: "request_notes", from: null, to: "Two walls, oak" } }))).toBe(
      "Alex Mattos wrote the request notes",
    );
    expect(line(ev("field_changed", { params: { field: "request_notes", from: "Two walls", to: "Three" } }))).toBe(
      "Alex Mattos changed the request notes",
    );
    expect(line(ev("field_changed", { params: { field: "request_notes", from: "Two walls", to: null } }))).toBe(
      "Alex Mattos cleared the request notes",
    );
  });
  it("the dealer's response, from what to what", () => {
    expect(line(ev("rendering_status_set", { step_no: 3, params: { from: "not_sent", to: "sent" } }))).toBe(
      "Alex Mattos changed the dealer response from Not sent to Sent",
    );
    expect(line(ev("rendering_status_set", { step_no: 3, params: { from: "sent", to: "changes_requested" } }))).toBe(
      "Alex Mattos changed the dealer response from Sent to Changes requested",
    );
  });
  it("the installation's date and crew, field by field", () => {
    expect(
      line(
        ev("installation_changed", {
          params: { fields: { installed_on: { from: null, to: "2026-12-12" }, installed_by: { from: null, to: "Crew A" } } },
        }),
      ),
    ).toBe("Alex Mattos changed the installation: date — → 12 Dec 2026, installed by — → “Crew A”");
    expect(
      line(ev("installation_changed", { params: { fields: { installed_on: { from: "2026-12-12", to: null } } } })),
    ).toBe("Alex Mattos changed the installation: date 12 Dec 2026 → —");
  });
  it("the take-off's status, and the approvals a revision clears", () => {
    expect(line(ev("takeoff_status_set", { params: { from: "revising", to: "approved", cleared: [] } }))).toBe(
      "Alex Mattos set the take-off to Approved",
    );
    expect(line(ev("takeoff_status_set", { params: { from: "approved", to: "revising", cleared: [] } }))).toBe(
      "Alex Mattos set the take-off back to Revising",
    );
    expect(
      line(
        ev("takeoff_status_set", {
          params: {
            from: "approved",
            to: "revising",
            cleared: [
              { label: "Architecture", by: "m-gabi" },
              { label: "Operations", by: null },
            ],
          },
        }),
      ),
    ).toBe("Alex Mattos set the take-off back to Revising, clearing 2 approvals (Architecture, Operations)");
    expect(
      line(
        ev("takeoff_status_set", {
          params: { from: "approved", to: "revising", cleared: [{ label: "Leadership", by: "m-gabi" }] },
        }),
      ),
    ).toBe("Alex Mattos set the take-off back to Revising, clearing 1 approval (Leadership)");
  });
  it("a word written on where the take-off stands, and the status change that drops it", () => {
    expect(
      line(ev("takeoff_note_set", { params: { note: "Approved by the client", status: "approved" } })),
    ).toBe("Alex Mattos noted on the take-off: “Approved by the client”");
    expect(line(ev("takeoff_note_set", { params: { note: null, status: "approved" } }))).toBe(
      "Alex Mattos cleared the note on the take-off",
    );
    expect(
      line(
        ev("takeoff_status_set", {
          params: {
            from: "approved",
            to: "revising",
            cleared: [{ label: "Leadership", by: "m-gabi" }],
            note: "Approved by the client",
          },
        }),
      ),
    ).toBe(
      "Alex Mattos set the take-off back to Revising, clearing 1 approval (Leadership), dropping its note “Approved by the client”",
    );
    expect(
      line(
        ev("takeoff_status_set", {
          params: { from: "revising", to: "approved", cleared: [], note: "Waiting for the store" },
        }),
      ),
    ).toBe("Alex Mattos set the take-off to Approved, dropping its note “Waiting for the store”");
  });
  it("an approval line ticked and taken back", () => {
    const params = { action: "Approved by", label: "Architecture" };
    expect(line(ev("takeoff_ticked", { params }))).toBe("Alex Mattos ticked “Approved by · Architecture”");
    expect(line(ev("takeoff_unticked", { params: { ...params, by: "m-alex" } }))).toBe(
      "Alex Mattos took back “Approved by · Architecture”",
    );
    expect(line(ev("takeoff_unticked", { params: { ...params, by: "m-gabi" } }))).toBe(
      "Alex Mattos took back “Approved by · Architecture”, ticked by Gabriela Sousa",
    );
  });
  it("an approval line added, changed and removed", () => {
    const params = { action: "Checked by", label: "Warehouse" };
    expect(line(ev("takeoff_line_added", { params }))).toBe(
      "Alex Mattos added the approval line “Checked by · Warehouse”",
    );
    expect(line(ev("takeoff_line_removed", { params }))).toBe(
      "Alex Mattos removed the approval line “Checked by · Warehouse”",
    );
    expect(
      line(
        ev("takeoff_line_changed", {
          params: {
            ...params,
            fields: {
              label: { from: "Warehouse", to: "Miami warehouse" },
              member_id: { from: null, to: "m-gabi" },
            },
          },
        }),
      ),
    ).toBe(
      "Alex Mattos changed the approval line “Checked by · Warehouse”: label “Warehouse” → “Miami warehouse”, signer — → Gabriela Sousa",
    );
  });
  it("the delivery, field by field", () => {
    expect(
      line(ev("delivery_changed", { params: { fields: { carrier: { from: null, to: "Estes" } } } })),
    ).toBe("Alex Mattos changed the delivery: carrier — → “Estes”");
    expect(
      line(
        ev("delivery_changed", {
          params: {
            fields: {
              shipped_on: { from: "2026-12-10", to: "2026-12-12" },
              bol_number: { from: "B-1", to: null },
              distributor: { from: null, to: "Hardwoods Inc · Stockton, Stockton" },
              instructions: { from: null, to: "Call the yard foreman an hour before the truck arrives." },
            },
          },
        }),
      ),
    ).toBe(
      "Alex Mattos changed the delivery: BOL number “B-1” → —, date shipped 10 Dec 2026 → 12 Dec 2026, special instructions, distributor — → “Hardwoods Inc · Stockton, Stockton”",
    );
  });
  it("a sign added, changed and removed", () => {
    expect(line(ev("signage_added", { params: { label: "Decking aisle", type: "Metal Plaque" } }))).toBe(
      "Alex Mattos added the sign “Decking aisle”",
    );
    expect(line(ev("signage_added", { params: { label: null, type: "Metal Plaque", position: 2 } }))).toBe(
      "Alex Mattos added the sign “Metal Plaque”",
    );
    expect(line(ev("signage_added", { params: { label: null, type: null, position: 2 } }))).toBe(
      "Alex Mattos added the sign “Piece 2”",
    );
    expect(line(ev("signage_removed", { params: { label: "Decking aisle" } }))).toBe(
      "Alex Mattos removed the sign “Decking aisle”",
    );
    expect(
      line(
        ev("signage_changed", {
          params: {
            label: "Decking aisle",
            fields: {
              arrival: { from: "in_production", to: "arrived" },
              width_in: { from: null, to: 240 },
              height_in: { from: 14.94, to: null },
              content: { from: "Old", to: "New" },
              type: { from: "Metal Plaque", to: "Floor Sticker" },
              render_no: { from: null, to: "R-3" },
              store_label: { from: "Decking aisle", to: "Decking" },
            },
          },
        }),
      ),
    ).toBe(
      "Alex Mattos changed the sign “Decking aisle”: label “Decking aisle” → “Decking”, render number — → “R-3”, type “Metal Plaque” → “Floor Sticker”, width — → 240″, height 14.94″ → —, content, arrival In production → Arrived",
    );
  });
  it("how many of a sign", () => {
    expect(
      line(
        ev("signage_changed", {
          params: {
            label: "Species plaques",
            fields: { quantity: { from: 1, to: 12 }, height_in: { from: null, to: 4 }, content: { from: null, to: "x" } },
          },
        }),
      ),
    ).toBe("Alex Mattos changed the sign “Species plaques”: height — → 4″, quantity 1 → 12, content");
  });
  it("a step that is no longer defined still reads", () => {
    expect(line(ev("step_reopened", { step_no: 9 }))).toBe("Alex Mattos reopened step 9");
  });
  it("an unknown kind is shown as its words, never hidden", () => {
    expect(line(ev("drive_folder_synced"))).toBe("drive folder synced");
  });
});

describe("surfaces and documents in the history", () => {
  it("says a surface was added, and removed with its photos", () => {
    expect(renderWallEvent(ev("surface_added", { params: { surface_id: "s", name: "Main Wall" } }), ctx)).toBe(
      "Alex Mattos added the surface “Main Wall”",
    );
    expect(renderWallEvent(ev("surface_removed", { params: { name: "Main Wall", photos: 2 } }), ctx)).toBe(
      "Alex Mattos removed the surface “Main Wall” and its 2 photos",
    );
    expect(renderWallEvent(ev("surface_removed", { params: { name: "Main Wall", photos: 1 } }), ctx)).toBe(
      "Alex Mattos removed the surface “Main Wall” and its photo",
    );
    expect(renderWallEvent(ev("surface_removed", { params: { name: "Main Wall", photos: 0 } }), ctx)).toBe(
      "Alex Mattos removed the surface “Main Wall”",
    );
  });

  it("says what changed on a surface, one clause a field, measures in inches", () => {
    expect(
      renderWallEvent(
        ev("surface_changed", {
          params: { name: "Main Wall", fields: { width_in: { from: 115, to: 120 } } },
        }),
        ctx,
      ),
    ).toBe("Alex Mattos changed “Main Wall”: width 115″ → 120″");
    expect(
      renderWallEvent(
        ev("surface_changed", {
          params: {
            name: "Front",
            fields: {
              name: { from: "Main Wall", to: "Front" },
              depth_in: { from: null, to: 12.5 },
              height_in: { from: 108, to: null },
              kind: { from: "custom", to: "facade" },
              notes: { from: null, to: "Brick" },
            },
          },
        }),
        ctx,
      ),
    ).toBe(
      "Alex Mattos changed “Front”: name “Main Wall” → “Front”, kind custom → facade, height 108″ → —, depth — → 12.5″, notes",
    );
  });

  it("says a document was added to its drawer, and removed from it", () => {
    expect(
      renderWallEvent(ev("file_added", { params: { kind: "surface_photo", name: "IMG_5894.jpeg" } }), ctx),
    ).toBe("Alex Mattos added “IMG_5894.jpeg” to Surface photos");
    expect(
      renderWallEvent(
        ev("file_removed", { params: { kind: "surface_photo", name: "IMG_5894.jpeg", version: 1, others: 0 } }),
        ctx,
      ),
    ).toBe("Alex Mattos removed “IMG_5894.jpeg” from Surface photos");
    expect(renderWallEvent(ev("file_added", { params: { kind: "unheard_of", name: "x.pdf" } }), ctx)).toBe(
      "Alex Mattos added “x.pdf” to the documents",
    );
  });

  it("names the version when a document has more than one", () => {
    expect(
      renderWallEvent(
        ev("file_versioned", { params: { kind: "rendering", name: "Main wall.png", version: 2 } }),
        ctx,
      ),
    ).toBe("Alex Mattos added version 2 of “Main wall.png” in Renderings");
    expect(
      renderWallEvent(
        ev("file_removed", { params: { kind: "rendering", name: "Main wall.png", version: 2, others: 1 } }),
        ctx,
      ),
    ).toBe("Alex Mattos removed version 2 of “Main wall.png” from Renderings");
    expect(
      renderWallEvent(
        ev("file_removed", { params: { kind: "rendering", name: "Main wall.png", version: 1, others: 2 } }),
        ctx,
      ),
    ).toBe("Alex Mattos removed version 1 of “Main wall.png” from Renderings");
  });

  it("says a rendering went from one drawer to the other", () => {
    expect(
      renderWallEvent(
        ev("file_moved", { params: { name: "Main wall.png", from: "rendering", to: "final_rendering" } }),
        ctx,
      ),
    ).toBe("Alex Mattos moved “Main wall.png” from Initial renderings to Final renderings");
    expect(
      renderWallEvent(
        ev("file_moved", { params: { name: "Main wall.png", from: "final_rendering", to: "rendering" } }),
        ctx,
      ),
    ).toBe("Alex Mattos moved “Main wall.png” from Final renderings to Initial renderings");
  });
});

describe("production services and step dates in the history", () => {
  it("says where a service stands, in the orders system's own words", () => {
    expect(
      renderWallEvent(
        ev("service_changed", { params: { service: "milling", fields: { status: { from: null, to: "in_progress" } } } }),
        ctx,
      ),
    ).toBe("Alex Mattos set Milling to In progress");
    expect(
      renderWallEvent(
        ev("service_changed", {
          params: { service: "painting", fields: { status: { from: "pending", to: "not_required" } } },
        }),
        ctx,
      ),
    ).toBe("Alex Mattos set Painting to Not required");
  });

  it("says who does it", () => {
    expect(
      renderWallEvent(
        ev("service_changed", {
          params: {
            service: "painting",
            fields: {
              status: { from: null, to: "pending" },
              provider: { from: null, to: "third_party" },
              provider_name: { from: null, to: "Coral Coatings" },
            },
          },
        }),
        ctx,
      ),
    ).toBe("Alex Mattos set Painting to Pending, done by a third party (Coral Coatings)");
    expect(
      renderWallEvent(
        ev("service_changed", {
          params: { service: "painting", fields: { provider: { from: "third_party", to: "internal" } } },
        }),
        ctx,
      ),
    ).toBe("Alex Mattos set Painting to be done in-house");
  });

  it("says when a step promised to deliver, moved the date, or took it back", () => {
    const at = (params: Record<string, unknown>) =>
      renderWallEvent(ev("step_due_set", { step_no: 2, params }), ctx);
    expect(at({ from: null, to: "2026-12-12" })).toBe(
      "Alex Mattos set 2 · Surfaces & Measurements to deliver by 12 Dec 2026",
    );
    expect(at({ from: "2026-12-12", to: "2026-12-15" })).toBe(
      "Alex Mattos moved 2 · Surfaces & Measurements from 12 Dec 2026 to 15 Dec 2026",
    );
    expect(at({ from: "2026-12-12", to: null })).toBe(
      "Alex Mattos took back the delivery date of 2 · Surfaces & Measurements",
    );
  });
});

describe("the shipping alert in the history", () => {
  it("says who was told", () => {
    expect(renderWallEvent(ev("shipping_alert", { params: { to: ["m-alex", "m-gabi"] } }), ctx)).toBe(
      "Alex Mattos sent the shipping alert to Alex Mattos and Gabriela Sousa",
    );
    expect(renderWallEvent(ev("shipping_alert", { params: { to: ["m-gabi"] } }), ctx)).toBe(
      "Alex Mattos sent the shipping alert to Gabriela Sousa",
    );
  });
});

describe("the prototype's files in the history", () => {
  it("says what was brought over, once a wall", () => {
    expect(
      renderWallEvent(ev("files_imported", { actor_id: null, params: { documents: 9, surfaces: 2 } }), ctx),
    ).toBe("Brought over 9 documents and 2 surfaces from the prototype");
    expect(
      renderWallEvent(ev("files_imported", { actor_id: null, params: { documents: 1, surfaces: 0 } }), ctx),
    ).toBe("Brought over 1 document from the prototype");
    expect(
      renderWallEvent(ev("files_imported", { actor_id: null, params: { documents: 0, surfaces: 1 } }), ctx),
    ).toBe("Brought over 1 surface from the prototype");
  });
});

describe("the prototype's step data in the history", () => {
  const imported = (params: Record<string, unknown>) =>
    renderWallEvent(ev("steps_imported", { actor_id: null, params }), ctx);
  it("says everything a wall received, in the order of the steps", () => {
    expect(
      imported({
        source: "display-walls-prototype",
        takeoff: "approved",
        ticks: 4,
        signs: 5,
        artwork: 5,
        delivery: true,
        installation: true,
        deadline: { from: "2026-12-04", to: "2026-12-09" },
      }),
    ).toBe(
      "Brought over from the prototype: the take-off as Approved, 4 approvals, 5 signs, the delivery, the installation, the deadline moved to 9 Dec 2026",
    );
  });
  it("names only what came", () => {
    expect(imported({ ticks: 1 })).toBe("Brought over from the prototype: 1 approval");
    expect(imported({ signs: 1, artwork: 1 })).toBe("Brought over from the prototype: 1 sign");
    expect(imported({ delivery: true })).toBe("Brought over from the prototype: the delivery");
    expect(imported({ deadline: { from: "2026-12-02", to: null } })).toBe(
      "Brought over from the prototype: the deadline cleared",
    );
  });
  it("keeps the words typed under an approval", () => {
    expect(imported({ takeoff: "approved", approved_note: "APROVADO PELO CLIENTE" })).toBe(
      "Brought over from the prototype: the take-off as Approved (“APROVADO PELO CLIENTE”)",
    );
  });
  it("says so when a line carries nothing", () => {
    expect(imported({ source: "display-walls-prototype" })).toBe("Brought over nothing from the prototype");
  });
});

describe("the flow of 8 Dec in the history", () => {
  const line = (e: WallEvent) => renderWallEvent(e, ctx);

  it("says the renderings were sent for approval, how many and in which round", () => {
    expect(line(ev("approval_sent", { step_no: 2, params: { round: 2, files: 3, days: 4 } }))).toBe(
      "Alex Mattos sent 3 renderings for approval (round 2)",
    );
    expect(line(ev("approval_sent", { step_no: 2, params: { round: 1, files: 1 } }))).toBe(
      "Alex Mattos sent 1 rendering for approval (round 1)",
    );
  });
  it("says the dealer's answer, with the dealer's words when changes were asked", () => {
    expect(line(ev("approval_approved", { step_no: 3, params: { round: 2 } }))).toBe(
      "Alex Mattos recorded the dealer’s approval (round 2)",
    );
    expect(line(ev("approval_changes", { step_no: 3, params: { round: 1, words: "Darker wood" } }))).toBe(
      "Alex Mattos recorded that the dealer asked for changes (round 1): “Darker wood”",
    );
  });
  it("says a step that the dealer's request opened again, apart from one an admin reopened", () => {
    expect(line(ev("step_reopened", { step_no: 6, params: { auto: true } }))).toBe(
      "6 · Plaques & Signage opened again for the dealer’s changes",
    );
    expect(line(ev("step_reopened", { step_no: 6 }))).toBe("Alex Mattos reopened 6 · Plaques & Signage");
  });
  it("says who got the dealer's words by e-mail", () => {
    expect(line(ev("changes_mail", { step_no: 2, params: { to: ["m-alex", "m-gabi"] } }))).toBe(
      "Alex Mattos and Gabriela Sousa were told by e-mail what the dealer asked to change",
    );
    expect(line(ev("changes_mail", { step_no: 2, params: { to: ["m-gabi"] } }))).toBe(
      "Gabriela Sousa was told by e-mail what the dealer asked to change",
    );
  });
  it("says the steps were reorganised", () => {
    expect(line(ev("steps_reorganised", { actor_id: null, params: { was: ["Surfaces & Measurements", "Photos & Renderings"] } }))).toBe(
      "The steps were reorganised: the surfaces are part of step 1, and Dealer Approval is a step of its own",
    );
  });
  it("keeps the name a step had when the line was written", () => {
    const then = { step_label: "3 · Photos & Renderings" };
    expect(line(ev("step_completed", { step_no: 3, params: { days: 5, ...then } }))).toBe(
      "Alex Mattos completed 3 · Photos & Renderings (5 days)",
    );
    expect(line(ev("step_started", { step_no: 3, params: { auto: true, ...then } }))).toBe(
      "3 · Photos & Renderings started",
    );
    // A label that is not words is not trusted.
    expect(line(ev("step_reopened", { step_no: 6, params: { step_label: 7 } }))).toBe(
      "Alex Mattos reopened 6 · Plaques & Signage",
    );
  });
  it("still reads a line about the drawer of final renderings, which is gone", () => {
    expect(line(ev("file_added", { params: { kind: "final_rendering", name: "Approved.png" } }))).toContain(
      "Final renderings",
    );
  });
});

describe("folders in a drawer", () => {
  const says = (kind: string, params: Record<string, unknown>) => renderWallEvent(ev(kind, { params }), ctx);

  it("says where a file was added when it went into a folder", () => {
    expect(says("file_added", { kind: "rendering", name: "View 1.png", path: "Lobby / Option A" })).toBe(
      "Alex Mattos added “View 1.png” to Renderings › Lobby › Option A",
    );
    expect(says("file_added", { kind: "rendering", name: "View 1.png", path: null })).toBe(
      "Alex Mattos added “View 1.png” to Renderings",
    );
  });

  it("says a folder was made, and where", () => {
    expect(says("folder_created", { kind: "rendering", name: "Option A", path: "Lobby" })).toBe(
      "Alex Mattos created the folder “Option A” in Renderings › Lobby",
    );
    expect(says("folder_created", { kind: "takeoff", name: "Rev 2", path: null })).toBe(
      "Alex Mattos created the folder “Rev 2” in Take-off files",
    );
  });

  it("says a folder's old name and its new one", () => {
    expect(says("folder_renamed", { kind: "rendering", from: "Opt A", to: "Option A", path: null })).toBe(
      "Alex Mattos renamed the folder “Opt A” to “Option A” in Renderings",
    );
  });

  it("names the one thing that moved, and counts several", () => {
    expect(says("filed", { kind: "rendering", docs: 1, folders: 0, name: "View 1.png", to: "Lobby" })).toBe(
      "Alex Mattos moved “View 1.png” to Renderings › Lobby",
    );
    expect(says("filed", { kind: "rendering", docs: 0, folders: 1, name: "Night", to: null })).toBe(
      "Alex Mattos moved the folder “Night” to Renderings",
    );
    expect(says("filed", { kind: "rendering", docs: 6, folders: 1, name: null, to: "Lobby / Option A" })).toBe(
      "Alex Mattos moved 6 documents and 1 folder to Renderings › Lobby › Option A",
    );
    expect(says("filed", { kind: "rendering", docs: 0, folders: 2, name: null, to: null })).toBe(
      "Alex Mattos moved 2 folders to Renderings",
    );
  });

  it("says a folder went and what moved up", () => {
    expect(says("folder_removed", { kind: "rendering", name: "Old", path: null, docs: 3, folders: 0 })).toBe(
      "Alex Mattos removed the folder “Old” from Renderings; its 3 documents moved up",
    );
    expect(says("folder_removed", { kind: "rendering", name: "Old", path: "Lobby", docs: 1, folders: 2 })).toBe(
      "Alex Mattos removed the folder “Old” from Renderings › Lobby; its 1 document and 2 folders moved up",
    );
    expect(says("folder_removed", { kind: "rendering", name: "Empty", path: null, docs: 0, folders: 0 })).toBe(
      "Alex Mattos removed the folder “Empty” from Renderings",
    );
  });
});

describe("Marketing's checklist", () => {
  const says = (kind: string, params: Record<string, unknown>) => renderWallEvent(ev(kind, { params }), ctx);

  it("says who approved, and who recorded it when that is somebody else", () => {
    expect(says("checklist_approved", { name: "Checklist.xlsx", version: 1, by: "Alexandra" })).toBe(
      "Alex Mattos recorded “Checklist.xlsx” as approved by Alexandra",
    );
    expect(says("checklist_approved", { name: "Checklist.xlsx", version: 1, by: "alex mattos" })).toBe(
      "Alex Mattos approved “Checklist.xlsx”",
    );
  });

  it("names the version when it is not the first", () => {
    expect(says("checklist_approved", { name: "Checklist.xlsx", version: 2, by: "Keicyane" })).toBe(
      "Alex Mattos recorded version 2 of “Checklist.xlsx” as approved by Keicyane",
    );
  });

  it("says an approval was taken back, and whose", () => {
    expect(says("checklist_approval_removed", { name: "Checklist.xlsx", version: 1, by: "Alexandra" })).toBe(
      "Alex Mattos took back Alexandra’s approval of “Checklist.xlsx”",
    );
    expect(says("checklist_approval_removed", { name: "Checklist.xlsx", version: 3, by: "Alex Mattos" })).toBe(
      "Alex Mattos took back the approval of version 3 of “Checklist.xlsx”",
    );
  });

  it("names the drawer in the lines of a file", () => {
    expect(says("file_added", { kind: "checklist", name: "Checklist.xlsx" })).toBe(
      "Alex Mattos added “Checklist.xlsx” to Checklist",
    );
  });
});

describe("a folder removed with what is in it", () => {
  const says = (params: Record<string, unknown>) => renderWallEvent(ev("folder_deleted", { params }), ctx);

  it("says the folder and how much went with it", () => {
    expect(says({ kind: "drawing", name: "RENDER - OP 01", path: null, docs: 5, folders: 0 })).toBe(
      "Alex Mattos removed the folder “RENDER - OP 01” from Technical drawings & sketches, with the 5 documents in it",
    );
    expect(says({ kind: "rendering", name: "Lobby", path: "Round 2", docs: 1, folders: 2 })).toBe(
      "Alex Mattos removed the folder “Lobby” from Renderings › Round 2, with the 1 document and 2 folders in it",
    );
  });

  it("says nothing more of an empty one", () => {
    expect(says({ kind: "rendering", name: "Empty", path: null, docs: 0, folders: 0 })).toBe(
      "Alex Mattos removed the folder “Empty” from Renderings",
    );
  });
});

describe("what was ticked and removed", () => {
  const says = (params: Record<string, unknown>) => renderWallEvent(ev("selection_removed", { params }), ctx);

  it("counts several, and says where they were", () => {
    expect(says({ kind: "drawing", path: null, docs: 5, folders: 0, names: ["a", "b"] })).toBe(
      "Alex Mattos removed 5 documents from Technical drawings & sketches",
    );
    expect(says({ kind: "rendering", path: "Lobby", docs: 4, folders: 2, names: [] })).toBe(
      "Alex Mattos removed 4 documents and 2 folders from Renderings › Lobby",
    );
  });

  it("names the one document when there was one", () => {
    expect(says({ kind: "rendering", path: "H", docs: 1, folders: 0, names: ["In H.png"] })).toBe(
      "Alex Mattos removed “In H.png” from Renderings › H",
    );
  });
});

describe("a step's note", () => {
  const says = (params: Record<string, unknown>) =>
    renderWallEvent(ev("step_note_set", { step_no: 2, params }), ctx);

  it("says it was written, changed or cleared, not its words", () => {
    expect(says({ had: false, has: true })).toBe("Alex Mattos wrote the notes of 2 · Surfaces & Measurements");
    expect(says({ had: true, has: true })).toBe("Alex Mattos changed the notes of 2 · Surfaces & Measurements");
    expect(says({ had: true, has: false })).toBe("Alex Mattos cleared the notes of 2 · Surfaces & Measurements");
  });

  it("a site note says its surface, not the step", () => {
    const on = (params: Record<string, unknown>) => says({ one: true, surface: "Endcap", ...params });
    expect(on({ had: false, has: true })).toBe("Alex Mattos added a site note to “Endcap”");
    expect(on({ had: true, has: true })).toBe("Alex Mattos changed a site note of “Endcap”");
    expect(on({ had: true, has: false })).toBe("Alex Mattos removed a site note from “Endcap”");
  });

  it("since notes are signed, says one was added, changed or removed", () => {
    expect(says({ had: false, has: true, one: true })).toBe("Alex Mattos added a note to 2 · Surfaces & Measurements");
    expect(says({ had: true, has: true, one: true })).toBe("Alex Mattos changed a note of 2 · Surfaces & Measurements");
    expect(says({ had: true, has: false, one: true })).toBe("Alex Mattos removed a note from 2 · Surfaces & Measurements");
  });
});

