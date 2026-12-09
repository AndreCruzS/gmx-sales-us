"use client";

// A DRAWER, WALKED. Since 9 Dec 2026 a drawer has FOLDERS: the ones a folder
// handed over from a computer arrived with, and the ones people make here.
//
//   the path line   where this is; each name in it is a way back
//   the folders     of the place, first; a tap goes in
//   the documents   of the place, as the grid always was, or as a list
//   the buttons     add files, add a folder (it keeps its folders), new folder
//   Select          tick documents and folders, then move, download or
//                   REMOVE them (9 Dec, after Alex removed five one by one)
//
// A drawer with NO folder looks as it always did, plus "New folder" beside its
// buttons: the path line and the grid/list choice appear with the first
// folder. Select shows where there is a folder, and also in a drawer without
// one once it holds two documents, for whoever may add to it: that is where
// several were left to be removed.
//
// Removing a folder removes what is in it, after a question that says how
// much (Alex, 9 Dec: a folder taken away that left its pictures behind read as
// the files being duplicated). An empty one goes at once. The database is
// told how much the screen counted, and removes nothing if the folder holds
// something else by now (a colleague added to it since the page was read):
// the page reloads and the question comes back with the true numbers.
//
// Whoever may add to the drawer may organise it. Every change goes through the
// database's own functions (lib/walls/data.ts); this only decides what to ask.

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  createWallFolder,
  deleteWallFolder,
  deleteWallSelection,
  moveToWallFolder,
  renameWallFolder,
} from "@/lib/walls/data";
import type { WallDocument } from "@/lib/walls/files";
import {
  canFile,
  childFolders,
  countUnder,
  docsIn,
  folderChoices,
  folderNameError,
  folderTrail,
  livePicks,
  pickedContents,
  subtreeIds,
  zipItems,
} from "@/lib/walls/folders";
import type { WallFileKind, WallFolder, WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallDownloadAll } from "./wall-download-all";
import { WallFileGrid } from "./wall-file-grid";
import { WallFolderPick } from "./wall-folder-pick";
import { WallUpload } from "./wall-upload";

// ── The project's folders, for every drawer on the page ──────────────────────

const Folders = createContext<WallFolder[]>([]);

export function WallFoldersProvider({ folders, children }: { folders: WallFolder[]; children: ReactNode }) {
  return <Folders.Provider value={folders}>{children}</Folders.Provider>;
}

export function useWallFolders(): WallFolder[] {
  return useContext(Folders);
}

// ── Grid or list: one choice a person, kept in the browser ───────────────────

