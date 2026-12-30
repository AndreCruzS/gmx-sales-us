"use client";

// The desk's agenda IS a calendar (Andre, 2026-09-01). The phone answers
// "what's next?" — a list in the order the day asks. The desk answers
// "how does the month look?" — and that question has had one shape for a
// thousand years: a month of days on a wall.
//
// This component owns its own reading: the phone's list deliberately loads
// only OPEN visits a fortnight out, but a month on the wall wants the whole
// month — done visits included, greyed with their tick, because a manager
// reading the month wants to see work that happened, not only work that
// hasn't. RLS scopes the rows manager-down, so the desk sees the team's
// month, not their own.
//
// Clicking a day opens it under the grid with the same row idiom the list
// uses — account link, objective tag, Done riding the LWW-guarded outbox.
//
// AND A WEEK (Andre, 2026-10-06): the Reps board opens on the team's week,
// with the month a click away — "a agenda semana do time, podendo ter a
// mensal". Same grid, seven cells instead of thirty-five, each tall enough
// to hold a working day. The board drives the rep filter from its own row of
// chips, so it passes `owner` and the rail stays off; the Agenda page keeps
// the rail, which is legend and filter in one.
//
// AND A PHONE (Andre, 2026-12-29: the rep sees the calendar on the phone, and a
// day with an appointment, tapped, shows it under the calendar). The same grid,
// small: a dot for each appointment instead of its name, and the day's panel
// brought into view. What the device holds shows at once, and is all there is
// with no signal: the open appointments.
//
// WHAT THIS WILL BECOME: the team's agenda is going to be one Google
// Calendar for the team — read here, and written to from here, once that
// integration lands. This grid is where those events will show, which is
// why it reads rows and knows nothing about where they came from beyond the
// one query below.

import { initialsOf } from "@/lib/format";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckIcon } from "@/components/icons";
import { CancelEvent } from "@/components/cancel-event";
import { useOffline } from "@/components/offline-provider";
import { isAdmin } from "@/lib/domain/roles";
import { humanize } from "@/lib/domain/enums";
import { AGENDA_KIND_FILTER, KIND_LABEL, formatTime, isAgendaKind, timeOrder } from "@/lib/domain/commitments";
import { getOfflineLayer } from "@/lib/offline";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ViaAgent } from "@/components/via-agent";

interface CalRow {
  id: string;
  action: string;
  due_date: string;
  completed_at: string | null;
  account_id: string | null;
  objective: string | null;
  kind?: string | null;
  due_time?: string | null;
  created_via?: "claude" | "muse" | null;
  owner_id: string | null;
  updated_at: string;
  accountName?: string;
}

// Eight categorical hues — the same palette the desk's map and bars speak.
// The hue is REINFORCEMENT, not the message: the initials carry the name
// (Andre, 2026-09-02 — "assim eu reconheço sem precisar decorar cores").
const REP_HUES = 8;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});
const DAY_SHORT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export type AgendaView = "week" | "month";

/** The Sunday of the week this UTC day falls in. */
function weekStart(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - d.getUTCDay()),
  );
}

