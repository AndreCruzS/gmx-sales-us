"use client";

// A DEALER'S PAGE, from the drawing of 2026-12-29 (Bianca, same day, of the
// list that opens it: "o que que isso daqui me ajuda? Nada"). In the order it is
// read: where the dealer stands, what to do next, everything that happened, and
// beside it who there is to talk to, who supplies them and the quotes. What is
// missing is said, never left out. Everything opens over the page.
//
// Stage, "stopped" and what to do next are the rep's Home's own (lib/openings),
// so no two pages disagree about a dealer.
//
// DISPLAY WALLS: the project's step is for admins who are in the module, until
// Gabriela says what the reps may see (meeting of 2026-12-29). Everybody reads
// what the account itself says: a display on the floor or none.

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { AccountOwner } from "@/components/account-owner";
import { DealStageSheet } from "@/components/deal-stage-sheet";
import { useOffline } from "@/components/offline-provider";
import { useDealerActs } from "@/components/openings/dealer-acts";
import { NextMoves } from "@/components/openings/next-moves";
import { StageBoard } from "@/components/openings/stage-board";
import { OpeningCard } from "@/components/openings/opening-card";
import { useOpeningBoard } from "@/components/openings/use-opening-board";
import { SidePanel } from "@/components/side-panel";
import { bookRows } from "@/lib/accounts/book";
import { standingOf, wallBrief, type WallBrief, type WallRow } from "@/lib/accounts/standing";
import { timelineOf } from "@/lib/accounts/timeline";
import { humanize } from "@/lib/domain/enums";
import { isAdmin } from "@/lib/domain/roles";
import { displayAccountName } from "@/lib/format";
import { startCards } from "@/lib/openings/data";
import { onSaid } from "@/lib/voice/say-open";
import { dealerRows, fetchDealerReads, type DealerReads } from "@/lib/openings/dealer-list";
import { movesOf } from "@/lib/openings/next-moves";
import type { Booked } from "@/lib/openings/next-up";
import { STAGES } from "@/lib/openings/stages";
import { canWork, cardsOf, dealerProgress } from "@/lib/openings/view";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchStepDefs } from "@/lib/walls/data";
import { useWallAccess } from "@/lib/walls/use-wall-access";
import { AccountEditForm } from "./edit-form";
import { AccountNetwork } from "./network";
import { DealerPeople } from "./people";
import { Standing } from "./standing";
import { Timeline } from "./timeline";
import {
  usd,
  type Account,
  type Activity,
  type BuyingLine,
  type Contact,
  type EmailThread,
  type NextAction,
  type Note,
  type Opportunity,
  type Relationship,
  type SellIn,
} from "./types";

/** YYYY-MM-DD on the reader's own clock. */
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

interface Extra {
  reads: DealerReads;
  houses: ReadonlyMap<string, string>;
  kept: readonly { id: string; action: string; completed_at: string }[];
  /** Whose records the reader may read; absent for an admin, who reads all. */
  mine: ReadonlySet<string> | undefined;
  /** Active reps: only a rep can have the first 8 checks. */
  reps: ReadonlySet<string>;
  now: Date;
}

async function readExtra(accountId: string, me: string, admin: boolean): Promise<Extra> {
  const supabase = getSupabaseBrowserClient();
  const now = new Date();
  const [reads, kept, members] = await Promise.all([
    fetchDealerReads(supabase, isoDay(now), accountId),
    supabase
      .from("next_actions")
      .select("id, action, completed_at, priority, created_via")
      .eq("account_id", accountId)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(100),
    supabase.from("memberships").select("id, role, status"),
  ]);
  const ids = [...new Set((reads.purchases.get(accountId)?.byMonth ?? []).flatMap((m) => m.houses))];
  const houses = ids.length ? await supabase.from("accounts").select("id, name").in("id", ids) : { data: [] };
  return {
    reads,
    houses: new Map((houses.data ?? []).map((h) => [h.id, h.name] as const)),
    // One that was dropped was not done; the opening's own come with its cards.
    kept: ((kept.data ?? []) as { id: string; action: string; completed_at: string; priority: string | null; created_via: string | null }[]).filter(
      (k) => k.priority !== "ELIMINATE" && k.created_via !== "opening",
    ),
    mine: admin ? undefined : new Set([me, ...(members.data ?? []).map((m) => m.id)]),
    reps: new Set((members.data ?? []).filter((m) => m.role === "rep" && m.status === "active").map((m) => m.id)),
    now,
  };
}

