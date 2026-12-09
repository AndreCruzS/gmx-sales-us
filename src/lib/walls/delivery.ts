// Display Walls — where the pallet goes and how it travels (Shipping & Delivery).
//
// The fields the prototype's shipping tab had, one row a wall: who receives
// it and where, who to call there and when they take freight, the carrier and
// its numbers, the day it left and the day it is due, anything the driver has
// to know, and the distributor's branch it goes through. Dates are typed —
// the truck moves outside the system. The rules are the database's
// (wall_delivery_set); what is here is the words and the order.

import type { WallDelivery, WallInfo } from "./types";

export type DeliveryKey = Exclude<
  keyof WallDelivery,
  "distributor_branch_id" | "distributor" | "updated_by" | "updated_at"
>;

export interface DeliveryField {
  key: DeliveryKey;
  label: string;
  kind: "text" | "date" | "long" | "money" | "link";
  /** Which block of the form it sits in. */
  group: "to" | "contact" | "freight";
  placeholder?: string;
}

export const DELIVERY_FIELDS: readonly DeliveryField[] = [
  { key: "recipient", label: "Recipient", kind: "text", group: "to", placeholder: "The yard or the branch receiving it" },
  { key: "street", label: "Street", kind: "text", group: "to" },
  { key: "city", label: "City", kind: "text", group: "to" },
  { key: "state", label: "State", kind: "text", group: "to", placeholder: "CA" },
  { key: "zip", label: "ZIP", kind: "text", group: "to" },
  { key: "contact_name", label: "Contact name", kind: "text", group: "contact" },
  { key: "contact_phone", label: "Phone", kind: "text", group: "contact" },
  { key: "contact_email", label: "E-mail", kind: "text", group: "contact" },
  { key: "receiving_hours", label: "Receiving hours", kind: "text", group: "contact", placeholder: "Mon–Fri 7:00–15:00" },
  { key: "carrier", label: "Carrier", kind: "text", group: "freight" },
  { key: "bol_number", label: "BOL number", kind: "text", group: "freight" },
  { key: "tracking_number", label: "PRO Tracking Number", kind: "text", group: "freight" },
  // A link to follow it: a button in the shipment e-mail (Gabriela pastes the carrier's page).
  { key: "tracking_url", label: "Tracking link", kind: "link", group: "freight", placeholder: "https://…" },
  // What the freight cost: on the page, never in the e-mail.
  { key: "freight_cost", label: "Freight cost", kind: "money", group: "freight", placeholder: "1000.00" },
  { key: "shipped_on", label: "Date shipped", kind: "date", group: "freight" },
  { key: "delivery_on", label: "Delivery date", kind: "date", group: "freight" },
  { key: "instructions", label: "Special instructions", kind: "long", group: "freight" },
];

export function deliveryFieldLabel(key: string): string {
  if (key === "distributor") return "Distributor";
  return DELIVERY_FIELDS.find((f) => f.key === key)?.label ?? key.replace(/_/g, " ");
}

/** "1220 E Ball Rd, Anaheim, CA 92805" — whatever of it was said. */
export function deliveryPlace(d: WallDelivery | null): string {
  if (!d) return "";
  const tail = [d.state, d.zip].filter(Boolean).join(" ");
  return [d.street, d.city, tail].filter(Boolean).join(", ");
}

/**
 * The store's own address and its point of contact, to start the delivery from
 * — most pallets go to the store the wall is for (Gabriela, 8 Dec: "if nobody
 * tells me otherwise I ship to the address she gave me"). The point of contact
 * written on the project comes first; where the project says no address, the
 * account's own. Offered only while nobody has written where it goes, and only
 * when there is an address somewhere.
 */
export function storeAddress(
  wall: Pick<
    WallInfo,
    | "account_name"
    | "account_address"
    | "account_city"
    | "account_state"
    | "contact_name"
    | "contact_phone"
    | "contact_email"
    | "store_street"
    | "store_city"
    | "store_state"
    | "store_zip"
  >,
  d: WallDelivery | null,
): Partial<
  Record<
    "recipient" | "street" | "city" | "state" | "zip" | "contact_name" | "contact_phone" | "contact_email",
    string
  >
> | null {
  if (d && (d.recipient || d.street || d.city)) return null;
  const own = !!(wall.store_street || wall.store_city);
  if (!own && !wall.account_address && !wall.account_city) return null;
  const all = {
    recipient: wall.account_name,
    street: own ? wall.store_street : wall.account_address,
    city: own ? wall.store_city : wall.account_city,
    state: own ? wall.store_state : wall.account_state,
    zip: own ? wall.store_zip : null,
    contact_name: wall.contact_name,
    contact_phone: wall.contact_phone,
    contact_email: wall.contact_email,
  };
  // Only what is known is written: a contact already typed on the delivery is
  // not emptied by a project that says none.
  return Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => !!e[1]?.trim()));
}

/** A tracking link as it may be followed: a web address, or nothing. */
export function trackingLink(url: string | null | undefined): string | null {
  const t = url?.trim() ?? "";
  return /^https?:\/\/\S+$/i.test(t) ? t : null;
}

/** "$1,000.50": an amount in dollars and cents; nothing for none. */
export function money(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
