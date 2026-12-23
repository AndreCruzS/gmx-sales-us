"use client";

// A DRAWER'S DOCUMENTS, as a grid. One cell per DOCUMENT, showing its newest
// version: a picture as its thumbnail (the small copy the browser made at
// upload, never the original), a PDF as its first page with a "PDF" mark,
// anything else as a named tile. A photograph fills its square; a page and a
// sign's artwork are shown whole (files.ts, shownWhole). A document with more than one version carries
// its number. A tap opens the document.
//
// In a drawer that has FOLDERS (wall-explorer.tsx) the same component also
// shows the documents as a LIST (name, size, version, who, when), takes the
// folders of the place ahead of the documents (`before`), lets a tap TICK a
// document instead of opening it (`picking`), and lets a tile be dragged.

import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { signedUrls } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { extOf, isVideo, neighbours, shownWhole, sizeLabel, type WallDocument } from "@/lib/walls/files";
import { shortDate } from "@/lib/walls/format";
import { isPdf } from "@/lib/walls/pdf";
import { commentCount } from "@/lib/walls/file-comments";
import { useWallShell } from "./wall-context";
import { useRemarks } from "./wall-file-comments";
import { WallDocumentView } from "./wall-document";

/** Ticking documents: which are ticked, and what a tap does. */
export interface Picking {
  has: (docId: string) => boolean;
  toggle: (docId: string) => void;
}

