import { describe, expect, it } from "vitest";
import { shippingAlertMail, shippingAlertRecipients, shippingAlertState } from "../alerts";
import type { WallEvent, WallInfo, WallStep, WallStepDef } from "../types";

const defs: WallStepDef[] = [
  { step_no: 1, key: "general", name: "General & Intake", team_id: "t1", sla_days: 14 },
  { step_no: 8, key: "shipping", name: "Shipping & Delivery", team_id: "t8", sla_days: 14 },
  { step_no: 9, key: "installation", name: "Installation", team_id: "t9", sla_days: 14 },
];

const step = (step_no: number, over: Partial<WallStep> = {}): WallStep => ({
  step_no,
  status: "pending",
  assignee_id: null,
  started_at: null,
  finished_at: null,
  finished_by: null,
  skip_reason: null,
  due_date: null,
  ...over,
});

const wall = (over: Partial<WallInfo> = {}): WallInfo =>
  ({
    id: "w1",
    code: "DW-070",
    legacy_label: "Display Wall #004",
    priority: false,
    archived_at: null,
    completed_at: null,
    completed_by: null,
    target_deadline: null,
    next_action: null,
    display_type: null,
    created_at: "2026-11-23T10:00:00Z",
    created_by: null,
    sales_rep_id: "m-rep",
    owner_id: "m-owner",
    account_id: "a1",
    account_name: "Ganahl Anaheim",
    account_address: null,
    account_city: "Anaheim",
    account_state: "CA",
    parent_name: "Ganahl Lumber",
    region: "Southern California",
    ...over,
  }) as WallInfo;

let seq = 0;
const ev = (kind: string, step_no: number | null, params: Record<string, unknown> = {}): WallEvent => ({
  id: `e${(seq += 1)}`,
  wall_id: "w1",
  step_no,
  kind,
  params,
  actor_id: "m-gabi",
  created_at: "2026-12-03T10:00:00Z",
  seq,
});

describe("shippingAlertRecipients", () => {
  it("is the sales rep, the project owner and whoever has Installation", () => {
    expect(
      shippingAlertRecipients(wall(), [step(8, { status: "completed" }), step(9, { assignee_id: "m-david" })], defs),
    ).toEqual(["m-rep", "m-owner", "m-david"]);
  });

  it("names a person once, and skips what is not set", () => {
    expect(
      shippingAlertRecipients(wall({ owner_id: "m-rep" }), [step(9, { assignee_id: "m-rep" })], defs),
    ).toEqual(["m-rep"]);
    expect(shippingAlertRecipients(wall({ sales_rep_id: null, owner_id: null }), [step(9)], defs)).toEqual([]);
  });
});

describe("shippingAlertState", () => {
  it("has nothing to send until the shipping step is completed", () => {
    expect(shippingAlertState([ev("step_started", 8)], defs)).toEqual({ due: false, sent: null });
  });

  it("owes an alert once it is", () => {
    const events = [ev("step_started", 8), ev("step_completed", 8)];
    expect(shippingAlertState(events, defs)).toEqual({ due: true, sent: null });
  });

  it("owes nothing once the alert went out after that completion", () => {
    const done = ev("step_completed", 8);
    const alert = ev("shipping_alert", 8, { to: ["m-rep"] });
    expect(shippingAlertState([alert, done], defs)).toEqual({ due: false, sent: alert });
  });

  it("owes it again when the step was reopened and completed a second time", () => {
    const events = [
      ev("step_completed", 8),
      ev("shipping_alert", 8, { to: ["m-rep"] }),
      ev("step_reopened", 8),
      ev("step_completed", 8),
    ];
    expect(shippingAlertState(events, defs).due).toBe(true);
  });

  it("is not moved by another step being completed", () => {
    expect(shippingAlertState([ev("step_completed", 9)], defs)).toEqual({ due: false, sent: null });
  });
});

describe("shippingAlertMail", () => {
  const mail = shippingAlertMail({
    wall: wall(),
    stepName: "Shipping & Delivery",
    senderName: "Gabriela Sousa",
    documents: ["BOL 4471.pdf", "pallet <1>.jpg"],
    next: "Installation, with David Freitas",
    link: "https://sales.example.com/walls/w1",
  });

  it("says in the subject what shipped", () => {
    expect(mail.subject).toBe("Shipped: Ganahl Anaheim (DW-070)");
  });

  it("says who, what, the documents, what comes next and where to look", () => {
    expect(mail.text).toBe(
      [
        "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
        "",
        "Dealer: Ganahl Lumber",
        "Where: Anaheim, CA",
        "Region: Southern California",
        "",
        "Documents on this step:",
        "- BOL 4471.pdf",
        "- pallet <1>.jpg",
        "",
        "Next: Installation, with David Freitas",
        "",
        "Open the project: https://sales.example.com/walls/w1",
        "",
        "Maximo Channel · Display Walls",
      ].join("\n"),
    );
  });

  it("escapes what people typed before it becomes HTML", () => {
    expect(mail.html).toContain("pallet &lt;1&gt;.jpg");
    expect(mail.html).toContain('href="https://sales.example.com/walls/w1"');
    expect(mail.html).not.toContain("<1>");
  });

  it("leaves out what the project does not have", () => {
    const bare = shippingAlertMail({
      wall: wall({ parent_name: null, region: null, account_city: null, account_state: null }),
      stepName: "Shipping & Delivery",
      senderName: "Gabriela Sousa",
      documents: [],
      next: null,
      link: "https://sales.example.com/walls/w1",
    });
    expect(bare.text).toBe(
      [
        "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
        "",
        "Open the project: https://sales.example.com/walls/w1",
        "",
        "Maximo Channel · Display Walls",
      ].join("\n"),
    );
  });
});
