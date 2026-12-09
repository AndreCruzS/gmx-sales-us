"use client";

// NEW WALL — step 1 begins here. A wall is started on an ACCOUNT: the dealer,
// the yard, the region and the rep are read from it, never typed (the
// prototype kept only "LOS ALAMITOS" and lost the dealer). An admin picks any
// account of the org, and so does step 1's team: whoever asks for walls starts
// her own (8 Dec).
//
// A project has an OWNER and no sales rep (meeting of 8 Dec 2026): a display
// wall is a sample coordinated by whoever asks for it. The owner is whoever is
// starting the project unless another is named; the owner is the first person
// with step 1, and is told by e-mail when it is somebody else. The store's
// POINT OF CONTACT — who to talk to there, where the wall will stand — is
// written here too, starting from the account's own address.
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
import { addYard, createWall, searchAccounts, sendStepMail, type WallContact } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { canStartWall } from "@/lib/walls/logic";
import type { WallAccountHit } from "@/lib/walls/types";
import { canAddYard, stateCode, stateName, yardDraft, yardNote, yardProblem } from "@/lib/walls/yard";

/** The point of contact, in the order it is asked. */
const CONTACT: readonly { key: keyof WallContact; label: string; placeholder?: string; wide?: boolean; type?: string }[] = [
  { key: "contact_name", label: "Name", placeholder: "The store's manager" },
  { key: "contact_phone", label: "Phone", type: "tel" },
  { key: "contact_email", label: "E-mail", type: "email", wide: true },
  { key: "store_street", label: "Street", wide: true },
  { key: "store_city", label: "City" },
  { key: "store_state", label: "State", placeholder: "CA" },
  { key: "store_zip", label: "ZIP" },
];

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
  // "" is whoever is starting the project.
  const [ownerId, setOwnerId] = useState("");
  const [contact, setContact] = useState<WallContact>({});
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

  /** The account is picked: the store's address starts from the account's own, where nothing was typed. */
  function pick(a: WallAccountHit) {
    setAccount(a);
    setContact((c) => ({
      ...c,
      store_street: c.store_street?.trim() ? c.store_street : (a.address ?? ""),
      store_city: c.store_city?.trim() ? c.store_city : (a.city ?? ""),
      store_state: c.store_state?.trim() ? c.store_state : (a.state ?? ""),
    }));
  }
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
      pick(got);
      setYardSaid(yardNote(got.status, got.name));
      setYard(null);
    } catch (err) {
      setYardError(err instanceof Error ? err.message : "The yard could not be added");
    } finally {
      setAdding(false);
    }
  }
  // Anybody of the module can own a project; "" stands for whoever is starting it.
  const owners = people
    .filter((p) => p.active && p.is_member && p.membership_id !== access.membershipId)
    .sort((a, b) => personName(a.membership_id, people).localeCompare(personName(b.membership_id, people)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createWall({
        accountId: account.id,
        ownerId: ownerId || null,
        priority,
        targetDeadline: deadline || null,
        displayType,
        contact,
      });
      // Somebody else owns it: starting the project is what tells her. When the
      // e-mail does not go, the project page says so and step 1 keeps it owed.
      const told = ownerId
        ? await sendStepMail(id, 1, "owner").then(
            () => true,
            () => false,
          )
        : true;
      await reloadBoard().catch(() => undefined);
      router.replace(told ? `/walls/${id}` : `/walls/${id}?untold=1`);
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
                      onClick={() => pick(h)}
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

      <div className="dw-field dw-field-pick" role="group" aria-label="Project owner">
        <span className="dw-label">Project owner</span>
        <ChipSelect
          label="Project owner"
          allLabel="Me"
          value={ownerId}
          options={owners.map((p) => ({ id: p.membership_id, label: personName(p.membership_id, people) }))}
          onChange={setOwnerId}
        />
        <span className="t-hint">
          {ownerId
            ? `${personName(ownerId, people)} will be told by e-mail when the project is started.`
            : "Whoever the team goes back to about this project. Step 1 starts with the owner."}
        </span>
      </div>

      {/* Who to talk to at the store, and where the wall will stand. Where the
          pallet ships is said later, in Shipping & Delivery, and may differ. */}
      <div className="dw-contact" role="group" aria-label="Point of contact at the store">
        <span className="dw-label dw-contact-head">Point of contact at the store</span>
        {CONTACT.map((f) => (
          <label key={f.key} className={`dw-field${f.wide ? " dw-field-wide" : ""}`}>
            <span className="dw-label">{f.label}</span>
            <input
              type={f.type ?? "text"}
              className="field"
              maxLength={200}
              placeholder={f.placeholder}
              value={contact[f.key] ?? ""}
              onChange={(e) => setContact({ ...contact, [f.key]: e.target.value })}
            />
          </label>
        ))}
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
