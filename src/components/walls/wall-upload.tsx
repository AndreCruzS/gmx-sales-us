"use client";

// ONE BUTTON PER DRAWER. Several files at once; on a phone it opens the camera
// or the gallery. Each file goes up in turn and says where it stands — one
// that fails does not stop the next, and its reason stays on screen in the
// database's (or the bucket's) own words.
//
// On a computer there is a second way in: A WHOLE FOLDER. Every file in it
// (and in the folders inside it) that the drawer takes goes up, in the order
// the folder reads; what the drawer does not take is named, not dropped in
// silence. The drawer itself has no folders: the files land side by side.

import { useRef, useState } from "react";
import { uploadWallFile } from "@/lib/walls/data";
import { ACCEPT, FILE_KINDS, pickUploads } from "@/lib/walls/files";
import type { WallFileKind } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

interface Item {
  name: string;
  state: "waiting" | "uploading" | "done" | "error";
  note?: string;
}

export function WallUpload({
  wallId,
  kind,
  surfaceId,
  signageItemId,
  replacesId,
  label,
  onDone,
}: {
  wallId: string;
  kind: WallFileKind;
  surfaceId?: string | null;
  /** An artwork added on a sign piece is tied to it. */
  signageItemId?: string | null;
  /** Given, the ONE file chosen becomes the next version of that document. */
  replacesId?: string | null;
  label?: string;
  onDone: () => Promise<void>;
}) {
  const { orgId } = useWallShell();
  const input = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  /** What the folder held that this drawer does not take, by name. */
  const [left, setLeft] = useState<string[]>([]);
  const [empty, setEmpty] = useState(false);
  const busy = items.some((i) => i.state === "waiting" || i.state === "uploading");
  const text = label ?? (FILE_KINDS[kind].images ? "Add photos" : "Add files");
  const at = items.filter((i) => i.state === "done" || i.state === "error").length + 1;

  async function send(files: File[]) {
    if (files.length === 0) return;
    const list: Item[] = files.map((f) => ({ name: f.name, state: "waiting" }));
    setItems(list);
    const set = (i: number, patch: Partial<Item>) => {
      list[i] = { ...list[i], ...patch };
      setItems([...list]);
    };
    // One version at a time: the second file would be a version of the first.
    let replaces = replacesId ?? null;
    for (let i = 0; i < files.length; i += 1) {
      set(i, { state: "uploading" });
      try {
        const id = await uploadWallFile({
          orgId,
          wallId,
          kind,
          surfaceId,
          signageItemId,
          file: files[i],
          replacesId: replaces,
        });
        if (replaces) replaces = id;
        set(i, { state: "done" });
      } catch (e) {
        set(i, { state: "error", note: e instanceof Error ? e.message : "That file did not go up" });
      }
    }
    await onDone().catch(() => undefined);
    // What went up is in the grid now; only what failed stays listed.
    setItems(list.filter((i) => i.state === "error"));
  }

  return (
    <div className="dw-upload">
      <input
        ref={input}
        type="file"
        hidden
        multiple={!replacesId}
        accept={ACCEPT[kind]}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          setLeft([]);
          setEmpty(false);
          void send(files);
        }}
      />
      {!replacesId && (
        <input
          ref={folder}
          type="file"
          hidden
          multiple
          // Not in React's list of attributes; every desktop browser knows it.
          {...({ webkitdirectory: "" } as object)}
          onChange={(e) => {
            const { take, skipped } = pickUploads(Array.from(e.target.files ?? []), kind);
            e.target.value = "";
            setLeft(skipped);
            setEmpty(take.length === 0);
            void send(take);
          }}
        />
      )}
      <div className="dw-upload-row">
        <button type="button" className="dw-upload-btn" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? (items.length > 1 ? `Uploading ${Math.min(at, items.length)} of ${items.length}…` : "Uploading…") : text}
        </button>
        {!replacesId && (
          <button type="button" className="dw-upload-btn dw-upload-folder" disabled={busy} onClick={() => folder.current?.click()}>
            Add a folder
          </button>
        )}
      </div>
      {empty && <p className="t-hint">Nothing in that folder goes in this drawer.</p>}
      {left.length > 0 && (
        <p className="t-hint dw-upload-left">
          Left out, not a kind of file this drawer takes: {left.slice(0, 5).join(", ")}
          {left.length > 5 && ` and ${left.length - 5} more`}
        </p>
      )}
      {items.length > 0 && (
        <ul className="dw-upload-list" aria-live="polite">
          {items.map((i, n) => (
            <li key={`${i.name}-${n}`} data-state={i.state}>
              <span className="dw-upload-name">{i.name}</span>
              <span className="dw-upload-state">
                {i.state === "waiting" && "waiting"}
                {i.state === "uploading" && "uploading…"}
                {i.state === "done" && "done"}
                {i.state === "error" && i.note}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
