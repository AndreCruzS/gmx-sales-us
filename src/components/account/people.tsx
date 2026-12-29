"use client";

// WHO THERE IS TO TALK TO at a dealer, how to reach them, and which of the two
// people it must have is still missing: the one who decides and the legend. In
// production, on the day this was drawn, 15 of 174 dealers had anybody at all.

import { useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { SidePanel } from "@/components/side-panel";
import { applyDecisionMaker, decisionMakerPatch, isDecisionMaker, type InfluenceLevel } from "@/lib/domain/decision-maker";
import { displayAccountName, formatPhone, telHref } from "@/lib/format";
import { writeNow } from "@/lib/offline/write-now";
import type { Account, Contact } from "./types";

export function DealerPeople({
  account,
  contacts,
  offline = false,
  onSaved,
}: {
  account: Account;
  contacts: readonly Contact[];
  /** Only what the device holds: what is missing here may exist. */
  offline?: boolean;
  /** Somebody was added or changed, and it was sent if there was a signal. */
  onSaved: (c: Contact) => void;
}) {
  const [open, setOpen] = useState<Contact | "new" | null>(null);
  const missing = [
    contacts.some((c) => isDecisionMaker(c.influence_level)) ? null : "No decision maker named",
    contacts.some((c) => c.is_champion) ? null : "No legend named",
  ].filter((m): m is string => m !== null);

  return (
    <section>
      <div className="section-head">
        <h2 className="t-section">People</h2>
        <button type="button" className="t-action" onClick={() => setOpen("new")}>
          Add a person
        </button>
      </div>
      {contacts.length === 0 ? (
        <p className="acct-missing">{offline ? "Nobody on this device." : "Nobody on file yet."}</p>
      ) : (
        <ul className="acct-people">
          {contacts.map((c) => (
            <li key={c.id}>
              <span className="acct-person">
                <strong>{c.name}</strong>
                {isDecisionMaker(c.influence_level) && <span className="stage-tag" data-mark="high">Decides</span>}
                {c.is_champion && <span className="stage-tag" data-mark="high">Legend</span>}
              </span>
              <span className="t-sub">{c.job_title ?? "No job title"}</span>
              <span className="acct-reach">
                {c.phone && <a href={telHref(c.phone)}>{`Call ${formatPhone(c.phone)}`}</a>}
                {c.email && <a href={`mailto:${c.email}`}>E-mail</a>}
                {!c.phone && !c.email && <span className="t-sub">No phone or e-mail</span>}
                {c.updated_at && (
                  <button type="button" onClick={() => setOpen(c)} aria-label={`Edit ${c.name}`}>
                    Edit
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!offline && missing.length > 0 && <p className="acct-owed">{missing.join(" · ")}</p>}
      {open !== null && (
        <PersonPanel account={account} person={open === "new" ? null : open} onClose={() => setOpen(null)} onSaved={onSaved} />
      )}
    </section>
  );
}

function PersonPanel({
  account,
  person,
  onClose,
  onSaved,
}: {
  account: Account;
  person: Contact | null;
  onClose: () => void;
  onSaved: (c: Contact) => void;
}) {
  const { profile } = useOffline();
  const [name, setName] = useState(person?.name ?? "");
  const [title, setTitle] = useState(person?.job_title ?? "");
  const [email, setEmail] = useState(person?.email ?? "");
  const [phone, setPhone] = useState(person?.phone ?? "");
  const [decides, setDecides] = useState(isDecisionMaker(person?.influence_level));
  const [legend, setLegend] = useState(person?.is_champion ?? false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!profile || busy) return;
    if (!name.trim()) {
      setError("The person needs a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const said = {
      name: name.trim(),
      job_title: title.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      is_champion: legend,
    };
    const level = (person?.influence_level ?? null) as InfluenceLevel | null;
    try {
      if (person) {
        // The level travels only when the control moved (decision-maker.ts).
        await writeNow("contact", { id: person.id, ...said, ...decisionMakerPatch(level, decides) }, person.updated_at!);
        // Its version is the server's to say: no second edit until it is read again.
        onSaved({ ...person, ...said, influence_level: applyDecisionMaker(level, decides), updated_at: undefined });
      } else {
        const id = crypto.randomUUID();
        const influence_level = applyDecisionMaker(null, decides);
        await writeNow("contact", { id, org_id: profile.orgId, account_id: account.id, ...said, influence_level });
        onSaved({ id, ...said, influence_level });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <SidePanel title={person ? "Edit the person" : "Add a person"} crumb={displayAccountName(account.name)} onClose={onClose}>
      <form
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="rec-field">
          <span>Name</span>
          <input className="field" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="rec-field">
          <span>Job title</span>
          <input className="field" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="rec-field">
          <span>Phone</span>
          <input className="field" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="rec-field">
          <span>E-mail</span>
          <input className="field" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <fieldset className="rec-choice">
          <legend>Who they are here</legend>
          <label data-on={decides || undefined}>
            <input type="checkbox" checked={decides} onChange={(e) => setDecides(e.target.checked)} />
            <span>
              <strong>Decision maker</strong>
              <span>In charge of purchasing, or can influence it</span>
            </span>
          </label>
          <label data-on={legend || undefined}>
            <input type="checkbox" checked={legend} onChange={(e) => setLegend(e.target.checked)} />
            <span>
              <strong>Legend</strong>
              <span>Takes the lead and drives Maximo sales</span>
            </span>
          </label>
        </fieldset>
        {error && (
          <p className="op-alert" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save the person"}
        </button>
      </form>
    </SidePanel>
  );
}
