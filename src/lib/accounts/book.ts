// THE BOOK OF ACCOUNTS: every dealer the reader may see, one line each, with
// the stage it is in and how long nothing has moved there (Bianca, 2026-12-29:
// the page "não serve para nada" while it only said who supplies whom).
//
// Stage and "stopped" are the rep's Home's own (lib/openings), so the two pages
// never disagree. Pure: reads in, lines out.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tier } from "@/lib/domain/dealer-tiers";
import { displayAccountName } from "@/lib/format";
import { dealerRows, type DealerReads, type QuoteRef } from "@/lib/openings/dealer-list";
import { STAGES, type Stage } from "@/lib/openings/stages";
import type { BoardDealer } from "@/lib/openings/types";
import { fetchAllPages } from "@/lib/supabase/page";

export interface LastMove {
  /** "Visit", "Call", "Order"… */
  what: string;
  /** ISO. */
  at: string;
  /** A file says the month, not the day. */
  monthOnly: boolean;
}

export interface BookRow {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  ownerId: string;
  regionId: string | null;
  /** The banner a yard belongs to. */
  parentId: string | null;
  stage: Stage;
  /** Connect only, once its cards were started. */
  checks: { done: number; total: number } | null;
  tier: Tier | null;
  last: LastMove | null;
  /** Days since the last movement; null when nothing was ever recorded. */
  quiet: number | null;
  /** Quiet for longer than its stage allows. */
  stopped: boolean;
  /** Somebody else's dealer: the reader sees the account, not what its rep recorded there. */
  elsewhere: boolean;
  isNew: boolean;
  /** Its stock is not moving. */
  atRisk: boolean;
  /** Buys enough to get extra time and support. */
  high: boolean;
}

const WHAT: Record<string, string> = {
  DEALER_VISIT: "Visit",
  DISTRIBUTOR_VISIT: "Visit",
  JOBSITE_VISIT: "Jobsite visit",
  CONTRACTOR_MEETING: "Meeting",
  ARCHITECT_MEETING: "Meeting",
  PK_TRAINING: "PK",
  PHONE_CALL: "Call",
  QUOTE_FOLLOWUP: "Quote follow-up",
  SAMPLE_FOLLOWUP: "Sample follow-up",
  EMAIL: "E-mail",
};
const DAY = 86_400_000;

export function bookRows(
  reads: DealerReads,
  own: {
    openings: readonly BoardDealer[];
    quotes: readonly QuoteRef[];
    tiers: ReadonlyMap<string, Tier>;
    /** Whose dealers' history the reader may read (account_history); absent for an admin, who reads all. */
    mine?: ReadonlySet<string>;
  },
  now: Date,
): BookRow[] {
  const accounts = new Map(reads.accounts.map((a) => [a.id, a] as const));
  const quoted = new Map<string, string>();
  for (const q of own.quotes) {
    const at = q.updated_at && q.updated_at > q.created_at ? q.updated_at : q.created_at;
    if (at > (quoted.get(q.account_id) ?? "")) quoted.set(q.account_id, at);
  }
  return dealerRows(reads, { ...own, agenda: [] }, null, now).flatMap((d) => {
    const a = accounts.get(d.id);
    if (!a) return [];
    const seen = reads.lastSeen.get(d.id);
    const moves: LastMove[] = [];
    const add = (what: string, at: string | null | undefined, monthOnly = false) => {
      if (at) moves.push({ what, at, monthOnly });
    };
    if (seen?.moved) add(WHAT[seen.movedBy ?? ""] ?? "Visit", seen.moved);
    add("Quote", quoted.get(d.id));
    add("Next step done", reads.lastDone.get(d.id));
    add("Connect step", d.opening?.items.map((i) => i.done_at).filter((t): t is string => !!t).sort().at(-1));
    // Starting the cards is a movement for the rep's Home too (pulseOf).
    add("Cards started", d.opening?.started_at);
    const { orders } = d.facts;
    if (orders.check) add("Stock check", `${orders.check.checked_on}T12:00:00Z`);
    if (orders.last) add("Order", `${orders.last}T12:00:00Z`, orders.lastMonthOnly);
    else if (d.purchases?.last) {
      const [y, m] = d.purchases.last.split("-").map(Number);
      add("Order", new Date(Date.UTC(y, m, 0)).toISOString(), true);
    }
    // An e-mail does not move a dealer on, but it is not "nothing" either.
    if (moves.length === 0 && seen) add(WHAT[seen.contactBy ?? ""] ?? "Note", seen.contact);
    const last = moves.sort((x, y) => Date.parse(y.at) - Date.parse(x.at))[0] ?? null;
    const elsewhere =
      own.mine !== undefined && !own.mine.has(a.owner_id) && !(d.opening?.owner_id && own.mine.has(d.opening.owner_id));
    return [
      {
        id: d.id,
        name: displayAccountName(d.name),
        city: d.city,
        state: a.state ?? null,
        ownerId: a.owner_id,
        regionId: a.territory_id ?? null,
        parentId: a.parent_account_id ?? null,
        stage: d.stage,
        checks:
          d.stage === "OPENING" && d.opening
            ? { done: d.opening.items.filter((i) => i.done_at !== null).length, total: d.opening.items.length }
            : null,
        tier: own.tiers.get(d.id) ?? null,
        last,
        quiet: last ? Math.max(0, Math.floor((now.getTime() - Date.parse(last.at)) / DAY)) : null,
        // What is not seen is not called stopped, nor empty.
        stopped: d.pulse === "INACTIVE" && !elsewhere,
        elsewhere,
        isNew: d.pulse === "NEW",
        atRisk: d.atRisk,
        high: d.high,
      },
    ];
  });
}

