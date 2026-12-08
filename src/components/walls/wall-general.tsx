"use client";

// GENERAL — step 1's own section. The yard, its banner and its region are read
// from the account and cannot be typed. The rest is saved FIELD BY FIELD, on
// leaving the field: the prototype saved the whole profile with one button and
// two people overwrote each other. Each change is one line in the history.
//
// A project has an OWNER and no sales rep (meeting of 8 Dec 2026): a display
// wall is a sample coordinated by whoever asks for it. Changing the owner is
// confirmed, because the new owner is told by e-mail. The store's POINT OF
// CONTACT — who to talk to there, and where the wall will stand — is here too.

import { useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { sendStepMail, updateWall } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { canEditGeneral } from "@/lib/walls/logic";
import type { WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

type ContactField =
  | "contact_name"
  | "contact_phone"
  | "contact_email"
  | "store_street"
  | "store_city"
  | "store_state"
  | "store_zip";
type Field = "owner_id" | "display_type" | "target_deadline" | "next_action" | "request_notes" | ContactField;

/** The point of contact, in the order it is asked and read. */
const CONTACT: readonly { key: ContactField; label: string; placeholder?: string; wide?: boolean; type?: string }[] = [
  { key: "contact_name", label: "Name", placeholder: "The store's manager" },
  { key: "contact_phone", label: "Phone", type: "tel" },
  { key: "contact_email", label: "E-mail", type: "email", wide: true },
  { key: "store_street", label: "Street", wide: true },
  { key: "store_city", label: "City" },
  { key: "store_state", label: "State", placeholder: "CA" },
  { key: "store_zip", label: "ZIP" },
];

export function WallGeneral({ wall, onChanged }: { wall: WallInfo; onChanged: () => Promise<void> }) {
  const { access, defs, people } = useWallShell();
  const [saving, setSaving] = useState<Field | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The owner picked and not yet confirmed; null while nothing is being asked.
  const [newOwner, setNewOwner] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const editable = canEditGeneral(access, defs, wall);

  // Naming an owner is confirmed first: the person is told by e-mail, in the same act.
  async function confirmOwner() {
    if (!newOwner || saving) return;
    setSaving("owner_id");
    setError(null);
    setSaid(null);
    try {
      await updateWall(wall.id, { owner_id: newOwner });
      try {
        const res = await sendStepMail(wall.id, 1, "owner");
        if (res.sent.length) setSaid(`Told by e-mail: ${res.sent.join(", ")}.`);
      } catch (e) {
        setError(`Saved, but the e-mail was not sent: ${e instanceof Error ? e.message : "unknown reason"}`);
      }
      setNewOwner(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(null);
    }
  }

  async function save(field: Field, value: string) {
    const next = value.trim() || null;
    if ((wall[field] ?? null) === next) return;
    setSaving(field);
    setError(null);
    try {
      await updateWall(wall.id, { [field]: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(null);
    }
  }

  const byName = (a: string, b: string) =>
    personName(a, people).localeCompare(personName(b, people));
  // Whoever is active, plus whoever holds the field today — somebody who has
  // since left must still read as himself, not as "Nobody".
  const offer = (keep: string | null, ok: (p: (typeof people)[number]) => boolean) =>
    people
      .filter((p) => (p.active && ok(p)) || p.membership_id === keep)
      .map((p) => p.membership_id)
      .sort(byName);
  const members = offer(wall.owner_id, (p) => p.is_member);
  const place = [wall.account_address, wall.account_city, wall.account_state].filter(Boolean).join(", ");
  const store = [wall.store_street, wall.store_city, [wall.store_state, wall.store_zip].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const contact = [wall.contact_name, wall.contact_phone, wall.contact_email].filter(Boolean).join(" · ");

  return (
    <section className="dw-general">
      <dl className="dw-facts">
        <div>
          <dt>Dealer yard</dt>
          <dd>{wall.account_name}</dd>
        </div>
        {wall.parent_name && (
          <div>
            <dt>Dealer</dt>
            <dd>{wall.parent_name}</dd>
          </div>
        )}
        {place && (
          <div>
            <dt>Where</dt>
            <dd>{place}</dd>
          </div>
        )}
        {wall.region && (
          <div>
            <dt>Region</dt>
            <dd>{wall.region}</dd>
          </div>
        )}
        <div>
          <dt>Started</dt>
          <dd>
            {shortDate(wall.created_at)}
            {wall.created_by ? ` by ${personName(wall.created_by, people)}` : ""}
          </dd>
        </div>
      </dl>

      {editable ? (
        <div className="dw-fields" aria-busy={saving !== null}>
          {/* The app's own dropdown, never a native <select> (Andre, 3 Dec: "não vamos
              esquecer dos estilos do nosso dropdown"). */}
          <div className="dw-field dw-field-pick dw-field-wide" role="group" aria-label="Project owner">
            <span className="dw-label">Project owner</span>
            <ChipSelect
              label="Project owner"
              allLabel="Nobody yet"
              value={newOwner ?? wall.owner_id ?? ""}
              options={members.map((id) => ({ id, label: personName(id, people) }))}
              disabled={saving !== null}
              // A project keeps an owner once it has one: "nobody" is not a choice to save.
              onChange={(id) => {
                setSaid(null);
                setNewOwner(id && id !== wall.owner_id ? id : null);
              }}
            />
            {newOwner && (
              <div className="dw-owner-ask">
                <p>
                  {newOwner === access.membershipId
                    ? "You will be the owner of this project."
                    : `${personName(newOwner, people)} will be the owner of this project, and will be told by e-mail.`}
                </p>
                <div className="dw-actions">
                  <button
                    type="button"
                    className="btn-primary dw-btn"
                    disabled={saving !== null}
                    onClick={() => void confirmOwner()}
                  >
                    {saving === "owner_id" ? "Saving…" : newOwner === access.membershipId ? "Confirm" : "Confirm and send"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={saving !== null}
                    onClick={() => setNewOwner(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {said && <span className="t-hint">{said}</span>}
          </div>
          <label className="dw-field">
            <span className="dw-label">Target deadline</span>
            <input
              type="date"
              className="field"
              key={`d-${wall.target_deadline ?? ""}`}
              defaultValue={wall.target_deadline ?? ""}
              onBlur={(e) => save("target_deadline", e.target.value)}
            />
          </label>
          <label className="dw-field">
            <span className="dw-label">Display type</span>
            <input
              type="text"
              className="field"
              key={`t-${wall.display_type ?? ""}`}
              defaultValue={wall.display_type ?? ""}
              placeholder="Wall, counter, facade…"
              onBlur={(e) => save("display_type", e.target.value)}
            />
          </label>
          <label className="dw-field dw-field-wide">
            <span className="dw-label">Next action</span>
            <input
              type="text"
              className="field"
              key={`n-${wall.next_action ?? ""}`}
              defaultValue={wall.next_action ?? ""}
              placeholder="What has to happen next, in a line"
              onBlur={(e) => save("next_action", e.target.value)}
            />
          </label>
          {/* What the dealer asked for, as it arrived: the brief every later step reads. */}
          <label className="dw-field dw-field-wide">
            <span className="dw-label">Request notes</span>
            <textarea
              className="field dw-notes"
              rows={4}
              key={`r-${wall.request_notes ?? ""}`}
              defaultValue={wall.request_notes ?? ""}
              placeholder="What the dealer asked for: which walls, which species, by when, anything they said"
              onBlur={(e) => save("request_notes", e.target.value)}
            />
          </label>
          {/* Who to talk to at the store, and where the wall will stand. The pallet
              may ship elsewhere: that address is Shipping & Delivery's. */}
          <div className="dw-contact dw-field-wide" role="group" aria-label="Point of contact at the store">
            <span className="dw-label dw-contact-head">Point of contact at the store</span>
            {CONTACT.map((f) => (
              <label key={f.key} className={`dw-field${f.wide ? " dw-field-wide" : ""}`}>
                <span className="dw-label">{f.label}</span>
                <input
                  type={f.type ?? "text"}
                  className="field"
                  maxLength={200}
                  key={`${f.key}-${wall[f.key] ?? ""}`}
                  defaultValue={wall[f.key] ?? ""}
                  placeholder={f.placeholder}
                  onBlur={(e) => save(f.key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </div>
      ) : (
        <dl className="dw-facts">
          <div>
            <dt>Project owner</dt>
            <dd>{wall.owner_id ? personName(wall.owner_id, people) : "—"}</dd>
          </div>
          <div>
            <dt>Target deadline</dt>
            <dd>{wall.target_deadline ? shortDate(wall.target_deadline) : "—"}</dd>
          </div>
          <div>
            <dt>Display type</dt>
            <dd>{wall.display_type ?? "—"}</dd>
          </div>
          <div>
            <dt>Next action</dt>
            <dd>{wall.next_action ?? "—"}</dd>
          </div>
          <div className="dw-fact-wide">
            <dt>Request notes</dt>
            <dd className="dw-notes-read">{wall.request_notes ?? "—"}</dd>
          </div>
          <div className="dw-fact-wide">
            <dt>Point of contact at the store</dt>
            <dd>{contact || "—"}</dd>
          </div>
          <div className="dw-fact-wide">
            <dt>Store address</dt>
            <dd>{store || "—"}</dd>
          </div>
        </dl>
      )}

      {editable && <p className="t-hint">Each field saves when you leave it.</p>}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
