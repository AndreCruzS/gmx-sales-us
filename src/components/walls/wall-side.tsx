"use client";

// A wall's comments and its history.
//
// COMMENTS are what people say to each other; any module member may add one,
// and the database signs and clocks it (wall_comments). No translation yet —
// the trilingual chat is a later phase.
//
// HISTORY is what happened: every step closed, skipped or reopened, every
// field changed, with the person and the time. It is never cut short (the
// prototype kept the last 40 lines and lost the rest for good) and nobody
// writes it by hand.

import { useState } from "react";
import { postComment } from "@/lib/walls/data";
import { personName, renderWallEvent } from "@/lib/walls/events";
import { shortDateTime } from "@/lib/walls/format";
import type { WallComment, WallEvent } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

export function WallComments({
  wallId,
  comments,
  onChanged,
}: {
  wallId: string;
  comments: WallComment[];
  onChanged: () => Promise<void>;
}) {
  const { access, orgId, people } = useWallShell();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || busy || !access.membershipId) return;
    setBusy(true);
    setError(null);
    try {
      await postComment(wallId, orgId, access.membershipId, text);
      setBody("");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The comment was not posted");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="dw-comments" aria-label="Comments">
      <h2 className="t-section">Comments</h2>
      {comments.length === 0 ? (
        <p className="t-hint">Nothing said yet.</p>
      ) : (
        <ol className="dw-comment-list">
          {comments.map((c) => (
            <li key={c.id}>
              <p className="dw-comment-by">
                <strong>{personName(c.author_id, people)}</strong>
                <time dateTime={c.created_at}>{shortDateTime(c.created_at)}</time>
              </p>
              <p className="dw-comment-body">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
      <form className="dw-comment-form" onSubmit={send}>
        <textarea
          className="field"
          rows={3}
          placeholder="Write a comment…"
          aria-label="Write a comment"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button type="submit" className="btn-secondary" disabled={busy || !body.trim()}>
          {busy ? "Posting…" : "Post"}
        </button>
      </form>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export function WallHistory({ events }: { events: WallEvent[] }) {
  const { people, defs } = useWallShell();
  return (
    <section className="dw-history" aria-label="History">
      <h2 className="t-section">History</h2>
      {events.length === 0 ? (
        <p className="t-hint">Nothing has happened yet.</p>
      ) : (
        <ol className="dw-history-list">
          {events.map((e) => (
            <li key={e.id}>
              <time dateTime={e.created_at}>{shortDateTime(e.created_at)}</time>
              <span>{renderWallEvent(e, { people, defs })}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
