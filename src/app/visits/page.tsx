"use client";

// Visits — the whole day on one screen, in the order a rep asks about it:
// what's overdue, what's on for today, what the system flagged, what's coming.
// The agenda is an ADVANCE COMMITMENT measured against reality (D46); visits
// are planned with a required objective (D48). Both online and offline read
// the same shape: open next_actions of kind VISIT (or null — unclassified),
// due within the fortnight. Online reads that straight from the server;
// offline reads it from the cached working set, which holds ALL open
// next_actions (cap 200, D-routine) — including routine chores like
// SAMPLE_FOLLOW_UP that belong on the /routine list, not here — so the
// offline path re-applies the same kind + horizon filter the online query
// expresses server-side. Mark-done rides the LWW-guarded outbox, so it works
// offline too.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { AgendaCalendar } from "@/components/agenda-calendar";
import { AgendaTabs } from "@/components/agenda-tabs";
import { AttentionWidgets } from "@/components/attention-widgets";
import { NewCompanyInline } from "@/components/new-company-inline";
import { RepsMenu } from "@/components/reps-menu";
import { manages } from "@/lib/domain/roles";
import { CalendarIcon, CheckIcon } from "@/components/icons";
import {
  VISIT_OBJECTIVES,
  humanize,
  type VisitObjective,
} from "@/lib/domain/enums";
import { AGENDA_EXCEPTION_TYPES, DANGER_EXCEPTIONS } from "@/lib/domain/exceptions";
import { relativizeDates } from "@/lib/format";
import {
  AGENDA_KIND_FILTER,
  KIND_LABEL,
  formatTime,
  isAgendaKind,
  timeOrder,
  timedFields,
} from "@/lib/domain/commitments";
import {
  getOfflineLayer,
  wipeLocalData,
  type CachedAccount,
  type CachedActivity,
} from "@/lib/offline";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface AgendaRow {
  id: string;
  action: string;
  due_date: string;
  completed_at: string | null;
  account_id: string | null;
  opportunity_id: string | null;
  objective: string | null;
  kind?: string | null;
  /** Timed commitments (2026-11-04): the clock, or null for all day. */
  due_time?: string | null;
  updated_at: string;
  accountName?: string;
}

/** A day's rows: timed first by clock, then the all-day ones. */
function byDayAndTime(a: AgendaRow, b: AgendaRow): number {
  return a.due_date.localeCompare(b.due_date) || timeOrder(a.due_time, b.due_time);
}

/** "10:00 AM", and "Call" or "Meeting" when it is not a visit. */
function When({ row }: { row: AgendaRow }) {
  const time = formatTime(row.due_time);
  const kind = row.kind === "CALL" || row.kind === "MEETING" ? KIND_LABEL[row.kind] : null;
  if (!time && !kind) return null;
  return (
    <span className="agenda-when">
      {time && <b>{time}</b>}
      {kind && <span className="tag">{kind}</span>}
    </span>
  );
}

