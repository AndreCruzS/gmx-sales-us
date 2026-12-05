import { describe, expect, it } from "vitest";
import { DELIVERY_FIELDS, deliveryFieldLabel, deliveryPlace, yardAddress } from "../delivery";
import type { WallDelivery, WallInfo } from "../types";

const delivery = (over: Partial<WallDelivery>): WallDelivery => ({
  recipient: null,
  street: null,
  city: null,
  state: null,
  zip: null,
  contact_name: null,
  contact_phone: null,
  contact_email: null,
  receiving_hours: null,
  carrier: null,
  bol_number: null,
  tracking_number: null,
  shipped_on: null,
  delivery_on: null,
  instructions: null,
  distributor_branch_id: null,
  distributor: null,
  updated_by: null,
  updated_at: "2026-12-05T10:00:00Z",
  ...over,
});

describe("the delivery's fields", () => {
  it("are the fifteen the prototype had, each with its words, in the order they are filled", () => {
    expect(DELIVERY_FIELDS.map((f) => f.key)).toEqual([
      "recipient",
      "street",
      "city",
      "state",
      "zip",
      "contact_name",
      "contact_phone",
      "contact_email",
      "receiving_hours",
      "carrier",
      "bol_number",
      "tracking_number",
      "shipped_on",
      "delivery_on",
      "instructions",
    ]);
    expect(deliveryFieldLabel("bol_number")).toBe("BOL number");
    expect(deliveryFieldLabel("shipped_on")).toBe("Date shipped");
    expect(deliveryFieldLabel("distributor")).toBe("Distributor");
    expect(deliveryFieldLabel("something_new")).toBe("something new");
  });

  it("are dates where a day is meant, and one long text", () => {
    const kind = (k: string) => DELIVERY_FIELDS.find((f) => f.key === k)?.kind;
    expect(kind("shipped_on")).toBe("date");
    expect(kind("delivery_on")).toBe("date");
    expect(kind("instructions")).toBe("long");
    expect(kind("carrier")).toBe("text");
  });
});

describe("deliveryPlace", () => {
  it("writes the address on one line", () => {
    expect(
      deliveryPlace(delivery({ street: "1220 E Ball Rd", city: "Anaheim", state: "CA", zip: "92805" })),
    ).toBe("1220 E Ball Rd, Anaheim, CA 92805");
    expect(deliveryPlace(delivery({ city: "Anaheim", state: "CA" }))).toBe("Anaheim, CA");
    expect(deliveryPlace(delivery({ street: "1220 E Ball Rd", zip: "92805" }))).toBe("1220 E Ball Rd, 92805");
  });

  it("is nothing when nothing was said, or when there is no delivery at all", () => {
    expect(deliveryPlace(delivery({}))).toBe("");
    expect(deliveryPlace(null)).toBe("");
  });
});

describe("yardAddress", () => {
  const wall = {
    account_name: "Ganahl Anaheim",
    account_address: "1220 E Ball Rd",
    account_city: "Anaheim",
    account_state: "CA",
  } as WallInfo;

  it("offers the yard's own address while the delivery has none", () => {
    expect(yardAddress(wall, null)).toEqual({
      recipient: "Ganahl Anaheim",
      street: "1220 E Ball Rd",
      city: "Anaheim",
      state: "CA",
    });
    expect(yardAddress(wall, delivery({ carrier: "Estes" }))).not.toBeNull();
  });

  it("offers nothing once somebody wrote where it goes", () => {
    expect(yardAddress(wall, delivery({ street: "500 Dock St" }))).toBeNull();
    expect(yardAddress(wall, delivery({ recipient: "Hardwoods Inc" }))).toBeNull();
  });

  it("offers nothing for a yard with no address on file", () => {
    expect(yardAddress({ ...wall, account_address: null, account_city: null } as WallInfo, null)).toBeNull();
  });
});
