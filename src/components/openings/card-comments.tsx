"use client";

// COMMENTS ON A CARD (meeting of 2026-12-30): what a check cannot say, "they
// order at the end of the month". They are notes of the dealer (account_notes)
// that know their card, so the dealer's history has them too, and they are
// written with no signal like any note.
//
// Read once for the whole dealer by the provider; each card shows its own.

import { createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useOffline } from "@/components/offline-provider";
import type { NoteCard } from "@/lib/domain/schemas";
import { writeNow } from "@/lib/offline/write-now";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/page";

interface Comment {
  id: string;
  card: NoteCard;
  body: string;
  created_at: string;
  author: string | null;
}
interface Comments {
  /** Newest first; null while they are read, or when they could not be. */
  list: readonly Comment[] | null;
  failed: boolean;
  /** Resolves with why not, or null. Absent for whoever may not write. */
  add?: (card: NoteCard, body: string) => Promise<string | null>;
}
const Here = createContext<Comments | null>(null);

interface Row extends Omit<Comment, "author"> {
  memberships: { users: { full_name: string | null } | null } | null;
}

export function DealerComments({ dealerId, onSaved, children }: { dealerId: string; onSaved?: () => void; children: ReactNode }) {
  const { profile } = useOffline();
  const [list, setList] = useState<Comment[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    fetchAllPages<Row>(
      (from, to) =>
        getSupabaseBrowserClient()
          .from("account_notes")
          .select("id, card, body, created_at, memberships(users(full_name))")
          .eq("account_id", dealerId)
          .not("card", "is", null)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: null }>,
    ).then(
      (rows) => {
        if (!gone) setList(rows.map(({ memberships: m, ...r }) => ({ ...r, author: m?.users?.full_name ?? null })));
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [dealerId]);

  const value = useMemo<Comments>(
    () => ({
      list,
      failed,
      add:
        profile
          ? async (card, body) => {
              const id = crypto.randomUUID();
              try {
                await writeNow("account_note", { id, org_id: profile.orgId, account_id: dealerId, author_id: profile.membershipId, body, card });
              } catch (e) {
                return e instanceof Error ? e.message : "It was not saved. Try again.";
              }
              setList((l) => [{ id, card, body, created_at: new Date().toISOString(), author: "You" }, ...(l ?? [])]);
              onSaved?.();
              return null;
            }
          : undefined,
    }),
    [list, failed, profile, dealerId, onSaved],
  );
  return <Here.Provider value={value}>{children}</Here.Provider>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dayOf(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** The foot of a card. Nothing outside a provider: the guide's pictures have none. */
export function CardComments({ card, title }: { card: NoteCard; title: string }) {
  const here = useContext(Here);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useId();
  if (!here) return null;
  const own = here.list?.filter((c) => c.card === card) ?? [];

  return (
    <div className="cmt">
      <button type="button" className="cmt-open" aria-expanded={open} aria-controls={panel} aria-label={own.length > 0 ? `Comments on ${title}, ${own.length}` : `Add a comment on ${title}`} onClick={() => setOpen((o) => !o)}>
        {own.length > 0 ? `Comments (${own.length})` : "Add a comment"}
      </button>
      {!open && own[0] && <p className="cmt-last">{own[0].body}</p>}
      {open && (
        <div className="cmt-panel" id={panel}>
          {here.failed && <p className="t-sub">The comments need a signal.</p>}
          {here.add && (
            <form
              className="dev-form"
              onSubmit={(e) => {
                e.preventDefault();
                const body = words.trim();
                if (!body || busy) return;
                setBusy(true);
                setError(null);
                void here.add!(card, body).then((refused) => {
                  setBusy(false);
                  if (refused === null) setWords("");
                  else setError(refused);
                });
              }}
            >
              <textarea className="field" rows={2} aria-label={`Comment on ${title}`} placeholder="Anything worth knowing" value={words} onChange={(e) => setWords(e.target.value)} />
              {error && (
                <p className="op-alert" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn-primary act-btn" disabled={busy || !words.trim()}>
                {busy ? "Saving…" : "Save"}
              </button>
            </form>
          )}
          {own.length > 0 && (
            <ul>
              {own.map((c) => (
                <li key={c.id}>
                  <p>{c.body}</p>
                  <span>{[c.author?.trim().split(/\s+/)[0], dayOf(c.created_at)].filter(Boolean).join(", ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
