"use client";

// COMMENTS ON A RENDERING (Alex, 15 Dec 2026: "pra cada foto fazer um note
// individual"). They stand beside the picture when it is opened, wherever it
// is opened from: Design's drawer, what was sent to the dealer, what was
// approved. Any member of the module writes one; only its author changes or
// removes it. The team's own: the dealer's approval page never has them.
//
// A comment may carry a DRAWING over the picture (wall-marks.tsx): the pen is
// started here, and what was drawn goes with the comment when it is added.
//
// The project page hands them down here, so each list of files does not have
// to carry them.

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { addFileComment, editFileComment, removeFileComment } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { remarksByDoc, type FileRemark } from "@/lib/walls/file-comments";
import { shortDateTime } from "@/lib/walls/format";
import type { WallMark } from "@/lib/walls/marks";
import type { WallFile, WallFileComment } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

interface Shared {
  byDoc: Map<string, FileRemark[]>;
  /** The project still takes changes. */
  open: boolean;
  reload: () => Promise<void>;
}
const Ctx = createContext<Shared | null>(null);
const NONE: FileRemark[] = [];

export function WallFileCommentsProvider({
  comments,
  files,
  open,
  reload,
  children,
}: {
  comments: WallFileComment[];
  files: WallFile[];
  open: boolean;
  reload: () => Promise<void>;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ byDoc: remarksByDoc(comments, files), open, reload }), [comments, files, open, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The project still takes comments, and so drawings. */
export function useCommentsOpen(): boolean {
  return useContext(Ctx)?.open ?? false;
}

/** What was said of a document, every version of it. */
export function useRemarks(): (docId: string) => FileRemark[] {
  const shared = useContext(Ctx);
  return (docId) => shared?.byDoc.get(docId) ?? NONE;
}

// What is typed and not sent yet, by document: walking to the next picture, or
// closing this one by mistake, does not lose it.
const unsent = new Map<string, string>();

export function WallFileComments({
  docId,
  fileId,
  several,
  draft,
  onDraft,
  onDraw,
  onSent,
  seen,
  onSee,
}: {
  docId: string;
  /** The version on screen: what is said now is said of it. */
  fileId: string;
  /** The document has versions: each comment says which one it was said of. */
  several: boolean;
  /** What was drawn over this version and not sent yet. */
  draft: WallMark[];
  onDraft: (next: WallMark[]) => void;
  /** Starts the pen; absent where there is no picture to draw on. */
  onDraw?: () => void;
  /** It was added: the pen is put down, and the drawing shows as the comment's. */
  onSent: () => void;
  /** The comment whose drawing stands alone on the picture, if one was asked for. */
  seen: string | null;
  onSee: (r: FileRemark | null) => void;
}) {
  const { access, people } = useWallShell();
  const shared = useContext(Ctx);
  const [text, setText] = useState(() => unsent.get(docId) ?? "");
  const [editing, setEditing] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!shared) return null;
  const { open, reload } = shared;
  const remarks = shared.byDoc.get(docId) ?? NONE;
  if (!open && remarks.length === 0) return null;
  const me = access.membershipId;

  function type(v: string) {
    setText(v);
    if (v) unsent.set(docId, v);
    else unsent.delete(docId);
  }

  async function run(what: () => Promise<void>, failed: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await what();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : failed);
    } finally {
      setBusy(false);
    }
  }
  const add = () =>
    run(async () => {
      await addFileComment(fileId, text, draft);
      type("");
      onDraft([]);
      onSent();
    }, "The comment was not added");
  const save = (id: string) =>
    run(async () => {
      await editFileComment(id, words);
      setEditing(null);
    }, "The comment was not saved");
  const remove = (id: string) =>
    run(async () => {
      await removeFileComment(id);
      setEditing(null);
    }, "The comment was not removed");

  return (
    <section className="dw-remarks" aria-label="Comments on this rendering">
      <h3 className="dw-label">Comments</h3>
      {remarks.length > 0 && (
        <ol className="dw-step-note-list">
          {remarks.map((r) => (
            <li key={r.id}>
              <p className="dw-comment-by">
                <strong>{personName(r.author_id, people)}</strong>
                <time dateTime={r.created_at}>{shortDateTime(r.created_at)}</time>
                {several && <span className="dw-doc-v">v{r.version_no}</span>}
                {r.edited_at && (
                  <span className="dw-step-note-edited" title={`Edited ${shortDateTime(r.edited_at)}`}>
                    edited
                  </span>
                )}
                {open && !!me && r.author_id === me && editing !== r.id && (
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => {
                      setEditing(r.id);
                      setWords(r.body);
                      setError(null);
                    }}
                  >
                    Edit
                  </button>
                )}
              </p>
              {editing === r.id ? (
                <>
                  <textarea
                    className="field"
                    rows={3}
                    aria-label="Your comment"
                    value={words}
                    maxLength={4000}
                    autoFocus
                    onChange={(e) => setWords(e.target.value)}
                  />
                  <div className="dw-step-notes-do">
                    <button
                      type="button"
                      className="dw-upload-btn"
                      disabled={busy || (!words.trim() && !r.marks) || words.trim() === r.body.trim()}
                      onClick={() => void save(r.id)}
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
                      onClick={() => void remove(r.id)}
                    >
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                r.body && <p className="dw-comment-body">{r.body}</p>
              )}
              {r.marks && (
                <button
                  type="button"
                  className="dw-link dw-mk-see"
                  aria-pressed={seen === r.id}
                  onClick={() => onSee(seen === r.id ? null : r)}
                >
                  {seen === r.id ? "Show every drawing" : "See this drawing"}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {open && (
        <>
          <textarea
            className="field"
            rows={3}
            aria-label="Comment on this rendering"
            value={text}
            maxLength={4000}
            placeholder="What should change in this rendering?"
            onChange={(e) => type(e.target.value)}
          />
          {draft.length > 0 && (
            <p className="dw-mk-ready">
              Your drawing goes with this comment.
              <button type="button" className="dw-link" disabled={busy} onClick={() => onDraft([])}>
                Discard it
              </button>
            </p>
          )}
          <div className="dw-step-notes-do">
            <button
              type="button"
              className="dw-upload-btn"
              disabled={busy || (!text.trim() && draft.length === 0)}
              onClick={() => void add()}
            >
              {busy && !editing ? "Adding…" : "Add comment"}
            </button>
            {onDraw && (
              <button type="button" className="dw-upload-btn" disabled={busy} onClick={onDraw}>
                Draw on the picture
              </button>
            )}
            <span className="t-hint">The team sees it; the dealer does not.</span>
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
