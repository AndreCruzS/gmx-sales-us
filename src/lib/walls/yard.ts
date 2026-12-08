// Display Walls — the yard that is not in Accounts yet.
//
// A project starts on an account. When the search does not find the yard,
// whoever starts the project adds it there and then: its name, its town, its
// state. The database decides the rest (wall_account_add): a name already in
// Accounts is that account, the region comes from the address, and the new
// account is given to somebody. What is here is what the form checks before
// it asks, in the database's own words.

import { canStartWall } from "./logic";
import type { WallAccess, WallAccountHit, WallStepDef } from "./types";

const STATES: readonly (readonly [string, string])[] = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"],
  ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
  ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"],
  ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
];

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

/** The state's two letters, from the letters or from its name; null for what is not a state. */
export function stateCode(typed: string): string | null {
  const t = tidy(typed).toUpperCase();
  if (!t) return null;
  const hit = STATES.find(([code, name]) => code === t || name.toUpperCase() === t);
  return hit ? hit[0] : null;
}

/** "Hawaii" for "HI"; nothing for what is not a state. */
export function stateName(code: string): string {
  return STATES.find(([c]) => c === code)?.[1] ?? "";
}

/** Why the yard cannot be added as typed, or null. */
export function yardProblem(y: { name: string; city: string; state: string }): string | null {
  const name = tidy(y.name);
  if (name.length < 2 || name.length > 120 || name.toLowerCase().replace(/[^a-z0-9]+/g, "").length < 2) {
    return "Give the yard its name: the company and its town";
  }
  const city = tidy(y.city);
  if (city.length < 1 || city.length > 80) return "Say the town the yard is in";
  if (!stateCode(y.state)) return "Say the state: its two letters, or its name";
  return null;
}

/**
 * Who adds a yard from the New project form: who starts a project, when they
 * are the module's admin or already keep accounts in the app. A wall-only
 * person on the Sales team who is no admin sees no account and adds none.
 */
export function canAddYard(access: WallAccess, defs: WallStepDef[]): boolean {
  return canStartWall(access, defs) && (access.admin || !access.wallOnly);
}

export type YardAdded = WallAccountHit & { status: "created" | "existing" };

/** What the form says once the yard is picked. */
export function yardNote(status: YardAdded["status"], name: string): string {
  return status === "created"
    ? `“${name}” was added to Accounts.`
    : `“${name}” was already in Accounts: the project starts on that account.`;
}

/**
 * What was typed in the search, laid out as the yard's three fields. The
 * prototype wrote a yard as "Company - Town"; Accounts writes "Company Town".
 * A town is read only where a dash set it apart (and a state only after a
 * comma behind it): nothing is guessed from a plain name, and every field
 * stays the person's to correct.
 */
export function yardDraft(term: string): { name: string; city: string; state: string } {
  const t = tidy(term);
  const cut = t.match(/^(.*?)\s+[-–—]\s*(.*)$/);
  if (!cut) return { name: t, city: "", state: "" };
  const company = cut[1].trim();
  let town = cut[2].trim();
  let state = "";
  const tail = town.match(/^(.*),\s*([A-Za-z ]+)$/);
  if (tail && stateCode(tail[2])) {
    town = tail[1].trim();
    state = stateCode(tail[2]) ?? "";
  }
  if (!town) return { name: company, city: "", state: "" };
  return { name: `${company} ${town}`, city: town, state };
}
