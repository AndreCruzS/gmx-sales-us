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
  kind: "text" | "date" | "long";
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
 * The yard's own address, to start the delivery from — most pallets go to the
 * yard the wall is for. Offered only while nobody has written where it goes,
 * and only for a yard with an address on file.
 */
export function yardAddress(
  wall: Pick<WallInfo, "account_name" | "account_address" | "account_city" | "account_state">,
  d: WallDelivery | null,
): { recipient: string; street: string | null; city: string | null; state: string | null } | null {
  if (d && (d.recipient || d.street || d.city)) return null;
  if (!wall.account_address && !wall.account_city) return null;
  return {
    recipient: wall.account_name,
    street: wall.account_address,
    city: wall.account_city,
    state: wall.account_state,
  };
}
