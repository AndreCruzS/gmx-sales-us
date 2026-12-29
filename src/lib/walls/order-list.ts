// Display Walls — EVERY PRINT ORDER IN ONE LIST (Andre, 26 Dec 2026).
//
// Marketing followed the printer in a spreadsheet, because an order was seen
// only inside its project. Here: which line an order becomes, what needs a
// hand and so comes first, and the figures that narrow the list. Where an
// order stands is still read from what was said of it (orders.ts).

import { orderCode, orderState } from "./orders";
import { mineStep } from "./with";
import type { WallAccess, WallBoardRow, WallOrder, WallOrderKind, WallStepDef } from "./types";

export interface OrderRow extends Omit<WallOrder, "created_by" | "created_at"> {
  wall_id: string;
  /** "DW-007-1" */
  code: string;
  project: string;
  /** Its project is finished, and takes no edit any more. */
  finished: boolean;
}

/** A row of wall_orders as PostgREST hands it, its PDF and its pieces with it. */
export interface RawOrder {
  id: string;
  wall_id: string;
  order_no: number;
  kind: string;
  name: string | null;
  pieces: number | null;
  sent_on: string | null;
  quote_no: string | null;
  ready_on: string | null;
  arrived_on: string | null;
  price: number | string | null;
  quote: { storage_path: string; file_name: string } | null;
  items: { item_id: string; quantity: number | null; item: { quantity: number } | null }[];
}

/** The page shows prices: step 6's team and the module's admins. The database decides again. */
export function seesOrders(access: WallAccess, defs: readonly WallStepDef[]): boolean {
  const def = defs.find((d) => d.key === "signage");
  return access.member && (access.admin || (def !== undefined && mineStep(access, def)));
}

/** The orders as lines, named by their projects; an archived project's are not listed. */
export function toOrderRows(raw: readonly RawOrder[], board: readonly WallBoardRow[]): OrderRow[] {
  const walls = new Map(board.map((w) => [w.id, w]));
  return raw.flatMap((o) => {
    const wall = walls.get(o.wall_id);
    if (!wall || wall.archived_at) return [];
    return [
      {
        id: o.id,
        order_no: o.order_no,
        kind: o.kind as WallOrderKind,
        name: o.name,
        pieces: o.pieces,
        sent_on: o.sent_on,
        quote_no: o.quote_no,
        ready_on: o.ready_on,
        arrived_on: o.arrived_on,
        price: o.price === null ? null : Number(o.price),
        ...(o.quote ? { quote: { path: o.quote.storage_path, file_name: o.quote.file_name } } : {}),
        // Not sent yet, a piece goes with the quantity the checklist gives it.
        items: o.items.map((i) => ({ id: i.item_id, quantity: i.quantity ?? i.item?.quantity ?? 1 })),
        wall_id: wall.id,
        code: orderCode(wall.code, o),
        project: wall.account_name,
        finished: !!wall.completed_at,
      },
    ];
  });
}

/** In the order the list is read: what needs a hand first. */
const STANDS = ["late", "awaiting", "draft", "coming", "arrived", "closed"] as const;
export type OrderStand = (typeof STANDS)[number];

export function standOf(o: OrderRow, today: string): OrderStand {
  const state = orderState(o);
  if (state === "arrived") return "arrived";
  if (o.finished) return "closed";
  if (state === "draft") return "draft";
  if (o.ready_on && o.ready_on < today) return "late";
  return state === "awaiting" ? "awaiting" : "coming";
}

export function sortOrders(rows: readonly OrderRow[], today: string): OrderRow[] {
  // The day each kind of line is read by; done ones newest first.
  const day = (o: OrderRow, s: OrderStand) =>
    (s === "late" || s === "coming" ? o.ready_on : s === "arrived" ? o.arrived_on : o.sent_on) ?? "";
  return [...rows].sort((a, b) => {
    const sa = standOf(a, today);
    const sb = standOf(b, today);
    if (sa !== sb) return STANDS.indexOf(sa) - STANDS.indexOf(sb);
    const byDay = day(a, sa).localeCompare(day(b, sb));
    const byCode = a.code.localeCompare(b.code, "en", { numeric: true });
    return (sa === "arrived" || sa === "closed" ? -byDay : byDay) || byCode;
  });
}

export type OrderFigure = "all" | "open" | "late" | "awaiting" | "arrived";

function inFigure(o: OrderRow, figure: OrderFigure, today: string): boolean {
  const stand = standOf(o, today);
  if (figure === "all") return true;
  if (figure === "open") return stand !== "arrived" && stand !== "closed";
  // Past its day and with no quote either: it is owed both, and is in both figures.
  if (figure === "awaiting") return !o.finished && orderState(o) === "awaiting";
  return stand === figure;
}

export function orderFigures(rows: readonly OrderRow[], today: string): Record<OrderFigure, number> {
  const n = (f: OrderFigure) => rows.filter((o) => inFigure(o, f, today)).length;
  return { all: rows.length, open: n("open"), late: n("late"), awaiting: n("awaiting"), arrived: n("arrived") };
}

/** The month it was sent and its kind; "" is every one. The figures count inside these. */
export function ordersInScope(rows: readonly OrderRow[], month: string, kind: string): OrderRow[] {
  return rows.filter((o) => (!month || o.sent_on?.startsWith(month)) && (!kind || o.kind === kind));
}

export function filterOrders(rows: readonly OrderRow[], figure: OrderFigure, q: string, today: string): OrderRow[] {
  const needle = q.trim().toLowerCase();
  return rows.filter(
    (o) =>
      inFigure(o, figure, today) &&
      (!needle || [o.project, o.code, o.name, o.quote_no].some((t) => t?.toLowerCase().includes(needle))),
  );
}

/** The months something was sent in, newest first: "2026-12". */
export function monthsOf(rows: readonly OrderRow[]): string[] {
  return [...new Set(rows.flatMap((o) => (o.sent_on ? [o.sent_on.slice(0, 7)] : [])))].sort().reverse();
}

export function monthLabel(month: string): string {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** "9 days ago", "today", "in 3 days"; nothing once it came, or with no day said. */
export function readyNote(o: OrderRow, today: string): string {
  if (!o.ready_on || o.arrived_on || o.finished) return "";
  const n = Math.round((Date.parse(o.ready_on) - Date.parse(today)) / 86_400_000);
  if (n === 0) return "today";
  const days = `${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"}`;
  return n < 0 ? `${days} ago` : `in ${days}`;
}

/** What the lines shown add up to, in cents so that it is exact. */
export function ordersFoot(rows: readonly OrderRow[]): { count: number; total: number; unpriced: number } {
  const cents = rows.reduce((sum, o) => sum + Math.round((o.price ?? 0) * 100), 0);
  return { count: rows.length, total: cents / 100, unpriced: rows.filter((o) => o.price === null).length };
}
