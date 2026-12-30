"use client";

// THE CARDS SCREEN — the account-opening cards and "Quotes on the platform".
// Drawn on /reps for everybody and, since 2026-12-08 (Andre), as the Home of a
// rep and of a support member (`home`): the same reads, so what a person may
// see is decided by the same functions in both places. (Meeting of
// 2026-12-04: the page is rebuilt around Bianca's "After a PK" SOP; only the
// quote scoreboard stays from what was here before).
//
// After a PK at a dealer, three cards of checks open for that dealer and the
// rep works them down. The desk reads the team the way it always has — a row
// of words, "Everyone" first — and under each word the cards of that rep:
//   · Everyone   — one summary row per rep; a row opens that rep.
//   · a rep      — their totals line, their board, then their quotes.
//   · No rep yet — the dealers nobody owns, each with "Give to…"; on a rep's
//     board an admin or a manager has "Move to…" under each dealer.
// A rep lands on "My dealers": their own board (one dealer at a time on the
// phone), then their own quotes.
//
// WHO MAY TICK (and set a date): the opening's owner, an admin or a manager,
// and a support member on the boards of the reps they support (Andre,
// 2026-12-08). Support does not start cards or move dealers.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ChipOption } from "@/components/chip-select";
import { GiveTo } from "@/components/openings/give-to";
import { HelpList } from "@/components/openings/help-list";
import { MyDealers } from "@/components/openings/my-dealers";
import { OpeningBoard } from "@/components/openings/opening-board";
import { OpeningPhone } from "@/components/openings/opening-phone";
import { OpeningSummary } from "@/components/openings/opening-summary";
import { StartCards } from "@/components/openings/start-cards";
import { useTeam } from "@/components/openings/use-team";
import { useOpeningBoard, type BoardQuery } from "@/components/openings/use-opening-board";
import { useOffline } from "@/components/offline-provider";
import { QuoteBrief, QuoteScoreboard, type WinDetail } from "@/components/quote-scoreboard";
import { manages } from "@/lib/domain/roles";
import {
  oppsAt,
  quoteProduct,
  quoteSummary,
  type QuoteLine,
  type SummaryEvent,
} from "@/lib/domain/quote-summary";
import { answerHelp, fetchSummary, sendHelpMail, takeHelp, type PersonInput } from "@/lib/openings/data";
import { ownersBeside } from "@/lib/openings/team";
import { refreshHelp, useOpenHelp } from "@/lib/openings/use-help";
import type { BoardDealer, OpeningSummary as Summary } from "@/lib/openings/types";
import { NO_REP_PICK, boardScope, canWork, headLinks, totals } from "@/lib/openings/view";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getOfflineLayer } from "@/lib/offline";
import { fetchAllPages } from "@/lib/supabase/page";

const LEGEND = "Auto = read from contacts · untick it if it is wrong";
const EMPTY = "Cards appear here after a PK at a dealer.";

/** The row of words, read from the rep scorecard as it always was. */
interface RepRow {
  membership_id: string;
  rep_name: string;
}

interface QuoteRow {
  id: string;
  name: string;
  stage: string;
  estimated_revenue: number | null;
  expected_close_date: string | null;
  updated_at: string | null;
  created_at: string;
  owner_id: string;
  primary_account_id: string;
  product: string | null;
  estimated_quantity: number | null;
  quantity_unit: string | null;
  current_status: string | null;
  account: { name: string } | null;
}

const NO_REP = NO_REP_PICK;
const EVERYONE: BoardQuery = { everyone: true };

/** Whose cards are being read. `undefined` means nobody has chosen yet, so the
 *  default below still applies; `null` is the deliberate choice of everyone,
 *  which is a different thing and must survive a reload. */
type Pick = string | null | undefined;

const WIDE = "(min-width: 768px)";