/** The dealer's project; undefined for whoever may not see it, or while it is not known. */
function useDealerWall(accountId: string, allowed: boolean): WallBrief | null | undefined {
  const [wall, setWall] = useState<WallBrief | null | undefined>(undefined);
  useEffect(() => {
    if (!allowed) return;
    let gone = false;
    void (async () => {
      const [rows, defs] = await Promise.all([
        getSupabaseBrowserClient()
          .from("walls")
          .select("id, code, created_at, completed_at, steps:wall_steps(step_no, status)")
          .eq("account_id", accountId)
          .is("archived_at", null),
        fetchStepDefs(),
      ]);
      if (gone || rows.error) return;
      setWall(wallBrief(rows.data as unknown as WallRow[], new Map(defs.map((d) => [d.step_no, d.name] as const))));
    })().catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [accountId, allowed]);
  return allowed ? wall : undefined;
}

export function DealerView({
  account,
  parentName,
  offline,
  contacts,
  activities,
  notes,
  buying,
  actions,
  opportunities,
  relationships,
  threads,
  sellIn,
  reload,
  onAccount,
  onContact,
  onLinked,
  onNote,
  onBooked,
  mayRemove,
  onRemove,
  removeError,
}: {
  account: Account;
  parentName: string | null;
  offline: boolean;
  contacts: readonly Contact[];
  activities: readonly Activity[];
  notes: readonly Note[];
  buying: readonly BuyingLine[];
  actions: readonly NextAction[];
  opportunities: readonly Opportunity[];
  relationships: readonly Relationship[];
  threads: readonly EmailThread[];
  sellIn: SellIn | null;
  /** Reads the account again. */
  reload: () => Promise<void>;
  onAccount: (next: Account) => void;
  onContact: (c: Contact) => void;
  onLinked: (r: Relationship) => void;
  /** Saves a note; resolves with why not, or null. */
  onNote: (body: string) => Promise<string | null>;
  onBooked: (item: Booked) => void;
  mayRemove: (lineId: string) => boolean;
  onRemove: (lineId: string) => Promise<void>;
  removeError: string | null;
}) {
  const { profile } = useOffline();
  const { id } = account;
  const role = profile?.role ?? null;
  const me = profile?.membershipId ?? "";
  const admin = isAdmin(role);

  const board = useOpeningBoard(offline ? null : { accountId: id });
  const opening = board.dealers?.[0] ?? null;
  const access = useWallAccess();
  const wall = useDealerWall(id, admin && access?.member === true && !offline);

  const [extra, setExtra] = useState<Extra | null>(null);
  const [failed, setFailed] = useState(false);
  const [stamp, setStamp] = useState(0);
  // Written down with no signal: it is on the device, and counts later.
  const [held, setHeld] = useState(false);
  const [editing, setEditing] = useState(false);
  const [noting, setNoting] = useState(false);
  const [checks, setChecks] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [staging, setStaging] = useState<Opportunity | null>(null);
  const checksId = useId();

  useEffect(() => {
    if (offline || !me) return;
    let gone = false;
    readExtra(id, me, admin).then(
      (next) => {
        if (gone) return;
        setExtra(next);
        setFailed(false);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [id, me, admin, offline, stamp]);

  // What was held goes out by itself when the signal returns; read it then.
  useEffect(() => {
    if (!held) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      timer = setTimeout(() => {
        setHeld(false);
        setStamp((n) => n + 1);
        void reload();
      }, 3000);
    };
    window.addEventListener("online", again);
    return () => {
      window.removeEventListener("online", again);
      clearTimeout(timer);
    };
  }, [held, reload]);

  const refresh = useCallback(() => {
    if (!navigator.onLine) {
      setHeld(true);
      return;
    }
    setHeld(false);
    setStamp((n) => n + 1);
    void reload();
    void board.reload();
  }, [reload, board]);

  // Something said over this page was written: it is read again.
  useEffect(() => onSaid(refresh), [refresh]);

  const { act, panels } = useDealerActs({ dealer: account, onBooked, onQuoted: refresh, onRecorded: refresh });

  const booked = useMemo<Booked[]>(() => {
    const own = new Set(opening?.items.flatMap((i) => (i.task ? [i.task.id] : [])) ?? []);
    return actions
      .filter((a) => a.created_via !== "opening" && !own.has(a.id))
      .map((a) => ({ id: a.id, action: a.action, due_date: a.due_date, due_time: a.due_time ?? null, account_id: id, completed_at: null, owner_id: null, kind: a.kind ?? null }))
      .sort((a, b) => `${a.due_date} ${a.due_time ?? "99"}`.localeCompare(`${b.due_date} ${b.due_time ?? "99"}`));
  }, [actions, opening, id]);

  const quotes = useMemo(
    () => opportunities.flatMap((o) => (o.created_at ? [{ account_id: id, created_at: o.created_at, updated_at: o.updated_at }] : [])),
    [opportunities, id],
  );
  const openingReady = board.dealers !== null || board.loadError !== null;
  const dealer = useMemo(() => {
    if (!extra || !openingReady) return null;
    const own = { openings: opening ? [opening] : [], quotes };
    const row = dealerRows(extra.reads, { ...own, agenda: booked }, null, extra.now).find((d) => d.id === id);
    const line = bookRows(extra.reads, { ...own, tiers: new Map(), mine: extra.mine }, extra.now).find((d) => d.id === id);
    return row && line ? { row, line } : null;
  }, [extra, openingReady, opening, quotes, booked, id]);

  const events = useMemo(
    () =>
      timelineOf({
        activities,
        notes,
        buying,
        quotes: opportunities.map((o) => ({ ...o, value: o.estimated_revenue ? usd(Number(o.estimated_revenue)) : null })),
        kept: extra?.kept ?? [],
        emails: threads,
        months: extra?.reads.purchases.get(id)?.byMonth ?? [],
        houses: extra?.houses ?? new Map(),
        opening,
        wall,
      }),
    [activities, notes, buying, opportunities, extra, threads, opening, wall, id],
  );

  const now = extra?.now ?? board.now ?? null;
  const row = dealer?.row ?? null;
  const today = isoDay(now ?? new Date());
  const late = booked.filter((b) => b.due_date < today).length;
  const moves = (row && now ? movesOf(row, row.facts, { all: booked.length, late }, now) : []).map((m) =>
    // Its wall is already being made: there is nothing to talk them into.
    m.key === "display" && wall?.step ? { ...m, fact: `${wall.code}, step ${wall.step.no} of ${wall.total}`, act: null, now: false } : m,
  );
  const connecting = row?.stage === "OPENING";
  const mayWork = opening !== null && canWork(opening, role, me || null);
  const progress = opening ? dealerProgress(opening) : null;

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      // A rep starts them for himself; an admin for the rep who has the dealer,
      // or with no rep yet when whoever has it is not one.
      const forRep = admin && account.owner_id && extra?.reps.has(account.owner_id) ? account.owner_id : undefined;
      await startCards(getSupabaseBrowserClient(), id, forRep);
      setChecks(true);
      refresh();
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "The checks could not be started");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="acct pt-1">
      <header className="acct-head">
        {editing ? (
          <AccountEditForm
            account={account}
            onCancel={() => setEditing(false)}
            onSaved={(next) => {
              onAccount(next);
              setEditing(false);
            }}
          />
        ) : (
          <div className="acct-who">
            <h1 className="acct-name">
              {displayAccountName(account.name)}
              {row?.atRisk && <span className="stage-tag" data-mark="risk">At risk</span>}
              {row?.high && <span className="stage-tag" data-mark="high">High priority</span>}
              {account.strategic_importance === "STRATEGIC" && <span className="stage-tag" data-mark="high">Strategic</span>}
            </h1>
            <p className="acct-where">
              {[humanize(account.account_type), [account.city, account.state].filter(Boolean).join(", "), account.relationship_status ? humanize(account.relationship_status) : ""]
                .filter(Boolean)
                .join(" · ")}
              {parentName && (
                <>
                  {" · "}
                  <Link href={`/accounts/${account.parent_account_id}`}>{`Part of ${displayAccountName(parentName)}`}</Link>
                </>
              )}
              {account.updated_at && (
                <button type="button" onClick={() => setEditing(true)}>
                  Edit
                </button>
              )}
            </p>
            <AccountOwner account={account} me={profile?.membershipId ?? null} admin={admin} onGiven={async () => refresh()} />
          </div>
        )}
        <div className="acct-do">
          <button type="button" className="btn-primary act-btn" onClick={() => act({ label: "Plan a visit", visit: null })}>
            Plan a visit
          </button>
          <Link href={`/say?account=${id}`} className="btn-secondary act-btn">
            Log a visit
          </Link>
          <button type="button" className="btn-secondary act-btn" onClick={() => act({ label: "Create a quote", quote: true })}>
            Create a quote
          </button>
          <button type="button" className="btn-secondary act-btn" onClick={() => act({ label: "Record an order", order: true })}>
            Record an order
          </button>
          <button type="button" className="btn-secondary act-btn" onClick={() => act({ label: "Check the stock", stock: true })}>
            Check the stock
          </button>
          <button type="button" className="btn-secondary act-btn" onClick={() => setNoting(true)}>
            Add a note
          </button>
        </div>
      </header>

      {offline && <p className="t-sub">Offline: this is what the device holds. Stage, orders and quotes need a signal.</p>}
      {held && (
        <p className="t-sub" role="status">
          Saved on this device. It counts as soon as there is a signal.
        </p>
      )}
      {failed && !extra && (
        <p className="op-alert" role="alert">
          Where this dealer stands could not be read. Try again in a moment.
        </p>
      )}
      {(board.tickError ?? startError ?? removeError) && (
        <p className="op-alert" role="alert">
          {board.tickError ?? startError ?? removeError}
        </p>
      )}

      {dealer && now ? (
        <Standing figures={standingOf(dealer.line, dealer.row, now, wall)} stage={dealer.row.stage} />
      ) : (
        !offline && !failed && <span className="skel" style={{ width: "100%", height: 92 }} aria-busy="true" />
      )}

      {(row || booked.length > 0) && (
        <section className="acct-next">
          {/* Develop and Retain say it all in their columns (Andre, 2026-12-30). */}
          {(!row || connecting) && (
            <NextMoves
              stage={row ? STAGES.find((s) => s.key === row.stage)!.label : null}
              moves={moves}
              booked={booked}
              today={today}
              onAct={act}
              onCancelled={refresh}
              onChecks={connecting && opening && !checks ? () => setChecks(true) : undefined}
            />
          )}
          <div className="drow-actions">
            <button type="button" className="btn-secondary act-btn" onClick={() => act({ label: "Add a next step", nextStep: "" })}>
              Add a next step
            </button>
            {connecting && !opening && openingReady && !board.loadError && (
              <button type="button" className="btn-primary act-btn" disabled={starting} onClick={() => void start()}>
                {starting ? "Starting…" : "Start the first 8 checks"}
              </button>
            )}
            {progress && (
              <button type="button" className="btn-secondary act-btn" aria-expanded={checks} aria-controls={checksId} onClick={() => setChecks((c) => !c)}>
                {checks ? "Hide the first 8 checks" : `The first ${progress.total} checks, ${progress.done} done`}
              </button>
            )}
          </div>
          {row && row.stage !== "OPENING" && now && (
            <StageBoard
              dealer={account}
              now={now}
              disabled={offline}
              mine={!admin}
              stage={row.stage}
              facts={row.facts}
              stamp={`${stamp} ${booked.map((b) => b.id).join()} ${opportunities.map((o) => `${o.id}${o.stage}`).join()}`}
              onAct={act}
              onChanged={refresh}
            />
          )}
          {checks && opening && now && (
            <div className="drow-cards" id={checksId}>
              {cardsOf(opening, now, !connecting).map((card) => (
                <OpeningCard
                  key={card.key}
                  card={card}
                  dealer={opening}
                  now={now}
                  disabled={!mayWork || !board.online}
                  pending={!connecting}
                  onToggle={(itemId, done) => void board.toggle(itemId, done)}
                  onSetDate={board.setDate}
                  onName={async (itemId, person) => {
                    const refused = await board.name(itemId, person);
                    if (refused === null) void reload();
                    return refused;
                  }}
                  help={opening.owner_id === me ? board.help : undefined}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="acct-body">
        <DealerPeople
          account={account}
          contacts={contacts}
          offline={offline}
          onSaved={(c) => {
            onContact(c);
            refresh();
          }}
        />
        <Timeline events={events} offline={offline} now={now ?? new Date()} onAddNote={() => setNoting(true)} mayRemove={mayRemove} onRemove={(line) => void onRemove(line).then(refresh)} />
        <div className="acct-side">
          <AccountNetwork account={account} relationships={relationships} dealer offline={offline} onLinked={onLinked} />
          <section>
            <div className="section-head">
              <h2 className="t-section">Quotes</h2>
              <Link href={`/accounts/${id}/new-deal`} className="t-action">
                New deal
              </Link>
            </div>
            {opportunities.length === 0 ? (
              <p className="acct-missing">{offline ? "Quotes need a signal." : "None yet."}</p>
            ) : (
              <ul className="acct-quotes">
                {opportunities.map((o) => (
                  <li key={o.id}>
                    <strong>{o.name}</strong>
                    {/* Opens the stage sheet: the word is the door to moving the quote on. */}
                    <button type="button" className="tag" onClick={() => setStaging(o)}>
                      {humanize(o.stage)}
                    </button>
                    <span className="t-sub">
                      {[o.estimated_revenue ? usd(Number(o.estimated_revenue)) : "No value set", o.current_status].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {sellIn && sellIn.count > 0 && (
            <section>
              <div className="section-head">
                <h2 className="t-section">Orders from GMX</h2>
                <Link href={`/orders?account=${id}`} className="t-action">
                  All of them
                </Link>
              </div>
              <p className="t-sub">
                {`${sellIn.count} ${sellIn.count === 1 ? "order" : "orders"} · ${usd(sellIn.value)} · ${sellIn.open > 0 ? `${sellIn.open} still moving` : "none open"}`}
              </p>
            </section>
          )}
        </div>
      </div>

      {panels}
      {noting && <NotePanel name={displayAccountName(account.name)} onSave={onNote} onClose={() => setNoting(false)} />}
      {staging && (
        <DealStageSheet
          opportunity={staging}
          hasOpenAction={actions.some((a) => a.opportunity_id === staging.id)}
          onClose={() => {
            setStaging(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function NotePanel({ name, onSave, onClose }: { name: string; onSave: (body: string) => Promise<string | null>; onClose: () => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <SidePanel title="Add a note" crumb={name} onClose={onClose}>
      <form
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError(null);
          void onSave(body).then((why) => {
            setBusy(false);
            if (why === null) onClose();
            else setError(why);
          });
        }}
      >
        <label className="rec-field">
          <span>What happened, or what was decided</span>
          <textarea className="field" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        {error && (
          <p className="op-alert" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save the note"}
        </button>
      </form>
    </SidePanel>
  );
}
