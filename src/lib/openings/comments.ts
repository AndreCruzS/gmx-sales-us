// THE COMMENTS ON A DEALER (notes of the account): their trips to the database,
// in one place. The list of dealers reads only the last of each; an open dealer
// reads its own, a few at a time.

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/page";

export interface Comment {
  id: string;
  body: string;
  created_at: string;
  author: string | null;
}
/** The last one on a dealer, and how many of the others' the reader has not seen. */
export interface LastComment {
  id: string;
  body: string;
  created_at: string;
  by_name: string | null;
  mine: boolean;
  total: number;
  unread: number;
}

/** Read with the dealer, before anything is pressed. */
export const FIRST = 3;
/** What "Show more" brings each time. */
export const MORE = 10;

export async function fetchLastComments(supabase: SupabaseClient): Promise<Map<string, LastComment>> {
  const rows = await fetchAllPages<LastComment & { account_id: string }>(
    (from, to) =>
      supabase.rpc("dealer_comments").order("account_id").range(from, to) as unknown as PromiseLike<{
        data: (LastComment & { account_id: string })[] | null;
        error: null;
      }>,
  );
  return new Map(rows.map(({ account_id, ...c }) => [account_id, c] as const));
}

type Row = Omit<Comment, "author"> & { by_name: string | null; mine: boolean };

/** Newest first, `count` of them; with `after`, the ones older than it. The total counts them all. */
export async function fetchComments(
  supabase: SupabaseClient,
  accountId: string,
  count: number,
  after?: Comment,
): Promise<{ list: Comment[]; total: number }> {
  let q = supabase
    // Not the table: a rep cannot read the names of the office there.
    .rpc("account_comments", { p_account_id: accountId }, { count: "exact" })
    .select("id, body, created_at, by_name, mine");
  // By its moment, not by how many were read: one may have been written since.
  if (after) q = q.or(`created_at.lt."${after.created_at}",and(created_at.eq."${after.created_at}",id.gt.${after.id})`);
  const { data, error, count: total } = await q.order("created_at", { ascending: false }).order("id").limit(count);
  if (error) throw new Error(error.message);
  const list = (data as unknown as Row[]).map(({ by_name, mine, ...r }) => ({ ...r, author: mine ? "You" : by_name }));
  return { list, total: total ?? list.length };
}

/** The reader has seen this one and all before it. A mark that is not kept only shows again. */
export async function markCommentsSeen(supabase: SupabaseClient, noteId: string): Promise<void> {
  await supabase.rpc("dealer_comments_seen", { p_note_id: noteId });
}
