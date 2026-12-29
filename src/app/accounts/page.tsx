"use client";

// THE BOOK OF ACCOUNTS, read by stage (Bianca, 2026-12-29: "eu olho para isso
// daqui e o que que isso me ajuda? Nada"). It used to say only who supplies
// whom; now it is one line per dealer, in the shape of the Display Walls list
// she pointed at: which stage it is in, whose it is, the last thing that moved
// there and for how many days nothing has. The figures on top are the quickest
// filter. The rules are lib/accounts/book.ts, on the rep's Home's own.
//
// The rep's Home says what to do now; this is the whole book. Everybody reads
// the same page, RLS decides whose accounts are in it.
//
// `?owner=<membership_id>` opens it on one rep (the dashboard's scorecard) and
// `?type=DISTRIBUTOR` on the houses, with whatever is neither.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AccountsMenu } from "@/components/accounts-menu";
import { ChipSelect } from "@/components/chip-select";
import { useOffline } from "@/components/offline-provider";
import { ChevronRightIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { Pager, usePaged, usePageSize } from "@/components/pager";
import {
  FIGURES,
  SORTS,
  bookRows,
  fetchBookOpenings,
  fetchBookQuotes,
  inFigure,
  moveDay,
  quietLabel,
  sortBook,
  type BookRow,
  type BookSort,
  type Figure,
} from "@/lib/accounts/book";
import { tierDealers, type Tier } from "@/lib/domain/dealer-tiers";
import { humanize } from "@/lib/domain/enums";
import { isAdmin, manages } from "@/lib/domain/roles";
import type { SellThroughRow } from "@/lib/domain/sell-through";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer, type CachedAccount } from "@/lib/offline";
import { fetchDealerReads } from "@/lib/openings/dealer-list";
import { STAGES } from "@/lib/openings/stages";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/page";

const SELL_COLS =
  "period, distributor_id, distributor_name, branch_id, branch_name, region_id, region_name, dealer_id, dealer_name, dealer_label, quantity, unit, period_kind, is_house_account, detail";

/** YYYY-MM-DD on the reader's own clock. */
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function AccountsPage() {
  // useSearchParams needs a boundary; the list is the fallback-free part.
  return (
    <Suspense fallback={<div className="stack pt-2" aria-busy="true" />}>
      <AccountsView />
    </Suspense>
  );
}

function AccountsView() {
  const { profile } = useOffline();
  const params = useSearchParams();
  const houses = params.get("type") === "DISTRIBUTOR";
  return (
    <div className="dw-page pt-2">
      <AccountsMenu current={houses ? "/accounts?type=DISTRIBUTOR" : "/accounts"} />
      <header className="dw-head">
        <h1 className="t-page">{houses ? "Distributors" : "Accounts"}</h1>
        <Link href="/accounts/new" className="btn-secondary dw-new">
          <PlusIcon size={15} strokeWidth={2.5} />
          New account
        </Link>
      </header>
      {profile &&
        (houses ? (
          <Houses key="houses" />
        ) : (
          <Book key={params.get("owner") ?? "all"} role={profile.role ?? null} me={profile.membershipId} startOwner={params.get("owner") ?? ""} />
        ))}
    </div>
  );
}

// ── The dealers ──────────────────────────────────────────────────────────────

/** Last year's sales of every dealer, the unmatched ones too: the tier is a share of all of it. */
async function fetchTiers(first: string): Promise<Map<string, Tier>> {
  const [y, m] = first.split("-").map(Number);
  const rows = await fetchAllPages<SellThroughRow>((from, to) =>
    getSupabaseBrowserClient()
      .from("sell_through_rows")
      .select(SELL_COLS)
      .gte("period", `${y - 1}-${String(m).padStart(2, "0")}-01`)
      .lt("period", first)
      .order("period")
      .order("row_id")
      .range(from, to) as unknown as PromiseLike<{ data: SellThroughRow[] | null; error: null }>,
  );
  return new Map(tierDealers(rows, first).flatMap((t) => (t.accountId ? [[t.accountId, t.tier] as const] : [])));
}

