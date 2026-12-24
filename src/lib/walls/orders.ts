// Display Walls — THE PRINT ORDERS of a project, on Plaques & Signage (Andre
// with Gabriela Traya, 23 Dec 2026).
//
// A project is ordered from the printer as two orders, the metal plaques and
// the black signs, sometimes more; what came short or broken is ordered again.
// An order is named by the project's code (DW-007-1), holds pieces of the sign
// checklist, and where it stands is READ from what was said of it, never
// chosen. The rules are the database's (wall_order_*); what is here is the
// words and the counting.

import { fullDate } from "./format";
import { isPlaque } from "./plaques";
import type { WallOrder, WallOrderKind, WallSignageItem } from "./types";

export const ORDER_KINDS: readonly { key: WallOrderKind; label: string }[] = [
  { key: "metal", label: "Metal plaques" },
  { key: "black", label: "Black signs" },
  { key: "other", label: "Other" },
];

export function orderKindLabel(kind: unknown): string {
  return ORDER_KINDS.find((k) => k.key === kind)?.label ?? "Other";
}

/** "DW-007-1": what the printer and Marketing call it. */
export function orderCode(code: string, order: Pick<WallOrder, "order_no">): string {
  return `${code}-${order.order_no}`;
}

export type OrderState = "draft" | "awaiting" | "quoted" | "arrived";

export const ORDER_STATE_LABEL: Record<OrderState, string> = {
  draft: "Not sent",
  awaiting: "Awaiting quote",
  quoted: "Quoted",
  arrived: "Arrived",
};

export function isQuoted(o: Pick<WallOrder, "quote_no" | "ready_on">): boolean {
  return !!o.quote_no?.trim() && !!o.ready_on;
}

export function orderState(o: Pick<WallOrder, "sent_on" | "quote_no" | "ready_on" | "arrived_on">): OrderState {
  if (o.arrived_on) return "arrived";
  if (!o.sent_on) return "draft";
  return isQuoted(o) ? "quoted" : "awaiting";
}

/** How many pieces it is of: what it lists, else what was said; null when neither. */
export function orderPieces(o: Pick<WallOrder, "items" | "pieces">): number | null {
  return o.items.length ? o.items.reduce((sum, i) => sum + i.quantity, 0) : o.pieces;
}

export function piecesLabel(n: number | null): string {
  return n === null ? "How many pieces is not said" : `${n} piece${n === 1 ? "" : "s"}`;
}

/** The order's pieces as the checklist has them, each with how many THIS order is for. */
export function itemsOfOrder(o: Pick<WallOrder, "items">, items: readonly WallSignageItem[]): WallSignageItem[] {
  return o.items.flatMap((x) => {
    const item = items.find((i) => i.id === x.id);
    return item ? [{ ...item, quantity: x.quantity }] : [];
  });
}

/** The pieces a kind of order is made of. */
export function piecesForKind(kind: WallOrderKind, items: readonly WallSignageItem[]): WallSignageItem[] {
  return kind === "other" ? [...items] : items.filter((i) => isPlaque(i) === (kind === "metal"));
}

/** The pieces that are in no order yet. */
export function unordered(orders: readonly WallOrder[], items: readonly WallSignageItem[]): WallSignageItem[] {
  const taken = new Set(orders.flatMap((o) => o.items.map((i) => i.id)));
  return items.filter((i) => !taken.has(i.id));
}

/**
 * What step 6 still needs before it can be completed, as the sentence the page
 * shows (wall_step_action refuses the same). Null once every order is quoted.
 */
export function ordersMissing(code: string, orders: readonly WallOrder[]): string | null {
  if (orders.length === 0) return "Say the print orders first: none is listed yet.";
  const waits = orders.filter((o) => !isQuoted(o)).map((o) => orderCode(code, o));
  return waits.length ? `Not quoted yet: ${waits.join(", ")}.` : null;
}

/** "Quote 14316, ready 18 Dec 2026": what an order says of itself in one line, its price never. */
export function orderLine(o: WallOrder): string {
  const parts = [
    o.quote_no?.trim() && `quote ${o.quote_no.trim()}`,
    o.ready_on && `ready ${fullDate(o.ready_on)}`,
    !isQuoted(o) && (o.sent_on ? `sent ${fullDate(o.sent_on)}, awaiting the quote` : "not sent yet"),
  ].filter((p): p is string => !!p);
  const line = parts.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The pieces each order holds, by piece: "DW-004-1", or both of them when it was ordered twice. */
export function ordersOfPiece(code: string, orders: readonly WallOrder[], itemId: string): string {
  return orders
    .filter((o) => o.items.some((i) => i.id === itemId))
    .map((o) => orderCode(code, o))
    .join(", ");
}

/** An amount as typed ("$1,221.53", "145,52"), as the database takes it; null when emptied, undefined when it is none. */
export function parsePrice(text: string): string | null | undefined {
  let t = text.replace(/[$\s]/g, "");
  if (t === "") return null;
  // "145,52" is written by somebody whose comma is the decimal mark; "1,221.53" and "1,221" group thousands.
  t = /^\d+,\d{1,2}$/.test(t) ? t.replace(",", ".") : /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, "") : t;
  return /^\d{1,8}(\.\d{1,2})?$/.test(t) ? t : undefined;
}

export function priceLabel(n: number | null): string {
  return n === null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
