"use client";

// Account page (spec §12): the complete relationship view for one branch.
//
// This file reads; a dealer is drawn by components/account/dealer-view.tsx, and
// everybody else here: who this is, who the champion is (D50), what's owed next,
// how the account connects to the rest of the market (D4), and its history.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DealStageSheet } from "@/components/deal-stage-sheet";
import { useOffline } from "@/components/offline-provider";
import { CalendarIcon, CheckIcon } from "@/components/icons";
import { AccountOwner } from "@/components/account-owner";
import { DealerView } from "@/components/account/dealer-view";
import { AccountEditForm } from "@/components/account/edit-form";
import { AccountNetwork } from "@/components/account/network";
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
} from "@/components/account/types";
import { ViaAgent } from "@/components/via-agent";
import { humanize } from "@/lib/domain/enums";
import { isAdmin } from "@/lib/domain/roles";
import type { Via } from "@/lib/domain/via";
import { displayAccountName, formatDay, formatPhone, telHref } from "@/lib/format";
import { getOfflineLayer } from "@/lib/offline";
import { KIND_LABEL } from "@/lib/openings/orders";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

async function readBuying(accountId: string): Promise<BuyingLine[]> {
  const supabase = getSupabaseBrowserClient();
  const [o, c] = await Promise.all([
    supabase
      .from("dealer_orders")
      .select("id, ordered_on, kind, lf, note, created_by, created_via, house:accounts!dealer_orders_distributor_id_fkey(name)")
      .eq("account_id", accountId)
      .order("ordered_on", { ascending: false })
      .limit(50),
    supabase
      .from("dealer_stock_checks")
      .select("id, checked_on, outcome, reorder_on, note, created_by, created_via")
      .eq("account_id", accountId)
      .order("checked_on", { ascending: false })
      .limit(50),
  ]);
  const orders = (o.data ?? []) as unknown as {
    id: string; ordered_on: string; kind: "STOCK" | "PROJECT"; lf: number | null; note: string | null;
    created_by: string | null; created_via: Via | null; house: { name: string } | null;
  }[];
  const looks = (c.data ?? []) as unknown as {
    id: string; checked_on: string; outcome: string; reorder_on: string | null; note: string | null; created_by: string | null; created_via: Via | null;
  }[];
  return [
    ...orders.map((x) => ({
      id: x.id,
      table: "dealer_orders" as const,
      at: `${x.ordered_on}T12:00:00`,
      title: `Order · ${KIND_LABEL[x.kind]}${x.lf ? ` · ${Number(x.lf).toLocaleString("en-US")} LF` : ""}`,
      text: [x.house ? `Through ${displayAccountName(x.house.name)}` : null, x.note].filter(Boolean).join(". ") || null,
      createdBy: x.created_by,
      via: x.created_via,
    })),
    ...looks.map((x) => ({
      id: x.id,
      table: "dealer_stock_checks" as const,
      at: `${x.checked_on}T12:00:00`,
      title: x.outcome === "NOT_MOVING" ? "Stock check · Not moving" : "Stock check · Selling",
      text: [x.reorder_on ? `Next order expected ${formatDay(x.reorder_on)}` : null, x.note].filter(Boolean).join(". ") || null,
      createdBy: x.created_by,
      via: x.created_via,
    })),
  ];
}

function monthsSince(iso: string | null): number | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  return Math.floor((Date.now() - then) / (1000 * 60 * 60 * 24 * 30));
}

