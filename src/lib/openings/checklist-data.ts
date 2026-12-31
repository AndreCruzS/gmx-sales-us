// The checklists of Develop and Retain: their trips to the database, in one place. Read when a
// dealer is opened, never for a whole list.

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/page";
import type { ChecklistReads, DevAction, DevQuote, Event, Mark, MarkKey } from "./checklist";

const PHOTOS = "dealer-photos";
const YEAR = 365 * 86_400_000;

export async function fetchChecklist(supabase: SupabaseClient, accountId: string, now: Date): Promise<ChecklistReads> {
  const since = new Date(now.getTime() - YEAR).toISOString();
  const [events, actions, quotes, marks, account] = await Promise.all([
    fetchAllPages<Event>((from, to) =>
      supabase
        .rpc("account_history", { p_since: since, p_account_id: accountId })
        .select("id, activity_type, occurred_at, by_name")
        .order("occurred_at", { ascending: false })
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: Event[] | null; error: null }>,
    ),
    fetchAllPages<DevAction>((from, to) =>
      // Whoever has it: a promise in the office's name is owed to the dealer too.
      supabase
        .rpc("dealer_next_actions", { p_account_id: accountId, p_since: since })
        .select("id, action, due_date, due_time, account_id, completed_at, owner_id, created_via, kind, objective, created_at, updated_at, activity_id, opportunity_id, priority, owner_name, mine, may_write")
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: DevAction[] | null; error: null }>,
    ),
    fetchAllPages<DevQuote>((from, to) =>
      supabase
        .from("opportunities")
        .select("id, name, stage, current_blocker, created_at, updated_at")
        .eq("primary_account_id", accountId)
        .in("stage", ["QUOTE", "DECISION", "WON", "LOST", "ON_HOLD"])
        .gte("updated_at", since)
        .order("id")
        .range(from, to),
    ),
    fetchAllPages<Mark>((from, to) =>
      supabase.from("dealer_step_marks").select("id, step_key, photo_path, note, created_at").eq("account_id", accountId).order("id").range(from, to),
    ),
    supabase.from("accounts").select("has_display_wall, display_last_verified_at").eq("id", accountId).maybeSingle(),
  ]);
  if (account.error) throw new Error(account.error.message);
  return {
    events,
    actions,
    quotes,
    marks,
    wall: { up: account.data?.has_display_wall ?? false, checked: account.data?.display_last_verified_at ?? null },
  };
}

export async function addMark(
  supabase: SupabaseClient,
  row: { orgId: string; accountId: string; key: MarkKey; photoPath?: string; note?: string },
): Promise<void> {
  const { error } = await supabase
    .from("dealer_step_marks")
    .insert({ org_id: row.orgId, account_id: row.accountId, step_key: row.key, photo_path: row.photoPath ?? null, note: row.note ?? null });
  if (error) throw new Error(error.message);
}

export async function removeMark(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("dealer_step_marks").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Puts the photo away and says where; `jpeg` was already made small. */
export async function storePhoto(supabase: SupabaseClient, orgId: string, accountId: string, jpeg: Blob): Promise<string> {
  const path = `${orgId}/${accountId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(PHOTOS).upload(path, jpeg, { contentType: "image/jpeg" });
  if (error) throw new Error("The photo could not be sent. Try again.");
  return path;
}

export async function photoUrl(supabase: SupabaseClient, path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(PHOTOS).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** What others have open at a dealer, for its rep: nothing of it is theirs to check off. */
export async function fetchHeldByOthers(supabase: SupabaseClient, accountId: string): Promise<DevAction[]> {
  const { data, error } = await supabase.rpc("dealer_next_actions", { p_account_id: accountId }).is("completed_at", null).order("due_date").order("id");
  if (error) throw new Error(error.message);
  return (data as unknown as DevAction[]).filter((a) => a.may_write === false && a.created_via !== "opening" && a.priority !== "ELIMINATE");
}