function Book({ role, me, startOwner }: { role: string | null; me: string; startOwner: string }) {
  const { status } = useOffline();
  const desk = manages(role) || role === "support";
  const admin = isAdmin(role);
  const [rows, setRows] = useState<BookRow[] | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [people, setPeople] = useState<ReadonlyMap<string, string>>(new Map());
  const [regions, setRegions] = useState<ReadonlyMap<string, string>>(new Map());
  // With no signal: the names this device holds, and nothing it cannot know.
  const [saved, setSaved] = useState<CachedAccount[] | null>(null);
  const [failed, setFailed] = useState(false);

  const [figure, setFigure] = useState<Figure>("ALL");
  const [owner, setOwner] = useState(startOwner);
  const [region, setRegion] = useState("");
  const [tier, setTier] = useState("");
  const [sort, setSort] = useState<BookSort>("QUIET");
  const [mark, setMark] = useState<"high" | "atRisk" | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    let gone = false;
    void (async () => {
      const supabase = getSupabaseBrowserClient();
      const at = new Date();
      const today = isoDay(at);
      try {
        const [reads, openings, quotes, tiers, ms, tr] = await Promise.all([
          fetchDealerReads(supabase, today),
          fetchBookOpenings(supabase),
          fetchBookQuotes(supabase),
          admin ? fetchTiers(`${today.slice(0, 7)}-01`) : new Map<string, Tier>(),
          supabase.from("memberships").select("id, users(full_name)"),
          supabase.from("territories").select("id, name"),
        ]);
        if (gone) return;
        const members = (ms.data as unknown as { id: string; users: { full_name: string | null } | null }[] | null) ?? [];
        setPeople(new Map(members.flatMap((m) => (m.users?.full_name ? [[m.id, m.users.full_name] as const] : []))));
        // Short of an admin, one reads the memberships whose dealers one works.
        const mine = admin ? undefined : new Set([me, ...members.map((m) => m.id)]);
        setRegions(new Map(((tr.data as { id: string; name: string }[] | null) ?? []).map((t) => [t.id, t.name] as const)));
        setRows(bookRows(reads, { openings, quotes, tiers, mine }, at));
        setNow(at);
        setFailed(false);
      } catch {
        if (gone) return;
        setFailed(true);
        const cached = await getOfflineLayer().local.getAccounts().catch(() => []);
        if (!gone) setSaved(cached.filter((a) => a.account_type === "DEALER"));
      }
    })();
    return () => {
      gone = true;
    };
  }, [admin, me, status.lastPulledAt]);

  const all = useMemo(() => rows ?? [], [rows]);
  const names = useMemo(() => new Map(all.map((r) => [r.id, r.name] as const)), [all]);
  const placed = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter(
      (r) =>
        (!owner || r.ownerId === owner) &&
        (!region || r.regionId === region) &&
        (!mark || r[mark]) &&
        (!tier || (tier === "NONE" ? r.tier === null : r.tier === tier)) &&
        (!term || `${r.name} ${r.city ?? ""} ${names.get(r.parentId ?? "") ?? ""}`.toLowerCase().includes(term)),
    );
  }, [all, owner, region, tier, mark, q, names]);
  const shown = useMemo(() => sortBook(placed.filter((r) => inFigure(r, figure)), sort), [placed, figure, sort]);

  const size = usePageSize(20, 12);
  const { slice, page, pages, from, setPage } = usePaged(shown, size);
  const top = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setPage(0);
  }, [figure, owner, region, tier, mark, sort, q, setPage]);

  if (!rows || !now) {
    if (!failed) return <span className="skel" style={{ width: "100%", height: 240 }} aria-busy="true" />;
    return (
      <>
        <p className="dw-note" role="status">
          No signal. These are the names saved on this device; the stages need a connection.
        </p>
        {saved && <NameList rows={saved} title="Dealers" />}
      </>
    );
  }

  const tally = (of: (r: BookRow) => string | null, label: (id: string) => string) => {
    const n = new Map<string, number>();
    for (const r of all) {
      const id = of(r);
      if (id) n.set(id, (n.get(id) ?? 0) + 1);
    }
    return [...n].map(([id, c]) => ({ id, label: label(id), hint: String(c) })).sort((a, b) => a.label.localeCompare(b.label));
  };
  const person = (id: string) => people.get(id) ?? "Somebody else";

  return (
    <>
      <div className="dw-kpis book-figs" role="group" aria-label="Narrow the list by a figure">
        {FIGURES.map((f) => {
          const n = placed.filter((r) => inFigure(r, f.key)).length;
          const on = figure === f.key;
          return (
            <button
              key={f.key}
              type="button"
              className="dw-kpi"
              aria-pressed={on}
              data-warn={(f.key === "NOTHING" && n > 0) || undefined}
              onClick={() => setFigure(on ? "ALL" : f.key)}
            >
              <span className="fig-xl">{on ? <span className="hl">{n}</span> : n}</span>
              <span className="dw-kpi-label">{f.label}</span>
            </button>
          );
        })}
      </div>

      <div className="dw-filters">
        <div className="chip-row dw-filter-chips">
          {desk && (
            <ChipSelect
              label="Narrow to one rep"
              allLabel="Every rep"
              value={owner}
              options={tally((r) => r.ownerId, person)}
              onChange={setOwner}
            />
          )}
          {regions.size > 0 && tally((r) => r.regionId, (id) => regions.get(id) ?? "").length > 1 && (
            <ChipSelect
              label="Narrow to one region"
              allLabel="Every region"
              value={region}
              options={tally((r) => r.regionId, (id) => regions.get(id) ?? "Another region")}
              onChange={setRegion}
            />
          )}
          {admin && (
            <ChipSelect
              label="Narrow to one tier"
              allLabel="Every tier"
              value={tier}
              options={[
                ...(["T1", "T2", "T3"] as const).map((t) => ({
                  id: t as string,
                  label: `Tier ${t.slice(1)}`,
                  hint: String(all.filter((r) => r.tier === t).length),
                })),
                { id: "NONE", label: "No sales on file", hint: String(all.filter((r) => r.tier === null).length) },
              ]}
              onChange={setTier}
            />
          )}
          {(["high", "atRisk"] as const).map((k) => {
            const n = all.filter((r) => r[k]).length;
            if (n === 0) return null;
            return (
              <button key={k} type="button" className="chip" aria-pressed={mark === k} onClick={() => setMark((v) => (v === k ? null : k))}>
                {k === "high" ? "High priority" : "At risk"} <span className="chip-count">{n}</span>
              </button>
            );
          })}
          <ChipSelect
            label="Order the list"
            allLabel={SORTS[0].label}
            value={sort === "QUIET" ? "" : sort}
            options={SORTS.slice(1).map((s) => ({ id: s.key, label: s.label }))}
            onChange={(id) => setSort(SORTS.find((s) => s.key === id)?.key ?? "QUIET")}
          />
        </div>
        <label className="search-field dw-search">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Find an account"
            aria-label="Find an account"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="dw-note">
          {all.length === 0
            ? "No dealer here yet."
            : q.trim()
              ? `Nothing matches “${q.trim()}”.`
              : "No dealer with these filters."}
        </p>
      ) : (
        <>
          <div className="dw-list book-list" data-desk={desk || undefined} role="table" aria-label="Dealers" ref={top}>
            <div className="dw-list-head" role="row">
              <span role="columnheader">Dealer</span>
              <span role="columnheader">Stage</span>
              {desk && <span role="columnheader">Rep</span>}
              <span role="columnheader">Last movement</span>
              <span role="columnheader" className="dw-num">
                Quiet
              </span>
            </div>
            {slice.map((r) => (
              <Link key={r.id} href={`/accounts/${r.id}`} className="dw-row" role="row">
                <span role="cell" className="dw-row-wall">
                  <span className="dw-row-name">
                    {r.name}
                    {r.tier && (
                      <span className="tag" title={`Tier ${r.tier.slice(1)}, from the distributors' files`}>
                        {r.tier}
                      </span>
                    )}
                    {r.atRisk && <span className="stage-tag" data-mark="risk">At risk</span>}
                    {r.high && <span className="stage-tag" data-mark="high">High priority</span>}
                  </span>
                  <span className="dw-row-meta">
                    {[
                      [r.city, r.state].filter(Boolean).join(", "),
                      r.parentId ? names.get(r.parentId) : null,
                      desk && r.regionId ? regions.get(r.regionId) : null,
                      r.elsewhere ? "With another rep" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span role="cell" className="dw-row-step">
                  <span className="dw-row-where">
                    {STAGES.find((s) => s.key === r.stage)!.label}
                    {r.checks && <span className="book-checks">{`${r.checks.done} of ${r.checks.total}`}</span>}
                  </span>
                  <span className="book-stage" aria-hidden="true">
                    {STAGES.map((s, i) => {
                      const at = STAGES.findIndex((x) => x.key === r.stage);
                      return <span key={s.key} data-at={i < at ? "past" : i === at ? "here" : undefined} />;
                    })}
                  </span>
                </span>
                {desk && (
                  <span role="cell" className="dw-row-with">
                    {person(r.ownerId)}
                  </span>
                )}
                <span role="cell" className="dw-row-due book-last">
                  {r.last ? (
                    <>
                      {r.last.what}
                      <span className="dw-row-meta">{moveDay(r.last, now)}</span>
                    </>
                  ) : (
                    <span className="dw-row-meta">{r.elsewhere ? "Its rep has the history" : "Nothing recorded yet"}</span>
                  )}
                </span>
                <span role="cell" className="dw-row-days dw-num" data-overdue={(r.stopped && r.last !== null) || undefined}>
                  {quietLabel(r)}
                </span>
              </Link>
            ))}
          </div>
          {pages > 1 && (
            <Pager
              className="dw-pager"
              page={page}
              pages={pages}
              from={from}
              shown={slice.length}
              total={shown.length}
              onPage={(next) => {
                setPage(next);
                top.current?.scrollIntoView({ block: "start" });
              }}
            />
          )}
        </>
      )}
    </>
  );
}

