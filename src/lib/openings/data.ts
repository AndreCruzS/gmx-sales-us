// The account-opening cards: every trip to the database, in one place.
//
// Online only, like Display Walls: a tick is a function call, never an outbox
// row, because unticking an automatic check re-reads the rules at once and the
// server's answer is the only one worth showing. A refusal comes back as the
// database's own sentence and is thrown as is.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BoardDealer, OpeningSummary } from "./types";

type Result<T> = { data: T | null; error: { message: string } | null };

function must<T>({ data, error }: Result<T>): T {
  if (error) throw new Error(error.message);
  return data as T;
}

/** One rep's cards (a rep always reads his own), or the openings with no rep yet. */
export async function fetchBoard(
  supabase: SupabaseClient,
  { ownerId, unassigned }: { ownerId?: string; unassigned?: boolean } = {},
): Promise<BoardDealer[]> {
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