/** "Oct 4 – 10, 2026", or "Sep 27 – Oct 3, 2026" when the week straddles. */
function weekLabel(start: Date): string {
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const a = DAY_SHORT.format(start);
  const b = sameMonth ? String(end.getUTCDate()) : DAY_SHORT.format(end);
  return `${a} – ${b}, ${end.getUTCFullYear()}`;
}
const DAY_LONG = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today on the reader's own clock: in the evening the UTC day is already tomorrow. */
function localToday(): string {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function AgendaCalendar({
  bump,
  onError,
  defaultView = "month",
  owner,
  extra,
  onPick,
  onCancelled,
}: {
  /** Increment to force a reload — the parent bumps it when a visit lands. */
  bump: number;
  onError: (message: string) => void;
  /** What the wall opens on. The Agenda page is a month; the Reps board a week. */
  defaultView?: AgendaView;
  /** A filter driven from outside (the board's chip row): `null` is everyone,
   *  a membership id is one rep. When given, the calendar's own rail is off —
   *  two filters for one thing would disagree. */
  owner?: string | null;
  /** Anything the host wants beside the navigation — a "Plan a visit". */
  extra?: React.ReactNode;
  /** Told which day is open under the grid, or null. */
  onPick?: (day: string | null) => void;
  /** Told which event was cancelled here. */
  onCancelled?: (id: string) => void;
}) {
  const [view, setView] = useState<AgendaView>(defaultView);
  const [anchor, setAnchor] = useState(() => {
    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    return defaultView === "week"
      ? weekStart(today)
      : new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  });
  const [rows, setRows] = useState<CalRow[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  function pick(day: string | null) {
    setPicked(day);
    onPick?.(day);
  }
  // The day opens under the grid: on a phone that can be below the fold.
  useEffect(() => {
    if (picked) panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [picked]);
  // The admin's wall is EVERYBODY's month (Andre, 2026-09-02): each visit
  // wears its rep's colour, and the rep rail above the grid filters by
  // FADING the rest — the chosen rep keeps full clarity, the others recede
  // but stay legible, because a manager filtering still reads the month.
  const [repNames, setRepNames] = useState<Map<string, string>>(new Map());
  const [assignableRoles, setAssignableRoles] = useState<Map<string, string>>(new Map());
  const [railFilter, setRailFilter] = useState<string | null>(null);
  // The host's filter wins when there is one; the rail is only for a wall
  // that stands on its own.
  const driven = owner !== undefined;
  const repFilter = driven ? owner : railFilter;
  const today = localToday();

  // The window on the wall: a month from its first day, or a week from its
  // Sunday. The anchor is always the first cell.
  const monthStart = iso(anchor);
  const monthEnd =
    view === "week"
      ? iso(new Date(anchor.getTime() + 6 * 86_400_000))
      : iso(new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)));

  // The window the server last answered for.
  const shownFor = useRef<string | null>(null);
  // The window being asked for: an answer about another one is late, and dropped.
  const askedFor = useRef("");
  const load = useCallback(async () => {
    const span = `${monthStart}..${monthEnd}`;
    askedFor.current = span;
    // First what this device holds (the open appointments), at once: with no
    // signal the client goes on trying for seconds before it gives up.
    if (shownFor.current !== span) {
      const { local } = getOfflineLayer();
      const [agenda, accounts] = await Promise.all([local.getAgenda(), local.getAccounts()]).catch(() => [[], []] as const);
      if (askedFor.current !== span) return;
      const names = new Map(accounts.map((a) => [a.id, a.name] as const));
      setRows(
        agenda
          .filter((a) => !a.completed_at && isAgendaKind(a.kind) && a.due_date >= monthStart && a.due_date <= monthEnd)
          .map((a) => ({
            ...a,
            owner_id: a.owner_id ?? null,
            created_via: null,
            accountName: a.account_id ? names.get(a.account_id) : undefined,
          })),
      );
    }
    try {
      const supabase = getSupabaseBrowserClient();
      const [na, sc] = await Promise.all([
        supabase
          .from("next_actions")
          .select(
            "id, action, due_date, due_time, completed_at, account_id, objective, kind, created_via, owner_id, updated_at, accounts!next_actions_account_id_fkey(name)",
          )
          .gte("due_date", monthStart)
          .lte("due_date", monthEnd)
          .or(AGENDA_KIND_FILTER)
          .order("due_date"),
        // Who each row belongs to, by name — memberships rather than the rep
        // scorecard, because the wall is EVERYBODY's: an admin who plans a
        // visit is on it too, and the scorecard view doesn't know admins.
        supabase
          .from("memberships")
          .select("id, role, users(full_name)")
          .eq("status", "active")
          // not the Display Walls people, who plan no visits
          .neq("role", "wall"),
      ]);
      if (na.error) throw new Error(na.error.message);
      if (askedFor.current !== span) return;
      setRows(
        (
          na.data as unknown as (CalRow & {
            accounts: { name: string } | null;
          })[]
        ).map((r) => ({ ...r, accountName: r.accounts?.name })),
      );
      if (!sc.error && sc.data) {
        const members = sc.data as unknown as {
          id: string;
          role: string;
          users: { full_name: string | null } | null;
        }[];
        setRepNames(new Map(members.map((r) => [r.id, r.users?.full_name ?? "—"])));
        setAssignableRoles(new Map(members.map((r) => [r.id, r.role])));
      }
      shownFor.current = span;
    } catch {
      // No signal: what the device holds is already on the wall.
    }
  }, [monthStart, monthEnd]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, bump]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalRow[]>();
    for (const r of rows) {
      const list = map.get(r.due_date);
      if (list) list.push(r);
      else map.set(r.due_date, [r]);
    }
    for (const list of map.values()) list.sort((a, b) => timeOrder(a.due_time, b.due_time));
    return map;
  }, [rows]);

  // The month's cells: leading and trailing paper so the weeks stay whole.
  // A week is its seven days and nothing else.
  const cells = useMemo(() => {
    if (view === "week") {
      const out: { date: string | null; day: number | null }[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(anchor.getTime() + i * 86_400_000);
        out.push({ date: iso(d), day: d.getUTCDate() });
      }
      return out;
    }
    const first = anchor.getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const out: { date: string | null; day: number | null }[] = [];
    for (let i = 0; i < first; i++) out.push({ date: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      out.push({
        date: iso(
          new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), d)),
        ),
        day: d,
      });
    }
    while (out.length % 7 !== 0) out.push({ date: null, day: null });
    return out;
  }, [anchor, view]);

  function move(steps: number) {
    pick(null);
    setAnchor((a) =>
      view === "week"
        ? new Date(a.getTime() + steps * 7 * 86_400_000)
        : new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + steps, 1)),
    );
  }

  function goToday() {
    pick(null);
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    setAnchor(
      view === "week"
        ? weekStart(d)
        : new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)),
    );
  }

  // Switching the view keeps the reader where they were: the week that holds
  // the first of the month on screen, or the month the week falls in.
  function switchView(next: AgendaView) {
    if (next === view) return;
    pick(null);
    setView(next);
    setAnchor((a) =>
      next === "week"
        ? weekStart(a.getTime() < Date.now() && iso(a).slice(0, 7) === today.slice(0, 7)
            ? new Date(`${today}T00:00:00Z`)
            : a)
        : new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1)),
    );
  }

  // How many rows a cell shows before it says "+N": a month cell is short,
  // a week cell is a working day.
  const cap = view === "week" ? 8 : 3;

  // HANDING A VISIT TO A REP (spec 2026-10-12): a visit born in Google is the
  // calendar owner's until somebody says whose it is. The owner changes
  // here, through the same outbox a completion takes; the rep label on the
  // Google event follows on the next sync. ADMINS only (review, 2026-10-12):
  // the update policy lets a manager hand a visit only within their own
  // chain and never back to an admin, so for them the list would promise
  // moves the server refuses. The names offered are the reps and the
  // admins — support staff do not carry visits.
  const { profile } = useOffline();
  const canAssign = isAdmin(profile?.role);
  const assignable = useMemo(
    () =>
      [...repNames.entries()]
        .filter(([id]) => assignableRoles.get(id) === "rep" || assignableRoles.get(id) === "admin")
        .sort((a, b) => a[1].localeCompare(b[1])),
    [repNames, assignableRoles],
  );

  async function assign(item: CalRow, ownerId: string) {
    if (ownerId === item.owner_id) return;
    try {
      const layer = getOfflineLayer();
      await layer.sync.enqueue({
        clientId: item.id,
        entityType: "next_action",
        op: "update",
        payload: { id: item.id, owner_id: ownerId },
        baseVersion: item.updated_at,
        blobRef: null,
      });
      setRows((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, owner_id: ownerId } : r)),
      );
      // Re-read once the write lands: the row's updated_at moved, and a
      // second change from this panel must carry the new version (D61).
      await layer.sync.drain();
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  }

  async function markDone(item: CalRow) {
    try {
      const layer = getOfflineLayer();
      await layer.sync.enqueue({
        clientId: item.id,
        entityType: "next_action",
        op: "update",
        payload: { id: item.id, completed_at: new Date().toISOString() },
        baseVersion: item.updated_at, // D61: stale completion → Review
        blobRef: null,
      });
      setRows((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, completed_at: new Date().toISOString() }
            : r,
        ),
      );
      void layer.sync.drain();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  }

  const pickedRows = picked ? (byDay.get(picked) ?? []) : [];

  // The reps ON THIS MONTH's wall, in a stable name order so a rep keeps
  // their colour from month to month as long as the roster holds. Colour by
  // roster position (not month position): Deonn is --cat-2 in August AND in
  // September, whether or not Anthony planned anything.
  const reps = useMemo(() => {
    const roster = [...repNames.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const hueOf = new Map(
      roster.map((r, i) => [r.id, `var(--cat-${(i % REP_HUES) + 1})`]),
    );
    const present = new Set(rows.map((r) => r.owner_id));
    return {
      hueOf,
      // The rail lists only reps with something on this month's wall — a
      // filter for someone with nothing to show would fade everything.
      rail: roster.filter((r) => present.has(r.id)),
    };
  }, [repNames, rows]);

  const dimmed = (ownerId: string | null) =>
    repFilter !== null && ownerId !== repFilter;

  return (
    <div className="agcal">
      <div className="agcal-head">
        <h2 className="t-section">
          {view === "week" ? weekLabel(anchor) : MONTH.format(anchor)}
        </h2>
        <div className="agcal-nav">
          {/* Week or month: the same wall, two distances from it. */}
          <span className="agcal-views" role="group" aria-label="Week or month">
            <button
              type="button"
              className="agcal-rep"
              aria-pressed={view === "week"}
              onClick={() => switchView("week")}
            >
              Week
            </button>
            <button
              type="button"
              className="agcal-rep"
              aria-pressed={view === "month"}
              onClick={() => switchView("month")}
            >
              Month
            </button>
          </span>
          <button
            type="button"
            className="btn-quiet"
            aria-label={view === "week" ? "Previous week" : "Previous month"}
            onClick={() => move(-1)}
          >
            ‹
          </button>
          <button type="button" className="btn-quiet" onClick={goToday}>
            Today
          </button>
          <button
            type="button"
            className="btn-quiet"
            aria-label={view === "week" ? "Next week" : "Next month"}
            onClick={() => move(1)}
          >
            ›
          </button>
          {extra}
        </div>
      </div>

      {/* The rep rail: legend and filter in one. Clicking a rep fades
          everyone else's visits to a murmur — clicking again, or the rep
          with the floor, gives the room back. Off when the host filters. */}
      {!driven && reps.rail.length > 1 && (
        <div className="agcal-reps" role="group" aria-label="Filter by rep">
          {reps.rail.map((r) => (
            <button
              key={r.id}
              type="button"
              className="agcal-rep"
              aria-pressed={repFilter === r.id}
              data-dim={dimmed(r.id) || undefined}
              onClick={() =>
                setRailFilter((f) => (f === r.id ? null : r.id))
              }
            >
              <i
                className="agcal-ini"
                style={{ "--rep-hue": reps.hueOf.get(r.id) } as React.CSSProperties}
                aria-hidden="true"
              >
                {initialsOf(r.name)}
              </i>
              {r.name}
            </button>
          ))}
        </div>
      )}

      <div className="agcal-grid card" data-view={view}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="agcal-wd">
            {w}
          </span>
        ))}
        {cells.map((c, i) =>
          c.date === null ? (
            <span key={`pad-${i}`} className="agcal-cell agcal-pad" />
          ) : (
            <button
              key={c.date}
              type="button"
              className="agcal-cell"
              data-today={c.date === today || undefined}
              data-has={byDay.has(c.date) || undefined}
              aria-pressed={picked === c.date}
              onClick={() => pick(picked === c.date ? null : c.date)}
            >
              <span className="agcal-day fig-sm">{c.day}</span>
              {/* The phone's cell: how many, and whether any is late. */}
              <span className="agcal-dots" aria-hidden="true">
                {(byDay.get(c.date) ?? []).slice(0, 3).map((r) => (
                  <i key={r.id} data-state={r.completed_at ? "done" : c.date! < today ? "overdue" : "open"} />
                ))}
              </span>
              <span className="sr-only">
                {byDay.has(c.date)
                  ? `, ${byDay.get(c.date)!.length} ${byDay.get(c.date)!.length === 1 ? "appointment" : "appointments"}`
                  : ""}
              </span>
              <span className="agcal-items">
                {(byDay.get(c.date) ?? []).slice(0, cap).map((r) => (
                  <span
                    key={r.id}
                    className="agcal-chip"
                    data-dim={dimmed(r.owner_id) || undefined}
                    data-state={
                      r.completed_at
                        ? "done"
                        : c.date! < today
                          ? "overdue"
                          : "open"
                    }
                  >
                    {r.owner_id && repNames.has(r.owner_id) && (
                      <i
                        className="agcal-ini"
                        style={
                          {
                            "--rep-hue": reps.hueOf.get(r.owner_id),
                          } as React.CSSProperties
                        }
                        title={repNames.get(r.owner_id)}
                      >
                        {initialsOf(repNames.get(r.owner_id)!)}
                      </i>
                    )}
                    {r.due_time && <b className="agcal-time">{formatTime(r.due_time)}</b>}
                    {r.accountName ?? r.action}
                  </span>
                ))}
                {(byDay.get(c.date)?.length ?? 0) > cap && (
                  <span className="agcal-more">
                    +{(byDay.get(c.date)?.length ?? 0) - cap}
                  </span>
                )}
              </span>
            </button>
          ),
        )}
      </div>

      {picked && (
        <section className="agcal-day-panel" ref={panel}>
          <div className="section-head">
            <h3 className="t-section">
              {DAY_LONG.format(new Date(`${picked}T00:00:00`))}
            </h3>
            <span className="t-meta">{pickedRows.length}</span>
            <button type="button" className="t-action agcal-close" onClick={() => pick(null)}>
              Show every day
            </button>
          </div>
          {pickedRows.length === 0 ? (
            <p className="t-sub">Nothing planned this day.</p>
          ) : (
            <ul className="list">
              {pickedRows.map((r) => (
                <li key={r.id} className="row" data-dim={dimmed(r.owner_id) || undefined}>
                  {r.account_id ? (
                    <Link
                      href={`/accounts/${r.account_id}`}
                      className="row-body min-w-0"
                    >
                      <span className="t-title block truncate">{r.action}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        {r.due_time && <b className="agcal-time">{formatTime(r.due_time)}</b>}
                        {(r.kind === "CALL" || r.kind === "MEETING") && (
                          <span className="tag">{KIND_LABEL[r.kind]}</span>
                        )}
                        {/* A rep's own calendar has one name on it: not said. */}
                        {r.owner_id && repNames.size > 1 && repNames.has(r.owner_id) && (
                          <span className="flex items-center gap-1 t-sub">
                            <i
                              className="agcal-ini"
                              style={
                                {
                                  "--rep-hue": reps.hueOf.get(r.owner_id),
                                } as React.CSSProperties
                              }
                              aria-hidden="true"
                            >
                              {initialsOf(repNames.get(r.owner_id)!)}
                            </i>
                            {repNames.get(r.owner_id)}
                          </span>
                        )}
                        {r.accountName && (
                          <span className="t-sub">{r.accountName}</span>
                        )}
                        {r.objective && (
                          <span className="tag tag-accent">
                            {humanize(r.objective)}
                          </span>
                        )}
                        <ViaAgent via={r.created_via} />
                      </span>
                    </Link>
                  ) : (
                    <span className="row-body min-w-0">
                      <span className="t-title block truncate">{r.action}</span>
                      {r.objective && (
                        <span className="tag tag-accent mt-1">
                          {humanize(r.objective)}
                        </span>
                      )}
                      <ViaAgent via={r.created_via} />
                    </span>
                  )}
                  {canAssign && !r.completed_at && assignable.length > 0 && (
                    <select
                      className="btn-quiet shrink-0"
                      value={r.owner_id ?? ""}
                      onChange={(e) => void assign(r, e.target.value)}
                      aria-label={`Assign ${r.action} to`}
                    >
                      {assignable.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                  {r.completed_at ? (
                    <span className="tag tag-accent shrink-0">done</span>
                  ) : (
                    <span className="row-acts">
                      <button
                        type="button"
                        onClick={() => void markDone(r)}
                        className="btn-quiet flex shrink-0 items-center gap-1.5"
                      >
                        <CheckIcon size={14} />
                        Done
                      </button>
                      <CancelEvent
                        event={r}
                        onCancelled={() => {
                          setRows((prev) => prev.filter((x) => x.id !== r.id));
                          onCancelled?.(r.id);
                        }}
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
