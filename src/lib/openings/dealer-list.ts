// EVERY DEALER OF A REP, ONE ROW EACH — the reads and the sum behind "My
// dealers". The page (my-dealers.tsx) and the agent (lib/mcp/tools/cards.ts)
// both take their rows from here, so that what the agent says to do today is
// what the screen says, in the same order.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { SellThroughRow } from "@/lib/domain/sell-through";
import { fetchAllPages } from "@/lib/supabase/page";
import { bookedByAccount, byUrgency, nextUp, waitingOn, whenLabel, type Booked, type NextUp } from "./next-up";
import { byPriority, priorityOf, type Owed, type Priority } from "./priority";
import { fetchLastComments, type LastComment } from "./comments";
import { suggestionOf } from "./next-moves";
import { NO_ORDERS, coveredFor, isHighPriority, readOrders, type RecordedOrder, type StockCheck } from "./orders";
import { lastOf, type PlayFacts } from "./plays";
import {
  pulseOf,
  purchasesByAccount,
  stageDealers,
  stageLine,
  type DealerRef,
  type Pulse,
  type Purchases,
  type StagedDealer,
} from "./stages";
import type { BoardDealer } from "./types";

const SELL_COLS =
  "period, distributor_id, distributor_name, branch_id, branch_name, region_id, region_name, dealer_id, dealer_name, dealer_label, quantity, unit, period_kind, is_house_account, detail";

export type AccountRow = DealerRef & {
  owner_id: string;
  created_at: string;
  has_display_wall: boolean;
  display_last_verified_at: string | null;
  state?: string | null;
  territory_id?: string | null;
  parent_account_id?: string | null;
};
/** One of the rep's quotes: whose, and when it was made and last changed. */
export type QuoteRef = { account_id: string; created_at: string; updated_at?: string | null; stage?: string | null };
/** Priced or being decided: it waits for an answer. */
const OUT: ReadonlySet<string> = new Set(["QUOTE", "DECISION"]);

export type DealerRowData = StagedDealer & {
  next: NextUp | null;
  booked: readonly Booked[];
  pulse: Pulse;
  /** "Waiting on Bianca": help asked for and not answered yet. */
  waiting: string | null;
  facts: PlayFacts;
  /** It keeps ordering, and has gone too long without one: 45 days, 60, or past the day it was expected. */
  orderMissed: boolean;
  /** The stock is not moving. */
  atRisk: boolean;
  /** Buys enough to get extra time and support. */
  high: boolean;
  /** Days since anything happened there. */
  idle: number;
  /** The last thing anybody wrote about it. */
  comment?: LastComment | null;
  /** Its place in the day, and why (priority.ts). */
  priority: Priority;
  /** Next steps past their day there, whoever has them. */
  late: number;
};

type Seen = { account_id: string; occurred_at: string; activity_type: string };
/** Standing in front of them; a call is not a visit. */
const VISITS: ReadonlySet<string> = new Set(["DEALER_VISIT", "JOBSITE_VISIT", "PK_TRAINING"]);
/** Out with a builder: on his site, or meeting him. */
const BUILDERS: ReadonlySet<string> = new Set(["JOBSITE_VISIT", "CONTRACTOR_MEETING"]);
const FOLLOW_UPS: ReadonlySet<string> = new Set(["PHONE_CALL", "EMAIL", "QUOTE_FOLLOWUP"]);
/**
 * What moves a dealer on (Bianca, 2026-12-29): a visit, a call, a meeting, a PK,
 * a promise kept, a quote made or changed, an order; a sample or a quote
 * followed up is the first of her examples. An e-mail and a next step that is
 * only booked do not.
 */
const MOVES: ReadonlySet<string> = new Set([
  ...VISITS,
  "DISTRIBUTOR_VISIT",
  "CONTRACTOR_MEETING",
  "ARCHITECT_MEETING",
  "PHONE_CALL",
  "QUOTE_FOLLOWUP",
  "SAMPLE_FOLLOWUP",
]);
export type LastSeen = {
  /** The last thing recorded, whatever it was. */
  contact: string;
  contactBy?: string;
  builder: string | null;
  /** The last of the MOVES. */
  moved: string | null;
  /** Which of them it was. */
  movedBy?: string;
  visit: string | null;
  sample: string | null;
  /** The last word about a quote. */
  quote?: string | null;
  visits: number;
  samples: number;
  followUps: number;
};