// ── The houses, and whoever is neither ───────────────────────────────────────

function Houses() {
  const { status } = useOffline();
  const [rows, setRows] = useState<CachedAccount[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const data = await fetchAllPages((from, to) =>
          getSupabaseBrowserClient()
            .from("accounts")
            .select("id, name, account_type, city, territory_id, has_display_wall, display_last_verified_at, parent_account_id, updated_at")
            .neq("account_type", "DEALER")
            .order("name")
            .order("id")
            .range(from, to),
        );
        if (gone) return;
        setRows(data as CachedAccount[]);
        setOffline(false);
      } catch {
        const cached = await getOfflineLayer().local.getAccounts().catch(() => []);
        if (gone) return;
        setRows(cached.filter((a) => a.account_type !== "DEALER"));
        setOffline(true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [status.lastPulledAt]);

  if (!rows) return <span className="skel" style={{ width: "100%", height: 160 }} aria-busy="true" />;
  const term = q.trim().toLowerCase();
  const found = term ? rows.filter((a) => `${a.name} ${a.city ?? ""}`.toLowerCase().includes(term)) : rows;
  const houses = found.filter((a) => a.account_type === "DISTRIBUTOR");
  const others = found.filter((a) => a.account_type !== "DISTRIBUTOR");
  return (
    <>
      {offline && <p className="dw-note" role="status">No signal. These are the accounts saved on this device.</p>}
      <label className="search-field">
        <SearchIcon size={16} />
        <input type="search" placeholder="Find a distributor" aria-label="Find a distributor" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {found.length === 0 && <p className="dw-note">{term ? `Nothing matches “${q.trim()}”.` : "No distributor here yet."}</p>}
      {houses.length > 0 && <NameList rows={houses} title="Distributors" />}
      {others.length > 0 && <NameList rows={others} title="Everyone else" kinds />}
    </>
  );
}

function NameList({ rows, title, kinds = false }: { rows: readonly CachedAccount[]; title: string; /** Say what each is. */ kinds?: boolean }) {
  return (
    <section className="acct-step" data-step={title}>
      <p className="acct-step-head">
        {title}
        <span className="chip-count">{rows.length}</span>
      </p>
      <ul className="list">
        {rows.map((a) => (
          <li key={a.id}>
            <Link href={`/accounts/${a.id}`} className="row">
              <span className="row-body">
                <span className="t-title block truncate">{displayAccountName(a.name)}</span>
                <span className="t-sub block truncate">
                  {[kinds ? humanize(a.account_type) : null, a.city].filter(Boolean).join(" · ")}
                </span>
              </span>
              <ChevronRightIcon size={14} style={{ color: "var(--ink-muted)" }} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
