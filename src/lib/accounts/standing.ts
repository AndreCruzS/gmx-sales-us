// WHERE A DEALER STANDS, in the four figures on top of its page (the drawing of
// 2026-12-29): the stage, the last thing that moved, what it bought, the
// display wall. What is not known is said, never left out.
//
// Read off the same lines as the Accounts list and the rep's Home, so the page a
// click opens agrees with the line that was clicked. Pure.

import type { DealerRowData } from "@/lib/openings/dealer-list";
import { orderDay, ordersToGo } from "@/lib/openings/plays";
import { STAGES } from "@/lib/openings/stages";
import { moveDay, type BookRow } from "./book";

export interface StandingFigure {
  key: "stage" | "last" | "bought" | "wall";
  label: string;
  value: string;
  note: string;
  /** The note is an alert: stopped for longer than the stage allows. */
  late?: boolean;
  /** Nothing to show yet: the value is said quietly. */
  empty?: boolean;
  href?: string;
}

/** A dealer's project in Display Walls, as much of it as the page says. */
export interface WallBrief {
  id: string;
  code: string;
  /** Null once every step is closed. */
  step: { no: number; name: string } | null;
  total: number;
  /** Other open projects of the same dealer. */
  others: number;
  createdAt: string;
  completedAt: string | null;
}

export interface WallRow {
  id: string;
  code: string;
  created_at: string;
  completed_at: string | null;
  steps: readonly { step_no: number; status: string }[];
}

/** The project to speak of: the newest one still open, or the newest finished. */
export function wallBrief(rows: readonly WallRow[], names: ReadonlyMap<number, string>): WallBrief | null {
  const newest = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const open = newest.filter((w) => !w.completed_at);
  const w = open[0] ?? newest[0];
  if (!w) return null;
  const by = (status: string) => w.steps.filter((s) => s.status === status).map((s) => s.step_no);
  // The board's own rule: the lowest step in progress, else the lowest pending.
  const going = by("in_progress");
  const nos = going.length ? going : by("pending");
  const no = nos.length ? Math.min(...nos) : null;
  return {
    id: w.id,
    code: w.code,
    step: w.completed_at || no === null ? null : { no, name: names.get(no) ?? "" },
    total: w.steps.length,
    others: Math.max(0, open.length - 1),
    createdAt: w.created_at,
    completedAt: w.completed_at,
  };
}

const n = (x: number) => x.toLocaleString("en-US");

function displayFigure(d: DealerRowData, now: Date, wall: WallBrief | null | undefined): StandingFigure {
  const base = { key: "wall" as const, label: "Display wall" };
  if (wall?.step) {
    return {
      ...base,
      value: `Step ${wall.step.no} of ${wall.total}`,
      note: [wall.step.name, wall.code, wall.others ? `${wall.others} more open` : ""].filter(Boolean).join(" · "),
      href: `/walls/${wall.id}`,
    };
  }
  if (d.facts.displayWall) {
    const at = d.facts.displayChecked;
    const months = at ? Math.floor((now.getTime() - Date.parse(at)) / (30 * 86_400_000)) : null;
    return {
      ...base,
      value: "On the floor",
      note: months === null ? "Never checked" : months === 0 ? "Checked this month" : `Checked ${months} ${months === 1 ? "month" : "months"} ago`,
      late: months === null || months >= 6,
      href: wall ? `/walls/${wall.id}` : undefined,
    };
  }
  if (wall) return { ...base, value: "Finished", note: wall.code, href: `/walls/${wall.id}` };
  return { ...base, value: "None yet", note: "", empty: true };
}

/** `wall` is undefined for whoever may not see the projects. */
export function standingOf(row: BookRow, d: DealerRowData, now: Date, wall?: WallBrief | null): StandingFigure[] {
  const { orders } = d.facts;
  const orders6 = `${orders.in6} ${orders.in6 === 1 ? "order" : "orders"} in 6 months`;
  const stage: StandingFigure = {
    key: "stage",
    label: "Stage",
    value: STAGES.find((s) => s.key === d.stage)!.label,
    note:
      d.stage === "OPENING"
        ? row.checks
          ? `${row.checks.done} of ${row.checks.total} checks done`
          : "The first 8 checks not started"
        : d.stage === "DEVELOPMENT"
          ? `${ordersToGo(d.facts).done} of ${ordersToGo(d.facts).goal} orders in 6 months`
          : orders6,
  };
  const last: StandingFigure = row.last
    ? {
        key: "last",
        label: "Last movement",
        value: `${row.last.what}, ${moveDay(row.last, now)}`,
        note: row.quiet === 0 ? "Today" : `${row.quiet} ${row.quiet === 1 ? "day" : "days"} quiet`,
        late: row.stopped,
      }
    : {
        key: "last",
        label: "Last movement",
        value: row.elsewhere ? "Not shown" : "Nothing yet",
        note: row.elsewhere ? "Its rep has the history" : "No visit, call, quote or order recorded",
        empty: true,
      };
  const bought: StandingFigure = orders.last
    ? {
        key: "bought",
        label: "Bought, 12 months",
        value: orders.lf12 > 0 ? `${n(orders.lf12)} LF` : `${orders.in12} ${orders.in12 === 1 ? "order" : "orders"}`,
        note: [orders.lf12 > 0 ? `${orders.in12} ${orders.in12 === 1 ? "order" : "orders"}` : "LF not known", `last ${orderDay(orders, now)}`].join(", "),
      }
    : d.purchases?.last
      ? { key: "bought", label: "Bought, 12 months", value: "In the files", note: "Only a yearly total, not by month" }
      : { key: "bought", label: "Bought, 12 months", value: "Nothing yet", note: "No order known", empty: true };
  return [stage, last, bought, displayFigure(d, now, wall)];
}
