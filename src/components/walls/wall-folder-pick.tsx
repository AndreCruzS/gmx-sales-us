"use client";

// "MOVE TO…": the places of one drawer, to pick one. The top of the drawer
// first (named after the drawer), then every folder under its parent. A place
// a folder cannot go to — itself, or one under it — is there, and off; so is
// the place the things already are. This is how something is moved on a phone
// and with the keyboard; on a computer a tile can also be dragged.

import { useEffect, useRef } from "react";
import type { FolderChoice } from "@/lib/walls/folders";

export function WallFolderPick({
  what,
  drawer,
  choices,
  here,
  busy,
  error,
  onPick,
  onClose,
}: {
  /** What is being moved, for the heading: "View 1.png", "3 items". */
  what: string;
  /** The drawer's name: what the top of it is called in the list. */
  drawer: string;
  choices: FolderChoice[];
  /** Where the things are now. */
  here: string | null;
  busy: boolean;
  error: string | null;
  onPick: (to: string | null) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="dw-pick"
      aria-label={`Move ${what} to`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="dw-pick-sheet">
        <header className="dw-pick-head">
          <h2 className="dw-pick-title">Move {what} to…</h2>
          <button type="button" className="dw-link" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </header>
        <ul className="dw-pick-list">
          {choices.map((c) => {
            const isHere = c.id === here;
            return (
              <li key={c.id ?? "top"}>
                <button
                  type="button"
                  className="dw-pick-row"
                  style={{ paddingInlineStart: 12 + c.depth * 18 }}
                  disabled={busy || c.off || isHere}
                  onClick={() => onPick(c.id)}
                >
                  <span className="dw-pick-name">{c.id === null ? drawer : c.name}</span>
                  {c.id === null && <span className="dw-pick-note">top of the drawer</span>}
                  {isHere && <span className="dw-pick-note">it is here</span>}
                  {c.off && !isHere && <span className="dw-pick-note">being moved</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {error && (
          <p className="dw-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
