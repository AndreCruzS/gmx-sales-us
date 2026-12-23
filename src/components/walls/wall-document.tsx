"use client";

// ONE DOCUMENT, opened over the page. A picture shows its light copy (about
// 1600 px); the original is one tap further, in a new tab. A PDF shows EVERY
// PAGE, one under the other (wall-pdf-pages.tsx). Under it, every
// VERSION the document has had — newest first, who added it and when — each
// still openable. A new version goes in beside the old ones; nothing is ever
// replaced.
//
// When the drawer holds more than one document, the sheet walks through them:
// an arrow on each side of the picture, the arrow keys, or a swipe on a phone.
// It stops at both ends, and says where it is ("3 of 12").

import { useEffect, useRef, useState } from "react";
import { moveWallFile, removeWallFile, signedUrls } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import {
  FILE_KINDS,
  isVideo,
  downloadUrl,
  extOf,
  moveTarget,
  sizeLabel,
  type DocNeighbours,
  type WallDocument,
} from "@/lib/walls/files";
import { shortDateTime } from "@/lib/walls/format";
import { isPdf } from "@/lib/walls/pdf";
import { goesToo } from "@/lib/walls/file-comments";
import { useWallShell } from "./wall-context";
import { WallFileComments, useCommentsOpen, useRemarks } from "./wall-file-comments";
import { WallMarkedPicture, useDraftMarks } from "./wall-marks";
import { WallPdfPages, usePdfDocument } from "./wall-pdf-pages";
import { WallUpload } from "./wall-upload";

