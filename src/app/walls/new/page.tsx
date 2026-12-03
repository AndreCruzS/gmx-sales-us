"use client";

// NEW WALL — step 1 begins here. A wall is started on an ACCOUNT: the dealer,
// the yard, the region and the rep are read from it, never typed (the
// prototype kept only "LOS ALAMITOS" and lost the dealer). An admin picks any
// account of the org; the Sales team picks among the ones it sells to.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { SearchIcon } from "@/components/icons";
import { useWallShell } from "@/components/walls/wall-context";
import { createWall, searchAccounts } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { canStartWall } from "@/lib/walls/logic";
import type { WallAccountHit } from "@/lib/walls/types";

export default function NewWallPage() {
  const { access, defs, people, reloadBoard } = useWallShell();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; hits: WallAccountHit[] } | null>(null);
  const [account, setAccount] = useState<WallAccountHit | null>(null);
  const [repId, setRepId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [displayType, setDisplayType] = useState("");
  const [priority, setPriority] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const term = q.trim();
  useEffect(() => {
    if (account || term.length < 2) return;
    let stale = false;
    const t = setTimeout(() => {
      searchAccounts(term)
        .then((hits) => {
          if (!stale) setFound({ q: term, hits });
        })
        .catch((e: unknown) => {
          if (!stale) setError(e instanceof Error ? e.message : "Search failed");
        });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [term, account]);

  if (!canStartWall(access, defs)) {
    return (
      <p className="dw-note">Only the Sales team or a Display Walls admin starts a project.</p>
    );
  }

  const hits = found && found.q === term ? found.hits : null;
  const reps = people
    .filter((p) => p.active && p.role !== "wall")
    .sort((a, b) => personName(a.membership_id, people).localeCompare(personName(b.membership_id, people)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createWall({
        accountId: account.id,
        salesRepId: repId || null,
        priority,
        targetDeadline: deadline || null,
        displayType,
      });
      await reloadBoard().catch(() => undefined);
      router.replace(`/walls/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The project could not be started");
      setBusy(false);
    }
  }

  return (
    <form className="dw-page dw-form" onSubmit={submit}>
      <header className="dw-head">
        <h1 className="t-page">New project</h1>
      </header>

      <section className="dw-field">
        <span className="dw-label">Account</span>
        {account ? (
          <div className="dw-picked">
            <span>
              <strong>{account.name}</strong>
              <span className="dw-row-meta">
                {[account.parent_name, [account.city, account.state].filter(Boolean).join(", "), account.region]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setAccount(null);
                setRepId("");
              }}
            >
              Change
            </button>
          </div>
        ) : (
          <>
            <label className="search-field">
              <SearchIcon size={16} />
              <input
                type="search"
                placeholder="Search the dealer yard by name or town"
                aria-label="Search accounts"
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            {term.length >= 2 && hits !== null && hits.length === 0 && (
              <p className="t-hint">
                No account matches “{term}”. A wall is started on an existing account; ask the rep to add the yard
                first.
              </p>
            )}
            {hits !== null && hits.length > 0 && (
              <ul className="dw-hits">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      className="dw-hit"
                      onClick={() => {
                        setAccount(h);
                        setRepId(h.owner_id ?? "");
                      }}
                    >
                      <strong>{h.name}</strong>
                      <span className="dw-row-meta">
                        {[h.parent_name, [h.city, h.state].filter(Boolean).join(", "), h.region]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <div className="dw-field dw-field-pick" role="group" aria-label="Sales rep">
        <span className="dw-label">Sales rep</span>
        <ChipSelect
          label="Sales rep"
          allLabel="The account’s owner"
          value={repId}
          options={reps.map((p) => ({ id: p.membership_id, label: personName(p.membership_id, people) }))}
          onChange={setRepId}
        />
      </div>

      <label className="dw-field">
        <span className="dw-label">Target deadline</span>
        <input type="date" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </label>

      <label className="dw-field">
        <span className="dw-label">Display type</span>
        <input
          type="text"
          className="field"
          placeholder="Wall, counter, facade…"
          value={displayType}
          onChange={(e) => setDisplayType(e.target.value)}
        />
      </label>

      {access.admin && (
        <label className="dw-check">
          <input type="checkbox" checked={priority} onChange={(e) => setPriority(e.target.checked)} />
          Priority — this wall skips the line
        </label>
      )}

      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary" disabled={!account || busy}>
        {busy ? "Starting…" : "Start the project"}
      </button>
    </form>
  );
}
