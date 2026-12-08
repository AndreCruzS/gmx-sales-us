"use client";

// "Start the cards" by hand, for a dealer whose PK predates the cards or was
// never recorded. The dealer is found the way the quote form finds an account:
// over the accounts saved on this device, dealers only. A rep starts them for
// himself; an admin or a manager also picks the rep (none leaves the dealer
// under "No rep yet").

import { useEffect, useMemo, useState } from "react";
import { ChipSelect, type ChipOption } from "@/components/chip-select";
import { SearchIcon } from "@/components/icons";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer, type CachedAccount } from "@/lib/offline";
import { startCards } from "@/lib/openings/data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function StartCards({
  reps,
  onStarted,
}: {
  /** For an admin or a manager: the reps to choose from. Leave out for a rep. */
  reps?: readonly ChipOption[];
  onStarted: (openingId: string) => void;
}) {
  const [accounts, setAccounts] = useState<CachedAccount[]>([]);
  const [query, setQuery] = useState("");
  const [repId, setRepId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    getOfflineLayer()
      .local.getAccounts()
      .then((all) => {
        if (!gone) setAccounts(all.filter((a) => a.account_type === "DEALER"));
      })
      .catch((e: unknown) => {
        if (!gone) setError(e instanceof Error ? e.message : "The dealers on this device could not be read");
      });
    return () => {
      gone = true;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const hits = useMemo(
    () =>
      q
        ? accounts
            .filter((a) => `${a.name} ${a.city ?? ""}`.toLowerCase().includes(q))
            .sort((a, b) => a.name.localeCompare(b.name))
            .slice(0, 20)
        : [],
    [accounts, q],
  );

  async function start(accountId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await startCards(getSupabaseBrowserClient(), accountId, repId || undefined);
      setQuery("");
      onStarted(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The cards could not be started");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="op-start" aria-label="Start the cards">
      {reps && (
        <div className="op-start-rep">
          <ChipSelect
            label="The rep who works this dealer"
            allLabel="No rep yet"
            value={repId}
            options={reps}
            disabled={busy}
            onChange={setRepId}
          />
        </div>
      )}
      <label className="search-field">
        <SearchIcon size={16} />
        <input
          type="search"
          enterKeyHint="search"
          placeholder="Find the dealer…"
          aria-label="Find the dealer"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {q && hits.length === 0 && <p className="t-sub">No dealer matches that.</p>}
      {hits.length > 0 && (
        <ul className="list">
          {hits.map((a) => (
            <li key={a.id}>
              <button type="button" className="row" disabled={busy} onClick={() => void start(a.id)}>
                <span className="row-body">
                  <span className="t-title block truncate">{displayAccountName(a.name)}</span>
                  {a.city && <span className="t-sub block truncate">{a.city}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
