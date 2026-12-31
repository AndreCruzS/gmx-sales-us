"use client";

// COMMENTS ON A DEALER, one place for all of them at the foot of its open line
// (Andre, 2026-12-31: the dealer has comments, its steps do not: where a step
// asks for words it has its own place). They are the account's notes, so its
// page has them in the history, and they are written with no signal too.

import { useEffect, useEffectEvent, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { writeNow } from "@/lib/offline/write-now";
import { FIRST, MORE, fetchComments, markCommentsSeen, type Comment } from "@/lib/openings/comments";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { onSaid } from "@/lib/voice/say-open";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 31"; the year when it is another. */
export function commentDay(iso: string, now: Date): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}

export function DealerComments({
  dealerId,
  name,
  now,
  stamp,
  onSeen,
  onSaved,
}: {
  dealerId: string;
  /** The dealer's. */
  name: string;
  now: Date;
  /** Changes when they are to be read again. */
  stamp: number;
  /** The newest are on the screen, and known to be read. */
  onSeen?: () => void;
  onSaved?: () => void;
}) {
  const { profile } = useOffline();
  const [list, setList] = useState<Comment[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);
  const [said, setSaid] = useState(0);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The page draws a new function each time; reading again is for `stamp`.
  const seen = useEffectEvent(() => onSeen?.());

  useEffect(() => onSaid(() => setSaid((n) => n + 1)), []);
  useEffect(() => {
    let gone = false;
    const supabase = getSupabaseBrowserClient();
    fetchComments(supabase, dealerId, FIRST).then(
      (read) => {
        if (gone) return;
        setList(read.list);
        setTotal(read.total);
        setFailed(false);
        if (read.list[0]) void markCommentsSeen(supabase, read.list[0].id).then(seen, () => undefined);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [dealerId, stamp, said]);

  async function save() {
    const body = words.trim();
    if (!body || busy || !profile) return;
    setBusy(true);
    setError(null);
    const id = crypto.randomUUID();
    try {
      await writeNow("account_note", { id, org_id: profile.orgId, account_id: dealerId, author_id: profile.membershipId, body });
      setList((l) => [{ id, body, created_at: new Date().toISOString(), author: "You" }, ...(l ?? [])]);
      setTotal((n) => n + 1);
      setWords("");
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "It was not saved. Try again.");
    }
    setBusy(false);
  }

  async function more() {
    const last = list?.at(-1);
    if (!last || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { list: older } = await fetchComments(getSupabaseBrowserClient(), dealerId, MORE, last);
      setList((l) => [...(l ?? []), ...older]);
    } catch {
      setError("The older ones could not be read. Try again in a moment.");
    }
    setBusy(false);
  }

  const left = total - (list?.length ?? 0);
  return (
    <section className="cmt" aria-label={`Comments on ${name}`}>
      <h3 className="drow-booked-title">
        Comments {total > 0 && <span className="chip-count">{total}</span>}
      </h3>
      {profile && (
        <form
          className="cmt-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <textarea className="field" rows={1} aria-label={`Add a comment on ${name}`} placeholder="Add a comment about this dealer" value={words} onChange={(e) => setWords(e.target.value)} />
          <button type="submit" className="btn-primary act-btn" disabled={busy || !words.trim()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      )}
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      {failed && <p className="t-sub">What was written before needs a signal.</p>}
      {list && list.length > 0 && (
        <ul>
          {list.map((c) => (
            <li key={c.id}>
              <p>{c.body}</p>
              <span>{[c.author?.trim().split(/\s+/)[0], commentDay(c.created_at, now)].filter(Boolean).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {list && left > 0 && (
        <button type="button" className="btn-quiet self-start" disabled={busy} onClick={() => void more()}>
          {`Show ${Math.min(MORE, left)} more`}
        </button>
      )}
    </section>
  );
}
