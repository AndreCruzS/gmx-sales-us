"use client";

// A REP'S HOME (Andre, 2026-12-29): every dealer that is theirs, in three
// groups — opening, development, recurring — and under them all of them, one
// line each, the most pressing first (dealer-row.tsx). A group pressed keeps
// only its own.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HelpGuide } from "@/components/help-guide";
import { Pager, usePageSize } from "@/components/pager";
import { SidePanel } from "@/components/side-panel";
import { DealerRow } from "@/components/openings/dealer-row";
import { DealerStages } from "@/components/openings/dealer-stages";
import { BoardNotices, type BoardProps } from "@/components/openings/opening-board";
import type { HelpActions } from "@/components/openings/help-ask";
import { getOfflineLayer } from "@/lib/offline";
import { dealerRows, fetchDealerReads, isLate, keepsRow, type DealerReads, type DealerRowData, type Only, type QuoteRef } from "@/lib/openings/dealer-list";
import type { Booked } from "@/lib/openings/next-up";
import { doNow } from "@/lib/openings/priority";
import { PULSES, type Stage } from "@/lib/openings/stages";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { onSaid } from "@/lib/voice/say-open";

const ONLY: readonly { key: Only; label: string }[] = [
  { key: "LATE", label: "Late" },
  { key: "HELP", label: "Waiting for help" },
  ...PULSES,
];
/** The desk also asks what the reps wrote that it has not read. */
const DESK_ONLY: typeof ONLY = [ONLY[0], ONLY[1], { key: "COMMENT", label: "New comments" }, ...PULSES];

/** YYYY-MM-DD on the rep's own clock. */
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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
  desk,
}: Omit<BoardProps, "footer" | "help" | "onNextStepAdded" | "onSetDate"> & {
  /** Whose dealers; null, on the desk, is everybody's. */
  me: string | null;
  help?: HelpActions;
  quotes: readonly QuoteRef[];
  /** When this device last pulled: the booked steps are read again then. */
  syncedAt: string | number | null | undefined;
  onStarted: () => void;
  onQuoted: () => void;
  /** Read by the desk on /reps: what it already read, and what only it may do. */
  desk?: {
    reads: DealerReads;
    agenda: readonly Booked[];
    /** Read it all again. */
    reload: () => void;
    /** Whose name a dealer's cards start in; nobody's when it is not with a rep. */
    startFor: (accountId: string) => string | undefined;
    footer: (d: DealerRowData) => ReactNode;
    /** Whose dealer it is, said on its line when the list is everybody's. */
    ownerOf?: (d: DealerRowData) => string | null;
  };
}) {
  const [ownReads, setReads] = useState<DealerReads | null>(null);
  // Read again when an order or a look at the stock was written down here.
  const [stamp, setStamp] = useState(0);
  // Written down with no signal: which pull the device had then. It counts, and
  // the dealers are read again, once a later one lands.
  const [heldAt, setHeldAt] = useState<string | number | null | undefined>(undefined);
  const held = heldAt !== undefined && heldAt === (syncedAt ?? null);
  const [error, setError] = useState<string | null>(null);
  const [ownAgenda, setAgenda] = useState<readonly Booked[]>([]);
  const byDesk = desk !== undefined;
  const reads = desk?.reads ?? ownReads;
  const agenda = desk?.agenda ?? ownAgenda;
  const [stage, setStage] = useState<Stage | null>(null);
  const [guide, setGuide] = useState(false);
  /** The comment each dealer was opened on since they were read: no longer new. */
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map());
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

  useEffect(() => {
    if (held || byDesk) return;
    let gone = false;
    void (async () => {
      try {
        const next = await fetchDealerReads(getSupabaseBrowserClient(), isoDay(new Date()));
        if (gone) return;
        setReads(next);
        setError(null);
      } catch {
        if (!gone) setError("Your dealers could not be read. Try again in a moment.");
      }
    })();
    return () => {
      gone = true;
    };
  }, [stamp, held, byDesk]);

  // Something said over this page was written: the dealers are read again.
  const again = desk?.reload;
  useEffect(
    () =>
      onSaid(() => {
        if (again) return again();
        setStamp((n) => n + 1);
        // The steps are read by the page.
        onStarted();
      }),
    [again, onStarted],
  );

  useEffect(() => {
    if (byDesk) return;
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
  }, [syncedAt, byDesk]);

  const rows = useMemo<DealerRowData[] | null>(
    () => (reads ? dealerRows(reads, { openings, quotes, agenda }, me, now) : null),
    [reads, openings, quotes, agenda, me, now],
  );

  useEffect(() => {
    if (!rows || !cameBackTo.current) return;
    document.getElementById(`dealer-row-${cameBackTo.current}`)?.scrollIntoView({ block: "start" });
    cameBackTo.current = null;
  }, [rows]);

  if (!rows) {
    return error ? (
      <p className="op-alert" role="alert">
        {error}
      </p>
    ) : (
      <span className="skel" style={{ width: "100%", height: 160 }} aria-busy="true" />
    );
  }

  const today = isoDay(now);
  const counts: Record<Stage, number> = { OPENING: 0, DEVELOPMENT: 0, RECURRING: 0 };
  const late: Record<Stage, number> = { OPENING: 0, DEVELOPMENT: 0, RECURRING: 0 };
  for (const d of rows) {
    counts[d.stage] += 1;
    if (isLate(d, today)) late[d.stage] += 1;
  }
  const inStage = stage === null ? rows : rows.filter((d) => d.stage === stage);
  const isNew = (d: DealerRowData) => keepsRow(d, "COMMENT", today) && seen.get(d.id) !== d.comment!.id;
  const keeps = (d: DealerRowData, o: Only) => (o === "COMMENT" ? isNew(d) : keepsRow(d, o, today));
  // One being read stays while it is open, though reading it answers the filter.
  const here = only === null ? inStage : inStage.filter((d) => keeps(d, only) || (only === "COMMENT" && d.id === openId));
  // "Do now" is the top of the same list, under its own name; a row of words
  // pressed (Late, New…) is already an answer and is left whole.
  const split = doNow(here);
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
        {(desk ? DESK_ONLY : ONLY).map((p) => (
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
      {held && (
        <p className="t-sub" role="status">
          Saved on this device. It counts as soon as there is a signal.
        </p>
      )}
      {here.length === 0 ? (
        rows.length > 0 || desk ? (
          <p className="t-sub">{rows.length > 0 ? "No dealer here right now." : "No dealer with them yet."}</p>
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
          <DealerPages
            // Another question is another list: from its first page.
            key={`${part.label ?? "all"} ${stage} ${only}`}
            label={part.label}
            lead={part.lead}
            rows={part.rows}
            openId={openId}
            onLeave={() => openDealer(null)}
            line={(d) => (
              <DealerRow
                key={d.id}
                dealer={d}
                now={now}
                today={today}
                open={openId === d.id}
                disabled={disabled || offline}
                onOpen={() => openDealer(openId === d.id ? null : d.id)}
                onToggle={onToggle}
                onName={onName}
                help={help}
                startFor={desk?.startFor(d.id)}
                onStarted={offline ? undefined : onStarted}
                onQuoted={onQuoted}
                onRecorded={() => (!navigator.onLine ? setHeldAt(syncedAt ?? null) : desk ? desk.reload() : setStamp((n) => n + 1))}
                onBooked={(item) => (desk ? desk.reload() : setAgenda((list) => [...list, item]))}
                footer={desk?.footer(d)}
                owner={desk?.ownerOf?.(d) ?? null}
                unread={isNew(d)}
                lead={part.lead}
                onSeen={() => d.comment && setSeen((m) => new Map(m).set(d.id, d.comment!.id))}
              />
            )}
          />
        ))
      )}
    </>
  );
}