export function WallFileGrid({
  wallId,
  docs,
  canWrite,
  canManage,
  locked,
  onChanged,
  view = "grid",
  before,
  picking,
  onDragDoc,
  onMoveDoc,
  fixed,
}: {
  wallId: string;
  docs: WallDocument[];
  /** The grid of thumbnails (as always), or a list of names. */
  view?: "grid" | "list";
  /** The folders of the place, as tiles or rows of the same list, ahead of the documents. */
  before?: ReactNode;
  /** Given, a tap ticks the document instead of opening it. */
  picking?: Picking | null;
  /** Given, a document can be dragged (onto a folder); it says what is being dragged. */
  onDragDoc?: (e: DragEvent<HTMLElement>, docId: string) => void;
  /** Given, the opened document offers "Move to a folder…". */
  onMoveDoc?: (docId: string) => void;
  /** A document that is in no folder and cannot be put in one (it is shown on its sign piece): not ticked, dragged or moved. */
  fixed?: (doc: WallDocument) => boolean;
  /** May add to this drawer, a new version included. */
  canWrite: boolean;
  /** May remove any file of it; everyone may remove what they added themselves. */
  canManage: boolean;
  /** A finished or archived wall: nothing is added or removed. */
  locked: boolean;
  onChanged: () => Promise<void>;
}) {
  const { people } = useWallShell();
  const remarksOf = useRemarks();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);

  // A list shows names, not pictures: no thumbnail is fetched for it.
  const thumbs = useMemo(
    () => (view === "list" ? [] : docs.map((d) => d.current.thumb_path).filter((p): p is string => p !== null)),
    [docs, view],
  );
  const wanted = thumbs.join("|");
  useEffect(() => {
    let stale = false;
    const paths = wanted ? wanted.split("|") : [];
    if (paths.length === 0) return;
    // Links already made are handed back as they are; only new pictures cost a request.
    signedUrls(paths)
      .then((got) => {
        if (!stale) setUrls((have) => ({ ...have, ...got }));
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [wanted]);

  if (docs.length === 0 && !before) return null;
  const open = docs.find((d) => d.docId === openId) ?? null;
  const stays = (d: WallDocument) => fixed?.(d) ?? false;
  // While things are ticked, a tap on one that cannot be filed still opens it.
  const tap = (d: WallDocument) => (picking && !stays(d) ? picking.toggle(d.docId) : setOpenId(d.docId));
  const near = neighbours(docs, openId ?? "");
  const beside = [near.prev, near.next]
    .map((id) => docs.find((d) => d.docId === id)?.current.view_path)
    .filter((p): p is string => !!p);

  return (
    <>
      {view === "list" && (
        <ul className="dw-flist">
          {before}
          {docs.map((d) => {
            const f = d.current;
            const versioned = d.versions.length > 1 || f.version_no > 1;
            const picked = picking?.has(d.docId) ?? false;
            return (
              <li key={d.docId}>
                <button
                  type="button"
                  className="dw-frow"
                  aria-pressed={picking && !stays(d) ? picked : undefined}
                  draggable={!!onDragDoc && !stays(d)}
                  onDragStart={onDragDoc && !stays(d) ? (e) => onDragDoc(e, d.docId) : undefined}
                  onClick={() => tap(d)}
                >
                  <span className="dw-frow-ext">{extOf(f.file_name, f.mime_type)}</span>
                  <span className="dw-frow-name">
                    {f.file_name}
                    {remarksOf(d.docId).length > 0 && (
                      <span className="dw-frow-said"> · {commentCount(remarksOf(d.docId).length)}</span>
                    )}
                  </span>
                  <span className="dw-frow-v">{versioned ? `v${f.version_no}` : ""}</span>
                  <span className="dw-frow-size">{sizeLabel(f.size_bytes)}</span>
                  <span className="dw-frow-who">{personName(f.created_by, people)}</span>
                  <time className="dw-frow-when" dateTime={f.created_at}>
                    {shortDate(f.created_at)}
                  </time>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {view === "grid" && (
      <ul className="dw-files">
        {before}
        {docs.map((d) => {
          const f = d.current;
          const src = f.thumb_path ? urls[f.thumb_path] : undefined;
          const versioned = d.versions.length > 1 || f.version_no > 1;
          return (
            <li key={d.docId}>
              <button
                type="button"
                className="dw-file"
                data-kind={f.thumb_path ? "image" : "tile"}
                data-whole={(f.thumb_path && shownWhole(f)) || undefined}
                title={f.file_name}
                aria-pressed={picking && !stays(d) ? picking.has(d.docId) : undefined}
                draggable={!!onDragDoc && !stays(d)}
                onDragStart={onDragDoc && !stays(d) ? (e) => onDragDoc(e, d.docId) : undefined}
                onClick={() => tap(d)}
              >
                {f.thumb_path ? (
                  src ? (
                    // A signed link to our own bucket: next/image would pass it through a
                    // second resizer for nothing, the thumbnail is already the right size.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt={f.file_name} loading="lazy" decoding="async" />
                  ) : (
                    <span className="dw-file-wait" aria-hidden="true" />
                  )
                ) : (
                  <>
                    <span className="dw-file-ext">{extOf(f.file_name, f.mime_type)}</span>
                    <span className="dw-file-name">{f.file_name}</span>
                    <span className="dw-file-size">{sizeLabel(f.size_bytes)}</span>
                  </>
                )}
                {f.thumb_path && isPdf(f.mime_type) && <span className="dw-file-mark">PDF</span>}
                {f.thumb_path && isVideo(f.mime_type) && <span className="dw-file-mark">Video</span>}
                {versioned && <span className="dw-file-version">v{f.version_no}</span>}
                {remarksOf(d.docId).length > 0 && (
                  <span className="dw-file-said" role="img" aria-label={commentCount(remarksOf(d.docId).length)}>
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                      <path d="M2 3h12v8H7l-3 3v-3H2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                    </svg>
                    {remarksOf(d.docId).length}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      )}
      {open && (
        <WallDocumentView
          wallId={wallId}
          doc={open}
          near={near}
          preload={beside}
          onGo={setOpenId}
          canWrite={canWrite}
          canManage={canManage}
          locked={locked}
          onClose={() => setOpenId(null)}
          onChanged={onChanged}
          onMoveTo={onMoveDoc && !stays(open) ? () => onMoveDoc(open.docId) : undefined}
        />
      )}
    </>
  );
}
