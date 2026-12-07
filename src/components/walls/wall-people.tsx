"use client";

// PEOPLE — who is in Display Walls, kept by the module's admin.
//
// She INVITES somebody by e-mail, with their teams and whether they are an
// admin of the module too, and THE APP E-MAILS THEM (design 2026-12-07).
// Somebody who already has a login is in at once and is told. Somebody who has
// none gets an invitation with a link that lets them in — by Google or with a
// password they set — once, for seven days. The link is never shown here: it
// travels by e-mail only. If an e-mail does not go, the page says why and the
// invitation stands; "Send again" makes a new link.
// Under it, the people of the module — each with their teams, changed in
// place — and the invitations nobody has taken up yet.
//
// Somebody invited this way gets Display Walls and nothing else of Maximo
// Channel. The module always keeps one admin, and nobody takes themself out;
// the database refuses both, the page does not offer them.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import {
  cancelInvitation,
  fetchRoster,
  invitePerson,
  removeMember,
  sendLink,
  setMemberRoles,
} from "@/lib/walls/data";
import { shortDate } from "@/lib/walls/format";
import { invitationStateLine, inviteOutcomeLine, type InviteOutcome } from "@/lib/walls/invite-link";
import {
  canKeepPeople,
  emailProblem,
  inviteMessage,
  lastAdmin,
  roleLine,
  toggled,
  whoLine,
  type Roster,
  type RosterPerson,
  type RosterTeam,
} from "@/lib/walls/people";
import { useWallShell } from "./wall-context";

type Edit = { id: string; teamIds: string[]; admin: boolean };