// ── Narrowing and ordering ───────────────────────────────────────────────────

export type Figure = "ALL" | Stage | "NOTHING";
export const FIGURES: readonly { key: Figure; label: string }[] = [
  { key: "ALL", label: "All" },
  ...STAGES.map((s) => ({ key: s.key, label: s.label })),
  { key: "NOTHING", label: "Nothing recorded" },
];
export const inFigure = (r: BookRow, f: Figure) => f === "ALL" || (f === "NOTHING" ? r.last === null && !r.elsewhere : r.stage === f);

export type BookSort = "QUIET" | "RECENT" | "NAME";
export const SORTS: readonly { key: BookSort; label: string }[] = [
  { key: "QUIET", label: "Quietest first" },
  { key: "RECENT", label: "Latest movement first" },
  { key: "NAME", label: "By name" },
];

/** What never moved goes last whichever way the days are read: it has a figure of its own. */
export function sortBook(rows: readonly BookRow[], by: BookSort): BookRow[] {
  const name = (a: BookRow, b: BookRow) => a.name.localeCompare(b.name);
  if (by === "NAME") return [...rows].sort(name);
  const way = by === "QUIET" ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (a.quiet === null || b.quiet === null) return a.quiet === b.quiet ? name(a, b) : a.quiet === null ? 1 : -1;
    return way * (a.quiet - b.quiet) || name(a, b);
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 4", "Aug 2026" for a month out of a file, "Nov 3, 2025" in another year. */
export function moveDay(m: LastMove, now: Date): string {
  const d = new Date(m.at);
  if (m.monthOnly) return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}

export function quietLabel(r: BookRow): string {
  if (r.quiet === null) return r.isNew ? "New" : "";
  if (r.quiet === 0) return "Today";
  return r.quiet === 1 ? "1 day" : `${r.quiet} days`;
}

// ── Reads of its own ─────────────────────────────────────────────────────────

/** The cards of every dealer the reader may see, as little of them as a line needs. */
export async function fetchBookOpenings(supabase: SupabaseClient): Promise<BoardDealer[]> {
  type Row = {
    id: string;
    account_id: string;
    owner_id: string | null;
    started_at: string;
    opened_at: string | null;
    items: { done_at: string | null }[];
  };
  const rows = await fetchAllPages<Row>((from, to) =>
    supabase
      .from("account_openings")
      .select("id, account_id, owner_id, started_at, opened_at, items:account_opening_items(done_at)")
      .order("id")
      .range(from, to),
  );
  return rows.map((o) => ({ ...o, opening_id: o.id }) as unknown as BoardDealer);
}

export async function fetchBookQuotes(supabase: SupabaseClient): Promise<QuoteRef[]> {
  const rows = await fetchAllPages<{ primary_account_id: string; created_at: string; updated_at: string | null; stage: string }>((from, to) =>
    supabase.from("opportunities").select("primary_account_id, created_at, updated_at, stage").order("id").range(from, to),
  );
  return rows.map((q) => ({ account_id: q.primary_account_id, created_at: q.created_at, updated_at: q.updated_at, stage: q.stage }));
}
