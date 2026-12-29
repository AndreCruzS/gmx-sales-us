"use client";

// A REP'S HOME (Andre, 2026-12-29): every dealer that is theirs, in three
// groups — opening, development, recurring — and under them all of them, one
// line each, the most pressing first (dealer-row.tsx). A group pressed keeps
// only its own.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HelpGuide } from "@/components/help-guide";
import { SidePanel } from "@/components/side-panel";
import { DealerRow, type DealerRowData } from "@/components/openings/dealer-row";
import { DealerStages } from "@/components/openings/dealer-stages";
import { BoardNotices, type BoardProps } from "@/components/openings/opening-board";
import type { HelpActions } from "@/components/openings/help-ask";
import { getOfflineLayer } from "@/lib/offline";
import { startCards } from "@/lib/openings/data";
import { bookedByAccount, byUrgency, doNow, nextUp, waitingOn, whenLabel, type Booked } from "@/lib/openings/next-up";
import {
  PULSES,
  pulseOf,
  purchasesByAccount,
  stageDealers,
  type DealerRef,
  type Pulse,
  type Purchases,
  type Stage,
} from "@/lib/openings/stages";
import { orderRhythm, type PlayFacts } from "@/lib/openings/plays";
import type { SellThroughRow } from "@/lib/domain/sell-through";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/page";

const SELL_COLS =
  "period, distributor_id, distributor_name, branch_id, branch_name, region_id, region_name, dealer_id, dealer_name, dealer_label, quantity, unit, period_kind, is_house_account, detail";

type AccountRow = DealerRef & {
  owner_id: string;
  created_at: string;
  has_display_wall: boolean;
  display_last_verified_at: string | null;
};
/** One of the rep's quotes: whose, and when. */
export type QuoteRef = { account_id: string; created_at: string };
/** What the row of words keeps: the late ones, or one of the buckets. */
type Only = "LATE" | "HELP" | Pulse;
const ONLY: readonly { key: Only; label: string }[] = [
  { key: "LATE", label: "Late" },
  { key: "HELP", label: "Waiting for help" },
  ...PULSES,
];

type Seen = { primary_account_id: string; occurred_at: string; activity_type: string };
/** Standing in front of them; a call is not a visit. */
const VISITS: ReadonlySet<string> = new Set(["DEALER_VISIT", "JOBSITE_VISIT", "PK_TRAINING"]);
const FOLLOW_UPS: ReadonlySet<string> = new Set(["PHONE_CALL", "EMAIL", "QUOTE_FOLLOWUP"]);
type LastSeen = {
  any: string;
  visit: string | null;
  sample: string | null;
  visits: number;
  samples: number;
  followUps: number;
};