/** What each dealer has seen; `rows` come newest first. */
export function seenByAccount(rows: readonly Seen[]): Map<string, LastSeen> {
  const seen = new Map<string, LastSeen>();
  for (const v of rows) {
    // Newest first: the first of each kind is the last one there was.
    const s = seen.get(v.account_id) ?? {
      contact: v.occurred_at,
      contactBy: v.activity_type,
      builder: null,
      moved: null,
      visit: null,
      sample: null,
      visits: 0,
      samples: 0,
      followUps: 0,
    };
    if (MOVES.has(v.activity_type) && s.moved === null) {
      s.moved = v.occurred_at;
      s.movedBy = v.activity_type;
    }
    if (BUILDERS.has(v.activity_type)) s.builder ??= v.occurred_at;
    if (VISITS.has(v.activity_type)) {
      s.visit ??= v.occurred_at;
      s.visits += 1;
    } else if (v.activity_type === "SAMPLE_FOLLOWUP") {
      s.sample ??= v.occurred_at;
      s.samples += 1;
    } else if (FOLLOW_UPS.has(v.activity_type)) s.followUps += 1;
    if (v.activity_type === "QUOTE_FOLLOWUP") s.quote ??= v.occurred_at;
    seen.set(v.account_id, s);
  }
  return seen;
}

export interface DealerReads {
  accounts: readonly AccountRow[];
  purchases: ReadonlyMap<string, Purchases>;
  lastSeen: ReadonlyMap<string, LastSeen>;
  /** ISO, the last promise kept at each dealer: a next step completed. */
  lastDone: ReadonlyMap<string, string>;
  /** Orders somebody wrote down, and the looks at the stock. */
  recorded?: ReadonlyMap<string, readonly RecordedOrder[]>;
  checks?: ReadonlyMap<string, readonly StockCheck[]>;
  /** YYYY-MM-01, the last month each house's file named its dealers. */
  coverage?: ReadonlyMap<string, string>;
  /** Accounts with yards of their own, when `accounts` alone cannot say it (one dealer read). */
  groups?: ReadonlySet<string>;
  /** YYYY-MM-DD, the reader's day. */
  today?: string;
  /** What each is waiting for, whoever has it. */
  owed?: ReadonlyMap<string, Owed>;
  /** The last comment on each; not read for one dealer. */
  comments?: ReadonlyMap<string, LastComment>;
}