type FilesView = "grid" | "list";
let viewNow: FilesView | null = null;
const viewWatchers = new Set<() => void>();
function watchView(onChange: () => void) {
  viewWatchers.add(onChange);
  return () => {
    viewWatchers.delete(onChange);
  };
}
function readView(): FilesView {
  if (viewNow) return viewNow;
  try {
    return window.localStorage.getItem("dw-files-view") === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}
function pickView(next: FilesView) {
  viewNow = next;
  try {
    window.localStorage.setItem("dw-files-view", next);
  } catch {
    /* not kept; it still applies now */
  }
  viewWatchers.forEach((f) => f());
}

const MOVE = "application/x-dw-move";
const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function FolderGlyph() {
  return (
    <svg className="dw-folder-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M3 6.5h6l2 2.5h10v9.5H3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function WallExplorer({
  wall,
  kind,
  docs,
  title,
  canWrite,
  canManage,
  locked,
  noUpload = false,
  compact = false,
  onChanged,
}: {
  wall: WallInfo;
  kind: WallFileKind;
  /** Every document of the drawer, at any depth. */
  docs: WallDocument[];
  title: string;
  /** May add to the drawer, and so may organise it. */
  canWrite: boolean;
  canManage: boolean;
  locked: boolean;
  noUpload?: boolean;
  compact?: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access } = useWallShell();
  const all = useWallFolders();
  const folders = useMemo(() => all.filter((f) => f.kind === kind), [all, kind]);
  const has = folders.length > 0;
  const view = useSyncExternalStore(watchView, readView, () => "grid" as FilesView);

  const [open, setOpen] = useState<string | null>(null);
  // A folder taken away on another screen: back at the top.
  const at = open && folders.some((f) => f.id === open) ? open : null;
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [form, setForm] = useState<null | { mode: "new" } | { mode: "rename"; id: string }>(null);
  const [name, setName] = useState("");
  const [moving, setMoving] = useState<null | { docs: string[]; folders: string[] }>(null);
  const [asking, setAsking] = useState(false);
  /** The question before what is ticked is removed. */
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  if (docs.length === 0 && !has && (!canWrite || noUpload)) return null;

  const trail = folderTrail(folders, at);
  const here = has ? childFolders(folders, kind, at) : [];
  const hereDocs = has ? docsIn(docs, at, folders) : docs;
  const current = trail[trail.length - 1] ?? null;
  const organise = canWrite && !locked;

  const go = (id: string | null) => {
    setOpen(id);
    setRemoving(false);
    setPicked(new Set());
    setAsking(false);
    setForm(null);
    setError(null);
  };
  const toggle = (key: string) => {
    // The question was about what was ticked then: it does not come back by itself.
    setRemoving(false);
    setPicked((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const stopSelecting = () => {
    setRemoving(false);
    setSelecting(false);
    setPicked(new Set());
  };

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  // ── A name: for a new folder here, or a new name for one ──
  const renaming = form?.mode === "rename" ? folders.find((f) => f.id === form.id) : undefined;
  const beside = form
    ? childFolders(folders, kind, renaming ? renaming.parent_id : at)
        .filter((f) => f.id !== renaming?.id)
        .map((f) => f.name)
    : [];
  const nameError = form && name.trim() ? folderNameError(name, beside) : null;
  const saveName = () => {
    if (!form || !name.trim() || folderNameError(name, beside)) return;
    void run(async () => {
      if (form.mode === "new") await createWallFolder(wall.id, kind, at, name);
      else await renameWallFolder(form.id, name);
      setForm(null);
      setName("");
    });
  };

  // ── Moving: by the list of places, or by dragging onto one ──
  const moveTo = (what: { docs: string[]; folders: string[] }, to: string | null) =>
    run(async () => {
      await moveToWallFolder(wall.id, kind, what.docs, what.folders, to);
      setMoving(null);
      stopSelecting();
    });
  // Only the ticks that still point at something: one may have been removed on another screen.
  const live = livePicks(picked, docs, folders);
  const pickedDocs = live.docs;
  const pickedFolders = live.folders;
  const pickedCount = pickedDocs.length + pickedFolders.length;
  /** What a drag carries: the ticked things when the one dragged is among them, else that one alone. */
  const carried = (key: string) =>
    selecting && picked.has(key)
      ? { docs: pickedDocs, folders: pickedFolders }
      : key.startsWith("d:")
        ? { docs: [key.slice(2)], folders: [] }
        : { docs: [], folders: [key.slice(2)] };
  const dragStart = (e: DragEvent<HTMLElement>, key: string) => {
    e.dataTransfer.setData(MOVE, JSON.stringify({ kind, ...carried(key) }));
    e.dataTransfer.effectAllowed = "move";
  };
  const dropOn = (to: string | null) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!e.dataTransfer.types.includes(MOVE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setOver(to ?? "top");
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent<HTMLElement>) => {
      setOver(null);
      const raw = e.dataTransfer.getData(MOVE);
      if (!raw) return;
      e.preventDefault();
      try {
        const what = JSON.parse(raw) as { kind: string; docs: string[]; folders: string[] };
        // Another drawer's document, or a folder onto itself: nothing happens.
        if (what.kind !== kind || (to && what.folders.includes(to))) return;
        void moveTo({ docs: what.docs ?? [], folders: what.folders ?? [] }, to);
      } catch {
        /* not one of ours */
      }
    },
  });

  // ── What a download holds ──
  const underOpen = at ? docs.filter((d) => d.current.folder_id && subtreeIds(folders, at).has(d.current.folder_id)) : docs;
  // What goes with what is ticked: the documents ticked, and everything in the folders ticked.
  const pickedGo = pickedContents(folders, docs, pickedDocs, pickedFolders);
  const pickedAll = pickedGo.docs;
  const pickedWords = [
    pickedAll.length ? counted(pickedAll.length, "document") : "",
    pickedGo.folderCount ? counted(pickedGo.folderCount, "folder") : "",
  ]
    .filter(Boolean)
    .join(" and ");
  // How many files that is: a document counts once for each version, so a
  // version added on another screen since is not removed unseen.
  const versionsOf = (list: readonly WallDocument[]) => list.reduce((n, d) => n + d.versions.length, 0);
  const pickedFiles = versionsOf(pickedAll);
  // What others added is removed by the drawer's team or an admin only.
  const pickedMine = pickedAll.every((d) =>
    d.versions.every((v) => v.created_by !== null && v.created_by === access.membershipId),
  );
  const mayRemovePicked = canManage || pickedMine;
  // Select: where there is a folder; in a drawer without one, once there are
  // several documents that can be ticked, for whoever may add to it.
  const canSelect = has || (organise && docs.filter(canFile).length >= 2);

  const folderTile = (f: WallFolder) => {
    const key = `f:${f.id}`;
    const n = countUnder(folders, docs, f.id);
    const common = {
      "data-over": over === f.id || undefined,
      "aria-pressed": selecting ? picked.has(key) : undefined,
      draggable: organise,
      onDragStart: organise ? (e: DragEvent<HTMLElement>) => dragStart(e, key) : undefined,
      ...(organise ? dropOn(f.id) : {}),
      onClick: () => (selecting ? toggle(key) : go(f.id)),
    };
    return view === "list" ? (
      <li key={f.id}>
        <button type="button" className="dw-frow dw-frow-folder" {...common}>
          <span className="dw-frow-ext">
            <FolderGlyph />
          </span>
          <span className="dw-frow-name">{f.name}</span>
          <span className="dw-frow-v" />
          <span className="dw-frow-size">{counted(n, "document")}</span>
          <span className="dw-frow-who" />
          <span className="dw-frow-when" />
        </button>
      </li>
    ) : (
      <li key={f.id}>
        <button type="button" className="dw-folder" title={f.name} {...common}>
          <FolderGlyph />
          <span className="dw-folder-name">{f.name}</span>
          <span className="dw-folder-n">{n}</span>
        </button>
      </li>
    );
  };

  const movingWhat = moving
    ? moving.docs.length + moving.folders.length === 1
      ? moving.docs.length === 1
        ? `“${docs.find((d) => d.docId === moving.docs[0])?.current.file_name ?? "this document"}”`
        : `the folder “${folders.find((f) => f.id === moving.folders[0])?.name ?? ""}”`
      : counted(moving.docs.length + moving.folders.length, "item")
    : "";
  // What goes with the open folder if it is removed: everything under it, at any depth.
  const goneDocs = current ? countUnder(folders, docs, current.id) : 0;
  const goneFolders = current ? subtreeIds(folders, current.id).size - 1 : 0;
  const goneFiles = versionsOf(underOpen);
  const inside = goneDocs + goneFolders;
  const goneWords = [goneDocs ? counted(goneDocs, "document") : "", goneFolders ? counted(goneFolders, "folder") : ""]
    .filter(Boolean)
    .join(" and ");

  return (
    <section className="dw-drawer dw-explorer" data-empty={(compact && docs.length === 0 && !has) || undefined}>
      <header className="dw-drawer-head">
        <h3 className="dw-label">{title}</h3>
        {docs.length > 0 && <span className="dw-drawer-n">{docs.length}</span>}
        <span className="dw-explorer-tools">
          {has && (
            <span className="dw-seg" role="group" aria-label="How the documents are shown">
              <button type="button" className="dw-seg-btn" aria-pressed={view === "grid"} onClick={() => pickView("grid")}>
                Grid
              </button>
              <button type="button" className="dw-seg-btn" aria-pressed={view === "list"} onClick={() => pickView("list")}>
                List
              </button>
            </span>
          )}
          {(canSelect || selecting) && (
            <button
              type="button"
              className="dw-link"
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            >
              {selecting ? "Done" : "Select"}
            </button>
          )}
          <WallDownloadAll
            docs={docs}
            name={`${wall.code} ${title}`}
            items={has ? zipItems(docs, folders, null) : undefined}
          />
        </span>
      </header>

      {has && (
        <nav className="dw-crumbs" aria-label={`Folders of ${title}`}>
          <ol>
            <li>
              <button
                type="button"
                className="dw-crumb"
                aria-current={at === null ? "location" : undefined}
                data-over={over === "top" || undefined}
                {...(organise && at !== null ? dropOn(null) : {})}
                onClick={() => go(null)}
              >
                {title}
              </button>
            </li>
            {trail.map((f, i) => {
              const last = i === trail.length - 1;
              return (
                <li key={f.id}>
                  <span className="dw-crumb-sep" aria-hidden="true">
                    ›
                  </span>
                  <button
                    type="button"
                    className="dw-crumb"
                    aria-current={last ? "location" : undefined}
                    data-over={over === f.id || undefined}
                    {...(organise && !last ? dropOn(f.id) : {})}
                    onClick={() => go(f.id)}
                  >
                    {f.name}
                  </button>
                </li>
              );
            })}
          </ol>
          {/* While things are being ticked, the only "Move to…" in sight is the one for what is ticked. */}
          {current && !selecting && (
            <span className="dw-crumb-tools">
              {organise && (
                <>
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => {
                      setForm({ mode: "rename", id: current.id });
                      setName(current.name);
                      setAsking(false);
                    }}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => setMoving({ docs: [], folders: [current.id] })}
                  >
                    Move to…
                  </button>
                  <button
                    type="button"
                    className="dw-link"
                    disabled={busy}
                    onClick={() => {
                      setForm(null);
                      setError(null);
                      // An empty folder goes at once; one with something in it asks first.
                      if (inside === 0) {
                        void run(async () => {
                          await deleteWallFolder(current.id, goneDocs, goneFolders, goneFiles);
                          go(current.parent_id);
                        });
                      } else setAsking(true);
                    }}
                  >
                    Remove
                  </button>
                </>
              )}
              <WallDownloadAll
                docs={underOpen}
                name={`${wall.code} ${current.name}`}
                items={zipItems(underOpen, folders, current.id)}
                label="Download folder"
              />
            </span>
          )}
        </nav>
      )}

      {asking && current && (
        <p className="dw-folder-ask" role="group" aria-label={`Remove the folder ${current.name}`}>
          <span>
            Remove the folder “{current.name}” and everything in it? The {goneWords} in it{" "}
            {inside === 1 ? "is" : "are"} removed for good and cannot be brought back. To keep something, move it
            out first.
          </span>
          <button
            type="button"
            className="dw-link dw-danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                try {
                  await deleteWallFolder(current.id, goneDocs, goneFolders, goneFiles);
                  go(current.parent_id);
                } catch (e) {
                  // Refused: the page is read again, and the person asks again once they have looked.
                  setAsking(false);
                  throw e;
                }
              })
            }
          >
            Yes, remove the folder and what is in it
          </button>
          <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(false)}>
            Keep it
          </button>
        </p>
      )}

      {selecting && (
        <div className="dw-select-bar" role="group" aria-label="What is ticked">
          <span className="dw-select-n">{pickedCount} ticked</span>
          {organise && has && (
            <button
              type="button"
              className="dw-link"
              disabled={busy || pickedCount === 0}
              onClick={() => setMoving({ docs: pickedDocs, folders: pickedFolders })}
            >
              Move to…
            </button>
          )}
          <WallDownloadAll
            docs={pickedAll}
            name={`${wall.code} ${current?.name ?? title} selection`}
            items={zipItems(pickedAll, folders, at)}
            label="Download"
          />
          {organise && (
            <button
              type="button"
              className="dw-link"
              disabled={busy || pickedCount === 0 || !mayRemovePicked}
              title={mayRemovePicked ? undefined : "Some of this was added by others: the drawer's team or an admin removes it"}
              onClick={() => {
                setError(null);
                setRemoving(true);
              }}
            >
              Remove
            </button>
          )}
          {pickedCount > 0 && (
            <button
              type="button"
              className="dw-link"
              onClick={() => {
                setPicked(new Set());
                setRemoving(false);
              }}
            >
              Clear
            </button>
          )}
        </div>
      )}

      {selecting && removing && pickedCount > 0 && (
        <p className="dw-folder-ask" role="group" aria-label="Remove what is ticked">
          <span>
            Remove what is ticked? The {pickedWords} {pickedAll.length + pickedGo.folderCount === 1 ? "is" : "are"}{" "}
            removed for good, every version, and cannot be brought back.
            {pickedFolders.length > 0 && " A folder goes with everything in it."}
          </span>
          <button
            type="button"
            className="dw-link dw-danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                try {
                  await deleteWallSelection(
                    wall.id,
                    kind,
                    pickedDocs,
                    pickedFolders,
                    pickedAll.length,
                    pickedGo.folderCount,
                    pickedFiles,
                  );
                  stopSelecting();
                } catch (e) {
                  // Refused: the page is read again, and the person asks again once they have looked.
                  setRemoving(false);
                  throw e;
                }
              })
            }
          >
            Yes, remove {pickedWords}
          </button>
          <button type="button" className="dw-link" disabled={busy} onClick={() => setRemoving(false)}>
            Keep them
          </button>
        </p>
      )}

      {docs.length === 0 && !compact && !has && <p className="t-hint">Nothing here yet.</p>}
      {has && here.length === 0 && hereDocs.length === 0 && <p className="t-hint">Nothing in this folder yet.</p>}
      <WallFileGrid
        wallId={wall.id}
        docs={hereDocs}
        canWrite={canWrite}
        canManage={canManage}
        locked={locked}
        onChanged={onChanged}
        view={has ? view : "grid"}
        before={here.length > 0 ? here.map(folderTile) : undefined}
        picking={selecting ? { has: (id) => picked.has(`d:${id}`), toggle: (id) => toggle(`d:${id}`) } : null}
        onDragDoc={has && organise ? (e, id) => dragStart(e, `d:${id}`) : undefined}
        onMoveDoc={has && organise ? (id) => setMoving({ docs: [id], folders: [] }) : undefined}
        fixed={(d) => !canFile(d)}
      />

      {form && (
        <form
          className="dw-folder-form"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <label className="dw-field">
            <span className="dw-label">{form.mode === "new" ? "New folder" : "Folder name"}</span>
            <input
              className="field"
              value={name}
              maxLength={120}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!nameError}
            />
          </label>
          <button type="submit" className="dw-upload-btn" disabled={busy || !name.trim() || !!nameError}>
            {form.mode === "new" ? "Create folder" : "Save name"}
          </button>
          <button type="button" className="dw-link" disabled={busy} onClick={() => setForm(null)}>
            Cancel
          </button>
          {nameError && (
            <p className="dw-error" role="alert">
              {nameError}
            </p>
          )}
        </form>
      )}

      {canWrite && !noUpload && (
        <WallUpload
          wallId={wall.id}
          kind={kind}
          folderId={at}
          keepFolders
          baseDepth={trail.length}
          onDone={onChanged}
          extra={
            !form && (
              <button
                type="button"
                className="dw-link dw-new-folder"
                disabled={busy}
                onClick={() => {
                  setForm({ mode: "new" });
                  setName("");
                  setAsking(false);
                }}
              >
                New folder
              </button>
            )
          }
        />
      )}

      {error && !moving && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}

      {moving && (
        <WallFolderPick
          what={movingWhat}
          drawer={title}
          choices={folderChoices(folders, kind, moving.folders)}
          here={moving.folders.length === 1 && moving.docs.length === 0 ? (current?.id === moving.folders[0] ? current.parent_id : at) : at}
          busy={busy}
          error={error}
          onPick={(to) => void moveTo(moving, to)}
          onClose={() => {
            setMoving(null);
            setError(null);
          }}
        />
      )}
    </section>
  );
}
