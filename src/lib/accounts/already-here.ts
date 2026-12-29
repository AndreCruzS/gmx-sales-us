// "IS THIS DEALER ALREADY HERE?" (2026-12-29). Since a rep sees only their own
// dealers, one that is with somebody else would be registered a second time.
// The database answers for the exact name being registered, never for a part of
// one (account_already_here), and says who has it.
//
// It is a courtesy, not a gate: with no signal, a refusal or a slow answer the
// account goes to the outbox, and an exact double is refused there, in the tray.

import type { SupabaseClient } from "@supabase/supabase-js";
import { displayAccountName } from "@/lib/format";

export interface AlreadyHere {
  name: string;
  city: string | null;
  state: string | null;
  rep_name: string | null;
  mine: boolean;
}

const WAIT_MS = 4_000;

/** The accounts of that very name; empty when nothing is known in time. */
export async function findAlreadyHere(
  supabase: SupabaseClient,
  asked: { name: string; city?: string | null; state?: string | null },
  waitMs: number = WAIT_MS,
): Promise<AlreadyHere[]> {
  const name = asked.name.trim();
  if (!name) return [];
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), waitMs);
  const ask = async (city?: string, state?: string): Promise<AlreadyHere[]> => {
    const { data, error } = await supabase
      .rpc("account_already_here", { p_name: name, p_city: city, p_state: state })
      .abortSignal(stop.signal);
    return error ? [] : ((data as AlreadyHere[] | null) ?? []);
  };
  try {
    const city = asked.city?.trim() || undefined;
    const state = asked.state?.trim() || undefined;
    const [here, anywhere] = await Promise.all([ask(city, state), city || state ? ask() : []]);
    // The same spelling in another place is another dealer, but no two accounts
    // may carry one name (accounts_org_id_name_key): it has to be said too.
    return [...here, ...anywhere.filter((r) => r.name === name && !here.some((h) => h.name === name))];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export interface Taken {
  /** Who has it, and what to do about it. */
  line: string;
  /** Spelled exactly so: the database takes no second one, whoever insists. */
  sameName: boolean;
}

/** What to say about the accounts found; null when there are none. */
export function takenBy(typed: string, rows: readonly AlreadyHere[], admin = false): Taken | null {
  const hit = rows.find((r) => r.mine) ?? rows[0];
  if (!hit) return null;
  const name = displayAccountName(hit.name);
  const who = hit.rep_name?.trim();
  const first = hit.mine
    ? `You already have ${name}.`
    : `${name} is already in the system${who ? `, with ${who}` : ""}. ${
        admin ? "You can move it from its page." : "Ask an admin to move it to you."
      }`;
  const sameName = rows.some((r) => r.name === typed.trim());
  return {
    line: sameName ? `${first} If this is another one, give it its own name, like "Company City".` : first,
    sameName,
  };
}