/** The dealers the caller may see (or one of them) and a year of what happened there. */
export async function fetchDealerReads(supabase: SupabaseClient, today: string, accountId?: string): Promise<DealerReads> {
  const [year, month] = today.split("-").map(Number);
  const first = (by: number) => new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 10);
  const [accounts, sold, seen, kept, orders, looks, cover, yards, comments, owed] = await Promise.all([
    fetchAllPages<AccountRow>((from, to) => {
      const q = supabase
        .from("accounts")
        .select("id, name, city, state, owner_id, territory_id, parent_account_id, created_at, has_display_wall, display_last_verified_at")
        .eq("account_type", "DEALER");
      return (accountId ? q.eq("id", accountId) : q).order("id").range(from, to);
    }),
    fetchAllPages<SellThroughRow>((from, to) => {
      const q = supabase.from("sell_through_rows").select(SELL_COLS);
      return (accountId ? q.eq("dealer_id", accountId) : q.not("dealer_id", "is", null))
        .gte("period", first(-12))
        .lt("period", first(0))
        .order("period")
        .order("row_id")
        .range(from, to) as unknown as PromiseLike<{ data: SellThroughRow[] | null; error: null }>;
    }),
    // What was recorded at each dealer, whoever recorded it: newest first, a year back.
    fetchAllPages<Seen>((from, to) =>
      supabase
        .rpc("account_history", { p_since: first(-12), ...(accountId ? { p_account_id: accountId } : {}) })
        // The id too: the server orders this only by what is asked for.
        .select("id, account_id, occurred_at, activity_type")
        .order("occurred_at", { ascending: false })
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: Seen[] | null; error: null }>,
    ),
    // A promise kept; one that was dropped (Eliminate) is not.
    fetchAllPages<{ account_id: string; completed_at: string; priority: string | null }>((from, to) => {
      const q = supabase
        .from("next_actions")
        .select("account_id, completed_at, priority")
        .gte("completed_at", first(-12));
      return (accountId ? q.eq("account_id", accountId) : q.not("account_id", "is", null))
        .order("completed_at", { ascending: false })
        .order("id")
        .range(from, to);
    }),
    fetchAllPages<RecordedOrder>((from, to) => {
      const q = supabase.from("dealer_orders").select("id, account_id, ordered_on, kind, lf").gte("ordered_on", first(-12));
      return (accountId ? q.eq("account_id", accountId) : q).order("ordered_on").order("id").range(from, to);
    }),
    fetchAllPages<StockCheck>((from, to) => {
      const q = supabase
        .from("dealer_stock_checks")
        .select("id, account_id, checked_on, outcome, reorder_on, note, created_at")
        .gte("checked_on", first(-12));
      return (accountId ? q.eq("account_id", accountId) : q).order("checked_on").order("id").range(from, to);
    }),
    supabase.rpc("dealer_file_coverage"),
    accountId ? supabase.from("accounts").select("id").eq("parent_account_id", accountId).limit(1) : null,
    // The list stands without them.
    accountId ? undefined : fetchLastComments(supabase).catch(() => undefined),
    fetchAllPages<Owed & { account_id: string }>((from, to) => {
      const q = supabase.rpc("dealer_priorities", { p_today: today });
      return (accountId ? q.eq("account_id", accountId) : q).order("account_id").range(from, to) as unknown as PromiseLike<{ data: (Owed & { account_id: string })[] | null; error: null }>;
    }),
  ]);
  if (cover.error) throw new Error(cover.error.message);
  const lastDone = new Map<string, string>();
  for (const k of kept) {
    if (k.priority !== "ELIMINATE" && !lastDone.has(k.account_id)) lastDone.set(k.account_id, k.completed_at);
  }
  return {
    accounts,
    purchases: purchasesByAccount(sold, first(0)),
    lastSeen: seenByAccount(seen),
    lastDone,
    recorded: groupBy(orders),
    checks: groupBy(looks),
    coverage: new Map(((cover.data ?? []) as { distributor_id: string; last_period: string }[]).map((c) => [c.distributor_id, c.last_period] as const)),
    groups: accountId && yards?.data?.length ? new Set([accountId]) : undefined,
    today,
    comments,
    owed: new Map(owed.map((o) => [o.account_id, o] as const)),
  };
}

function groupBy<T extends { account_id: string }>(rows: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(r.account_id, [...(out.get(r.account_id) ?? []), r]);
  return out;
}

/** The latest of these moments; null when there is none. */
function newest(...at: (string | null | undefined)[]): string | null {
  const known = at.filter((t): t is string => !!t);
  return known.length ? known.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)) : null;
}

/**
 * The rows of `who`: the dealers that are theirs, that they quoted or whose cards
 * they have. With null, every dealer that was read, whoever has it.
 */