// The teams somebody is on, and whether they hold the admin's key.
function RolePicker({
  teams,
  teamIds,
  admin,
  keyStays,
  disabled,
  onTeams,
  onAdmin,
}: {
  teams: RosterTeam[];
  teamIds: string[];
  admin: boolean;
  /** The only admin of the module: the key cannot be handed in. */
  keyStays?: boolean;
  disabled: boolean;
  onTeams: (ids: string[]) => void;
  onAdmin: (on: boolean) => void;
}) {
  return (
    <>
      <div className="dw-field dw-field-pick" role="group" aria-label="Teams">
        <span className="dw-label">Teams</span>
        <div className="chip-row dw-service-row">
          {teams.map((t) => (
            <button
              key={t.id}
              type="button"
              className="chip"
              aria-pressed={teamIds.includes(t.id)}
              disabled={disabled}
              onClick={() => onTeams(toggled(teamIds, t.id))}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="dw-field dw-field-pick">
        <span className="dw-label">Admin of Display Walls</span>
        <div className="chip-row dw-service-row" role="radiogroup" aria-label="Admin of Display Walls">
          {[false, true].map((on) => (
            <button
              key={String(on)}
              type="button"
              role="radio"
              className="chip"
              aria-checked={admin === on}
              disabled={disabled || (keyStays && !on)}
              onClick={() => onAdmin(on)}
            >
              {on ? "Yes" : "No"}
            </button>
          ))}
        </div>
        {keyStays && <span className="t-hint">The only admin keeps the key until somebody else has one.</span>}
      </div>
    </>
  );
}

export function WallPeople() {
  const { access } = useWallShell();
  const { profile } = useOffline();
  const may = canKeepPeople(access, profile?.role);

  const [roster, setRoster] = useState<Roster | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [admin, setAdmin] = useState(false);
  // What happened to the last thing sent: an invitation, an addition, a link.
  const [said, setSaid] = useState<string | null>(null);

  const [edit, setEdit] = useState<Edit | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRoster(await fetchRoster());
  }, []);

  useEffect(() => {
    if (!may) return;
    let stale = false;
    fetchRoster()
      .then((r) => {
        if (!stale) setRoster(r);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "The people did not load");
      });
    return () => {
      stale = true;
    };
  }, [may]);

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      setEdit(null);
      setAsking(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await load().catch(() => undefined);
      setBusy(false);
    }
  }

  function copy(key: string, to: string) {
    const words = inviteMessage(to, window.location.origin);
    void navigator.clipboard
      .writeText(words)
      .then(() => setCopied(key))
      .catch(() => setError("The words could not be copied; select them and copy by hand"));
  }

  if (!may) {
    return (
      <div className="dw-page">
        <Link href="/walls" className="dw-link dw-back">
          ‹ Projects
        </Link>
        <p className="dw-note">Only an admin of Display Walls keeps its people.</p>
      </div>
    );
  }

  const teams = roster?.teams ?? [];
  const people = roster?.people ?? [];
  const invitations = roster?.invitations ?? [];
  const problem = emailProblem(email);

  const editor = (p: RosterPerson, e: Edit) => (
    <form
      className="dw-line-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(() => setMemberRoles(p.membership_id, e.teamIds, e.admin));
      }}
    >
      <div className="dw-line-what">
        <span className="dw-line-name">
          {p.full_name}
          {p.you && " (you)"}
        </span>
        <span className="dw-line-who">{whoLine(p)}</span>
      </div>
      <RolePicker
        teams={teams}
        teamIds={e.teamIds}
        admin={e.admin}
        keyStays={lastAdmin(people, p)}
        disabled={busy}
        onTeams={(ids) => setEdit({ ...e, teamIds: ids })}
        onAdmin={(on) => setEdit({ ...e, admin: on })}
      />
      <div className="dw-actions">
        <button type="submit" className="btn-primary dw-btn" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEdit(null)}>
          Cancel
        </button>
        {p.role === "wall" && (
          <button
            type="button"
            className="dw-link"
            disabled={busy}
            title="For somebody who forgot their password: a link by e-mail that lets them set a new one"
            onClick={() =>
              run(async () => {
                const r = await sendLink({ membershipId: p.membership_id });
                setSaid(
                  r.mailed
                    ? `A sign-in link was e-mailed to ${r.email}. It is good for 7 days.`
                    : `The sign-in link did not go to ${r.email}: ${r.mailError ?? "unknown reason"}.`,
                );
              })
            }
          >
            Send a sign-in link
          </button>
        )}
        {!p.you &&
          !lastAdmin(people, p) &&
          (asking === p.membership_id ? (
            <span className="dw-doc-ask">
              Take {p.full_name} out of Display Walls?
              {p.role === "wall" && " They will sign in to nothing."}
              <button
                type="button"
                className="dw-link dw-danger"
                disabled={busy}
                onClick={() => run(() => removeMember(p.membership_id))}
              >
                Yes, take out
              </button>
              <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(p.membership_id)}>
              Take out
            </button>
          ))}
      </div>
    </form>
  );

  return (
    <div className="dw-page dw-people" aria-busy={busy}>
      <Link href="/walls" className="dw-link dw-back">
        ‹ Projects
      </Link>
      <header className="dw-head">
        <h1 className="t-page">People</h1>
      </header>
      <p className="t-hint dw-people-lead">
        A team does the work of its own step. An admin runs every step, finishes projects and keeps this list.
        Somebody on no team reads everything, comments and adds documents. Whoever you invite gets an e-mail with a
        link that lets them in, and sees Display Walls and nothing else of Maximo Channel.
      </p>

      <section className="dw-own" aria-label="Invite somebody">
        <h2 className="dw-own-name">Invite somebody</h2>
        <form
          className="dw-line-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (problem) {
              setError(problem);
              return;
            }
            const to = email.trim().toLowerCase();
            void run(async () => {
              const outcome: InviteOutcome = await invitePerson({
                email: to,
                fullName: name.trim() || null,
                teamIds,
                isAdmin: admin,
              });
              setSaid(inviteOutcomeLine(outcome));
              setCopied(null);
              setEmail("");
              setName("");
              setTeamIds([]);
              setAdmin(false);
            });
          }}
        >
          <div className="dw-fields">
            <label className="dw-field">
              <span className="dw-label">E-mail</span>
              <input
                type="email"
                className="field"
                autoComplete="off"
                value={email}
                placeholder="The address they sign in with"
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="dw-field">
              <span className="dw-label">Name</span>
              <input
                type="text"
                className="field"
                autoComplete="off"
                maxLength={120}
                value={name}
                placeholder="As the team calls them"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          </div>
          <RolePicker
            teams={teams}
            teamIds={teamIds}
            admin={admin}
            disabled={busy}
            onTeams={setTeamIds}
            onAdmin={setAdmin}
          />
          <div className="dw-actions">
            <button type="submit" className="btn-primary dw-btn" disabled={busy || roster === null || !email.trim()}>
              {busy ? "Inviting…" : "Invite"}
            </button>
          </div>
        </form>
        {said && (
          <div className="dw-people-said" role="status">
            <p>{said}</p>
          </div>
        )}
        {error && (
          <p className="dw-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="dw-own" aria-label="In Display Walls">
        <h2 className="dw-own-name">
          In Display Walls{people.length > 0 && <span className="dw-drawer-n">{people.length}</span>}
        </h2>
        {roster === null && !error && <p className="t-hint">Loading the people…</p>}
        <ul className="dw-lines">
          {people.map((p) => (
            <li key={p.membership_id}>
              {edit?.id === p.membership_id ? (
                editor(p, edit)
              ) : (
                <div className="dw-line">
                  <div className="dw-line-what">
                    <span className="dw-line-name">
                      {p.full_name}
                      {p.you && " (you)"}
                    </span>
                    <span className="dw-line-who">{roleLine(p, teams)}</span>
                    <span className="dw-line-who">{whoLine(p)}</span>
                  </div>
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => {
                      setAsking(null);
                      setEdit({ id: p.membership_id, teamIds: p.team_ids, admin: p.is_admin });
                    }}
                  >
                    Edit
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {invitations.length > 0 && (
        <section className="dw-own" aria-label="Invited, not signed in yet">
          <h2 className="dw-own-name">
            Invited, not signed in yet<span className="dw-drawer-n">{invitations.length}</span>
          </h2>
          <ul className="dw-lines">
            {invitations.map((i) => (
              <li key={i.id}>
                <div className="dw-line">
                  <div className="dw-line-what">
                    <span className="dw-line-name">{i.full_name ?? i.email}</span>
                    <span className="dw-line-who">{roleLine(i, teams)}</span>
                    <span className="dw-line-who">
                      {i.email} · invited {shortDate(i.created_at)}
                    </span>
                    <span className="dw-line-who" data-failed={i.email_error !== null || undefined}>
                      {invitationStateLine(i)}
                    </span>
                  </div>
                  <div className="dw-people-row-actions">
                    {asking === i.id ? (
                      <span className="dw-doc-ask">
                        Take the invitation back?
                        <button
                          type="button"
                          className="dw-link dw-danger"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await cancelInvitation(i.id);
                              // the notice above may have spoken of this invitation: it is no longer true
                              setSaid(null);
                            })
                          }
                        >
                          Yes, take back
                        </button>
                        <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                          Keep
                        </button>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="dw-link"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const r = await sendLink({ invitationId: i.id });
                              setSaid(
                                r.mailed
                                  ? `The invitation was e-mailed to ${r.email} again. The link in the earlier message no longer works.`
                                  : `The invitation did not go to ${r.email}: ${r.mailError ?? "unknown reason"}.`,
                              );
                            })
                          }
                        >
                          Send again
                        </button>
                        <button
                          type="button"
                          className="dw-link"
                          title="Words to send yourself: signing in with Google at this address also takes the invitation up"
                          onClick={() => copy(i.id, i.email)}
                        >
                          {copied === i.id ? "Copied" : "Copy the words"}
                        </button>
                        <button
                          type="button"
                          className="dw-link"
                          disabled={busy}
                          onClick={() => {
                            setEdit(null);
                            setAsking(i.id);
                          }}
                        >
                          Take back
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