export function WallDocumentView({
  wallId,
  doc,
  near,
  preload,
  canWrite,
  canManage,
  locked,
  onGo,
  onClose,
  onChanged,
  onMoveTo,
}: {
  wallId: string;
  doc: WallDocument;
  /** Where this document stands in its drawer, and the ones beside it. */
  near: DocNeighbours;
  /** The pictures beside it, fetched ahead so the next one is there when asked for. */
  preload: string[];
  onGo: (docId: string) => void;
  canWrite: boolean;
  canManage: boolean;
  locked: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
  /** In a drawer that has folders: opens the list of places this document may go to. */
  onMoveTo?: () => void;
}) {
  const { access, people } = useWallShell();
  const remarksOf = useRemarks();
  const dialog = useRef<HTMLDialogElement>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // Another document of the drawer: nothing picked or asked about the one
  // before it carries over.
  const [forDoc, setForDoc] = useState(doc.docId);
  if (forDoc !== doc.docId) {
    setForDoc(doc.docId);
    setShownId(null);
    setAsking(null);
    setError(null);
  }

  // The version on screen: the one picked, else the newest. A version that was
  // just removed falls back to the newest by itself.
  const shown = doc.versions.find((v) => v.id === shownId) ?? doc.current;
  const several = doc.versions.length > 1 || doc.current.version_no > 1;

  // THE PEN: over a rendering that is a picture, while the project takes
  // comments. It is on for ONE version; going to another puts it down.
  const commentsOpen = useCommentsOpen();
  const isRendering = doc.current.kind === "rendering";
  const video = isVideo(shown.mime_type);
  const picture = !!shown.view_path && !isPdf(shown.mime_type) && !video;
  const [penOn, setPenOn] = useState<string | null>(null);
  const drawing = penOn === shown.id && isRendering && picture && commentsOpen;
  const [draft, setDraft] = useDraftMarks(shown.id);
  const stage = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  // Every drawing made on this version, or the one that was asked for.
  const [hidden, setHidden] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(null);
  const drawn = isRendering ? remarksOf(doc.docId).filter((r) => r.file_id === shown.id && r.marks) : [];
  const seen = drawn.find((r) => r.id === seenId) ?? null;
  const marks = (seen ? [seen] : hidden ? [] : drawn).flatMap((r) => r.marks ?? []);
  function penDown() {
    setPenOn(null);
    // On a phone the comment is under the picture: back to it, to be sent.
    side.current?.querySelector(".dw-remarks")?.scrollIntoView({ block: "nearest" });
  }

  useEffect(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    // The browser would put the focus on the first button it finds — an arrow,
    // which then wears a focus ring nobody asked for. The sheet itself takes it.
    d.focus();
  }, []);

  // The arrow keys walk the drawer wherever the focus is — after a tap on the
  // picture it is on nothing at all — unless they are being used to type.
  const { prev, next } = near;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (drawing) {
        // Escape puts the pen down; the next one closes the sheet. The arrows wait.
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        setPenOn(null);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" && prev) onGo(prev);
      else if (e.key === "ArrowRight" && next) onGo(next);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [prev, next, onGo, drawing]);

  const wanted = [shown.storage_path, shown.view_path].filter(Boolean).join("|");
  const ahead = preload.join("|");
  useEffect(() => {
    let stale = false;
    const beside = ahead ? ahead.split("|") : [];
    signedUrls([...wanted.split("|"), ...beside])
      .then((got) => {
        if (stale) return;
        setUrls((have) => ({ ...have, ...got }));
        for (const p of beside) if (got[p]) new Image().src = got[p];
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "The file could not be opened");
      });
    return () => {
      stale = true;
    };
  }, [wanted, ahead]);

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await removeWallFile(id);
      setAsking(null);
      setShownId(null);
      if (doc.versions.length === 1) onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That was not removed");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  // An initial rendering that was settled on goes to the final ones (and back):
  // the whole document, every version with it. It leaves this drawer, so the
  // sheet closes behind it.
  const target = moveTarget(doc.current.kind);
  async function move() {
    if (busy || !target) return;
    setBusy(true);
    setError(null);
    try {
      await moveWallFile(doc.current.id, target);
      await onChanged().catch(() => undefined);
      dialog.current?.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That was not moved");
      await onChanged().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  const original = urls[shown.storage_path];
  const view = shown.view_path ? urls[shown.view_path] : undefined;
  // A PDF that was read when it was added (it has its first page as a picture)
  // is read again here, whole. One the reader could not open stays a named tile.
  const paged = !!shown.view_path && isPdf(shown.mime_type);
  const pdf = usePdfDocument(shown.id, paged ? original : undefined);

  return (
    <dialog
      ref={dialog}
      className="dw-doc"
      tabIndex={-1}
      aria-label={shown.file_name}
      onClose={onClose}
      onCancel={(e) => {
        // A phone's back gesture is the same as Escape: the pen first.
        if (!drawing) return;
        e.preventDefault();
        setPenOn(null);
      }}
      onClick={(e) => {
        // A tap on the dimmed page around the sheet closes it.
        if (e.target === dialog.current && !drawing) dialog.current?.close();
      }}
    >
      <div className="dw-doc-sheet">
        <div
          ref={stage}
          className="dw-doc-stage"
          data-drawing={drawing || undefined}
          data-kind={shown.view_path || video ? "image" : "tile"}
          data-pdf={paged || undefined}
          data-video={video || undefined}
          onTouchStart={(e) => {
            if (drawing) return;
            const t = e.touches[0];
            touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const from = touch.current;
            touch.current = null;
            if (!from) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - from.x;
            const dy = t.clientY - from.y;
            // Sideways, and clearly so: a scroll down the sheet is not a swipe.
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            if (dx > 0 && near.prev) onGo(near.prev);
            if (dx < 0 && near.next) onGo(near.next);
          }}
        >
          {paged ? (
            <WallPdfPages key={shown.id} pdf={pdf} name={shown.file_name} first={view} />
          ) : video ? (
            // A video plays here, wearing its frame until it does. One this
            // browser cannot play still has its Download below.
            original ? (
              <video key={shown.id} src={original} poster={view} controls playsInline preload="metadata" aria-label={shown.file_name} />
            ) : (
              <span className="dw-file-wait" aria-hidden="true" />
            )
          ) : shown.view_path ? (
            view && isRendering ? (
              <WallMarkedPicture
                key={shown.id}
                src={view}
                alt={shown.file_name}
                marks={marks}
                draft={draft}
                drawing={drawing}
                onDraft={setDraft}
                onDone={penDown}
              />
            ) : view ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={view} alt={shown.file_name} />
            ) : (
              <span className="dw-file-wait" aria-hidden="true" />
            )
          ) : (
            <>
              <span className="dw-file-ext">{extOf(shown.file_name, shown.mime_type)}</span>
              <span className="dw-doc-noview">No preview for this kind of file.</span>
            </>
          )}
          {drawn.length > 0 && !drawing && (
            <button
              type="button"
              className="dw-mk-toggle"
              onClick={() => {
                setHidden(seen ? true : !hidden);
                setSeenId(null);
              }}
            >
              {hidden && !seen ? "Show drawings" : "Hide drawings"}
            </button>
          )}
          {!drawing && near.of > 1 && near.at > 0 && (
            <>
              <button
                type="button"
                className="dw-doc-step"
                data-side="prev"
                aria-label="Previous file"
                aria-disabled={!near.prev}
                onClick={() => near.prev && onGo(near.prev)}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
              </button>
              <button
                type="button"
                className="dw-doc-step"
                data-side="next"
                aria-label="Next file"
                aria-disabled={!near.next}
                onClick={() => near.next && onGo(near.next)}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
              </button>
              <span className="dw-doc-count" aria-live="polite">
                {/* Beside "Page 3 of 7", a bare "1 of 2" would be read as pages too. */}
                {paged && "File "}
                {near.at} of {near.of}
              </span>
            </>
          )}
        </div>

        <div className="dw-doc-side" ref={side}>
          <header className="dw-doc-head">
            <h2 className="dw-doc-name">{shown.file_name}</h2>
            <button type="button" className="dw-link" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </header>
          <p className="dw-doc-meta">
            {several && <span className="dw-doc-v">v{shown.version_no}</span>}
            <span>{sizeLabel(shown.size_bytes)}</span>
            {paged && (
              <span>
                {pdf.doc
                  ? `PDF · ${pdf.doc.numPages} ${pdf.doc.numPages === 1 ? "page" : "pages"}`
                  : pdf.failed
                    ? "PDF, first page shown"
                    : "PDF · reading the pages…"}
              </span>
            )}
            {shown.width_px && shown.height_px ? (
              <span>
                {shown.width_px} × {shown.height_px} px
              </span>
            ) : null}
          </p>
          {original ? (
            <p className="dw-doc-links">
              <a className="btn-secondary dw-doc-open" href={original} target="_blank" rel="noreferrer">
                Open the original
              </a>
              {/* Stored as original.<ext>; handed over under the name it came with. */}
              <a className="dw-link" href={downloadUrl(original, shown.file_name)}>
                Download
              </a>
            </p>
          ) : (
            <p className="dw-doc-links">
              <span className="btn-secondary dw-doc-open" aria-disabled="true">
                Open the original
              </span>
            </p>
          )}

          {isRendering && (
            <WallFileComments
              key={doc.docId}
              docId={doc.docId}
              fileId={shown.id}
              several={several}
              draft={draft}
              onDraft={setDraft}
              onDraw={
                picture && view && !drawing
                  ? () => {
                      setPenOn(shown.id);
                      stage.current?.scrollIntoView({ block: "start" });
                    }
                  : undefined
              }
              seen={seen?.id ?? null}
              onSent={() => setPenOn(null)}
              onSee={(r) => {
                setPenOn(null);
                setHidden(false);
                setSeenId(r?.id ?? null);
                if (!r) return;
                // Said of another version: that one comes on screen with it.
                setShownId(r.file_id);
                stage.current?.scrollIntoView({ block: "start" });
              }}
            />
          )}

          <section className="dw-doc-versions" aria-label="Versions">
            <h3 className="dw-label">{several ? `Versions · ${doc.versions.length}` : "Added"}</h3>
            <ol>
              {doc.versions.map((v) => {
                const mine = v.created_by !== null && v.created_by === access.membershipId;
                const removable = !locked && (canManage || mine);
                return (
                  <li key={v.id} data-shown={v.id === shown.id || undefined}>
                    <button
                      type="button"
                      className="dw-doc-version"
                      aria-pressed={v.id === shown.id}
                      onClick={() => setShownId(v.id)}
                    >
                      {several && <span className="dw-doc-v">v{v.version_no}</span>}
                      <span className="dw-doc-who">
                        {personName(v.created_by, people)}
                        {several && v.id === doc.current.id && <em> · current</em>}
                      </span>
                      <time dateTime={v.created_at}>{shortDateTime(v.created_at)}</time>
                    </button>
                    {removable &&
                      (asking === v.id ? (
                        <span className="dw-doc-ask">
                          Remove {several ? `v${v.version_no}` : "this file"}?{goesToo(remarksOf(doc.docId), v.id)}
                          <button type="button" className="dw-link dw-danger" disabled={busy} onClick={() => remove(v.id)}>
                            Yes, remove
                          </button>
                          <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="dw-link" onClick={() => setAsking(v.id)}>
                          Remove
                        </button>
                      ))}
                  </li>
                );
              })}
            </ol>
          </section>

          {canWrite && !locked && (
            <div className="dw-doc-new">
              <WallUpload
                wallId={wallId}
                kind={doc.current.kind}
                replacesId={doc.current.id}
                label="Add a new version"
                onDone={async () => {
                  setShownId(null);
                  await onChanged();
                }}
              />
              <p className="t-hint">The versions before it stay here, each with its own file.</p>
            </div>
          )}
          {onMoveTo && canWrite && !locked && (
            <div className="dw-doc-move">
              <button type="button" className="dw-upload-btn" disabled={busy} onClick={onMoveTo}>
                Move to a folder…
              </button>
            </div>
          )}
          {target && canManage && !locked && (
            <div className="dw-doc-move">
              <button type="button" className="dw-upload-btn" disabled={busy} onClick={move}>
                Move to {FILE_KINDS[target].label}
              </button>
              {several && <p className="t-hint">All its versions go with it.</p>}
            </div>
          )}
          {error && (
            <p className="dw-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