export function dealerRows(
  { accounts, purchases, lastSeen, lastDone, recorded, checks, coverage, groups: known, today, comments, owed }: DealerReads,
  own: { openings: readonly BoardDealer[]; quotes: readonly QuoteRef[]; agenda: readonly Booked[] },
  who: string | null,
  now: Date,
): DealerRowData[] {
  const count = new Map<string, number>();
  const lastQuote = new Map<string, string>();
  const quoteMoved = new Map<string, string>();
  for (const q of own.quotes) {
    count.set(q.account_id, (count.get(q.account_id) ?? 0) + 1);
    if (q.created_at > (lastQuote.get(q.account_id) ?? "")) lastQuote.set(q.account_id, q.created_at);
    const at = newest(q.created_at, q.updated_at)!;
    quoteMoved.set(q.account_id, newest(at, quoteMoved.get(q.account_id))!);
  }
  const mine = accounts.filter((a) => who === null || a.owner_id === who || count.has(a.id));
  const books = new Map(
    [...new Set([...mine.map((a) => a.id), ...own.openings.map((o) => o.account_id)])].map((id) => {
      const files = purchases.get(id)?.byMonth ?? [];
      return [
        id,
        readOrders({
          files,
          recorded: recorded?.get(id) ?? [],
          checks: checks?.get(id) ?? [],
          coveredTo: coveredFor(files, coverage ?? new Map()),
          today: today ?? now.toISOString().slice(0, 10),
        }),
      ] as const;
    }),
  );
  // A banner with yards of its own is a group.
  const groups = new Set([...(known ?? []), ...accounts.flatMap((a) => (a.parent_account_id ? [a.parent_account_id] : []))]);
  const staged = stageDealers(mine, own.openings, count, purchases, books);
  const booked = bookedByAccount(own.agenda, who ?? "", staged);
  const byId = new Map(accounts.map((a) => [a.id, a] as const));
  const quoteOut = new Map<string, QuoteRef>();
  for (const q of own.quotes) {
    if (q.stage && OUT.has(q.stage) && q.created_at > (quoteOut.get(q.account_id)?.created_at ?? "")) quoteOut.set(q.account_id, q);
  }
  const day = today ?? now.toISOString().slice(0, 10);
  return byPriority(byUrgency(
    staged.map((d) => {
      const steps = booked.get(d.id) ?? [];
      const acc = byId.get(d.id);
      const seen = lastSeen.get(d.id);
      const facts: PlayFacts = {
        lastVisit: seen?.visit ?? null,
        lastContact: seen?.contact ?? null,
        lastBuilder: seen?.builder ?? null,
        lastSample: seen?.sample ?? null,
        visits: seen?.visits ?? 0,
        samples: seen?.samples ?? 0,
        followUps: seen?.followUps ?? 0,
        lastQuote: lastQuote.get(d.id) ?? null,
        displayWall: acc?.has_display_wall ?? false,
        displayChecked: acc?.display_last_verified_at ?? null,
        orderMonths: d.purchases?.periods ?? [],
        orders: books.get(d.id) ?? NO_ORDERS,
      };
      const row = { ...d, facts, orderMissed: facts.orders.alarm !== null, atRisk: facts.orders.atRisk, next: nextUp(d, steps, now) };
      const waits = owed?.get(d.id) ?? null;
      return {
        ...row,
        late: waits?.late ?? 0,
        priority: priorityOf(row, { owed: waits, booked: steps, quote: quoteOut.get(d.id) ?? null, quoteTalk: seen?.quote ?? null }, day),
        high: isHighPriority(facts.orders, groups.has(d.id)),
        booked: steps,
        waiting: waitingOn(d),
        comment: comments?.get(d.id) ?? null,
        ...pulseOf(
          d,
          {
            created: acc?.created_at ?? now.toISOString(),
            lastActivity: newest(
              seen?.moved,
              lastDone.get(d.id),
              quoteMoved.get(d.id),
              facts.orders.last && !facts.orders.lastMonthOnly ? `${facts.orders.last}T12:00:00Z` : null,
              facts.orders.check ? `${facts.orders.check.checked_on}T12:00:00Z` : null,
            ),
          }, now),
      };
    }),
  ));
}

/** What the row of words over the list keeps: the late ones, or one of the buckets. */
export type Only = "LATE" | "HELP" | "COMMENT" | Pulse;

/** Something is past its day there, the reader's or somebody else's. */
export const isLate = (d: DealerRowData, today: string) => d.late > 0 || whenLabel(d.next, today).tone === "late";

export function keepsRow(d: DealerRowData, only: Only, today: string): boolean {
  if (only === "LATE") return isLate(d, today);
  if (only === "COMMENT") return (d.comment?.unread ?? 0) > 0;
  return only === "HELP" ? d.waiting !== null : d.pulse === only;
}

/** Under the name: where it is, what it still owes, the last thing that happened. */
export function rowLine(d: DealerRowData, now: Date): string {
  return [stageLine(d), d.stage === "OPENING" ? null : lastOf(d, d.facts, now)].filter(Boolean).join(" · ");
}

/** By when, beside what to do: how late a promise is; nothing where the words already count the days. */
export function rowWhen(d: DealerRowData, today: string): ReturnType<typeof whenLabel> {
  if (!d.priority.what || d.priority.rank === 5) return whenLabel(d.next, today);
  return whenLabel(d.priority.rank === 1 ? { action: "", date: d.priority.since, time: null } : null, today);
}

/** What to do there, and whether the app only suggests it (nothing is booked). */
export function rowNext(d: DealerRowData, now: Date): { action: string; suggested: boolean } {
  // Why it comes before the others, when the next step alone does not say it.
  if (d.priority.what && d.priority.rank !== 5) return { action: d.priority.what, suggested: false };
  // An order that did not come speaks before a check with no date.
  const next = d.orderMissed && !d.next?.date ? null : d.next;
  if (next) return { action: next.action, suggested: false };
  if (d.waiting) return { action: "Nothing else until the answer", suggested: false };
  return { action: suggestionOf(d, d.facts, now), suggested: true };
}
