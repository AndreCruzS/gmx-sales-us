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
// writes it by hand. It is READ A PAGE AT A TIME, newest first, as every list
// in the app (Andre, 23 Dec 2026): a project a month old has two hundred
// lines, and they pushed the page down past anything else.

import { useRef, useState } from "react";
import { Pager, usePaged, usePageSize } from "@/components/pager";
import { postComment } from "@/lib/walls/data";
import { personName, renderWallEvent } from "@/lib/walls/events";
import { shortDateTime } from "@/lib/walls/format";
import { applyMention, mentionMatches, mentionQuery, splitMentions } from "@/lib/walls/mentions";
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
  const { access, orgId, people, teams } = useWallShell();
  const [body, setBody] = useState("");
  // "@" offers the people on the panel (Andre, 3 Dec). `at` is the @ being
  // typed, if the caret is inside one; `pick` the row the keyboard is on.
  const [at, setAt] = useState<{ start: number; query: string } | null>(null);
  const [pick, setPick] = useState(0);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const offered = at ? mentionMatches(people, at.query).slice(0, 8) : [];
  const me = people.find((p) => p.membership_id === access.membershipId)?.full_name?.trim();

  function read(el: HTMLTextAreaElement) {
    setAt(mentionQuery(el.value, el.selectionStart ?? el.value.length));
    setPick(0);
  }
  function choose(name: string) {
    const el = boxRef.current;
    if (!el || !at) return;
    const next = applyMention(body, at.start, el.selectionStart ?? body.length, name);
    setBody(next.text);
    setAt(null);
    // the caret goes after the name once React has written the new text
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }
  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!at || offered.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setPick((i) => (i + (e.key === "ArrowDown" ? 1 : offered.length - 1)) % offered.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      choose(offered[Math.min(pick, offered.length - 1)].full_name!.trim());
    } else if (e.key === "Escape") {
      e.preventDefault();
      setAt(null);
    }
  }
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
      setAt(null);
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
              <p className="dw-comment-body">
                {splitMentions(c.body, people).map((piece, i) =>
                  piece.mention ? (
                    <span key={i} className="dw-mention" data-me={piece.text === `@${me}` || undefined}>
                      {piece.text}
                    </span>
                  ) : (
                    piece.text
                  ),
                )}
              </p>
            </li>
          ))}
        </ol>
      )}
      <form className="dw-comment-form" onSubmit={send}>
        <div className="dw-comment-box">
          <textarea
            ref={boxRef}
            className="field"
            rows={3}
            placeholder="Write a comment… @ to call someone"
            aria-label="Write a comment"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={offered.length > 0}
            aria-controls="dw-mention-list"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              read(e.target);
            }}
            onKeyDown={onKey}
            onClick={(e) => read(e.currentTarget)}
            onBlur={() => setAt(null)}
          />
          {offered.length > 0 && (
            <ul id="dw-mention-list" className="dw-mention-list" role="listbox" aria-label="People on the panel">
              {offered.map((p, i) => (
                <li key={p.membership_id} role="option" aria-selected={i === pick}>
                  <button
                    type="button"
                    // mousedown, not click: the textarea must keep its caret
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(p.full_name!.trim());
                    }}
                  >
                    <span className="dw-mention-name">{p.full_name!.trim()}</span>
                    <span className="dw-mention-team">
                      {teams
                        .filter((t) => p.team_ids.includes(t.id))
                        .map((t) => t.name)
                        .join(", ") || (p.is_admin ? "Admin" : "")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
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
  const size = usePageSize(20, 10);
  const { slice, page, pages, from, setPage, total } = usePaged(events, size);
  return (
    <section className="dw-history" aria-label="History">
      <h2 className="t-section">History</h2>
      {events.length === 0 ? (
        <p className="t-hint">Nothing has happened yet.</p>
      ) : (
        <>
          <ol className="dw-history-list">
            {slice.map((e) => (
              <li key={e.id}>
                <time dateTime={e.created_at}>{shortDateTime(e.created_at)}</time>
                <span>{renderWallEvent(e, { people, defs })}</span>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <Pager
              className="dw-pager"
              page={page}
              pages={pages}
              from={from}
              shown={slice.length}
              total={total}
              status={`${from + 1}–${from + slice.length} of ${total} · page ${page + 1} of ${pages}`}
              onPage={setPage}
            />
          )}
        </>
      )}
    </section>
  );
}
