"use client";

// A STEP'S NOTES, SIGNED (the team through Andre, 11 Dec 2026). A step keeps a
// list of notes that behave as comments do: each stays with the name of who
// wrote it and when, and only its author changes or removes it. Whoever has
// the step adds one; everybody in the module reads them.
//
// A SURFACE'S SITE NOTES on step 1 are the same list (Alex, 15 Dec): given a
// `surface`, what is added here is about it.
//
// It began (Alex Mattos, 10 Dec) as one note per step that whoever had the
// step overwrote. What was written then is the first note of its step now.

import { useEffect, useRef, useState } from "react";
import { addStepNote, addSurfaceNote, editStepNote, removeStepNote } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDateTime } from "@/lib/walls/format";
import type { WallStepNote } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

/** A note is cut at six lines, and only when that hides more than two of them. */
const CUT_AT = 6;
const CUT_OVER = 8;

/**
 * A note's words. A very long one shows its first lines and "Read more"
 * (Andre, 17 Dec); how long is measured on the screen it is read on, so a
 * phone cuts what a desk shows whole.
 */
function NoteWords({ body }: { body: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(() => {
      // The whole height of the words, cut or not.
      const line = parseFloat(getComputedStyle(el).lineHeight);
      setLong(line > 0 && el.scrollHeight > line * CUT_OVER + 1);
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [body]);

  return (
    <>
      <p
        ref={ref}
        className={`dw-notes-read${long && !open ? " dw-note-cut" : ""}`}
        style={long && !open ? { WebkitLineClamp: CUT_AT } : undefined}
      >
        {body}
      </p>
      {long && (
        <button type="button" className="dw-link dw-note-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </>
  );
}

export function WallStepNotes({
  wallId,
  stepNo,
  surface,
  title = "Notes",
  placeholder = "What the next person needs to know about this step",
  notes,
  canAdd,
  locked,
  onChanged,
}: {
  wallId: string;
  stepNo: number;
  /** Site notes: the surface they are about. */
  surface?: { id: string; name: string };
  /** What the step calls them, and what they are for. */
  title?: string;
  placeholder?: string;
  /** This step's notes (or this surface's), oldest first. */
  notes: WallStepNote[];
  /** Has the step, on a project that still takes changes. */
  canAdd: boolean;
  /** The project no longer takes changes: nobody edits, the author included. */
  locked: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access, people } = useWallShell();
  const me = access.membershipId;
  const [text, setText] = useState("");
  // The note being changed by its author, and its words as typed.
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canAdd && notes.length === 0) return null;

  async function run(what: () => Promise<void>, failed: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await what();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : failed);
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      if (surface) await addSurfaceNote(surface.id, text);
      else await addStepNote(wallId, stepNo, text);
      setText("");
    }, "The note was not added");
  const save = (id: string) =>
    run(async () => {
      await editStepNote(id, draft);
      setEditing(null);
    }, "The note was not saved");
  const remove = (id: string) =>
    run(async () => {
      await removeStepNote(id);
      setEditing(null);
    }, "The note was not removed");

  return (
    <section
      className={surface ? "dw-step-notes dw-site-notes" : "dw-own dw-step-notes"}
      aria-label={surface ? `Site notes of ${surface.name}` : `${title} of this step`}
    >
      {surface ? <h4 className="dw-label">Site notes</h4> : <h3 className="dw-label">{title}</h3>}
      {notes.length > 0 && (
        <ol className="dw-step-note-list">
          {notes.map((n) => {
            // One with no name on record is for whoever has the step (the database agrees).
            const mine = n.author_id ? n.author_id === me : canAdd;
            return (
              <li key={n.id}>
                <p className="dw-comment-by">
                  <strong>{n.author_id ? personName(n.author_id, people) : "Before notes were signed"}</strong>
                  <time dateTime={n.created_at}>{shortDateTime(n.created_at)}</time>
                  {n.edited_at && (
                    <span className="dw-step-note-edited" title={`Edited ${shortDateTime(n.edited_at)}`}>
                      edited
                    </span>
                  )}
                  {mine && !locked && editing !== n.id && (
                    <button
                      type="button"
                      className="dw-link"
                      disabled={busy}
                      onClick={() => {
                        setEditing(n.id);
                        setDraft(n.body);
                        setError(null);
                      }}
                    >
                      Edit
                    </button>
                  )}
                </p>
                {editing === n.id ? (
                  <>
                    <textarea
                      className="field dw-notes"
                      aria-label="Your note"
                      value={draft}
                      maxLength={4000}
                      autoFocus
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <div className="dw-step-notes-do">
                      <button
                        type="button"
                        className="dw-upload-btn"
                        disabled={busy || !draft.trim() || draft.trim() === n.body.trim()}
                        onClick={() => void save(n.id)}
                      >
                        {busy ? "Saving…" : "Save"}
                      </button>
                      <button type="button" className="dw-link" disabled={busy} onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="dw-link dw-step-note-remove"
                        disabled={busy}
                        onClick={() => void remove(n.id)}
                      >
                        Remove this note
                      </button>
                    </div>
                  </>
                ) : (
                  <NoteWords body={n.body} />
                )}
              </li>
            );
          })}
        </ol>
      )}
      {canAdd && (
        <>
          <textarea
            className="field dw-notes"
            aria-label={surface ? `Add a site note to ${surface.name}` : "Add a note"}
            value={text}
            maxLength={4000}
            placeholder={
              surface ? "Outlets, columns, what is on the wall today…" : placeholder
            }
            onChange={(e) => setText(e.target.value)}
          />
          <div className="dw-step-notes-do">
            <button type="button" className="dw-upload-btn" disabled={busy || !text.trim()} onClick={() => void add()}>
              {busy && !editing ? "Adding…" : "Add note"}
            </button>
            <span className="t-hint">It stays with your name; only you can change it.</span>
          </div>
        </>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
