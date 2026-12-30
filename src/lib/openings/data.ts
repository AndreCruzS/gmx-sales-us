// The account-opening cards: every trip to the database, in one place.
//
// Online only, like Display Walls: a tick is a function call, never an outbox
// row, because unticking an automatic check re-reads the rules at once and the
// server's answer is the only one worth showing. A refusal comes back as the
// database's own sentence and is thrown as is.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { HelpMailKind } from "./help-mail";
import type { HelpReason, OpenHelp } from "./help";
import type { BoardDealer, OpeningSummary } from "./types";

type Result<T> = { data: T | null; error: { message: string } | null };

function must<T>({ data, error }: Result<T>): T {
  if (error) throw new Error(error.message);
  return data as T;
}

/** One rep's cards (a rep always reads his own), or the openings with no rep yet. */
export async function fetchBoard(
  supabase: SupabaseClient,
  { ownerId, unassigned, accountId }: { ownerId?: string; unassigned?: boolean; accountId?: string } = {},
): Promise<BoardDealer[]> {
  if (accountId) {
    // One dealer's cards, whoever has them; none when they were never started.
    const card = must(await supabase.rpc("opening_for_account", { p_account_id: accountId })) as BoardDealer | null;
    return card ? [card] : [];
  }
  const args: { p_owner_id?: string; p_unassigned?: boolean } = {};
  if (ownerId) args.p_owner_id = ownerId;
  if (unassigned) args.p_unassigned = true;
  return (must(await supabase.rpc("opening_board", args)) as BoardDealer[] | null) ?? [];
}

export async function fetchSummary(supabase: SupabaseClient): Promise<OpeningSummary> {
  return (
    (must(await supabase.rpc("opening_summary")) as OpeningSummary | null) ?? { reps: [], unassigned: 0 }
  );
}

/** Tick or untick. The server may answer differently (an automatic tick can come back): reload after. */
export async function setItem(supabase: SupabaseClient, itemId: string, done: boolean): Promise<void> {
  must(await supabase.rpc("opening_item_set", { p_item_id: itemId, p_done: done }));
}

/** Somebody already at the dealer, or a person to add. */
export type PersonInput =
  | { contactId: string; jobTitle?: string; email?: string; phone?: string }
  | { contactId?: undefined; name: string; jobTitle?: string; email?: string; phone?: string };

/** Name the person a step asks for: the contact is made or marked and the step is ticked. */
export async function nameContact(supabase: SupabaseClient, itemId: string, person: PersonInput): Promise<void> {
  const args =
    person.contactId !== undefined
      ? {
          p_item_id: itemId,
          p_contact_id: person.contactId,
          ...(person.jobTitle ? { p_job_title: person.jobTitle } : {}),
          ...(person.email ? { p_email: person.email } : {}),
          ...(person.phone ? { p_phone: person.phone } : {}),
        }
      : {
          p_item_id: itemId,
          p_name: person.name,
          p_job_title: person.jobTitle ?? "",
          p_email: person.email ?? "",
          p_phone: person.phone ?? "",
        };
  must(await supabase.rpc("opening_name_contact", args));
}

/** Give an open item a day (and an optional HH:MM time); returns its task's id. */
export async function setDue(
  supabase: SupabaseClient,
  itemId: string,
  dueDate: string,
  dueTime?: string,
): Promise<string> {
  const args: { p_item_id: string; p_due_date: string; p_due_time?: string } = {
    p_item_id: itemId,
    p_due_date: dueDate,
  };
  if (dueTime) args.p_due_time = dueTime;
  return must(await supabase.rpc("opening_item_due", args)) as string;
}

/** Start the cards by hand for a dealer that has none; returns the opening's id. */
export async function startCards(
  supabase: SupabaseClient,
  accountId: string,
  ownerId?: string,
): Promise<string> {
  const args: { p_account_id: string; p_owner_id?: string } = { p_account_id: accountId };
  if (ownerId) args.p_owner_id = ownerId;
  return must(await supabase.rpc("opening_start", args)) as string;
}

export async function assignOpening(
  supabase: SupabaseClient,
  openingId: string,
  ownerId: string,
): Promise<void> {
  must(await supabase.rpc("opening_assign", { p_opening_id: openingId, p_owner_id: ownerId }));
}

// ── Help on a step ───────────────────────────────────────────────────────────

/** Every open request the caller may answer (admins and managers). */
export async function fetchOpenHelp(supabase: SupabaseClient): Promise<OpenHelp[]> {
  return (must(await supabase.rpc("opening_help_open")) as OpenHelp[] | null) ?? [];
}

export async function askHelp(supabase: SupabaseClient, itemId: string, reason: HelpReason, note: string): Promise<string> {
  return must(await supabase.rpc("opening_help_ask", { p_item_id: itemId, p_reason: reason, p_note: note })) as string;
}

export async function withdrawHelp(supabase: SupabaseClient, helpId: string): Promise<void> {
  must(await supabase.rpc("opening_help_withdraw", { p_help_id: helpId }));
}

export async function takeHelp(supabase: SupabaseClient, helpId: string): Promise<void> {
  must(await supabase.rpc("opening_help_take", { p_help_id: helpId }));
}

export async function answerHelp(supabase: SupabaseClient, helpId: string, answer: string): Promise<void> {
  must(await supabase.rpc("opening_help_answer", { p_help_id: helpId, p_answer: answer }));
}

/** Asks the server for the e-mail an act owes. Why it did not go, or null. */
export async function sendHelpMail(helpId: string, kind: HelpMailKind): Promise<string | null> {
  try {
    const res = await fetch("/api/openings/help-mail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ helpId, kind }),
    });
    if (res.ok) return null;
    return ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "the server did not answer";
  } catch {
    return "no connection";
  }
}
