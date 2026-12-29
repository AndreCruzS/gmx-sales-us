"use client";

// WHO THIS ACCOUNT TRADES WITH (D4): one row per counterpart — a contractor that
// both buys here AND was referred here is one relationship in the rep's head,
// not two — and the panel to say so the day you learn it ("nem sempre sabemos
// de cara", Andre, 2026-09-02). A link a spreadsheet later proves lands here
// too, by the sell-through trigger.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Choice } from "@/components/dealer-records";
import { ChevronRightIcon, SearchIcon } from "@/components/icons";
import { useOffline } from "@/components/offline-provider";
import { SidePanel } from "@/components/side-panel";
import { CHAIN_HEADING, CHAIN_ORDER, chainPosition, resolvePosition, type ChainPosition } from "@/lib/domain/chain";
import { humanize, type RelationshipType } from "@/lib/domain/enums";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer, type CachedAccount } from "@/lib/offline";
import { writeNow } from "@/lib/offline/write-now";
import type { Account, Relationship } from "./types";

interface Counterpart {
  id: string;
  name: string;
  type: string;
  phrases: string[];
  positions: ChainPosition[];
}

function counterparts(account: Account, relationships: readonly Relationship[]) {
  const byAccount = new Map<string, Counterpart>();
  for (const r of relationships) {
    const isA = r.account_a_id === account.id;
    const other = isA ? r.b : r.a;
    const otherId = isA ? r.account_b_id : r.account_a_id;
    if (!other) continue;
    const entry = byAccount.get(otherId) ?? { id: otherId, name: other.name, type: other.account_type, phrases: [], positions: [] };
    // Phrased in the direction it is stored: inverting "purchases from" into
    // "supplies to" would be guessing at semantics the data doesn't carry.
    entry.phrases.push(
      isA ? `This account ${humanize(r.relationship_type).toLowerCase()} them` : `${humanize(r.relationship_type)} this account`,
    );
    entry.positions.push(chainPosition(r.relationship_type, isA));
    byAccount.set(otherId, entry);
  }
  return [...byAccount.values()].map((e) => ({ ...e, position: resolvePosition(e.positions) }));
}

export function AccountNetwork({
  account,
  relationships,
  dealer = false,
  offline = false,
  onLinked,
}: {
  account: Account;
  relationships: readonly Relationship[];
  /** On a dealer the question is who supplies it, and not knowing is said. */
  dealer?: boolean;
  /** The device does not hold connections: nothing is said of what is missing. */
  offline?: boolean;
  onLinked: (r: Relationship) => void;
}) {
  const [adding, setAdding] = useState(false);
  // Grouped so the section reads down the channel: who supplies this account,
  // who sits alongside it, and where the demand is.
  const groups = useMemo(() => {
    const all = counterparts(account, relationships);
    return CHAIN_ORDER.map((position) => ({
      position,
      heading: CHAIN_HEADING[position],
      entries: all.filter((n) => n.position === position),
    })).filter((g) => g.entries.length > 0);
  }, [account, relationships]);
  const supplied = groups.some((g) => g.position === "upstream");

  return (
    <section>
      <div className="section-head">
        <h2 className="t-section">{dealer ? "Who supplies them" : "Commercial network"}</h2>
        <button type="button" className="t-action" onClick={() => setAdding(true)}>
          Add a connection
        </button>
      </div>
      {offline && groups.length === 0 && <p className="acct-missing">Connections need a signal.</p>}
      {dealer && !supplied && !offline && (
        <div className="acct-missing">
          <p>Not on file. A distributor&apos;s monthly file that names this dealer fills it in by itself.</p>
          <button type="button" className="btn-secondary act-btn" onClick={() => setAdding(true)}>
            Say who supplies them
          </button>
        </div>
      )}
      {!dealer && !offline && groups.length === 0 && (
        <p className="t-sub">
          No connections on file yet. Who do they buy from? Link it the day you learn it — a sell-through file that proves a
          link adds it here on its own.
        </p>
      )}
      {groups.map((group) => (
        <div key={group.position}>
          {/* The heading only earns its place when there is a side to tell apart. */}
          {(groups.length > 1 || (dealer && group.position !== "upstream")) && <p className="t-hint pt-1">{group.heading}</p>}
          <ul className="list">
            {group.entries.map((n) => (
              <li key={n.id}>
                <Link href={`/accounts/${n.id}`} className="row">
                  {!dealer && (
                    <span className="row-lead" style={{ fontSize: 10, fontWeight: 700 }}>
                      {n.type.slice(0, 3)}
                    </span>
                  )}
                  <span className="row-body">
                    <span className="t-title block truncate">{displayAccountName(n.name)}</span>
                    <span className="t-sub block">{n.phrases.join(" · ")}</span>
                  </span>
                  <ChevronRightIcon size={14} style={{ color: "var(--ink-muted)" }} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {adding && <LinkPanel account={account} onClose={() => setAdding(false)} onLinked={onLinked} />}
    </section>
  );
}

/* The trade's four everyday links; the rarer ones can join when somebody needs them. */
const LINKS: readonly { key: RelationshipType; label: string }[] = [
  { key: "PURCHASES_FROM", label: "They buy from" },
  { key: "SUPPLIES", label: "They supply" },
  { key: "WORKS_WITH", label: "They work with" },
  { key: "REFERRED_BY", label: "They were referred by" },
];

function LinkPanel({ account, onClose, onLinked }: { account: Account; onClose: () => void; onLinked: (r: Relationship) => void }) {
  const { profile } = useOffline();
  const [type, setType] = useState<RelationshipType>("PURCHASES_FROM");
  const [other, setOther] = useState<CachedAccount | null>(null);
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<readonly CachedAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void getOfflineLayer()
      .local.getAccounts()
      .then((list) => {
        if (!gone) setAccounts(list);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  const q = query.trim().toLowerCase();
  // Who they buy from is a house first: with nothing typed, the houses.
  const found = accounts
    .filter((a) => a.id !== account.id && (q ? a.name.toLowerCase().includes(q) : type !== "PURCHASES_FROM" || a.account_type === "DISTRIBUTOR"))
    .slice(0, 8);

  async function save() {
    if (!profile || busy) return;
    if (!other) {
      setError("Pick the other company.");
      return;
    }
    setBusy(true);
    setError(null);
    const row = {
      id: crypto.randomUUID(),
      account_a_id: account.id,
      relationship_type: type,
      account_b_id: other.id,
    };
    try {
      await writeNow("account_relationship", { ...row, org_id: profile.orgId, created_by: profile.membershipId });
      onLinked({
        ...row,
        a: { name: account.name, account_type: account.account_type },
        b: { name: other.name, account_type: other.account_type },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <SidePanel title="Add a connection" crumb={displayAccountName(account.name)} onClose={onClose}>
      <form
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Choice legend="How they connect" value={type} options={LINKS} onChange={setType} />
        <div className="rec-field">
          <span>The other company</span>
          {other ? (
            <span className="acct-picked">
              <strong>{displayAccountName(other.name)}</strong>
              <button type="button" className="btn-quiet" onClick={() => setOther(null)}>
                Change
              </button>
            </span>
          ) : (
            <>
              <label className="search-field">
                <SearchIcon size={16} />
                <input type="search" placeholder="Find the other company" aria-label="Find the other company" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <ul className="acct-found">
                {found.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => setOther(a)}>
                      <strong>{displayAccountName(a.name)}</strong>
                      <span>{[humanize(a.account_type), a.city].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {error && (
          <p className="op-alert" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Link them"}
        </button>
      </form>
    </SidePanel>
  );
}
