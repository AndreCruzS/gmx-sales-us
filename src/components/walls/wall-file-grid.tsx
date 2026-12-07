"use client";

// A DRAWER'S DOCUMENTS, as a grid. One cell per DOCUMENT, showing its newest
// version: a picture as its thumbnail (the small copy the browser made at
// upload, never the original), a PDF as its first page with a "PDF" mark,
// anything else as a named tile. A photograph fills its square; a page and a
// sign's artwork are shown whole (files.ts, shownWhole). A document with more than one version carries
// its number. A tap opens the document.

import { useEffect, useMemo, useState } from "react";
import { signedUrls } from "@/lib/walls/data";
import { extOf, neighbours, shownWhole, sizeLabel, type WallDocument } from "@/lib/walls/files";
import { isPdf } from "@/lib/walls/pdf";
import { WallDocumentView } from "./wall-document";

export function WallFileGrid({
  wallId,
  docs,
  canWrite,
  canManage,
  locked,
  onChanged,
}: {
  wallId: string;
  docs: WallDocument[];
  /** May add to this drawer, a new version included. */
  canWrite: boolean;
  /** May remove any file of it; everyone may remove what they added themselves. */
  canManage: boolean;
  /** A finished or archived wall: nothing is added or removed. */
  locked: boolean;
  onChanged: () => Promise<void>;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);

  const thumbs = useMemo(
    () => docs.map((d) => d.current.thumb_path).filter((p): p is string => p !== null),
    [docs],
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

  if (docs.length === 0) return null;
  const open = docs.find((d) => d.docId === openId) ?? null;
  const near = neighbours(docs, openId ?? "");
  const beside = [near.prev, near.next]
    .map((id) => docs.find((d) => d.docId === id)?.current.view_path)
    .filter((p): p is string => !!p);

  return (
    <>
      <ul className="dw-files">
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
                onClick={() => setOpenId(d.docId)}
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
                {versioned && <span className="dw-file-version">v{f.version_no}</span>}
              </button>
            </li>
          );
        })}
      </ul>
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
        />
      )}
    </>
  );
}
