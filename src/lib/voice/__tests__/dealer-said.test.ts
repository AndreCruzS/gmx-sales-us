import { describe, expect, it } from "vitest";
import {
  dealerRules,
  matchPerson,
  sanitizeOrders,
  sanitizeSteps,
  type OrderSaidRaw,
  type StepSaidRaw,
} from "@/lib/voice/dealer-said";
import { sanitizeSayDraft, sayDraftSchema, sayPrompt, toConfirm, type SayDraftRaw } from "@/lib/voice/say";

const shown = { dealerIds: new Set(["d1", "d2"]), distributorIds: new Set(["h1"]), about: "d1", today: "2026-12-30" };
const step = (o: Partial<StepSaidRaw> = {}): StepSaidRaw => ({
  account_id: null, account_heard: "", step: "decision_maker",
  person_name: "John Smith", person_job_title: "", person_email: "", person_phone: "", ...o,
});
const order = (o: Partial<OrderSaidRaw> = {}): OrderSaidRaw => ({
  account_id: null, account_heard: "", ordered_on: "", kind: "NOT_SAID", lf: 0, distributor_id: "", note: "", ...o,
});

describe("the Connect steps that were said", () => {
  it("are one card per dealer, in the program's order, about the open dealer when none is named", () => {
    const cards = sanitizeSteps(
      [step({ step: "portal_registered", person_name: "Nobody" }), step(), step({ account_id: "d2", account_heard: "Buffalo", step: "legend", person_name: "Ana" })],
      shown,
    );
    expect(cards.map((c) => [c.accountId, c.steps.map((s) => s.step)])).toEqual([
      ["d1", ["decision_maker", "portal_registered"]],
      ["d2", ["legend"]],
    ]);
    // Only the two steps that name somebody carry a name.
    expect(cards[0].steps.map((s) => s.name)).toEqual(["John Smith", ""]);
  });

  it("does not take a dealer it does not know for the open one", () => {
    expect(sanitizeSteps([step({ account_heard: "Acme" })], shown)[0]).toMatchObject({ accountId: null, accountHeard: "Acme" });
    expect(sanitizeSteps([step({ account_id: "made-up", account_heard: "Acme" })], shown)[0].accountId).toBeNull();
  });

  it("takes the person's details from the same note, and one step once", () => {
    const [card] = sanitizeSteps([step(), step({ person_name: "Somebody else" })], shown, [
      { name: "john smith", job_title: "GM", email: "John@X.com", phone: null },
    ]);
    expect(card.steps).toEqual([{ step: "decision_maker", name: "John Smith", jobTitle: "GM", email: "john@x.com", phone: "" }]);
  });
});

describe("who is meant among the people at the dealer", () => {
  const people = [{ name: "John Smith" }, { name: "Ana Díaz" }, { name: "Ana Lima" }];
  it("is the same name, or the only one with that first name", () => {
    expect(matchPerson("john smith ", people)?.name).toBe("John Smith");
    expect(matchPerson("John", people)?.name).toBe("John Smith");
    expect(matchPerson("Ana Diaz", people)?.name).toBe("Ana Díaz");
  });
  it("is nobody when it could be two, or a different surname", () => {
    expect(matchPerson("Ana", people)).toBeNull();
    expect(matchPerson("John Brown", people)).toBeNull();
    expect(matchPerson("", people)).toBeNull();
  });
});

describe("the orders that were said", () => {
  it("leave open what was not said, and never a day to come", () => {
    expect(sanitizeOrders([order({ ordered_on: "2027-01-02", lf: -1, distributor_id: "nope" })], shown)[0]).toEqual({
      accountId: "d1", accountHeard: null, orderedOn: "2026-12-30", kind: null, lf: null, distributorId: null, note: "",
    });
    expect(sanitizeOrders([order({ ordered_on: "2026-12-28", lf: 2000, kind: "STOCK", distributor_id: "h1", note: "ipe 1x6" })], shown)[0]).toMatchObject({
      orderedOn: "2026-12-28", kind: "STOCK", lf: 2000, distributorId: "h1", note: "ipe 1x6",
    });
  });
});

describe("in the one reading", () => {
  const raw = (o: Partial<SayDraftRaw> = {}): SayDraftRaw => ({
    account_id: null, summary: "s", activity_type: "DEALER_VISIT", what_happened: "w", key_information: null, commercial_potential: null,
    outcomes: [], follow_up_required: false, next_actions: [], routine_dispositions: [], contacts: [], has_visit: false, bookings: [], ...o,
  });
  const ctx = {
    openItemIds: [],
    accounts: [
      { id: "d1", name: "Buffalo Lumber", city: null, account_type: "DEALER" },
      { id: "h1", name: "Boise", city: null, account_type: "DISTRIBUTOR" },
    ],
    reps: [], team: [], speakerId: "m", distributors: [{ id: "h1" }], today: "2026-12-30",
  };
  it("a distributor has neither steps nor orders", () => {
    const d = sanitizeSayDraft(raw({ steps: [step({ account_id: "h1", account_heard: "Boise" })], orders: [order()] }), { ...ctx, aboutId: "h1" });
    expect(d.steps![0].accountId).toBeNull();
    expect(d.orders![0].accountId).toBeNull();
    expect(toConfirm(d)).toBe(2);
  });
  it("said in a visit, they are about the dealer visited", () => {
    const d = sanitizeSayDraft(raw({ has_visit: true, account_id: "d1", steps: [step()] }), ctx);
    expect(d.steps![0].accountId).toBe("d1");
  });
  it("a reading without them still parses, and the model is told the page", () => {
    expect(sayDraftSchema.parse(raw())).toMatchObject({ steps: [], orders: [] });
    const p = sayPrompt({ capturedAtIso: "x", language: "en", today: "2026-12-30", accounts: ctx.accounts, reps: [], team: [], about: ctx.accounts[0] });
    expect(p).toContain("THE PAGE IT WAS SAID ON: d1");
    expect(dealerRules("2026-12-30", [{ id: "h1", name: "Boise" }])).toContain("h1: Boise");
  });
});
