"use client";

// ONE BUTTON PER DRAWER. Several files at once; on a phone it opens the camera
// or the gallery. Each file goes up in turn and says where it stands — one
// that fails does not stop the next, and its reason stays on screen in the
// database's (or the bucket's) own words.
//
// On a computer there is a second way in: A WHOLE FOLDER. Every file in it
// (and in the folders inside it) that the drawer takes goes up, in the order
// the folder reads; what the drawer does not take is named, not dropped in
// silence.
//
// In a drawer (`keepFolders`) THE FOLDERS ARE KEPT: the folder chosen becomes
// a folder in the place being looked at, the folders inside it with it, each
// under its name; one that is already there is used, not made twice. On a
// surface or a sign piece there are no folders and the files land side by side.

import { useRef, useState, type ReactNode } from "react";
import { ensureWallFolders, uploadWallFile } from "@/lib/walls/data";
import { ACCEPT, FILE_KINDS, pickUploads, planFolderUpload, takesVideo } from "@/lib/walls/files";
import { keyedOnce } from "@/lib/walls/folders";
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
  folderId = null,
  keepFolders = false,
  baseDepth = 0,
  extra,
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
  /** The folder of the drawer that is open: new documents go into it. */
  folderId?: string | null;
  /** A folder handed over keeps its folders (a drawer); else its files land side by side. */
  keepFolders?: boolean;
  /** How deep the open folder is, for the ten levels a folder handed over may not pass. */
  baseDepth?: number;
  /** Shown beside the buttons: the drawer's own "New folder". */
  extra?: ReactNode;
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
  const text = label ?? (takesVideo(kind) ? "Add photos or video" : FILE_KINDS[kind].images ? "Add photos" : "Add files");
  const at = items.filter((i) => i.state === "done" || i.state === "error").length + 1;

  const [tooDeep, setTooDeep] = useState<number | null>(null);

  /** `paths`, given, is the folders each file goes under, counted from the open place. */
  async function send(files: File[], paths?: string[][]) {
    if (files.length === 0) return;
    const list: Item[] = files.map((f, i) => ({
      name: paths?.[i]?.length ? `${paths[i].join("/")}/${f.name}` : f.name,
      state: "waiting",
    }));
    setItems(list);
    const set = (i: number, patch: Partial<Item>) => {
      list[i] = { ...list[i], ...patch };
      setItems([...list]);
    };
    // One version at a time: the second file would be a version of the first.
    let replaces = replacesId ?? null;
    // Each path's folders are made once, the first time a file needs them; a
    // try that failed is made again for the next file of that folder.
    const made = keyedOnce((key: string) => ensureWallFolders(wallId, kind, folderId, key.split("/")));
    const folderFor = (path: string[] | undefined) =>
      !path || path.length === 0 ? Promise.resolve(folderId) : made(path.join("/"));
    for (let i = 0; i < files.length; i += 1) {
      set(i, { state: "uploading" });
      try {
        const into = replaces ? null : await folderFor(paths?.[i]);
        const id = await uploadWallFile({
          orgId,
          wallId,
          kind,
          surfaceId,
          signageItemId,
          file: files[i],
          replacesId: replaces,
          folderId: into,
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
          const chosen = Array.from(e.target.files ?? []);
          e.target.value = "";
          setEmpty(false);
          setTooDeep(null);
          // A new version is whatever was chosen: the database says if it will not do.
          if (replacesId) {
            setLeft([]);
            void send(chosen);
            return;
          }
          // "All files" in the computer's own dialog lets anything be chosen:
          // what the drawer does not take is named now, not after it went up.
          const { take, skipped } = pickUploads(chosen, kind);
          setLeft(skipped);
          void send(take);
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
            const chosen = Array.from(e.target.files ?? []);
            e.target.value = "";
            setTooDeep(null);
            if (keepFolders) {
              const plan = planFolderUpload(chosen, kind, baseDepth);
              setLeft(plan.skipped);
              if (plan.tooDeep !== null) {
                // Nothing goes up: half a folder would be worse than none.
                setEmpty(false);
                setTooDeep(plan.tooDeep);
                return;
              }
              setEmpty(plan.take.length === 0);
              void send(
                plan.take.map((t) => t.file),
                plan.take.map((t) => t.path),
              );
              return;
            }
            const { take, skipped } = pickUploads(chosen, kind);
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
        {extra}
      </div>
      {empty && <p className="t-hint">Nothing in that folder goes in this drawer.</p>}
      {tooDeep !== null && (
        <p className="dw-error" role="alert">
          That folder would go {tooDeep} levels deep here; folders go ten levels deep at most. Nothing was added.
        </p>
      )}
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
