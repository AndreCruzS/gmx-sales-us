import { describe, expect, it } from "vitest";
import { DELIVERY_FIELDS, deliveryFieldLabel, deliveryPlace, money, storeAddress, trackingLink } from "../delivery";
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
  tracking_url: null,
  freight_cost: null,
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
  it("are the fifteen the prototype had and the two of 9 Dec, each with its words, in the order they are filled", () => {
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
      "tracking_url",
      "freight_cost",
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


describe("storeAddress — the store's point of contact, to start the delivery from (9 Dec)", () => {
  const wall = {
    account_name: "Golden State Lumber Concord",
    account_address: "1 Yard Rd",
    account_city: "Concord",
    account_state: "CA",
    contact_name: "Sam Hill",
    contact_phone: "925 555 0100",
    contact_email: "sam@gsl.test",
    store_street: "3033 Willow Pass Rd",
    store_city: "Concord",
    store_state: "CA",
    store_zip: "94519",
  } as WallInfo;

  it("is the point of contact written on the project: who, and where the wall will stand", () => {
    expect(storeAddress(wall, null)).toEqual({
      recipient: "Golden State Lumber Concord",
      street: "3033 Willow Pass Rd",
      city: "Concord",
      state: "CA",
      zip: "94519",
      contact_name: "Sam Hill",
      contact_phone: "925 555 0100",
      contact_email: "sam@gsl.test",
    });
  });
  it("falls back to the account's own address where the project says none", () => {
    const bare = { ...wall, store_street: null, store_city: null, store_state: null, store_zip: null, contact_name: null, contact_phone: null, contact_email: null } as WallInfo;
    // Only what is known is written: a contact already typed on the delivery is not emptied.
    expect(storeAddress(bare, delivery({ contact_name: "Tony at the dock" }))).toEqual({
      recipient: "Golden State Lumber Concord",
      street: "1 Yard Rd",
      city: "Concord",
      state: "CA",
    });
  });
  it("offers nothing once somebody wrote where it goes, or when there is no address anywhere", () => {
    expect(storeAddress(wall, delivery({ street: "500 Dock St" }))).toBeNull();
    expect(storeAddress(wall, delivery({ recipient: "Hardwoods Inc" }))).toBeNull();
    expect(storeAddress(wall, delivery({ carrier: "Estes" }))).not.toBeNull();
    const nowhere = { ...wall, store_street: null, store_city: null, account_address: null, account_city: null } as WallInfo;
    expect(storeAddress(nowhere, null)).toBeNull();
  });
});

describe("the freight's cost and the tracking link", () => {
  it("sit with the freight, after the tracking number", () => {
    const freight = DELIVERY_FIELDS.filter((f) => f.group === "freight").map((f) => f.key);
    expect(freight.slice(0, 5)).toEqual(["carrier", "bol_number", "tracking_number", "tracking_url", "freight_cost"]);
    expect(deliveryFieldLabel("tracking_url")).toBe("Tracking link");
    expect(deliveryFieldLabel("freight_cost")).toBe("Freight cost");
  });
  it("trackingLink lets through a web address and nothing else", () => {
    expect(trackingLink("https://www.estes-express.com/track?pro=1")).toBe("https://www.estes-express.com/track?pro=1");
    expect(trackingLink(" http://fedex.com/x ")).toBe("http://fedex.com/x");
    expect(trackingLink("javascript:alert(1)")).toBeNull();
    expect(trackingLink("estes-express.com/track")).toBeNull();
    expect(trackingLink(null)).toBeNull();
  });
  it("money says dollars and cents", () => {
    expect(money("1000.50")).toBe("$1,000.50");
    expect(money(1000)).toBe("$1,000.00");
    expect(money(null)).toBe("");
  });
});
