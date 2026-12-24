import { describe, expect, it } from "vitest";
import {
  changesMail,
  changesOwed,
  givenMail,
  ownerOwed,
  ordersHanded,
  quietReason,
  renderingsHanded,
  turnMail,
  turnOwed,
  whatStarted,
} from "../step-mail";
import type { WallEvent, WallInfo, WallOrder, WallStepDef } from "../types";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const order = (over: Partial<WallOrder>): WallOrder => ({
  id: "o", order_no: 1, kind: "metal", name: null, pieces: null, sent_on: null, quote_no: null, ready_on: null,
  arrived_on: null, price: null, items: [], created_by: null, created_at: "2026-12-24T12:00:00Z", ...over,
});

const wall = (over: Partial<WallInfo> = {}): WallInfo =>
  ({
    id: "w1",
    code: "DW-024",
    account_name: "Meeks Building Solutions Vacaville",
    account_city: "Vacaville",
    account_state: "CA",
    parent_name: null,
    region: "Northern California",
    target_deadline: "2026-12-20",
    priority: false,
    owner_id: "m-fleitas",
    ...over,
  }) as WallInfo;

const defs: WallStepDef[] = [
  { step_no: 1, key: "general", name: "General & Intake", team_id: "t1", sla_days: 14 },
  { step_no: 6, key: "signage", name: "Plaques & Signage", team_id: "t6", sla_days: 14 },
  { step_no: 7, key: "production", name: "Production", team_id: "t7", sla_days: 14 },
];

let seq = 0;
const ev = (kind: string, over: Partial<WallEvent> = {}): WallEvent => ({
  id: `e${++seq}`,
  wall_id: "w1",
  step_no: null,
  kind,
  params: {},
  actor_id: "m-me",
  created_at: ago(1),
  seq,
  ...over,
});

const LINK = "https://sales.example.test/walls/w1";