export function MyDealers({
  dealers: openings,
  now,
  disabled = false,
  offline = false,
  error: tickError,
  onToggle,
  onName,
  help,
  me,
  quotes,
  syncedAt,
  onStarted,
  onQuoted,
}: Omit<BoardProps, "footer" | "help" | "onNextStepAdded" | "onSetDate"> & {
  me: string;
  help: HelpActions;
  quotes: readonly QuoteRef[];
  /** When this device last pulled: the booked steps are read again then. */
  syncedAt: string | number | null | undefined;
  onStarted: () => void;
  onQuoted: () => void;
}) {
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [purchases, setPurchases] = useState<ReadonlyMap<string, Purchases>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<ReadonlyMap<string, LastSeen>>(new Map());
  const [agenda, setAgenda] = useState<readonly Booked[]>([]);
  const [stage, setStage] = useState<Stage | null>(null);
  const [guide, setGuide] = useState(false);
  const [only, setOnly] = useState<Only | null>(null);
  // The open dealer is kept in the address, so that coming back from a quote or
  // the account lands on the dealer one left (Andre, 2026-12-29).
  const [openId, setOpenId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("dealer"),
  );
  const cameBackTo = useRef(openId);
  const openDealer = useCallback((id: string | null) => {
    setOpenId(id);
    window.history.replaceState(null, "", id ? `${window.location.pathname}?dealer=${id}` : window.location.pathname);
  }, []);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const supabase = getSupabaseBrowserClient();
      const today = new Date();
      const first = (by: number) =>
        new Date(Date.UTC(today.getFullYear(), today.getMonth() + by, 1)).toISOString().slice(0, 10);
      try {
        const [ac, st, vs] = await Promise.all([
          fetchAllPages<AccountRow>((from, to) =>
            supabase
              .from("accounts")
              .select("id, name, city, owner_id, created_at, has_display_wall, display_last_verified_at")
              .eq("account_type", "DEALER")
              .order("id")
              .range(from, to),
          ),
          fetchAllPages<SellThroughRow>(
            (from, to) =>
              supabase
                .from("sell_through_rows")
                .select(SELL_COLS)
                .not("dealer_id", "is", null)
                .gte("period", first(-12))
                .lt("period", first(0))
                .order("period")
                .order("row_id")
                .range(from, to) as unknown as PromiseLike<{ data: SellThroughRow[] | null; error: null }>,
          ),
          // The last visit or call at each dealer: newest first, a year back.
          fetchAllPages<Seen>((from, to) =>
            supabase
              .from("activities")
              .select("primary_account_id, occurred_at, activity_type")
              .gte("occurred_at", first(-12))
              .order("occurred_at", { ascending: false })
              .order("id")
              .range(from, to),
          ),
        ]);
        if (gone) return;
        setAccounts(ac);
        setPurchases(purchasesByAccount(st, first(0)));
        // Newest first: the first of each kind is the last one there was.
        const seen = new Map<string, LastSeen>();
        for (const v of vs) {
          const s = seen.get(v.primary_account_id) ?? {
            any: v.occurred_at,
            visit: null,
            sample: null,
            visits: 0,
            samples: 0,
            followUps: 0,
          };
          if (VISITS.has(v.activity_type)) {
            s.visit ??= v.occurred_at;
            s.visits += 1;
          } else if (v.activity_type === "SAMPLE_FOLLOWUP") {
            s.sample ??= v.occurred_at;
            s.samples += 1;
          } else if (FOLLOW_UPS.has(v.activity_type)) s.followUps += 1;
          seen.set(v.primary_account_id, s);
        }
        setLastSeen(seen);
        setError(null);
      } catch {
        if (!gone) setError("Your dealers could not be read. Try again in a moment.");
      }
    })();
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    let gone = false;
    void getOfflineLayer()
      .local.getAgenda()
      .then((items) => {
        if (!gone) setAgenda(items);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [syncedAt]);

  const rows = useMemo<DealerRowData[] | null>(() => {
    if (!accounts) return null;
    const count = new Map<string, number>();
    const lastQuote = new Map<string, string>();
    for (const q of quotes) {
      count.set(q.account_id, (count.get(q.account_id) ?? 0) + 1);
      if (q.created_at > (lastQuote.get(q.account_id) ?? "")) lastQuote.set(q.account_id, q.created_at);
    }
    const mine = accounts.filter((a) => a.owner_id === me || count.has(a.id));
    const staged = stageDealers(mine, openings, count, purchases);
    const booked = bookedByAccount(agenda, me, staged);
    const byId = new Map(accounts.map((a) => [a.id, a] as const));
    return byUrgency(
      staged.map((d) => {
        const own = booked.get(d.id) ?? [];
        const acc = byId.get(d.id);
        const seen = lastSeen.get(d.id);
        const facts: PlayFacts = {
          lastVisit: seen?.visit ?? null,
          lastSample: seen?.sample ?? null,
          visits: seen?.visits ?? 0,
          samples: seen?.samples ?? 0,
          followUps: seen?.followUps ?? 0,
          lastQuote: lastQuote.get(d.id) ?? null,
          displayWall: acc?.has_display_wall ?? false,
          displayChecked: acc?.display_last_verified_at ?? null,
          orderMonths: d.purchases?.periods ?? [],
        };
        return {
          ...d,
          facts,
          orderMissed: d.stage === "RECURRING" && (orderRhythm(facts.orderMonths, now)?.overdue ?? false),
          booked: own,
          next: nextUp(d, own, now),
          waiting: waitingOn(d),
          ...pulseOf(d, { created: acc?.created_at ?? now.toISOString(), lastActivity: seen?.any ?? null }, now),
        };
      }),
    );
  }, [accounts, openings, quotes, purchases, agenda, lastSeen, me, now]);

  useEffect(() => {
    if (!rows || !cameBackTo.current) return;
    document.getElementById(`dealer-row-${cameBackTo.current}`)?.scrollIntoView({ block: "start" });
    cameBackTo.current = null;
  }, [rows]);

  const start = useCallback(
    async (accountId: string) => {
      setBusyId(accountId);
      setError(null);
      try {
        await startCards(getSupabaseBrowserClient(), accountId);
        onStarted();
      } catch (e) {
        setError(e instanceof Error ? e.message : "The cards could not be started");
      } finally {
        setBusyId(null);
      }
    },
    [onStarted],
  );

  if (!rows) {
    return error ? (
      <p className="op-alert" role="alert">
        {error}
      </p>
    ) : (
      <span className="skel" style={{ width: "100%", height: 160 }} aria-busy="true" />
    );
  }

  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const counts: Record<Stage, number> = { OPENING: 0, DEVELOPMENT: 0, RECURRING: 0 };
  const late: Record<Stage, number> = { OPENING: 0, DEVELOPMENT: 0, RECURRING: 0 };
  for (const d of rows) {
    counts[d.stage] += 1;
    if (whenLabel(d.next, today).tone === "late") late[d.stage] += 1;
  }
  const inStage = stage === null ? rows : rows.filter((d) => d.stage === stage);
  const keeps = (d: DealerRowData, o: Only) =>
    o === "LATE" ? whenLabel(d.next, today).tone === "late" : o === "HELP" ? d.waiting !== null : d.pulse === o;
  const here = only === null ? inStage : inStage.filter((d) => keeps(d, only));
  // "Do now" is the top of the same list, under its own name; a row of words
  // pressed (Late, New…) is already an answer and is left whole.
  const split = doNow(here, today);
  const parts: { label: string | null; lead: boolean; rows: DealerRowData[] }[] =
    only !== null || split.now.length === 0 || split.rest.length === 0
      ? [{ label: null, lead: false, rows: here }]
      : [
          { label: "Do now", lead: true, rows: split.now },
          { label: "All other dealers", lead: false, rows: split.rest },
        ];

  return (
    <>
      <DealerStages counts={counts} late={late} value={stage} onChange={setStage} />
      {rows.length > 0 && (
      <div className="filter-line">
      <div className="chip-row" role="group" aria-label="Late, new, active or inactive">
        <button type="button" className="chip" aria-pressed={only === null} onClick={() => setOnly(null)}>
          All <span className="chip-count">{inStage.length}</span>
        </button>
        {ONLY.map((p) => (
          <button
            key={p.key}
            type="button"
            className="chip"
            aria-pressed={only === p.key}
            onClick={() => setOnly((v) => (v === p.key ? null : p.key))}
          >
            {p.label} <span className="chip-count">{inStage.filter((d) => keeps(d, p.key)).length}</span>
          </button>
        ))}
      </div>
        <button type="button" className="how-btn" onClick={() => setGuide(true)}>
          <span className="how-mark" aria-hidden="true">
            ?
          </span>
          How this works
        </button>
      </div>
      )}
      {guide && (
        <SidePanel wide title="How this works" onClose={() => setGuide(false)}>
          <HelpGuide />
        </SidePanel>
      )}
      <BoardNotices offline={offline} error={error ?? tickError} />
      {here.length === 0 ? (
        rows.length > 0 ? (
          <p className="t-sub">No dealer here right now.</p>
        ) : (
          <div className="no-dealers">
            <h2>No dealer is yours yet</h2>
            <p>Ask the office to give you your dealers. They show here the moment they do.</p>
            <div className="drow-actions">
              <Link href="/accounts/new" className="btn-primary act-btn">
                Register a dealer
              </Link>
              <button type="button" className="btn-primary act-btn" onClick={() => setGuide(true)}>
                How this works
              </button>
            </div>
          </div>
        )
      ) : (
        parts.map((part) => (
          <section key={part.label ?? "all"} className="drows-part">
            {part.label && (
              <h2 className="drows-head">
                <span className={part.lead ? "hl" : undefined}>{part.label}</span>{" "}
                <span className="chip-count">{part.rows.length}</span>
              </h2>
            )}
        <ul className="drows" aria-label={part.label ?? "My dealers"}>
          {part.rows.map((d) => (
            <DealerRow
              key={d.id}
              dealer={d}
              now={now}
              today={today}
              tagged={stage === null}
              open={openId === d.id}
              disabled={disabled || offline}
              starting={busyId === d.id}
              onOpen={() => openDealer(openId === d.id ? null : d.id)}
              onToggle={onToggle}
              onName={onName}
              help={help}
              onStart={offline || busyId !== null ? undefined : () => void start(d.id)}
              onQuoted={onQuoted}
              onBooked={(item) => setAgenda((list) => [...list, item])}
            />
          ))}
        </ul>
          </section>
        ))
      )}
    </>
  );
}
