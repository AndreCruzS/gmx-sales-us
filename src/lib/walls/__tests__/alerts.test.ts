import { describe, expect, it } from "vitest";
import { pickAttachments, shippingAlertMail, shippingAlertRecipients, shippingAlertState } from "../alerts";
import type { WallDelivery, WallEvent, WallInfo, WallStep, WallStepDef } from "../types";

const defs: WallStepDef[] = [
  { step_no: 1, key: "general", name: "General & Intake", team_id: "t1", sla_days: 14 },
  { step_no: 8, key: "shipping", name: "Shipping & Delivery", team_id: "t8", sla_days: 14 },
  { step_no: 9, key: "installation", name: "Installation", team_id: "t9", sla_days: 14 },
];

const step = (step_no: number, over: Partial<WallStep> = {}): WallStep => ({
  step_no,
  status: "pending",
  people: [],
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
  it("is the project owner and everybody with Installation; the sales rep is no longer told (8 Dec)", () => {
    const with9 = [{ id: "m-david", told: true }, { id: "m-jorge", told: false }];
    expect(
      shippingAlertRecipients(wall(), [step(8, { status: "completed" }), step(9, { people: with9 })], defs),
    ).toEqual(["m-owner", "m-david", "m-jorge"]);
  });

  it("names a person once, and skips what is not set", () => {
    expect(
      shippingAlertRecipients(wall({ owner_id: "m-rep" }), [step(9, { people: [{ id: "m-rep", told: true }] })], defs),
    ).toEqual(["m-rep"]);
    expect(shippingAlertRecipients(wall({ owner_id: null }), [step(9)], defs)).toEqual([]);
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
  const delivery: WallDelivery = {
    recipient: "Ganahl Lumber",
    street: "1220 E Ball Rd",
    city: "Anaheim",
    state: "CA",
    zip: "92805",
    contact_name: "Tony Williams",
    contact_phone: "(720) 990-0113",
    contact_email: "tony@example.com",
    receiving_hours: "Mon-Fri 9am to 5pm",
    carrier: "TQL",
    bol_number: "4471",
    tracking_number: "221955967",
    tracking_url: null,
    freight_cost: null,
    shipped_on: "2026-12-10",
    delivery_on: "2026-12-14",
    instructions: "Call before arriving",
    distributor_branch_id: "b1",
    distributor: "Hardwoods Inc. · Stockton",
    updated_by: null,
    updated_at: "2026-12-10T10:00:00Z",
  };
  const base = {
    wall: wall(),
    stepName: "Shipping & Delivery",
    senderName: "Gabriela Sousa",
    documents: ["BOL 4471.pdf", "pallet <1>.jpg"],
    next: "Installation, with David Freitas",
    link: "https://sales.example.com/walls/w1",
  };
  const mail = shippingAlertMail({ ...base, delivery });
  const signature = [
    "Maximo Channel · Display Walls",
    "You get this as the project's owner or its installer. A reply goes to Gabriela Sousa.",
  ];

  it("says in the subject what shipped", () => {
    expect(mail.subject).toBe("Shipped: Ganahl Anaheim (DW-070)");
  });

  it("says who, the shipment, the project, the documents and where to look", () => {
    expect(mail.text).toBe(
      [
        "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
        "",
        "Shipment",
        "Carrier: TQL",
        "BOL number: 4471",
        "PRO Tracking Number: 221955967",
        "Date shipped: 10 Dec 2026",
        "Delivery date: 14 Dec 2026",
        "Deliver to: Ganahl Lumber · 1220 E Ball Rd, Anaheim, CA 92805",
        "Distributor: Hardwoods Inc. · Stockton",
        "Contact: Tony Williams · (720) 990-0113 · tony@example.com",
        "Receiving hours: Mon-Fri 9am to 5pm",
        "Special instructions: Call before arriving",
        "",
        "Project",
        "Dealer: Ganahl Lumber",
        "Where: Anaheim, CA",
        "Region: Southern California",
        "Next: Installation, with David Freitas",
        "",
        "Documents on this step",
        "- BOL 4471.pdf",
        "- pallet <1>.jpg",
        "",
        "Open the project: https://sales.example.com/walls/w1",
        "",
        ...signature,
      ].join("\n"),
    );
  });

  it("is the app's page: its mark, the project as the title, the shipment in rows, one button", () => {
    expect(mail.html).toContain("cid:maximo-badge");
    expect(mail.html).toContain("Shipped · DW-070");
    expect(mail.html).toContain("Ganahl Anaheim");
    expect(mail.html).toContain("Gabriela Sousa marked Shipping &amp; Delivery complete.");
    expect(mail.html).toContain("PRO Tracking Number");
    expect(mail.html).toContain("221955967");
    expect(mail.html).toContain("14 Dec 2026");
    expect(mail.html.match(/Open the project/g)?.length).toBe(1);
  });

  it("puts what matters most beside the subject: the carrier, the BOL and the day it arrives", () => {
    expect(mail.html).toContain("TQL · BOL 4471 · arrives 14 Dec 2026");
    expect(shippingAlertMail(base).html).toContain(
      "Gabriela Sousa marked Shipping &amp; Delivery complete for Ganahl Anaheim (DW-070).",
    );
  });

  it("escapes what people typed before it becomes HTML", () => {
    expect(mail.html).toContain("pallet &lt;1&gt;.jpg");
    expect(mail.html).toContain('href="https://sales.example.com/walls/w1"');
    expect(mail.html).not.toContain("<1>");
  });

  it("says only what was written of the delivery", () => {
    const some = shippingAlertMail({
      ...base,
      documents: [],
      delivery: {
        ...delivery,
        recipient: null,
        street: null,
        zip: null,
        contact_name: null,
        contact_phone: null,
        contact_email: null,
        receiving_hours: null,
        tracking_number: null,
        shipped_on: null,
        instructions: null,
        distributor_branch_id: null,
        distributor: null,
      },
    });
    expect(some.text.split("\n\n")[1]).toBe(
      ["Shipment", "Carrier: TQL", "BOL number: 4471", "Delivery date: 14 Dec 2026", "Deliver to: Anaheim, CA"].join("\n"),
    );
  });

  it("leaves out what the project does not have", () => {
    const bare = shippingAlertMail({
      ...base,
      wall: wall({ parent_name: null, region: null, account_city: null, account_state: null }),
      documents: [],
      next: null,
      delivery: null,
    });
    expect(bare.text).toBe(
      [
        "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
        "",
        "Open the project: https://sales.example.com/walls/w1",
        "",
        ...signature,
      ].join("\n"),
    );
    expect(bare.html).not.toContain("Shipment");
    expect(bare.html).not.toContain("Project");
  });
});

describe("pickAttachments — what the shipment e-mail carries, under its size (9 Dec)", () => {
  const MB = 1024 * 1024;
  const f = (name: string, mb: number) => ({ name, bytes: mb * MB });
  it("keeps everything when it fits", () => {
    expect(pickAttachments([f("a.jpg", 1), f("bol.pdf", 2)])).toEqual({ keep: [0, 1], left: [] });
  });
  it("leaves the largest out first until it fits, and names them", () => {
    expect(pickAttachments([f("a.jpg", 6), f("huge.mov", 12), f("bol.pdf", 5), f("b.jpg", 3)])).toEqual({
      keep: [0, 2, 3],
      left: ["huge.mov"],
    });
    expect(pickAttachments([f("a.jpg", 9), f("b.jpg", 8), f("c.jpg", 7)], 15 * MB)).toEqual({
      keep: [1, 2],
      left: ["a.jpg"],
    });
  });
  it("is nothing for an empty drawer", () => {
    expect(pickAttachments([])).toEqual({ keep: [], left: [] });
  });
});

describe("shippingAlertMail: the link to follow it, the photos, what was left out (9 Dec)", () => {
  const delivery = {
    recipient: "Ganahl Lumber",
    street: "1220 E Ball Rd",
    city: "Anaheim",
    state: "CA",
    zip: "92805",
    carrier: "Estes",
    bol_number: "4471",
    tracking_number: "221955967",
    tracking_url: "https://www.estes-express.com/track?pro=221955967",
    freight_cost: "1000.50",
    shipped_on: "2026-12-10",
    delivery_on: "2026-12-14",
  } as unknown as WallDelivery;
  const args = {
    wall: wall(),
    stepName: "Shipping & Delivery",
    senderName: "Gabriela Sousa",
    documents: ["BOL 4471.pdf", "pallet.jpg"],
    next: null,
    link: "https://sales.example.com/walls/w1",
    delivery,
  };
  it("has a button to track the shipment when a link was written", () => {
    const m = shippingAlertMail(args);
    expect(m.html).toContain("Track the shipment");
    expect(m.html).toContain('href="https://www.estes-express.com/track?pro=221955967"');
    expect(m.text).toContain("Track the shipment: https://www.estes-express.com/track?pro=221955967");
  });
  it("has none for a link that is not a web address, or no link", () => {
    expect(shippingAlertMail({ ...args, delivery: { ...delivery, tracking_url: "javascript:alert(1)" } }).html).not.toContain("Track the shipment");
    expect(shippingAlertMail({ ...args, delivery: { ...delivery, tracking_url: null } }).html).not.toContain("Track the shipment");
  });
  it("never says what the freight cost", () => {
    const m = shippingAlertMail(args);
    expect(m.text).not.toContain("1000");
    expect(m.html).not.toContain("1,000");
  });
  it("shows the photos carried inside it and names what was too big to carry", () => {
    const m = shippingAlertMail({
      ...args,
      photos: [{ cid: "photo-1@walls", alt: "pallet.jpg" }],
      left: ["truck.mov"],
    });
    expect(m.html).toContain('src="cid:photo-1@walls"');
    expect(m.text).toContain(["Too large to attach, on the project", "- truck.mov"].join("\n"));
  });
});
