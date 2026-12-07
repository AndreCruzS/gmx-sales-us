// Display Walls — the people of the module, for who keeps them.
//
// An admin of the module (or of Maximo Channel) invites somebody by e-mail,
// says which teams they are on and whether they are an admin of the module
// too, changes that afterwards, and takes somebody out. Somebody who already
// has a login is in at once; somebody who has none is in the first time they
// sign in with Google at that address (a password proves nothing about whose
// the address is, and takes up no invitation). Nothing is e-mailed from here: the page hands
// the admin the words to send. The rules are the database's (wall_invite,
// wall_member_set, wall_member_remove, wall_invitation_cancel, wall_roster);
// what is here is the words and what is worth offering.

import { shortDate } from "./format";
import type { WallAccess } from "./types";

export interface RosterTeam {
  id: string;
  name: string;
}

export interface RosterPerson {
  membership_id: string;
  full_name: string;
  /** The address they sign in with: only who keeps the people reads it. */
  email: string;
  /** Their role in Maximo Channel; `wall` is Display Walls and nothing else. */
  role: string;
  active: boolean;
  is_admin: boolean;
  team_ids: string[];
  signed_in_at: string | null;
  you: boolean;
}

export interface RosterInvitation {
  id: string;
  email: string;
  full_name: string | null;
  is_admin: boolean;
  team_ids: string[];
  invited_by: string | null;
  created_at: string;
}

export interface Roster {
  people: RosterPerson[];
  invitations: RosterInvitation[];
  teams: RosterTeam[];
}

export type InviteStatus = "added" | "invited";

/**
 * Who keeps the module's people: an admin of the module, or an admin of
 * Maximo Channel (who reads the module without being on its list).
 */
export function canKeepPeople(access: WallAccess, role: string | null | undefined): boolean {
  return access.member && (access.admin || role === "admin");
}

/** What is wrong with an address as typed, or null when it can be sent. */
export function emailProblem(text: string): string | null {
  const t = text.trim();
  if (t === "") return "Write the person's e-mail address";
  return /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(t) ? null : "That is not an e-mail address";
}

/** "Sales, Installation": in the order of the steps, whatever order they were picked in. */
export function teamsLine(ids: string[], teams: RosterTeam[]): string {
  const names = teams.filter((t) => ids.includes(t.id)).map((t) => t.name);
  return names.length ? names.join(", ") : "No team";
}

export function toggled(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** "Admin · Design / Rendering", "Sales, Installation", "No team". */
export function roleLine(p: { is_admin: boolean; team_ids: string[] }, teams: RosterTeam[]): string {
  const on = teamsLine(p.team_ids, teams);
  if (!p.is_admin) return on;
  return on === "No team" ? "Admin" : `Admin · ${on}`;
}

/** The only admin of the module still here: the key stays with them. */
export function lastAdmin(people: RosterPerson[], person: RosterPerson): boolean {
  if (!person.is_admin) return false;
  return !people.some((p) => p.is_admin && p.active && p.membership_id !== person.membership_id);
}

/** "kelcy@… · signed in 6 Dec · rep in Maximo Channel". */
export function whoLine(p: RosterPerson, now: Date = new Date()): string {
  return [
    p.email,
    p.signed_in_at ? `signed in ${shortDate(p.signed_in_at, now)}` : "has not signed in yet",
    p.role !== "wall" && `${p.role} in Maximo Channel`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function inviteResultLine(status: InviteStatus, email: string): string {
  return status === "added"
    ? `${email} is in Display Walls now.`
    : `${email} is invited, and is in the first time they sign in with Google. Nothing was e-mailed: send them the words below.`;
}

/** The words the admin sends: where to go, how to sign in, with which address. */
export function inviteMessage(email: string, origin: string): string {
  return (
    "You were added to Display Walls on Maximo Channel.\n" +
    `Open ${origin} and choose “Continue with Google”, signing in as ${email}.`
  );
}
