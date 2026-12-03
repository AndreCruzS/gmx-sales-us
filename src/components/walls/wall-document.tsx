"use client";

// ONE DOCUMENT, opened over the page. A picture shows its light copy (about
// 1600 px); the original is one tap further, in a new tab. Under it, every
// VERSION the document has had — newest first, who added it and when — each
// still openable. A new version goes in beside the old ones; nothing is ever
// replaced.

import { useEffect, useRef, useState } from "react";
import { removeWallFile, signedUrls } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { downloadUrl, extOf, sizeLabel, type WallDocument } from "@/lib/walls/files";
import { shortDateTime } from "@/lib/walls/format";
import { useWallShell } from "./wall-context";
import { WallUpload } from "./wall-upload";

export function WallDocumentView({
  wallId,
  doc,
  canWrite,
  canManage,
  locked,
  onClose,
  onChanged,
}: {
  wallId: string;
  doc: WallDocument;
  canWrite: boolean;
  canManage: boolean;
  locked: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { access, people } = useWallShell();
  const dialog = useRef<HTMLDialogElement>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The version on screen: the one picked, else the newest. A version that was
  // just removed falls back to the newest by itself.
  const shown = doc.versions.find((v) => v.id === shownId) ?? doc.current;
  const several = doc.versions.length > 1 || doc.current.version_no > 1;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const wanted = [shown.storage_path, shown.view_path].filter(Boolean).join("|");
  useEffect(() => {
    let stale = false;
    signedUrls(wanted.split("|"))
      .then((got) => {
        if (!stale) setUrls((have) => ({ ...have, ...got }));
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "The file could not be opened");
      });
    return () => {
      stale = true;
    };
  }, [wanted]);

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

  const original = urls[shown.storage_path];
  const view = shown.view_path ? urls[shown.view_path] : undefined;

  return (
    <dialog
      ref={dialog}
      className="dw-doc"
      aria-label={shown.file_name}
      onClose={onClose}
      onClick={(e) => {
        // A tap on the dimmed page around the sheet closes it.
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="dw-doc-sheet">
        <div className="dw-doc-stage" data-kind={shown.view_path ? "image" : "tile"}>
          {shown.view_path ? (
            view ? (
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
        </div>

        <div className="dw-doc-side">
          <header className="dw-doc-head">
            <h2 className="dw-doc-name">{shown.file_name}</h2>
            <button type="button" className="dw-link" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </header>
          <p className="dw-doc-meta">
            {several && <span className="dw-doc-v">v{shown.version_no}</span>}
            <span>{sizeLabel(shown.size_bytes)}</span>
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
                          Remove {several ? `v${v.version_no}` : "this file"}?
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
