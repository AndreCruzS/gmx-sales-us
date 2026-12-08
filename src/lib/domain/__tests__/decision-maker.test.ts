import { describe, expect, it } from "vitest";
import {
  applyDecisionMaker,
  isDecisionMaker,
} from "@/lib/domain/decision-maker";
import {
  contactCreateSchema,
  contactUpdateSchema,
} from "@/lib/domain/schemas";

describe("applyDecisionMaker", () => {
  it("turns on as DECISION_MAKER from anything", () => {
    for (const cur of [null, undefined, "LOW", "MEDIUM", "HIGH", "DECISION_MAKER"] as const) {
      expect(applyDecisionMaker(cur, true)).toBe("DECISION_MAKER");
    }
  });
  it("turns off from DECISION_MAKER to null", () => {
    expect(applyDecisionMaker("DECISION_MAKER", false)).toBeNull();
  });
  it("turned off from another value leaves that value alone", () => {
    expect(applyDecisionMaker("HIGH", false)).toBe("HIGH");
    expect(applyDecisionMaker("LOW", false)).toBe("LOW");
    expect(applyDecisionMaker("MEDIUM", false)).toBe("MEDIUM");
    expect(applyDecisionMaker(null, false)).toBeNull();
    expect(applyDecisionMaker(undefined, false)).toBeNull();
  });
  it("reads the flag back", () => {
    expect(isDecisionMaker("DECISION_MAKER")).toBe(true);
    expect(isDecisionMaker("HIGH")).toBe(false);
    expect(isDecisionMaker(null)).toBe(false);
    expect(isDecisionMaker(undefined)).toBe(false);
  });
});

describe("the contact schemas carry influence_level", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  it("create keeps it", () => {
    const row = contactCreateSchema.parse({
      id, org_id: id, account_id: id, name: "Ann", influence_level: "DECISION_MAKER",
    });
    expect(row.influence_level).toBe("DECISION_MAKER");
  });
  it("update keeps it, including an explicit null", () => {
    expect(contactUpdateSchema.parse({ id, influence_level: "HIGH" }).influence_level).toBe("HIGH");
    expect(contactUpdateSchema.parse({ id, influence_level: null }).influence_level).toBeNull();
    expect(contactUpdateSchema.parse({ id }).influence_level).toBeUndefined();
  });
  it("refuses a value outside the enum", () => {
    expect(() => contactUpdateSchema.parse({ id, influence_level: "BOSS" })).toThrow();
  });
});

import { decisionMakerPatch } from "@/lib/domain/decision-maker";

describe("decisionMakerPatch (what an edit sends)", () => {
  it("sends nothing when the control did not move", () => {
    expect(decisionMakerPatch(undefined, false)).toEqual({});
    expect(decisionMakerPatch("HIGH", false)).toEqual({});
    expect(decisionMakerPatch("DECISION_MAKER", true)).toEqual({});
  });
  it("sends the mapped value when it moved", () => {
    expect(decisionMakerPatch("HIGH", true)).toEqual({ influence_level: "DECISION_MAKER" });
    expect(decisionMakerPatch("DECISION_MAKER", false)).toEqual({ influence_level: null });
  });
});