describe("givenMail — this step is with you", () => {
  const m = givenMail({ wall: wall(), stepNo: 6, stepName: "Plaques & Signage", giver: "Gabriela Sousa", owner: false, link: LINK });
  it("says which step of which project, in the subject", () => {
    expect(m.subject).toBe("With you: 6 · Plaques & Signage, Meeks Building Solutions Vacaville (DW-024)");
  });
  it("says who gave it, where the yard is and the deadline, and carries the one button", () => {
    expect(m.text).toContain("Gabriela Sousa gave you 6 · Plaques & Signage");
    expect(m.text).toContain("Vacaville, CA");
    expect(m.text).toContain("Target deadline: 20 Dec 2026");
    expect(m.text).toContain(LINK);
    expect(m.html).toContain(LINK);
  });
  it("tells the owner she is the owner", () => {
    const o = givenMail({ wall: wall(), stepNo: 1, stepName: "General & Intake", giver: "Gabriela Sousa", owner: true, link: LINK });
    expect(o.subject).toBe("Your project: Meeks Building Solutions Vacaville (DW-024)");
    expect(o.text).toContain("Gabriela Sousa made you the owner of this project");
    expect(o.text).toContain("1 · General & Intake is with you");
  });
  it("tells an owner named after step 1 was closed, with no step to speak of", () => {
    const o = givenMail({ wall: wall(), stepNo: null, stepName: null, giver: "Gabriela Sousa", owner: true, link: LINK });
    expect(o.text).toContain("Gabriela Sousa made you the owner of this project");
    expect(o.text).not.toContain("is with you");
  });
  it("marks a priority", () => {
    const p = givenMail({ wall: wall({ priority: true }), stepNo: 6, stepName: "Plaques & Signage", giver: "G", owner: false, link: LINK });
    expect(p.text).toContain("Priority");
  });
  it("carries no address of anybody", () => {
    expect(m.html + m.text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });
});

describe("turnMail — your step started", () => {
  it("says what was just closed, by whom, and that the step is with the reader", () => {
    const m = turnMail({ wall: wall(), stepNo: 7, stepName: "Production", because: "Gabriela Traya completed 6 · Plaques & Signage", toTeam: false, link: LINK });
    expect(m.subject).toBe("Your turn: 7 · Production, Meeks Building Solutions Vacaville (DW-024)");
    expect(m.text).toContain("Gabriela Traya completed 6 · Plaques & Signage");
    expect(m.text).toContain("7 · Production has started and is with you");
    expect(m.text).toContain(LINK);
  });
  it("says it is the team's when nobody is on the step", () => {
    const m = turnMail({ wall: wall(), stepNo: 7, stepName: "Production", because: "Gabriela Traya completed 6 · Plaques & Signage", toTeam: true, link: LINK });
    expect(m.text).toContain("Nobody is on it yet: it is your team's");
  });
});

describe("turnOwed — is a “your turn” e-mail owed for this step?", () => {
  it("yes for the step the caller's own act just started", () => {
    const events = [ev("step_completed", { step_no: 6 }), ev("step_started", { step_no: 7, params: { auto: true } })];
    expect(turnOwed(events, 7, "m-me", NOW)?.step_no).toBe(7);
  });
  it("not twice", () => {
    const events = [ev("step_started", { step_no: 7 }), ev("step_turn_mail", { step_no: 7 })];
    expect(turnOwed(events, 7, "m-me", NOW)).toBeNull();
  });
  it("again after the step was reopened and started anew", () => {
    const events = [ev("step_started", { step_no: 7 }), ev("step_turn_mail", { step_no: 7 }), ev("step_started", { step_no: 7 })];
    expect(turnOwed(events, 7, "m-me", NOW)).not.toBeNull();
  });
  it("not for a start that is somebody else's, or old: an imported project owes nothing", () => {
    expect(turnOwed([ev("step_started", { step_no: 7, actor_id: "m-other" })], 7, "m-me", NOW)).toBeNull();
    expect(turnOwed([ev("step_started", { step_no: 7, created_at: ago(11) })], 7, "m-me", NOW)).toBeNull();
    expect(turnOwed([ev("step_started", { step_no: 7, actor_id: null })], 7, "m-me", NOW)).toBeNull();
  });
  it("not for a step that never started", () => {
    expect(turnOwed([ev("step_completed", { step_no: 6 })], 7, "m-me", NOW)).toBeNull();
  });
});

describe("whatStarted — the sentence that says why the step started", () => {
  const people = [{ membership_id: "m-me", full_name: "Gabriela Traya", role: "wall", active: true, is_member: true, is_admin: false, team_ids: [] }];
  it("names the step the same person had just completed", () => {
    const done = ev("step_completed", { step_no: 6 });
    const started = ev("step_started", { step_no: 7, params: { auto: true } });
    expect(whatStarted([done, started], started, defs, people)).toBe("Gabriela Traya completed 6 · Plaques & Signage");
  });
  it("or skipped", () => {
    const skipped = ev("step_skipped", { step_no: 6, params: { reason: "none" } });
    const started = ev("step_started", { step_no: 7, params: { auto: true } });
    expect(whatStarted([skipped, started], started, defs, people)).toBe("Gabriela Traya skipped 6 · Plaques & Signage");
  });
  it("or says it was started by hand", () => {
    const started = ev("step_started", { step_no: 7, params: { auto: false } });
    expect(whatStarted([started], started, defs, people)).toBe("Gabriela Traya started it");
  });
});

describe("ownerOwed — is the “this project is yours” e-mail owed?", () => {
  it("yes when the caller just started the project for somebody else", () => {
    expect(ownerOwed([ev("wall_created")], wall(), "m-me", NOW)).toBe(true);
  });
  it("yes when the caller just changed the owner", () => {
    const events = [ev("wall_created", { created_at: ago(900), actor_id: "m-x" }), ev("field_changed", { params: { field: "owner_id", to: "m-fleitas" } })];
    expect(ownerOwed(events, wall(), "m-me", NOW)).toBe(true);
  });
  it("not when the owner is the caller, or there is none", () => {
    expect(ownerOwed([ev("wall_created")], wall({ owner_id: "m-me" }), "m-me", NOW)).toBe(false);
    expect(ownerOwed([ev("wall_created")], wall({ owner_id: null }), "m-me", NOW)).toBe(false);
  });
  it("not twice, not for another field, not for somebody else's change, not after ten minutes", () => {
    expect(ownerOwed([ev("wall_created"), ev("owner_mail")], wall(), "m-me", NOW)).toBe(false);
    expect(ownerOwed([ev("field_changed", { params: { field: "next_action" } })], wall(), "m-me", NOW)).toBe(false);
    expect(ownerOwed([ev("wall_created", { actor_id: "m-x" })], wall(), "m-me", NOW)).toBe(false);
    expect(ownerOwed([ev("wall_created", { created_at: ago(11) })], wall(), "m-me", NOW)).toBe(false);
  });
});

describe("quietReason — why a send failed, with no address in it", () => {
  it("takes any address out of what the mail server said", () => {
    expect(quietReason(new Error("550 recipient address <kelcy@maximowood.com> is not valid"))).toBe(
      "550 recipient address <an address> is not valid",
    );
  });
  it("keeps a reason that names nobody, and says so when there is none", () => {
    expect(quietReason(new Error("Connection timeout"))).toBe("Connection timeout");
    expect(quietReason("nope")).toBe("unknown reason");
  });
});

describe("turnMail: what the step before handed over (9 Dec)", () => {
  it("tells Production the print order's number and the day it is expected", () => {
    const m = turnMail({
      wall: wall(),
      stepNo: 7,
      stepName: "Production",
      because: "Gabriela Traya completed 6 · Plaques & Signage",
      toTeam: false,
      link: LINK,
      handed: {
        heading: "From Plaques & Signage",
        rows: [
          { label: "Print order", value: "1730", data: true },
          { label: "Expected delivery", value: "16 Dec 2026", data: true },
        ],
      },
    });
    expect(m.text).toContain("From Plaques & Signage\nPrint order: 1730\nExpected delivery: 16 Dec 2026");
    expect(m.html).toContain("1730");
  });
  it("ordersHanded is a row an order, with no price anywhere, or nothing when there is none", () => {
    const handed = ordersHanded("DW-007", [
      order({ order_no: 1, kind: "metal", sent_on: "2026-12-10", quote_no: "14316", ready_on: "2026-12-18", price: 145.52 }),
      order({ order_no: 2, kind: "black", name: "The missing three", sent_on: "2026-12-14" }),
    ]);
    expect(handed).toEqual({
      heading: "From Plaques & Signage",
      rows: [
        { label: "DW-007-1 · Metal plaques", value: "Quote 14316, ready 18 Dec 2026", data: true },
        { label: "DW-007-2 · The missing three", value: "Sent 14 Dec 2026, awaiting the quote", data: true },
      ],
    });
    expect(JSON.stringify(handed)).not.toContain("145");
    expect(ordersHanded("DW-007", [])).toBeNull();
  });
});

describe("the flow of 8 Dec in the e-mails", () => {
  const people = [{ membership_id: "m-me", full_name: "Kelcy Design", role: "wall", active: true, is_member: true, is_admin: false, team_ids: [] }];
  const flow: WallStepDef[] = [
    { step_no: 2, key: "renderings", name: "Design & Rendering", team_id: "t2", sla_days: 14 },
    { step_no: 3, key: "approval", name: "Dealer Approval", team_id: "t1", sla_days: 14 },
    { step_no: 4, key: "marketing", name: "Marketing", team_id: "t4", sla_days: 14 },
  ];

  it("whatStarted: Dealer Approval started because the renderings were sent", () => {
    const sent = ev("approval_sent", { step_no: 2, params: { round: 1, files: 2 } });
    const started = ev("step_started", { step_no: 3, params: { auto: true } });
    expect(whatStarted([sent, started], started, flow, people)).toBe("Kelcy Design sent the renderings for approval");
  });
  it("whatStarted: the next step started because the dealer approved", () => {
    const ok = ev("approval_approved", { step_no: 3, params: { round: 1 } });
    const started = ev("step_started", { step_no: 4, params: { auto: true } });
    expect(whatStarted([ok, started], started, flow, people)).toBe("Kelcy Design recorded the dealer's approval");
  });

  it("renderingsHanded: the round and what it holds, for the e-mail that starts Dealer Approval", () => {
    const files = [
      { file_id: "a", doc_id: "a", version_no: 2, file_name: "Lobby v2.png" },
      { file_id: "b", doc_id: "b", version_no: 1, file_name: "Counter.png" },
    ];
    expect(renderingsHanded({ round_no: 2, files })).toEqual({
      heading: "Sent for approval",
      rows: [
        { label: "Round", value: "2", data: true },
        { label: "Renderings", value: "Lobby v2.png, Counter.png" },
      ],
    });
    expect(renderingsHanded(null)).toBeNull();
  });
  it("renderingsHanded says the folder each rendering was in when it was sent", () => {
    const files = [
      { file_id: "a", doc_id: "a", version_no: 1, file_name: "View 1.png", path: "Lobby / Option A" },
      { file_id: "b", doc_id: "b", version_no: 1, file_name: "Cover.png", path: null },
    ];
    expect(renderingsHanded({ round_no: 1, files })?.rows[1].value).toBe("Lobby / Option A / View 1.png, Cover.png");
  });
  it("turnMail carries it", () => {
    const m = turnMail({
      wall: wall(),
      stepNo: 3,
      stepName: "Dealer Approval",
      because: "Kelcy Design sent the renderings for approval",
      toTeam: false,
      link: LINK,
      handed: renderingsHanded({ round_no: 1, files: [{ file_id: "a", doc_id: "a", version_no: 1, file_name: "Lobby.png" }] }),
    });
    expect(m.text).toContain(["Sent for approval", "Round: 1", "Renderings: Lobby.png"].join("\n"));
  });

  it("changesMail: the dealer's words, to whoever has Design & Rendering", () => {
    const m = changesMail({
      wall: wall(),
      stepNo: 2,
      stepName: "Design & Rendering",
      who: "Gabriela Fleitas",
      round: 1,
      words: "Darker wood on the counter <please>",
      toTeam: false,
      link: LINK,
    });
    expect(m.subject).toBe("Changes requested: Meeks Building Solutions Vacaville (DW-024)");
    expect(m.text).toContain(
      "Gabriela Fleitas recorded the dealer's answer to round 1: changes requested. 2 · Design & Rendering is open again and is with you.",
    );
    expect(m.text).toContain(["What the dealer asked", "In the dealer's words: Darker wood on the counter <please>"].join("\n"));
    expect(m.html).toContain("Darker wood on the counter &lt;please&gt;");
    expect(m.html.match(/Open the project/g)?.length).toBe(1);
    expect(m.text).toContain("You get this because the step is with you. A reply goes to Gabriela Fleitas.");
  });
  it("changesMail says when it went to the step's team", () => {
    const m = changesMail({
      wall: wall(), stepNo: 2, stepName: "Design & Rendering", who: "G", round: 2, words: "x", toTeam: true, link: LINK,
    });
    expect(m.text).toContain("2 · Design & Rendering is open again. Nobody is on it yet: it is your team's.");
    expect(m.text).toContain("You get this because the step is your team's.");
  });

  it("changesOwed: owed for the request the caller just recorded, once", () => {
    const asked = ev("approval_changes", { step_no: 3, params: { round: 1, words: "Darker" } });
    expect(changesOwed([asked], "m-me", NOW)?.id).toBe(asked.id);
    expect(changesOwed([asked], "m-other", NOW)).toBeNull();
    expect(changesOwed([asked], null, NOW)).toBeNull();
    const told = ev("changes_mail", { step_no: 2, params: { to: ["m-x"] } });
    expect(changesOwed([asked, told], "m-me", NOW)).toBeNull();
    const again = ev("approval_changes", { step_no: 3, params: { round: 2, words: "Bigger" } });
    expect(changesOwed([asked, told, again], "m-me", NOW)?.id).toBe(again.id);
    const old = ev("approval_changes", { step_no: 3, created_at: ago(30) });
    expect(changesOwed([old], "m-me", NOW)).toBeNull();
  });

  it("givenMail: the owner is told Dealer Approval will be hers too", () => {
    const m = givenMail({
      wall: wall(), stepNo: 1, stepName: "General & Intake", giver: "Gabriela Sousa", owner: true, link: LINK,
      also: "3 · Dealer Approval",
    });
    expect(m.text).toContain(
      "Gabriela Sousa made you the owner of this project. 1 · General & Intake is with you, and so is 3 · Dealer Approval.",
    );
    const alone = givenMail({
      wall: wall(), stepNo: null, stepName: null, giver: "Gabriela Sousa", owner: true, link: LINK,
      also: "3 · Dealer Approval",
    });
    expect(alone.text).toContain("Gabriela Sousa made you the owner of this project. 3 · Dealer Approval is with you.");
  });
});
