"use client";

// WHO IS INVITED TO THE APPROVAL PAGE (11 Dec 2026), on steps 2 and 3.
//
// The project's approval page shows somebody outside the renderings that were
// sent, by a personal link e-mailed to them. This block is the team's side of
// it: the way to the page, who is invited (to answer, or only to see), where
// each stands, and — for whoever has Design & Rendering or Dealer Approval —
// adding, removing and sending a link again.
//
// While step 2 is in progress the list carries ticks: the ticked people get
// their link when "Send for approval" is pressed (the step's own button says
// who, before the click). A link is never shown here: it travels by e-mail.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  guestStateLine,
  inviteOutcome,
  roleLabel,
  type ApprovalGuest,
  type ApprovalGuests,
  type GuestRole,
} from "@/lib/walls/approval-page";
import { fetchApprovalGuests, removeApprovalGuest, saveApprovalGuest, sendApprovalLinks } from "@/lib/walls/data";
import type { WallInfo } from "@/lib/walls/types";

export interface GuestsState {
  data: ApprovalGuests | null;
  reload: () => Promise<void>;
  /** The invited people NOT to tell on the next send (everybody is told unless unticked). */
  skipped: ReadonlySet<string>;
  toggle: (id: string) => void;
  /** The people a send tells now: invited, not removed, ticked. */
  told: ApprovalGuest[];
}

/** One reading of who is invited, shared by the block and the step's "Send for approval". */
export function useApprovalGuests(wallId: string): GuestsState {
  const [data, setData] = useState<ApprovalGuests | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const reload = useCallback(async () => {
    setData(await fetchApprovalGuests(wallId).catch(() => null));
  }, [wallId]);
  useEffect(() => {
    let stale = false;
    fetchApprovalGuests(wallId)
      .then((d) => {
        if (!stale) setData(d);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [wallId]);
  const toggle = useCallback((id: string) => {
    setSkipped((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const told = useMemo(
    () => (data?.can_manage ? data.guests.filter((g) => !g.removed_at && !skipped.has(g.id)) : []),
    [data, skipped],
  );
  return { data, reload, skipped, toggle, told };
}

export function WallApprovalGuests({
  wall,
  state,
  ticking,
}: {
  wall: WallInfo;
  state: GuestsState;
  /** Step 2 in progress: the list says who is told when the renderings are sent. */
  ticking: boolean;
}) {
  const { data, reload, skipped, toggle } = state;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<GuestRole | null>(null);
  if (!data) return null;

  const guests = data.guests;
  const active = guests.filter((g) => !g.removed_at);
  const can = data.can_manage && !wall.archived_at;
  // The first person offered is the project's point of contact, to answer.
  const first = active.length === 0;
  const nameValue = name ?? (first ? (wall.contact_name ?? "") : "");
  const emailValue = email ?? (first ? (wall.contact_email ?? "") : "");
  const roleValue: GuestRole = role ?? (active.some((g) => g.role === "approver") ? "viewer" : "approver");

  async function run(fn: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      setSaid(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      await reload();
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      await saveApprovalGuest(wall.id, nameValue, emailValue, roleValue);
      setName(null);
      setEmail(null);
      setRole(null);
      // Offered once: after the first person the boxes start empty.
      if (first) {
        setName("");
        setEmail("");
      }
      return ticking ? null : "Added. Send them the link when they should see the page.";
    });

  return (
    <section className="dw-own dw-apv-team" aria-label="Approval page">
      <div className="dw-apv-team-head">
        <h3 className="dw-own-name">Approval page</h3>
        <Link className="dw-link" href={`/walls/${wall.id}/approval`}>
          Open the approval page
        </Link>
      </div>
      <p className="t-hint">
        Invited people see the renderings sent for approval by their own link, and nothing else of the project. Somebody
        who answers approves, or asks for changes, on the page.
      </p>

      {guests.length > 0 ? (
        <ul className="dw-apv-guests">
          {guests.map((g) => (
            <li key={g.id} className="dw-apv-guest" data-removed={g.removed_at ? "true" : undefined}>
              {ticking && can && !g.removed_at && (
                <input
                  type="checkbox"
                  className="dw-apv-tick"
                  aria-label={`E-mail ${g.name} the link when the renderings are sent`}
                  checked={!skipped.has(g.id)}
                  disabled={busy}
                  onChange={() => toggle(g.id)}
                />
              )}
              <span className="dw-apv-guest-who">
                <span className="dw-apv-guest-name">{g.name}</span>
                <span className="dw-apv-guest-mail">{g.email}</span>
                <span className="t-hint">{guestStateLine(g)}</span>
              </span>
              <span className="dw-apv-guest-role">
                <span>{roleLabel(g.role)}</span>
              </span>
              {can && !g.removed_at && (
                <span className="dw-apv-guest-acts">
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => run(async () => inviteOutcome(await sendApprovalLinks(wall.id, [g.id])))}
                  >
                    {g.emailed_at ? "Send again" : "Send link"}
                  </button>
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await removeApprovalGuest(g.id);
                        return `${g.name} was removed: their link no longer works.`;
                      })
                    }
                  >
                    Remove
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-hint">Nobody is invited yet.</p>
      )}

      {can && (
        <div className="dw-apv-add" role="group" aria-label="Invite somebody">
          <label className="dw-apv-field">
            <span className="dw-label">Name</span>
            <input className="field" type="text" value={nameValue} maxLength={120} disabled={busy} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="dw-apv-field">
            <span className="dw-label">E-mail</span>
            <input className="field" type="email" value={emailValue} maxLength={254} disabled={busy} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div className="dw-apv-roles" role="radiogroup" aria-label="What this person does">
            {(["approver", "viewer"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={roleValue === r}
                className="dw-apv-rolepick"
                disabled={busy}
                onClick={() => setRole(r)}
              >
                {roleLabel(r)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || nameValue.trim() === "" || emailValue.trim() === ""}
            onClick={() => void add()}
          >
            Add person
          </button>
        </div>
      )}
      {can && first && (wall.contact_name || wall.contact_email) && (
        <p className="t-hint">Offered: the project&rsquo;s point of contact. Change it, or add somebody else.</p>
      )}
      {said && (
        <p className="t-hint" role="status">
          {said}
        </p>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