/** One part of the list, a page at a time: a team has hundreds (Andre, 2026-12-31). */
function DealerPages({
  label,
  lead,
  rows,
  openId,
  onLeave,
  line,
}: {
  label: string | null;
  lead: boolean;
  rows: readonly DealerRowData[];
  openId: string | null;
  /** The page is turned with a dealer open on it. */
  onLeave: () => void;
  line: (d: DealerRowData) => ReactNode;
}) {
  const size = usePageSize(20, 10);
  const [page, setPage] = useState(0);
  const top = useRef<HTMLElement>(null);
  // An open dealer keeps its page on the screen, wherever its work moves it.
  const at = rows.findIndex((d) => d.id === openId);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const here = at >= 0 ? Math.floor(at / size) : Math.min(page, pages - 1);
  // Closed, one stays where one was reading.
  if (at >= 0 && here !== page) setPage(here);
  const shown = rows.slice(here * size, (here + 1) * size);
  return (
    <section className="drows-part" ref={top}>
      {label && (
        <h2 className="drows-head">
          <span className={lead ? "hl" : undefined}>{label}</span> <span className="chip-count">{rows.length}</span>
        </h2>
      )}
      <ul className="drows" aria-label={label ?? "My dealers"}>
        {shown.map(line)}
      </ul>
      {pages > 1 && (
        <Pager
          className="dw-pager"
          page={here}
          pages={pages}
          from={here * size}
          shown={shown.length}
          total={rows.length}
          onPage={(next) => {
            if (at >= 0) onLeave();
            setPage(next);
            top.current?.scrollIntoView({ block: "start" });
          }}
        />
      )}
    </section>
  );
}