export default function AccountPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useOffline();
  const [account, setAccount] = useState<Account | null>(null);
  const [visitChoice, setVisitChoice] = useState(false);
  const [parentName, setParentName] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  // Orders written down and looks at the stock, as lines of the history.
  const [buying, setBuying] = useState<BuyingLine[]>([]);
  const [actions, setActions] = useState<NextAction[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [threads, setThreads] = useState<EmailThread[]>([]);
  // Notes on the history (account_notes) — what someone learned or decided,
  // read beside the activities but never counted as one.
  const [notes, setNotes] = useState<Note[]>([]);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [stageSheetOpp, setStageSheetOpp] = useState<Opportunity | null>(
    null,
  );
  // The account's own orders — GMX's sell-in to this door, from the synced
  // order book (orders_mirror), reached through the customer link table.
  const [orderSummary, setOrderSummary] = useState<SellIn | null>(null);
  useEffect(() => {
    if (!profile || !id) return;
    let stale = false;
    void (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: linkRows } = await supabase
          .from("order_customer_links")
          .select("customer_id")
          .eq("account_id", id);
        const customerIds = (linkRows ?? []).map(
          (l) => (l as { customer_id: string }).customer_id,
        );
        if (customerIds.length === 0) return;
        const { data: orderRows } = await supabase
          .from("orders_mirror")
          .select("total_value, status, archived_at")
          .in("customer_id", customerIds);
        if (stale || !orderRows) return;
        const live = (
          orderRows as {
            total_value: number | null;
            status: string;
            archived_at: string | null;
          }[]
        ).filter((o) => !o.archived_at);
        setOrderSummary({
          count: live.length,
          value: live.reduce((n, o) => n + (Number(o.total_value) || 0), 0),
          open: live.filter((o) => o.status !== "Completed").length,
        });
      } catch {
        // no signal — the section simply doesn't render
      }
    })();
    return () => {
      stale = true;
    };
  }, [profile, id]);

  const [editing, setEditing] = useState(false);

  // No signal: serve the account from the cached working set so the rep still
  // sees the account in front of them (D56).
  const loadFromCache = useCallback(async () => {
    const layer = getOfflineLayer();
    const [accounts, cachedContacts, acts, agenda] = await Promise.all([
      layer.local.getAccounts(),
      layer.local.getContacts(id),
      layer.local.getRecentActivities(),
      layer.local.getAgenda(),
    ]);
    const cached = accounts.find((a) => a.id === id);
    if (cached) {
      setAccount({
        ...cached,
        state: null,
        website: null,
        strategic_importance: null,
        relationship_status: null,
        lead_source: "",
      } as Account);
      // Champion first already (D50) — who you ask for at the counter.
      setContacts(
        cachedContacts.map((c) => ({ ...c, influence_level: c.influence_level ?? null })),
      );
      setActivities(
        acts
          .filter((a) => a.primary_account_id === id)
          .map((a) => ({
            id: a.id,
            activity_type: a.activity_type,
            occurred_at: a.occurred_at,
            what_happened: a.what_happened,
            key_information: null,
          })),
      );
      setActions(
        agenda
          .filter((i) => i.account_id === id && !i.completed_at)
          .map((i) => ({
            id: i.id,
            action: i.action,
            due_date: i.due_date,
            due_time: i.due_time ?? null,
            created_via: i.created_via ?? null,
            objective: i.objective,
            kind: i.kind,
            opportunity_id: i.opportunity_id,
          })),
      );
    }
    setOffline(true);
  }, [id]);

  const load = useCallback(async () => {
    // Offline, fetch REJECTS rather than returning an error response — so the
    // whole load has to be guarded, or the page renders nothing at all.
    try {
      // Known to be without signal: the device's copy at once, not after the
      // seconds the client spends trying.
      if (!navigator.onLine) {
        await loadFromCache();
        return;
      }
      const supabase = getSupabaseBrowserClient();
      const { data: acc, error } = await supabase
        .from("accounts")
        .select(
          "id, name, account_type, city, state, website, strategic_importance, relationship_status, has_display_wall, display_last_verified_at, parent_account_id, owner_id, lead_source, updated_at",
        )
        .eq("id", id)
        .single();

      if (error || !acc) {
        await loadFromCache();
        return;
      }

      setAccount(acc as Account);
      setOffline(false);

      const [c, act, na, opp, rel, parent] = await Promise.all([
        supabase
          .from("contacts")
          .select(
            "id, name, job_title, email, phone, influence_level, is_champion, updated_at",
          )
          .eq("account_id", id)
          .order("is_champion", { ascending: false }),
        supabase
          // Whoever recorded it, not only one's own work (account_history).
          .rpc("account_history", { p_account_id: id })
          .select("id, activity_type, occurred_at, what_happened, key_information, created_via, mine, by_name")
          .order("occurred_at", { ascending: false })
          .limit((acc as Account).account_type === "DEALER" ? 200 : 10),
        supabase
          .from("next_actions")
          .select("id, action, due_date, due_time, objective, kind, opportunity_id, created_via")
          .eq("account_id", id)
          .is("completed_at", null)
          .order("due_date"),
        supabase
          .from("opportunities")
          .select(
            "id, name, stage, estimated_revenue, current_status, created_at, updated_at, primary_account_id",
          )
          .eq("primary_account_id", id)
          .order("updated_at", { ascending: false }),
        supabase
          .from("account_relationships")
          .select(
            "id, relationship_type, account_a_id, account_b_id, a:accounts!account_relationships_account_a_id_fkey(name, account_type), b:accounts!account_relationships_account_b_id_fkey(name, account_type)",
          )
          .or(`account_a_id.eq.${id},account_b_id.eq.${id}`),
        (acc as Account).parent_account_id
          ? supabase
              .from("accounts")
              .select("name")
              .eq("id", (acc as Account).parent_account_id!)
              .single()
          : Promise.resolve({ data: null }),
      ]);

      setContacts((c.data as Contact[]) ?? []);
      setActivities((act.data as Activity[]) ?? []);
      if ((acc as Account).account_type === "DEALER") setBuying(await readBuying(id));
      setActions((na.data as NextAction[]) ?? []);
      setOpportunities((opp.data as Opportunity[]) ?? []);
      setRelationships((rel.data as unknown as Relationship[]) ?? []);
      setParentName((parent.data as { name: string } | null)?.name ?? null);

      // Email threads matched to this account (D35). RLS scopes to visible
      // mailboxes; the section stays empty until the Gmail sync is connected.
      const th = await supabase
        .from("email_threads")
        .select("id, subject, last_message_at, last_direction")
        .eq("matched_account_id", id)
        .order("last_message_at", { ascending: false })
        .limit(10);
      setThreads((th.data as EmailThread[]) ?? []);

      const nt = await supabase
        .from("account_notes")
        .select("id, body, created_at, author_id, created_via")
        .eq("account_id", id)
        .order("created_at", { ascending: false })
        .limit(30);
      const noteRows =
        (nt.data as
          | { id: string; body: string; created_at: string; author_id: string | null; created_via: Via | null }[]
          | null) ?? [];
      // Who wrote each — best effort: a rep may not be able to read every
      // colleague's membership, and a note without a name still reads.
      const authorIds = [
        ...new Set(noteRows.map((r) => r.author_id).filter((x): x is string => !!x)),
      ];
      const names = new Map<string, string>();
      if (authorIds.length > 0) {
        const who = await supabase
          .from("memberships")
          .select("id, users(full_name)")
          .in("id", authorIds);
        for (const m of (who.data as unknown as
          | { id: string; users: { full_name: string | null } | null }[]
          | null) ?? []) {
          if (m.users?.full_name) names.set(m.id, m.users.full_name);
        }
      }
      setNotes(
        noteRows.map((r) => ({
          id: r.id,
          body: r.body,
          created_at: r.created_at,
          created_via: r.created_via,
          author:
            r.author_id === profile?.membershipId
              ? "You"
              : r.author_id
                ? (names.get(r.author_id) ?? null)
                : null,
        })),
      );
    } catch {
      await loadFromCache();
    } finally {
      // always resolve the loading state, or the screen stays blank forever
      setLoaded(true);
    }
  }, [id, loadFromCache, profile?.membershipId]);

  useEffect(() => {
    if (!profile) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [profile, load]);

  // The signal is back: what the device held gives way to the whole account.
  useEffect(() => {
    if (!offline) return;
    const again = () => void load();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [offline, load]);

  const history = useMemo(
    () =>
      [
        ...activities.map((a) => ({
          kind: "activity" as const,
          id: a.id,
          at: a.occurred_at,
          activityType: a.activity_type,
          text: a.what_happened,
          keyInfo: a.key_information,
          author: (a.mine === false ? (a.by_name ?? null) : null) as string | null,
          via: a.created_via ?? null,
        })),
        ...notes.map((n) => ({
          kind: "note" as const,
          id: n.id,
          at: n.created_at,
          activityType: "",
          text: n.body as string | null,
          keyInfo: null as string | null,
          author: n.author,
          via: n.created_via ?? null,
        })),
      ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [activities, notes],
  );

  // Written down wrong: whoever wrote it, or an admin, takes it back.
  const mayRemove = (lineId: string) =>
    isAdmin(profile?.role) || buying.find((b) => b.id === lineId)?.createdBy === profile?.membershipId;
  async function removeBuying(lineId: string) {
    const line = buying.find((b) => b.id === lineId);
    if (!line || !window.confirm(`Remove "${line.title}"?`)) return;
    setRemoveError(null);
    const { data, error } = await getSupabaseBrowserClient().from(line.table).delete().eq("id", lineId).select("id");
    if (error || !data?.length) {
      setRemoveError("It was not removed. Try again with a connection.");
      return;
    }
    setBuying((list) => list.filter((b) => b.id !== lineId));
  }

  // A note goes through the outbox like everything else written here, so it
  // survives no signal; it shows at once and syncs behind.
  async function writeNote(draft: string): Promise<string | null> {
    if (!profile) return "Sign in again.";
    const body = draft.trim();
    if (!body) return "Write something first — a blank line is not history.";
    try {
      const layer = getOfflineLayer();
      const noteId = crypto.randomUUID();
      await layer.sync.enqueue({
        clientId: noteId,
        entityType: "account_note",
        op: "create",
        payload: {
          id: noteId,
          org_id: profile.orgId,
          account_id: id,
          author_id: profile.membershipId,
          body,
        },
        baseVersion: null,
        blobRef: null,
      });
      setNotes((list) => [{ id: noteId, body, created_at: new Date().toISOString(), author: "You" }, ...list]);
      void layer.sync.drain();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }
  async function saveNote() {
    if (noteDraft === null) return;
    setNoteBusy(true);
    setNoteError(null);
    const refused = await writeNote(noteDraft);
    setNoteBusy(false);
    if (refused === null) setNoteDraft(null);
    else setNoteError(refused);
  }

  if (loaded && !account) {
    return (
      <p className="t-sub pt-4">
        That account isn&apos;t in your scope, or it hasn&apos;t reached this
        device yet.
      </p>
    );
  }
  if (!account) return null;

  if (account.account_type === "DEALER") {
    return (
      <DealerView
        key={account.id}
        account={account}
        parentName={parentName}
        offline={offline}
        contacts={contacts}
        activities={activities}
        notes={notes}
        buying={buying}
        actions={actions}
        opportunities={opportunities}
        relationships={relationships}
        threads={threads}
        sellIn={orderSummary}
        reload={load}
        onAccount={setAccount}
        onContact={(c) => setContacts((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c]))}
        onLinked={(r) => setRelationships((list) => [...list, r])}
        onNote={writeNote}
        onBooked={(b) =>
          setActions((list) => [
            ...list,
            { id: b.id, action: b.action, due_date: b.due_date, due_time: b.due_time ?? null, objective: null, kind: b.kind ?? null, opportunity_id: null },
          ])
        }
        mayRemove={mayRemove}
        onRemove={removeBuying}
        removeError={removeError}
      />
    );
  }

  const displayMonths = monthsSince(account.display_last_verified_at);
  const champion = contacts.find((c) => c.is_champion);

  return (
    <div className="stack pt-1">
      {/* Identity */}
      <section>
        {editing ? (
          <AccountEditForm
            account={account}
            onCancel={() => setEditing(false)}
            onSaved={(next) => {
              setAccount(next);
              setEditing(false);
            }}
          />
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">
                {displayAccountName(account.name)}
              </h1>
              {/* Editing needs the row's version for the LWW guard, and the
                  cache may not carry one — no version, no edit, honestly. */}
              {account.updated_at && (
                <button
                  type="button"
                  className="btn-quiet shrink-0"
                  onClick={() => setEditing(true)}
                >
                  Edit
                </button>
              )}
            </div>
            <p className="t-sub mt-1">
              {humanize(account.account_type)}
              {account.city ? ` · ${account.city}` : ""}
              {account.state ? `, ${account.state}` : ""}
            </p>
            <AccountOwner
              account={account}
              me={profile?.membershipId ?? null}
              admin={isAdmin(profile?.role)}
              onGiven={load}
            />
          </>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {account.strategic_importance === "STRATEGIC" && (
            <span className="tag tag-solid">Strategic</span>
          )}
          {account.relationship_status && (
            <span className="tag">{humanize(account.relationship_status)}</span>
          )}
          {parentName && (
            <Link
              href={`/accounts/${account.parent_account_id}`}
              className="tag tag-accent"
            >
              Part of {parentName}
            </Link>
          )}
          {account.has_display_wall && (
            <span
              className={
                displayMonths === null || displayMonths >= 6
                  ? "tag tag-danger"
                  : "tag tag-success"
              }
            >
              {displayMonths === null
                ? "Display never checked"
                : `Display checked ${displayMonths}mo ago`}
            </span>
          )}
        </div>

        {offline && (
          <p className="t-hint mt-3">
            Offline — showing what&apos;s cached on this device.
          </p>
        )}

        {/* EVERYTHING THIS ACCOUNT CAN HAVE DONE TO IT, at the top (Bianca
            and João, 2026-09-16): a visit or a quote. "Add a visit" and not
            "Log" — a visit is either one that happened or one being
            planned, so the button asks which before it goes anywhere. */}
        <div className="acct-actions mt-4">
          <button
            type="button"
            className="btn-primary"
            aria-expanded={visitChoice}
            onClick={() => setVisitChoice((v) => !v)}
          >
            Add a visit
          </button>
          <Link
            href={`/accounts/${id}/new-deal?stage=QUOTE`}
            className="btn-secondary"
          >
            Create a quote
          </Link>
        </div>
        {visitChoice && (
          <div className="acct-visit-choice">
            <Link href={`/say?account=${id}`} className="btn-secondary">
              It happened — log it
            </Link>
            <Link href={`/visits?plan=${id}`} className="btn-secondary">
              Plan it
            </Link>
          </div>
        )}
      </section>

      {/* Champion first — the elected internal advocate (D50) */}
      {contacts.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Contacts</h2>
            <span className="t-meta">{contacts.length}</span>
          </div>
          <ul className="list">
            {contacts.map((c) => (
              <li key={c.id} className="row">
                <span className="row-lead">
                  {c.name
                    .split(" ")
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")}
                </span>
                <span className="row-body">
                  <span className="flex items-center gap-2">
                    <span className="t-title truncate">{c.name}</span>
                    {c.is_champion && (
                      <span className="tag tag-accent">Champion</span>
                    )}
                    {c.influence_level === "DECISION_MAKER" && (
                      <span className="tag tag-accent">Decision maker</span>
                    )}
                  </span>
                  <span className="t-sub block truncate">
                    {c.job_title ?? "Contact"}
                  </span>
                  {/* reaching this person is the point — actions, not text */}
                  {(c.phone || c.email) && (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {c.phone && (
                        <a href={telHref(c.phone)} className="tag tag-accent">
                          Call {formatPhone(c.phone)}
                        </a>
                      )}
                      {c.email && (
                        <a href={`mailto:${c.email}`} className="tag">
                          Email
                        </a>
                      )}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {account.strategic_importance === "STRATEGIC" &&
        !champion &&
        !offline && (
          <p className="card card-pad t-sub" style={{ color: "var(--danger)" }}>
            Strategic account with no elected champion — pick one on your next
            visit.
          </p>
        )}

      {/* What's owed */}
      {actions.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">What&apos;s owed here</h2>
            <Link href="/visits" className="t-action">
              Visits
            </Link>
          </div>
          <ul className="list">
            {actions.map((a) => (
              <li key={a.id} className="row">
                <span className="row-lead">
                  <CalendarIcon size={18} />
                </span>
                <span className="row-body">
                  <span className="t-title block truncate">{a.action}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="t-meta">Due {formatDay(a.due_date)}</span>
                    {a.objective && (
                      <span className="tag tag-accent">
                        {a.objective.replaceAll("_", " ")}
                      </span>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Pipeline on this account — the section stays visible even with no
          deals yet, or the only door to /new-deal would be unreachable. */}
      <section>
        <div className="section-head">
          <h2 className="t-section">Opportunities</h2>
          <Link href={`/accounts/${account.id}/new-deal`} className="t-action">
            New deal
          </Link>
        </div>
        {opportunities.length === 0 ? (
          <p className="t-sub">No deals yet.</p>
        ) : (
          <ul className="list">
            {opportunities.map((o) => (
              <li key={o.id} className="row">
                <span className="row-body">
                  <span className="flex items-center gap-2">
                    <span className="t-title truncate">{o.name}</span>
                    {/* Opens the stage sheet (Task 6) — the pill is the door
                        to advancing the deal, not just a status readout. */}
                    <button
                      type="button"
                      className="tag"
                      onClick={() => setStageSheetOpp(o)}
                    >
                      {humanize(o.stage)}
                    </button>
                  </span>
                  <span className="t-sub block truncate">
                    {o.estimated_revenue
                      ? usd(Number(o.estimated_revenue))
                      : "no value set"}
                    {o.current_status ? ` · ${o.current_status}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* GMX's sell-in to this door — the synced order book, one line and a
          door to the full list. Rendered only when the account is linked to
          an order customer and something has synced. */}
      {orderSummary && orderSummary.count > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Orders</h2>
            <Link href={`/orders?account=${id}`} className="t-action">
              All of them
            </Link>
          </div>
          <p className="t-sub">
            {orderSummary.count} {orderSummary.count === 1 ? "order" : "orders"}{" "}
            ·{" "}
            {usd(orderSummary.value)}
            {orderSummary.open > 0
              ? ` · ${orderSummary.open} still moving`
              : " · none open"}
          </p>
        </section>
      )}

      <AccountNetwork
        account={account}
        relationships={relationships}
        offline={offline}
        onLinked={(r) => setRelationships((list) => [...list, r])}
      />

      {/* Account history — the activities as they happened, and the notes
          people added beside them (Bianca, 2026-09-18: "add note para ir
          atualizando o que está acontecendo"). One timeline, newest first. */}
      <section>
        <div className="section-head">
          <h2 className="t-section">History</h2>
          {noteDraft === null ? (
            <button
              type="button"
              className="t-action"
              onClick={() => {
                setNoteDraft("");
                setNoteError(null);
              }}
            >
              Add note
            </button>
          ) : (
            <span className="t-meta">{history.length}</span>
          )}
        </div>
        {noteDraft !== null && (
          <div className="card card-pad note-compose">
            <textarea
              className="field"
              rows={3}
              autoFocus
              placeholder="What happened, or what was decided — e.g. talked to Michelle, we need to buy their vendor package."
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              aria-label="Note"
            />
            {noteError && (
              <p className="t-sub" style={{ color: "var(--danger)" }}>
                {noteError}
              </p>
            )}
            <div className="note-compose-actions">
              <button
                type="button"
                className="btn-quiet"
                onClick={() => setNoteDraft(null)}
                disabled={noteBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void saveNote()}
                disabled={noteBusy}
              >
                Save note
              </button>
            </div>
          </div>
        )}
        {history.length === 0 ? (
          <p className="t-sub">
            Nothing recorded here yet. The first visit you log, or a note you
            add, starts this account&apos;s history.
          </p>
        ) : (
          <ul className="list">
            {history.map((h) => (
              <li key={`${h.kind}-${h.id}`} className="row">
                <span className="row-lead flex-col leading-none">
                  <span className="text-[15px] font-bold">
                    {new Date(h.at).getDate()}
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
                    {new Date(h.at).toLocaleString("en-US", {
                      month: "short",
                    })}
                  </span>
                </span>
                <span className="row-body">
                  <span className="t-title block">
                    {h.kind === "note"
                      ? `Note${h.author ? ` · ${h.author}` : ""}`
                      : `${humanize(h.activityType)}${h.author ? ` · ${h.author}` : ""}`}
                  </span>
                  {h.text && (
                    <span className="t-sub block" style={{ whiteSpace: "pre-line" }}>
                      {h.text}
                    </span>
                  )}
                  {h.keyInfo && (
                    <span className="t-hint mt-1 flex items-start gap-1.5">
                      <CheckIcon size={12} style={{ marginTop: 2 }} />
                      {h.keyInfo}
                    </span>
                  )}
                  <ViaAgent via={h.via} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Email — threads where a contact of this account participates (D35).
          Rendered only when the sync has produced something. */}
      {threads.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="t-section">Email</h2>
            <span className="t-meta">{threads.length}</span>
          </div>
          <ul className="list">
            {threads.map((t) => (
              <li key={t.id} className="row">
                {/* the lead slot always renders — rows must share a left edge */}
                {t.last_message_at ? (
                  <span className="row-lead flex-col leading-none">
                    <span className="text-[15px] font-bold">
                      {new Date(t.last_message_at).getDate()}
                    </span>
                    <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
                      {new Date(t.last_message_at).toLocaleString("en-US", {
                        month: "short",
                      })}
                    </span>
                  </span>
                ) : (
                  <span className="row-lead">@</span>
                )}
                <span className="row-body">
                  <span className="t-title line-clamp-1 block">
                    {t.subject ?? "No subject"}
                  </span>
                  <span className="t-sub block">
                    {t.last_direction === "INBOUND"
                      ? "Their message is the latest — reply may be owed"
                      : "You wrote last"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stageSheetOpp && (
        <DealStageSheet
          opportunity={stageSheetOpp}
          hasOpenAction={actions.some(
            (n) => n.opportunity_id === stageSheetOpp.id,
          )}
          onClose={() => {
            setStageSheetOpp(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