function subscribeWide(onChange: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Phone first: false on the server and below 768px. */
function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

export function OpeningsScreen({ home = false }: { home?: boolean }) {
  const { profile, status } = useOffline();
  const role = profile?.role ?? null;
  const desk = manages(role) || role === "support";
  // A rep's Home reads all their dealers, in three groups (my-dealers.tsx).
  const mine = home && !desk;
  // Whoever runs the team reads what a rep's Home shows, for one of them or for
  // everybody (Andre, 2026-12-30); a support member keeps the boards.
  const runs = manages(role) && !home;
  const me = profile?.membershipId ?? null;

  const [reps, setReps] = useState<RepRow[]>([]);
  // The ids of the active reps: only a rep owns an opening, so these are the
  // names "Give to…" and "Start the cards" offer (the scorecard also lists
  // managers).
  const [repIds, setRepIds] = useState<string[]>([]);
  // EVERY deal, not only the open ones: the scoreboard reads the won and the
  // lost too.
  const [deals, setDeals] = useState<QuoteRow[]>([]);
  const [stageEvents, setStageEvents] = useState<SummaryEvent[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  // Stamped when the data lands, never read during a render.
  const [todayIso, setTodayIso] = useState("");
  const [pick, setPick] = useState<Pick>(undefined);
  const [starting, setStarting] = useState(false);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The row of words or the names Give to offers could not be read: said out
  // loud, never drawn as an empty row or an empty list.
  const [rosterError, setRosterError] = useState<string | null>(null);

  const readSummary = useCallback(async () => {
    try {
      setSummary(await fetchSummary(getSupabaseBrowserClient()));
      setSummaryError(null);
    } catch (e) {
      setSummaryError(e instanceof Error ? e.message : "The cards could not be read");
    }
  }, []);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const [sc, qt, se, qi, mr] = await Promise.all([
      supabase
        .from("dashboard_rep_scorecard")
        .select("membership_id, rep_name")
        .order("rep_name"),
      // THE QUOTES. The embed names its constraint because opportunities
      // reaches accounts by half a dozen columns.
      supabase
        .from("opportunities")
        .select(
          "id, name, stage, estimated_revenue, expected_close_date, updated_at, created_at, owner_id, primary_account_id, product, estimated_quantity, quantity_unit, current_status, account:accounts!opportunities_primary_account_id_fkey(name)",
        )
        .limit(1000),
      // THE DAY EACH DEAL MOVED — when it was priced, when it was won.
      fetchAllPages<SummaryEvent>((from, to) =>
        supabase
          .from("opportunity_stage_events")
          .select("opportunity_id, to_stage, occurred_at")
          .order("occurred_at")
          .range(from, to),
      ).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: [] as SummaryEvent[], error }),
      ),
      // WHAT EACH QUOTE IS FOR, when the app's quote flow wrote it: its
      // survey lines. A quote the agent wrote carries it on the deal itself.
      fetchAllPages<QuoteLine & { opportunity_id: string }>((from, to) =>
        supabase
          .from("quote_items")
          .select("opportunity_id, description, species, nominal_size, lf")
          .order("created_at")
          .range(from, to),
      ).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: [] as (QuoteLine & { opportunity_id: string })[], error }),
      ),
      supabase.from("memberships").select("id").eq("role", "rep").eq("status", "active"),
      // The summary is the desk's (Everyone, and the count beside No rep
      // yet); a rep's own view never shows it, so it is not read for them.
      desk ? readSummary() : null,
    ]);
    setReps(sc.error ? [] : ((sc.data as unknown as RepRow[]) ?? []));
    setRepIds(mr.error ? [] : ((mr.data as { id: string }[] | null) ?? []).map((m) => m.id));
    setRosterError(
      sc.error || mr.error ? "The list of reps could not be read. Try again in a moment." : null,
    );
    const lines = new Map<string, QuoteLine[]>();
    for (const l of qi.error ? [] : qi.data) {
      const list = lines.get(l.opportunity_id) ?? [];
      list.push(l);
      lines.set(l.opportunity_id, list);
    }
    setDeals(
      (qt.error ? [] : ((qt.data as unknown as QuoteRow[]) ?? [])).map((d) => {
        const p = quoteProduct(d, lines.get(d.id) ?? []);
        return { ...d, product: p.product, estimated_quantity: p.quantity, quantity_unit: p.unit };
      }),
    );
    setStageEvents(se.error ? [] : se.data);
    setTodayIso(isoToday());
    setLoadedAt(Date.now());
  }, [readSummary, desk]);

  // Every attempt must CONCLUDE: this board is network-only, so "no signal" is
  // a state it has to be able to say out loud rather than draw as zeros.
  const attempt = useCallback(async () => {
    setLoadFailed(false);
    try {
      await load();
    } catch {
      setLoadFailed(true);
    }
  }, [load]);

  useEffect(() => {
    if (!profile) return;
    const timer = setTimeout(() => void attempt(), 0);
    return () => clearTimeout(timer);
  }, [profile, attempt, status.lastPulledAt]);

  // A REP LANDS ON THEMSELVES, because for them "the team" is not the
  // question. DERIVED, not set from an effect: an effect that preselects has
  // to remember whether it already ran, and that memory is the bug — a reload
  // would undo a manager's "Everyone" the moment the roster came back. So
  // `undefined` means unchosen and reads this default; any real choice, "all"
  // included, overrides it and stays.
  const myDefault = useMemo(() => {
    if (!profile || manages(profile.role)) return null;
    return reps.some((r) => r.membership_id === profile.membershipId)
      ? profile.membershipId
      : null;
  }, [profile, reps]);
  // "No rep yet" lives only as long as its word: once Give to hands over the
  // last ownerless dealer the word goes, and the page goes back to Everyone
  // (adjusted while rendering, the way React asks for state that follows
  // other state, rather than in an effect).
  if (pick === NO_REP && summary !== null && summary.unassigned === 0) {
    setPick(null);
    setStarting(false);
  }
  /** A word pressed: whose cards, and "Start the cards" closes, so a panel
   *  opened for one rep is not left open over another's board. */
  const choose = useCallback((p: Pick) => {
    setPick(p);
    setStarting(false);
  }, []);
  // Whose board is asked for is decided in one place (lib/openings/view), so
  // that a rep's screen can never ask for somebody else's.
  const scope = boardScope(role, pick, myDefault);
  const at = scope.at;
  const noRep = at === NO_REP;
  // The membership the quotes and the board are read for (null: everyone).
  const who = noRep ? null : at;

  const chosen = useMemo(
    () => (who ? reps.find((r) => r.membership_id === who) ?? null : null),
    [reps, who],
  );

  // ── THE CARDS ─────────────────────────────────────────────────────────────
  // A rep's own board; on the desk the board of the word pressed, none under
  // "Everyone" (that is the summary).
  const hasProfile = profile !== null;
  const query = useMemo<BoardQuery | null>(
    () => (hasProfile ? (boardScope(role, pick, myDefault).query ?? (runs ? EVERYONE : null)) : null),
    [hasProfile, role, pick, myDefault, runs],
  );
  const board = useOpeningBoard(query);

  const { reload, toggle, setDate, name } = board;
  const refresh = useCallback(() => {
    void reload();
    if (desk) void readSummary();
  }, [reload, readSummary, desk]);
  const onToggle = useCallback(
    (itemId: string, done: boolean) => {
      void toggle(itemId, done).then(() => {
        if (desk) void readSummary();
      });
    },
    [toggle, readSummary, desk],
  );
  // A date can make an item late or not: the desk's summary is read again.
  const onSetDate = useCallback(
    async (itemId: string, date: string, time: string | null) => {
      const ok = await setDate(itemId, date, time);
      if (ok && desk) void readSummary();
      return ok;
    },
    [setDate, readSummary, desk],
  );

  // What was just saved is still in the outbox: sent and pulled first, then
  // the figures are read, so the rep sees it land.
  const onQuoted = useCallback(() => {
    const { sync } = getOfflineLayer();
    void sync
      .drain()
      .then(() => sync.pull())
      .catch(() => undefined)
      .then(() => attempt());
  }, [attempt]);

  // Naming somebody ticks a step: the desk's summary is read again.
  const onName = useCallback(
    async (itemId: string, person: PersonInput) => {
      const refused = await name(itemId, person);
      if (refused === null && desk) void readSummary();
      return refused;
    },
    [name, readSummary, desk],
  );

  // ── WHO NEEDS HELP — asked on a step by a rep, answered here ──────────────
  const requests = useOpenHelp(manages(role) ? me : null);
  const [helpNote, setHelpNote] = useState<string | null>(null);
  const [helpAt, setHelpAt] = useState<Date | null>(null);
  useEffect(() => {
    if (requests === null) return;
    const timer = setTimeout(() => setHelpAt(new Date()), 0);
    return () => clearTimeout(timer);
  }, [requests]);
  const onHelp = useCallback(
    async (act: () => Promise<void>): Promise<string | null> => {
      setHelpNote(null);
      try {
        await act();
      } catch (e) {
        return e instanceof Error ? e.message : "It was not saved";
      }
      await Promise.all([refreshHelp(), reload()]);
      return null;
    },
    [reload],
  );
  const onTakeHelp = useCallback(
    (id: string) => onHelp(() => takeHelp(getSupabaseBrowserClient(), id)),
    [onHelp],
  );
  const onAnswerHelp = useCallback(
    (id: string, answer: string) =>
      onHelp(async () => {
        await answerHelp(getSupabaseBrowserClient(), id, answer);
        void sendHelpMail(id, "answered").then((why) => {
          if (why) setHelpNote(`The answer is on the step, but the e-mail to the rep did not go: ${why}`);
        });
      }),
    [onHelp],
  );

  const repOptions = useMemo<ChipOption[]>(() => {
    const active = new Set(repIds);
    return reps
      .filter((r) => active.has(r.membership_id))
      .map((r) => ({ id: r.membership_id, label: r.rep_name }));
  }, [reps, repIds]);

  const canTick = useCallback(
    (d: BoardDealer) => canWork(d, role, me),
    [role, me],
  );
  const disabled = (board.dealers ?? []).some((d) => !canTick(d));
  // Support ticks and dates; it does not start cards or hand dealers over.
  const canStart = manages(role) || !desk;

  // ── THE SCOREBOARD (João, 2026-11-17) — the platform's quotes, read for
  // the scope the row of words set.
  const names = useMemo(
    () => new Map(reps.map((r) => [r.membership_id, r.rep_name] as const)),
    [reps],
  );
  const scoreboard = useMemo(
    () => quoteSummary(deals, stageEvents, who, todayIso),
    [deals, stageEvents, who, todayIso],
  );
  // The same figures as they stood 30 days before they were read.
  const scoreboardBefore = useMemo(
    () => quoteSummary(oppsAt(deals, stageEvents, new Date((loadedAt ?? 0) - 30 * 86_400_000)), stageEvents, who, todayIso),
    [deals, stageEvents, who, todayIso, loadedAt],
  );
  const winDetails = useMemo(() => {
    const m = new Map<string, WinDetail>();
    for (const d of deals) {
      if (d.stage !== "WON") continue;
      m.set(d.id, {
        name: d.name,
        account: d.account?.name ?? null,
        product: d.product,
        quantity: d.estimated_quantity,
        unit: d.quantity_unit,
        rep: names.get(d.owner_id) ?? null,
      });
    }
    return m;
  }, [deals, names]);

  const myQuotes = useMemo(
    () => deals
        .filter((d) => d.owner_id === me)
        .map((d) => ({ account_id: d.primary_account_id, created_at: d.created_at, updated_at: d.updated_at })),
    [deals, me],
  );

  // ── THE TEAM'S DEALERS ────────────────────────────────────────────────────
  const { team, failed: teamFailed, reload: reloadTeam } = useTeam(runs);
  const words = useMemo<RepRow[]>(
    () => [
      ...reps,
      ...(team ? ownersBeside(reps.map((r) => r.membership_id), team).map((p) => ({ membership_id: p.id, rep_name: p.name })) : []),
    ],
    [reps, team],
  );
  const theirQuotes = useMemo(
    () =>
      deals
        .filter((d) => who === null || d.owner_id === who)
        .map((d) => ({ account_id: d.primary_account_id, created_at: d.created_at, updated_at: d.updated_at })),
    [deals, who],
  );
  const owners = useMemo(() => new Map((team?.reads.accounts ?? []).map((a) => [a.id, a.owner_id] as const)), [team]);
  // What was just written is still on its way out: sent first, then all read again.
  const refreshTeam = useCallback(() => {
    const { sync } = getOfflineLayer();
    void sync
      .drain()
      .catch(() => undefined)
      .then(() => {
        reloadTeam();
        refresh();
      });
  }, [reloadTeam, refresh]);

  const wide = useWide();
  const unassigned = summary?.unassigned ?? 0;
  const heading = desk ? "Reps" : "My dealers";
  // The title, and the ways out of the screen.
  // The "?" beside the filters has the help, as on a rep's Home.
  const links = runs ? [] : headLinks(role, home);
  const head = (
    <div className={mine || runs ? "op-title" : undefined}>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{heading}</h1>
      {(mine || runs) && loadedAt !== null && <QuoteBrief summary={scoreboard} before={scoreboardBefore} />}
      {links.length > 0 && (
      <nav className="op-head-links" aria-label="More">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="t-action">
            {l.label}
          </Link>
        ))}
      </nav>
      )}
    </div>
  );

  // SHAPE WITHOUT VALUES — blocks where the figures will be, never a zero
  // standing in for an unknown.
  if (loadedAt === null && !loadFailed) {
    return (
      <div className="stack pt-2" aria-busy="true">
        <section>
          {head}
        </section>
        {desk && (
          <section>
            <div className="chip-row" aria-hidden="true">
              {[88, 120, 110, 112].map((w, i) => (
                <span key={i} className="skel" style={{ width: w, height: 36, borderRadius: 999 }} />
              ))}
            </div>
          </section>
        )}
        <section>
          <span className="skel" style={{ width: "100%", height: 220 }} />
        </section>
      </div>
    );
  }

  if (loadedAt === null) {
    return (
      <div className="stack pt-2">
        <section>
          {head}
          <p className="t-sub mt-1" style={{ maxWidth: "52ch" }}>
            The cards live on the server and this device can&rsquo;t reach it right now.
            Nothing is lost &mdash; anything you record still saves and syncs when
            you&rsquo;re back.
          </p>
        </section>
        <button type="button" onClick={() => void attempt()} className="btn-secondary w-full">
          Try again
        </button>
      </div>
    );
  }

  const dealers = board.dealers;

  const start = canStart && (
    <StartCards
      reps={manages(role) ? repOptions : undefined}
      onStarted={() => {
        setStarting(false);
        refresh();
      }}
    />
  );

  /** The cards area under the word pressed (or the rep's own). */
  function cards() {
    if (runs && !noRep) {
      if (teamFailed || board.loadError) {
        return (
          <p className="op-alert" role="alert">
            {board.loadError ?? "The dealers could not be read. Try again in a moment."}
          </p>
        );
      }
      if (!team || dealers === null || board.now === null) {
        return <span className="skel" style={{ width: "100%", height: 460 }} aria-busy="true" />;
      }
      return (
        <MyDealers
          key={at ?? "everyone"}
          dealers={dealers}
          now={board.now}
          disabled={disabled}
          offline={!board.online}
          error={board.tickError}
          onToggle={onToggle}
          onName={onName}
          me={at}
          quotes={theirQuotes}
          syncedAt={status.lastPulledAt}
          onStarted={refreshTeam}
          onQuoted={refreshTeam}
          desk={{
            reads: team.reads,
            agenda: team.agenda,
            reload: refreshTeam,
            startFor: (d) => {
              const owner = owners.get(d) ?? "";
              return repIds.includes(owner) ? owner : undefined;
            },
            ownerOf: at === null ? (d) => team.names.get(owners.get(d.id) ?? "") ?? null : undefined,
            footer: (d) =>
              d.opening && <GiveTo openingId={d.opening.opening_id} reps={repOptions} ownerId={d.opening.owner_id} onDone={refreshTeam} />,
          }}
        />
      );
    }
    // Under "Everyone": the summary, one row per rep.
    if (desk && at === null) {
      if (summaryError) {
        return (
          <p className="op-alert" role="alert">
            {summaryError}
          </p>
        );
      }
      if (!summary) return <span className="skel" style={{ width: "100%", height: 120 }} />;
      if (summary.reps.length === 0 && unassigned === 0) {
        return (
          <>
            <p className="t-sub">{EMPTY}</p>
            {start}
          </>
        );
      }
      return (
        <>
          {canStart && <StartLink open={starting} onToggle={() => setStarting((s) => !s)} />}
          {starting && start}
          <OpeningSummary summary={summary} onPick={(id) => choose(id)} />
        </>
      );
    }

    if (board.loadError && dealers === null) {
      return (
        <p className="op-alert" role="alert">
          {board.loadError}
        </p>
      );
    }
    if (dealers === null || board.now === null) {
      return <span className="skel" style={{ width: "100%", height: 220 }} />;
    }
    if (dealers.length === 0 && !mine) {
      return (
        <>
          {board.loadError && (
            <p className="op-alert" role="alert">
              {board.loadError}
            </p>
          )}
          <p className="t-sub">{EMPTY}</p>
          {start}
        </>
      );
    }

    const now = board.now;
    const boardProps = {
      now,
      disabled,
      offline: !board.online,
      error: board.tickError,
      onToggle,
      // The deadlines are the app's; a rep does not move them (2026-12-29).
      onSetDate: role === "rep" ? undefined : onSetDate,
      onName,
      // Whoever answers does not ask: admins and managers have the list above.
      help: manages(role) ? undefined : board.help,
      onNextStepAdded: refresh,
    };
    if (mine && me) {
      return (
        <>
          {board.loadError && (
            <p className="op-alert" role="alert">
              {board.loadError}
            </p>
          )}
          <MyDealers
            dealers={dealers}
            now={now}
            disabled={disabled}
            offline={!board.online}
            error={board.tickError}
            onToggle={onToggle}
            onName={onName}
            help={board.help}
            me={me}
            quotes={myQuotes}
            syncedAt={status.lastPulledAt}
            onStarted={refresh}
            onQuoted={onQuoted}
          />
        </>
      );
    }
    const sum = totals(dealers, now);
    // The desk, and a rep on a wide screen, read the board; a rep's phone
    // reads one dealer at a time.
    const asBoard = desk || wide;
    return (
      <>
        {desk && !noRep && (
          // The mockup's line: the figure, a bar of a readable length, the
          // counts beside it.
          <div className="op-totals">
            <span className="op-totals-pct">{`${sum.pct}%`}</span>
            <div className="op-bar op-totals-bar" aria-hidden="true">
              <span style={{ width: `${sum.pct}%` }} />
            </div>
            <p className="op-totals-line">
              {`${sum.done} of ${sum.total} checks · ${sum.opening} connecting · ${sum.opened} connected · ${sum.late} late`}
            </p>
          </div>
        )}
        {asBoard && (
          // The board's own head, as the mockup has it: the section's name
          // and, beside it, the legend.
          <div className="op-head">
            <h2 className="t-title">After the PK</h2>
            <span className="t-hint">{LEGEND}</span>
          </div>
        )}
        {canStart && <StartLink open={starting} onToggle={() => setStarting((s) => !s)} />}
        {starting && start}
        {board.loadError && (
          <p className="op-alert" role="alert">
            {board.loadError}
          </p>
        )}
        {!asBoard ? (
          <OpeningPhone dealers={dealers} {...boardProps} />
        ) : (
          <OpeningBoard
            dealers={dealers}
            {...boardProps}
            footer={
              // Under "No rep yet", Give to; on a rep's board, an admin or a
              // manager moves a dealer to another rep.
              noRep
                ? (d) => <GiveTo openingId={d.opening_id} reps={repOptions} onDone={refresh} />
                : manages(role)
                  ? (d) => (
                      <GiveTo
                        openingId={d.opening_id}
                        reps={repOptions}
                        ownerId={d.owner_id}
                        onDone={refresh}
                      />
                    )
                  : undefined
            }
          />
        )}
        {!asBoard && <p className="t-hint">{LEGEND}</p>}
      </>
    );
  }

  return (
    <div className="stack pt-2 reps-board">
      <section data-desk="hero" data-span="full">
        {head}
      </section>

      {!home && helpNote && (
        <section data-desk="help-note" data-span="full">
          <p className="op-alert" role="alert">
            {helpNote}
          </p>
        </section>
      )}
      {!home && requests !== null && requests.length > 0 && helpAt && (
        <section className="help-area" data-desk="help" data-span="full">
          <div className="op-head">
            <h2 className="t-title">
              Needs help <span className="chip-count">{requests.length}</span>
            </h2>
          </div>
          <HelpList requests={requests} now={helpAt} me={me} onTake={onTakeHelp} onAnswer={onAnswerHelp} />
        </section>
      )}

      {desk && (
        <section className="adapt sales-filters" data-desk="filters">
          <div className="chip-row" role="group" aria-label="Whose cards">
            <button
              type="button"
              className="chip"
              aria-pressed={at === null}
              onClick={() => choose(null)}
            >
              Everyone
            </button>
            {words.map((r) => (
              <button
                key={r.membership_id}
                type="button"
                className="chip"
                aria-pressed={r.membership_id === at}
                onClick={() => choose(r.membership_id)}
              >
                {r.rep_name}
              </button>
            ))}
            {manages(role) && unassigned > 0 && (
              <button
                type="button"
                className="chip"
                aria-pressed={noRep}
                onClick={() => choose(NO_REP)}
              >
                {`No rep yet (${unassigned})`}
              </button>
            )}
          </div>
        </section>
      )}

      <section className="op-area" data-desk="cards" data-span="full">
        {rosterError && (
          <p className="op-alert" role="alert">
            {rosterError}
          </p>
        )}
        {cards()}
      </section>

      {!noRep && (
        <QuoteScoreboard
          summary={scoreboard}
          details={winDetails}
          who={chosen?.rep_name ?? words.find((r) => r.membership_id === who)?.rep_name ?? null}
          span="full"
          briefed={mine || runs}
        />
      )}
    </div>
  );
}

/** The quiet way in to "Start the cards" when the board already has dealers. */
function StartLink({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="btn-quiet op-start-link"
      aria-expanded={open}
      onClick={onToggle}
    >
      {open ? "Close" : "Start the cards"}
    </button>
  );
}

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
