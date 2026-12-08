"use client";

// NEW WALL — step 1 begins here. A wall is started on an ACCOUNT: the dealer,
// the yard, the region and the rep are read from it, never typed (the
// prototype kept only "LOS ALAMITOS" and lost the dealer). An admin picks any
// account of the org; the Sales team picks among the ones it sells to.
//
// A yard the search does not find is ADDED here, by whoever starts the
// project (Alexandre, 7 Dec: somebody who is only in Display Walls keeps no
// accounts, and "ask the rep to add it first" stopped him at the door). The
// search stays first; the yard's name, town and state make the account, and a
// name already in Accounts is that account.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { SearchIcon } from "@/components/icons";
import { useWallShell } from "@/components/walls/wall-context";
import { addYard, createWall, searchAccounts } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { canStartWall } from "@/lib/walls/logic";
import type { WallAccountHit } from "@/lib/walls/types";
import { canAddYard, stateCode, stateName, yardDraft, yardNote, yardProblem } from "@/lib/walls/yard";

export default function NewWallPage() {
  const { access, defs, people, reloadBoard } = useWallShell();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; hits: WallAccountHit[] } | null>(null);
  const [account, setAccount] = useState<WallAccountHit | null>(null);
  // The yard being added, while its three fields are open; what was said of it once it is picked.
  const [yard, setYard] = useState<{ name: string; city: string; state: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [yardSaid, setYardSaid] = useState<string | null>(null);
  // Said inside the yard's own block: the form's own error sits under the whole form.
  const [yardError, setYardError] = useState<string | null>(null);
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
  const mayAdd = canAddYard(access, defs);
  const yardState = yard ? stateCode(yard.state) : null;

  async function saveYard() {
    if (!yard || adding) return;
    const problem = yardProblem(yard);
    if (problem) {
      setYardError(problem);
      return;
    }
    setAdding(true);
    setYardError(null);
    try {
      const got = await addYard({ name: yard.name, city: yard.city, state: stateCode(yard.state) ?? "" });
      setAccount(got);
      setRepId(got.owner_id ?? "");
      setYardSaid(yardNote(got.status, got.name));
      setYard(null);
    } catch (err) {
      setYardError(err instanceof Error ? err.message : "The yard could not be added");
    } finally {
      setAdding(false);
    }
  }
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
                setYardSaid(null);
              }}
            >
              Change
            </button>
          </div>
        ) : yard ? (
          // The yard's three fields. Enter in any of them adds it; the project's own
          // form is not sent from here.
          <div
            className="dw-yard"
            role="group"
            aria-label="Add the yard to Accounts"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void saveYard();
              }
            }}
          >
            <label className="dw-field dw-field-wide">
              <span className="dw-label">Yard</span>
              <input
                type="text"
                className="field"
                autoFocus
                maxLength={120}
                placeholder="Ganahl Anaheim"
                value={yard.name}
                onChange={(e) => setYard({ ...yard, name: e.target.value })}
              />
              <span className="t-hint">The company and its town, as on its business card.</span>
            </label>
            <label className="dw-field">
              <span className="dw-label">Town</span>
              <input
                type="text"
                className="field"
                maxLength={80}
                placeholder="Anaheim"
                value={yard.city}
                onChange={(e) => setYard({ ...yard, city: e.target.value })}
              />
            </label>
            <label className="dw-field">
              <span className="dw-label">State</span>
              <input
                type="text"
                className="field"
                maxLength={24}
                placeholder="CA"
                autoCapitalize="characters"
                value={yard.state}
                onChange={(e) => setYard({ ...yard, state: e.target.value })}
              />
              <span className="dw-yard-read">{yardState ? stateName(yardState) : ""}</span>
            </label>
            {yardError && (
              <p className="dw-error dw-yard-error" role="alert">
                {yardError}
              </p>
            )}
            <div className="dw-yard-actions">
              <button type="button" className="btn-secondary" disabled={adding} onClick={() => void saveYard()}>
                {adding ? "Adding…" : "Add to Accounts and use it"}
              </button>
              <button type="button" className="dw-link" disabled={adding} onClick={() => setYard(null)}>
                Back to the search
              </button>
            </div>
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
                No account matches “{term}”.
                {!mayAdd && " A wall is started on an existing account; ask the rep to add the yard first."}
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
            {mayAdd && term.length >= 2 && hits !== null && (
              <button
                type="button"
                className="btn-secondary dw-yard-open"
                onClick={() => {
                  setError(null);
                  setYardError(null);
                  setYard(yardDraft(term));
                }}
              >
                {hits.length === 0 ? `Add “${term}” to Accounts` : `Not in the list? Add “${term}” to Accounts`}
              </button>
            )}
          </>
        )}
        {account && yardSaid && <p className="t-hint">{yardSaid}</p>}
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