interface ExceptionRow {
  exception_type: string;
  subject_type: string;
  subject_id: string;
  title: string | null;
  detail: string | null;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Two alarm tiers, not one: a broken promise or money on the table is danger;
// hygiene the system noticed (no captain yet, display unchecked) is attention.
// Seven identical red triangles teach a rep to ignore all of them.
// The tiers and the wording both live in lib/domain/exceptions so this screen
// and the manager's cannot drift into calling the same thing two names.

function DateChip({ date, danger }: { date: string; danger?: boolean }) {
  return (
    <span
      className="row-lead flex-col leading-none"
      style={
        danger
          ? { background: "var(--danger-tint)", color: "var(--danger)" }
          : undefined
      }
    >
      <span className="text-[15px] font-bold">
        {Number(date.slice(8, 10))}
      </span>
      <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
        {new Date(`${date}T00:00:00`).toLocaleString("en-US", {
          month: "short",
        })}
      </span>
    </span>
  );
}

// useSearchParams opts this tree into client-side rendering; a page-level
// Suspense boundary is required so `npm run build` doesn't fail the static
// prerender of this route.
export default function VisitsPage() {
  return (
    <Suspense fallback={null}>
      <VisitsPageInner />
    </Suspense>
  );
}

function VisitsPageInner() {
  const { profile, status } = useOffline();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<AgendaRow[]>([]);
  const [accounts, setAccounts] = useState<CachedAccount[]>([]);
  const [attention, setAttention] = useState<ExceptionRow[]>([]);
  const [recent, setRecent] = useState<CachedActivity[]>([]);
  const [offlineView, setOfflineView] = useState(false);

  // /visits?plan=<accountId>&objective=<VisitObjective> opens the plan form
  // prefilled. Lazy initializers read the params once, on first render —
  // no effect, no cascading setState.
  //
  // `plan=new` is the same door with nobody behind it: the tab bar's add menu
  // opens the form from anywhere in the app, and at that moment the rep has
  // not picked an account yet. Anything else is read as an account id, so the
  // existing deep link from an account page is untouched.
  const [showPlan, setShowPlan] = useState(
    () => Boolean(searchParams.get("plan")) || Boolean(searchParams.get("objective")),
  );
  const [error, setError] = useState<string | null>(null);
  // THE DESK'S AGENDA IS A CALENDAR (Andre, 2026-09-01): month on the wall
  // for the roles that read a team, the day-list for the rep in the field.
  // Behavioural, not just CSS — the calendar loads its own month — so the
  // same matchMedia the sales desk uses decides which one exists.
  const [desk, setDesk] = useState(false);
  const [calBump, setCalBump] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setDesk(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  const calendarView = desk && manages(profile?.role);
  // A rep at a desk gets the wall too (Andre, 2026-10-20: "as we see in
  // admin, display also the calendar with the appointments") — above their
  // own list, not instead of it. RLS hands a rep only their own visits, so
  // the wall is theirs alone; the rail and the hand-over stay a manager's.
  const showCalendar = desk;

  const [planAccount, setPlanAccount] = useState(() => {
    const plan = searchParams.get("plan");
    return plan && plan !== "new" ? plan : "";
  });
  const [planAction, setPlanAction] = useState("");
  // A visit to a company not on the books yet: the short form opens inside
  // the plan and the plan carries on with it (João, 2026-09-16).
  const [planCreating, setPlanCreating] = useState(false);
  const [planDate, setPlanDate] = useState(isoDate(new Date()));
  const [planTime, setPlanTime] = useState("");
  const [planObjective, setPlanObjective] = useState<VisitObjective | "">(
    () => {
      const objective = searchParams.get("objective");
      return objective &&
        (VISIT_OBJECTIVES as readonly string[]).includes(objective)
        ? (objective as VisitObjective)
        : "";
    },
  );
  const [planObjectiveDetail, setPlanObjectiveDetail] = useState("");
  const [dayRefs, setDayRefs] = useState(() => ({ today: "", tomorrow: "" }));

  const load = useCallback(async () => {
    const layer = getOfflineLayer();
    setDayRefs({
      today: isoDate(new Date()),
      tomorrow: isoDate(new Date(Date.now() + 86_400_000)),
    });
    void layer.local.getAccounts().then(setAccounts);
    void layer.local
      .getRecentActivities()
      .then((a) => setRecent(a.slice(0, 3)));
    const weekAhead = new Date();
    weekAhead.setDate(weekAhead.getDate() + 14);
    const visitHorizon = isoDate(weekAhead);
    try {
      const { data, error } = await getSupabaseBrowserClient()
        .from("next_actions")
        .select(
          "id, action, due_date, due_time, completed_at, account_id, opportunity_id, objective, kind, updated_at, accounts!next_actions_account_id_fkey(name)",
        )
        .is("completed_at", null)
        .lte("due_date", visitHorizon)
        // /visits is the rep's visit day list — routine chores (SAMPLE_FOLLOW_UP,
        // QUOTE_FOLLOW_UP, DISPLAY_CHECK, OTHER) get their own page (later task),
        // so they're excluded here the same way the offline filter excludes them
        // below. `kind` is null for rows the DB trigger hasn't classified yet
        // (pre-D-routine rows, or a race with the trigger) — treated as a visit.
        // Calls and meetings with a time are agenda commitments too (2026-11-04).
        .or(AGENDA_KIND_FILTER)
        .order("due_date");
      if (error) throw new Error(error.message);
      setOfflineView(false);
      // PostgREST returns the FK embed as an object; supabase-js without
      // generated types infers an array — hence the unknown hop.
      setItems(
        (
          data as unknown as (AgendaRow & {
            accounts: { name: string } | null;
          })[]
        )
          .map((r) => ({ ...r, accountName: r.accounts?.name }))
          .sort(byDayAndTime),
      );
    } catch {
      // Offline: the cache holds every open next_action (cap 200, D-routine),
      // not just visits — routine chores like SAMPLE_FOLLOW_UP live in there
      // too, bound for the /routine list, not this page. Re-apply the same
      // filter the online query expresses server-side: visits only, within
      // the fortnight horizon. `kind` is null for rows cached before the DB
      // trigger inferred it, so a null kind is treated as a visit.
      const cached = await layer.local.getAgenda();
      const accts = await layer.local.getAccounts();
      const byId = new Map(accts.map((a) => [a.id, a.name]));
      setOfflineView(true);
      setItems(
        cached
          .filter(
            (c) =>
              !c.completed_at &&
              isAgendaKind(c.kind) &&
              c.due_date <= visitHorizon,
          )
          .map((c) => ({
            ...c,
            updated_at: c.updated_at,
            accountName: c.account_id ? byId.get(c.account_id) : undefined,
          }))
          .sort(byDayAndTime),
      );
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, status.pending, status.lastPulledAt]);

  useEffect(() => {
    if (!profile) return;
    // Management by exception (spec §3/§14): RLS scopes to the caller.
    void getSupabaseBrowserClient()
      .from("exceptions")
      .select("exception_type, subject_type, subject_id, title, detail")
      // Only what booking or chasing answers; an account's health is read on
      // the rep's home (2026-10-20). Paged in widgets, so no 20-row cut.
      .in("exception_type", AGENDA_EXCEPTION_TYPES)
      .order("since", { ascending: true })
      .limit(1000)
      .then(({ data }) => setAttention((data as ExceptionRow[]) ?? []));
  }, [profile, status.lastPulledAt]);

  async function markDone(item: AgendaRow) {
    setError(null);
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
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      void layer.sync.drain();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function planVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    // D48: every visit is intentional — the objective is set when planned.
    if (!planObjective) {
      setError("Every visit has a purpose — pick it.");
      return;
    }
    if (planObjective === "OTHER" && !planObjectiveDetail.trim()) {
      setError("A word on what the purpose is.");
      return;
    }
    if (!planAccount || !planAction.trim()) {
      setError("The account and what you'll do there are needed.");
      return;
    }
    setError(null);
    const id = crypto.randomUUID();
    const layer = getOfflineLayer();
    await layer.sync.enqueue({
      clientId: id,
      entityType: "next_action",
      op: "create",
      payload: {
        id,
        org_id: profile.orgId,
        action: planAction.trim(),
        owner_id: profile.membershipId,
        due_date: planDate,
        account_id: planAccount,
        objective: planObjective,
        objective_detail: planObjectiveDetail.trim() || null,
        kind: "VISIT",
        // A time is optional: without one the visit is all day, as before.
        ...timedFields(planTime, "VISIT"),
      },
      baseVersion: null,
      blobRef: null,
    });
    const acctName = accounts.find((a) => a.id === planAccount)?.name;
    setItems((prev) =>
      [
        ...prev,
        {
          id,
          action: planAction.trim(),
          due_date: planDate,
          completed_at: null,
          account_id: planAccount,
          opportunity_id: null,
          objective: planObjective,
          kind: "VISIT",
          due_time: planTime || null,
          updated_at: new Date().toISOString(),
          accountName: acctName,
        },
      ].sort(byDayAndTime),
    );
    setShowPlan(false);
    setPlanTime("");
    setPlanAction("");
    setPlanObjective("");
    setPlanObjectiveDetail("");
    void layer.sync.drain();
    // the wall calendar re-reads once the outbox lands it
    setTimeout(() => setCalBump((b) => b + 1), 800);
  }

  async function logout() {
    // D60: wipe the local cache before the session goes away.
    await wipeLocalData();
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const groups = useMemo(() => {
    const { today, tomorrow } = dayRefs;
    const buckets: Record<string, AgendaRow[]> = {
      Overdue: [],
      Today: [],
      Tomorrow: [],
      "Later this week": [],
    };
    for (const i of items) {
      if (i.due_date < today) buckets.Overdue.push(i);
      else if (i.due_date === today) buckets.Today.push(i);
      else if (i.due_date === tomorrow) buckets.Tomorrow.push(i);
      else buckets["Later this week"].push(i);
    }
    return buckets;
  }, [items, dayRefs]);

  // The unplanned week moved here from the sales Overview (Bianca,
  // 2026-09-08: "eu jogaria para a agenda") — on the manager's calendar it
  // is its own card beside the month it is about, not a line in a sales
  // list two screens away.
  const unplannedWeek = useMemo(
    () =>
      calendarView
        ? attention.filter((e) => e.exception_type === "NEXT_WEEK_NOT_PLANNED")
        : [],
    [attention, calendarView],
  );

  // The overdue follow-ups came off the sales board the same way (Andre,
  // 2026-09-09): a broken promise belongs beside the calendar it was made
  // on. The manager's calendar view does not list the day buckets, so
  // without this card an overdue action would show nowhere on the desk.
  const overdueFollowUps = useMemo(
    () =>
      calendarView
        ? attention.filter((e) => e.exception_type === "OVERDUE_FOLLOW_UP")
        : [],
    [attention, calendarView],
  );

  const flagged = useMemo(() => {
    // An exception that merely restates a commitment already visible above
    // (the engine's overdue echo of an agenda row) is noise on this screen.
    const visible = new Set(items.map((i) => i.id));
    const kept = attention.filter(
      (e) => !(e.subject_type === "next_action" && visible.has(e.subject_id)),
    // On the calendar view the unplanned week and the overdue follow-ups
    // have their own cards above — repeating them down here would be the
    // same fact wearing two hats.
    ).filter(
      (e) =>
        !(
          calendarView &&
          (e.exception_type === "NEXT_WEEK_NOT_PLANNED" ||
            e.exception_type === "OVERDUE_FOLLOW_UP")
        ),
    );
    // The widgets order themselves: danger first, then the biggest pile.
    return kept;
  }, [attention, items, calendarView]);

  const nothingPlanned = items.length === 0;

  return (
    <div className="stack pt-2">
      <RepsMenu />
      <AgendaTabs current="day" />
      <section>
        {/* planning is occasional; the day is the screen. The action sits
            quiet on the right instead of pushing the day below the fold. */}
        <div className="agenda-plan flex justify-end">
          <button
            onClick={() => setShowPlan((v) => !v)}
            className="btn-secondary flex items-center gap-1.5"
          >
            <CalendarIcon size={15} style={{ color: "var(--ink-secondary)" }} />
            {showPlan ? "Close" : "Plan a visit"}
          </button>
        </div>

        {offlineView && (
          <p className="tag tag-accent mt-3">
            No signal — showing what&apos;s saved on this device
          </p>
        )}

        {showPlan && (
          <form
            onSubmit={planVisit}
            className="card card-pad mt-3 flex flex-col gap-2"
          >
            {planCreating ? (
              <NewCompanyInline
                initialName=""
                submitLabel="Plan the visit here"
                onCancel={() => setPlanCreating(false)}
                onCreated={(a) => {
                  setAccounts((list) => [a, ...list]);
                  setPlanAccount(a.id);
                  setPlanCreating(false);
                }}
              />
            ) : (
              <>
                <select
                  value={planAccount}
                  onChange={(e) => setPlanAccount(e.target.value)}
                  className="field"
                  style={{ background: "var(--surface-page)" }}
                >
                  <option value="">Which account?</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {!planAccount && (
                  <button
                    type="button"
                    className="newco-offer"
                    onClick={() => setPlanCreating(true)}
                  >
                    <span aria-hidden="true">+</span> Not on the list — new company
                  </button>
                )}
              </>
            )}
            <input
              placeholder="What will you do there?"
              value={planAction}
              onChange={(e) => setPlanAction(e.target.value)}
              className="field"
              style={{ background: "var(--surface-page)" }}
            />
            <div className="plan-when">
              <input
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="field"
                style={{ background: "var(--surface-page)" }}
                aria-label="Which day"
              />
              {/* Optional: with a time it is a timed event on the calendar;
                  without, all day (2026-11-04). */}
              <input
                type="time"
                value={planTime}
                onChange={(e) => setPlanTime(e.target.value)}
                className="field"
                style={{ background: "var(--surface-page)" }}
                aria-label="What time (optional)"
              />
            </div>
            <select
              value={planObjective}
              onChange={(e) =>
                setPlanObjective(e.target.value as VisitObjective | "")
              }
              className="field"
              style={{ background: "var(--surface-page)" }}
            >
              <option value="">Why are you going?</option>
              {VISIT_OBJECTIVES.map((o) => (
                <option key={o} value={o}>
                  {humanize(o)}
                </option>
              ))}
            </select>
            {planObjective === "OTHER" && (
              <input
                placeholder="What's the purpose?"
                value={planObjectiveDetail}
                onChange={(e) => setPlanObjectiveDetail(e.target.value)}
                className="field"
                style={{ background: "var(--surface-page)" }}
              />
            )}
            <button type="submit" className="btn-primary mt-1">
              Put it on the plan
            </button>
          </form>
        )}

        {error && (
          <p className="t-sub mt-2" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}

        {!calendarView && nothingPlanned && (
          <p className="t-sub mt-3">
            Nothing planned. Next week should be on the plan by Friday — the
            system notices when it isn&apos;t.
          </p>
        )}
      </section>

      {showCalendar && <AgendaCalendar bump={calBump} onError={setError} />}

      {/* The week nobody planned, beside the month it is about. Moved from
          the sales Overview (Bianca, 2026-09-08). */}
      {unplannedWeek.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Next week not planned</h2>
            <span className="t-meta">{unplannedWeek.length}</span>
          </div>
          <ul className="list">
            {unplannedWeek.map((e) => (
              <li key={`${e.exception_type}-${e.subject_id}`} className="row">
                <span className="row-body min-w-0">
                  <span className="t-title block truncate">{e.title}</span>
                  <span className="t-sub">nothing on the plan for next week</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The promises that slipped past their date. Moved from the sales
          Overview's slipping board (Andre, 2026-09-09) — the board is about
          sales, and a follow-up is agenda. */}
      {overdueFollowUps.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section" style={{ color: "var(--danger)" }}>
              Follow-up overdue
            </h2>
            <span className="tag tag-danger">{overdueFollowUps.length}</span>
          </div>
          <ul className="list">
            {overdueFollowUps.map((e) => (
              <li key={`${e.exception_type}-${e.subject_id}`} className="row">
                <span className="row-body min-w-0">
                  <span className="t-title block truncate">{e.title}</span>
                  {e.detail && (
                    <span className="t-sub">{relativizeDates(e.detail)}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!calendarView &&
        (["Overdue", "Today", "Tomorrow"] as const).map((label) =>
        groups[label].length === 0 ? null : (
          <section key={label}>
            <div className="section-head">
              <h2
                className="t-section"
                style={
                  label === "Overdue" ? { color: "var(--danger)" } : undefined
                }
              >
                {label}
              </h2>
              <span className="t-meta">{groups[label].length}</span>
            </div>
            <ul className="list">
              {groups[label].map((i) => (
                <li key={i.id} className="row">
                  <DateChip date={i.due_date} danger={label === "Overdue"} />
                  {/* the row opens the account it's about; Done stays its own
                      target on the right */}
                  {i.account_id ? (
                    <Link
                      href={`/accounts/${i.account_id}`}
                      className="row-body min-w-0"
                    >
                      <span className="t-title block truncate">{i.action}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <When row={i} />
                        {i.accountName && (
                          <span className="t-sub">{i.accountName}</span>
                        )}
                        {i.objective && (
                          <span className="tag tag-accent">
                            {humanize(i.objective)}
                          </span>
                        )}
                      </span>
                    </Link>
                  ) : (
                    <span className="row-body min-w-0">
                      <span className="t-title block truncate">{i.action}</span>
                      <When row={i} />
                      {i.objective && (
                        <span className="tag tag-accent mt-1">
                          {humanize(i.objective)}
                        </span>
                      )}
                    </span>
                  )}
                  <button
                    onClick={() => markDone(i)}
                    className="btn-quiet flex shrink-0 items-center gap-1.5"
                  >
                    <CheckIcon size={14} />
                    Done
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}

      {flagged.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">To book or chase</h2>
            {flagged.some((e) => DANGER_EXCEPTIONS.has(e.exception_type)) ? (
              <span className="tag tag-danger">{flagged.length}</span>
            ) : (
              <span className="t-meta">{flagged.length}</span>
            )}
          </div>
          <AttentionWidgets rows={flagged} />
        </section>
      )}

      {!calendarView && groups["Later this week"].length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Later this week</h2>
            <span className="t-meta">{groups["Later this week"].length}</span>
          </div>
          <ul className="list">
            {groups["Later this week"].map((i) => (
              <li key={i.id} className="row">
                <DateChip date={i.due_date} />
                <span className="row-body min-w-0">
                  <span className="t-title block truncate">{i.action}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <When row={i} />
                    {i.accountName && <span className="t-sub">{i.accountName}</span>}
                  </span>
                </span>
                <button
                  onClick={() => markDone(i)}
                  className="btn-quiet flex shrink-0 items-center gap-1.5"
                >
                  <CheckIcon size={14} />
                  Done
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Just recorded</h2>
            <Link href="/weekly" className="t-action">
              The week
            </Link>
          </div>
          <ul className="list">
            {recent.map((a) => (
              <li key={a.id} className="row">
                <DateChip date={a.occurred_at.slice(0, 10)} />
                <span className="row-body">
                  <span className="flex items-center gap-2">
                    <span className="t-title truncate">
                      {humanize(a.activity_type)}
                    </span>
                    {a.pendingSync && (
                      <span className="tag tag-accent">waiting for signal</span>
                    )}
                  </span>
                  {a.what_happened && (
                    <span className="t-sub line-clamp-2 block">
                      {a.what_happened}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {profile && (
        <section className="flex items-center justify-between">
          <span className="t-meta truncate">{profile.email}</span>
          <button onClick={logout} className="btn-quiet">
            Log out
          </button>
        </section>
      )}
    </div>
  );
}
