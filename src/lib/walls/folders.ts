// Display Walls — the FOLDERS of a drawer (9 Dec 2026).
//
// A drawer has folders: a folder belongs to one project and one drawer, and
// sits at the top of the drawer or inside another folder of it. A document is
// in one folder or at the top, every version with it (the database keeps that
// on the document: wall_documents.folder_id, handed over on each file).
//
// The page is handed every folder of the project as a flat list; everything a
// screen needs of the tree is worked out here: what is in a place, the way
// down to it, where a move may go, how a read-only list is grouped, and the
// folders a zip is given. The database decides every write again on its side
// (supabase/migrations/20261211100000_wall_folders.sql).

import type { WallDocument } from "./files";
import type { WallFileKind, WallFolder } from "./types";

/** How deep folders go, and how long a name may be. The database holds the same two. */
export const FOLDER_DEPTH = 10;
export const FOLDER_NAME_MAX = 80;

const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** The folders of one place in one drawer, by name ("2" before "10"). Null is the top of the drawer. */
export function childFolders(folders: readonly WallFolder[], kind: WallFileKind, parentId: string | null): WallFolder[] {
  return folders
    .filter((f) => f.kind === kind && (f.parent_id ?? null) === parentId)
    .sort((a, b) => byName.compare(a.name, b.name) || (a.id < b.id ? -1 : 1));
}

/** The way down to a folder, from the top of the drawer: itself last. Empty for the top, or a folder that is gone. */
export function folderTrail(folders: readonly WallFolder[], id: string | null): WallFolder[] {
  const trail: WallFolder[] = [];
  const seen = new Set<string>();
  let at = id;
  while (at && !seen.has(at)) {
    seen.add(at);
    const f = folders.find((x) => x.id === at);
    if (!f) return id === at ? [] : trail;
    trail.unshift(f);
    at = f.parent_id;
  }
  return trail;
}

/** "Lobby › Option A"; nothing for the top. */
export function folderPath(folders: readonly WallFolder[], id: string | null, sep = " › "): string {
  return folderTrail(folders, id)
    .map((f) => f.name)
    .join(sep);
}

/**
 * The documents of ONE place. With the folders given, a document whose folder
 * is not among them (removed a moment ago, on another screen) is at the top.
 */
export function docsIn(docs: readonly WallDocument[], folderId: string | null, folders?: readonly WallFolder[]): WallDocument[] {
  const known = folders ? new Set(folders.map((f) => f.id)) : null;
  const place = (d: WallDocument) => {
    const id = d.current.folder_id ?? null;
    return id && known && !known.has(id) ? null : id;
  };
  return docs.filter((d) => place(d) === folderId);
}

/**
 * May this document be put in a folder? Not one that is shown on its sign
 * piece or on its surface: it is in no folder of the drawer, and the database
 * refuses to move it.
 */
export function canFile(doc: WallDocument): boolean {
  return !doc.current.signage_item_id && !doc.current.surface_id;
}

/**
 * Work done ONCE for each key, however many ask for it (the folders of a path
 * are made once, for every file that goes under them). A try that failed is
 * forgotten: the next file of that folder tries again instead of inheriting
 * the failure.
 */
export function keyedOnce<T>(work: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const held = new Map<string, Promise<T>>();
  return (key) => {
    let p = held.get(key);
    if (!p) {
      p = work(key);
      held.set(key, p);
      p.catch(() => {
        if (held.get(key) === p) held.delete(key);
      });
    }
    return p;
  };
}

/**
 * What goes with what is ticked: the ticked documents and every document
 * under the ticked folders (each once), and how many folders that is — the
 * ticked ones and the ones inside them.
 */
export function pickedContents(
  folders: readonly WallFolder[],
  docs: readonly WallDocument[],
  docIds: readonly string[],
  folderIds: readonly string[],
): { docs: WallDocument[]; folderCount: number } {
  const under = new Set<string>();
  for (const id of folderIds) for (const x of subtreeIds(folders, id)) under.add(x);
  const ticked = new Set(docIds);
  return {
    docs: docs.filter((d) => ticked.has(d.docId) || (!!d.current.folder_id && under.has(d.current.folder_id))),
    folderCount: under.size,
  };
}

/**
 * The ticks that still point at something. A page is read when it opens: a
 * document or a folder ticked a moment ago may have been removed on another
 * screen since, and its tick must not be counted, moved or removed. `picked`
 * holds "d:<document>" and "f:<folder>".
 */
export function livePicks(
  picked: Iterable<string>,
  docs: readonly WallDocument[],
  folders: readonly WallFolder[],
): { docs: string[]; folders: string[] } {
  const docIds = new Set(docs.filter(canFile).map((d) => d.docId));
  const folderIds = new Set(folders.map((f) => f.id));
  const out = { docs: [] as string[], folders: [] as string[] };
  for (const key of picked) {
    const id = key.slice(2);
    if (key.startsWith("d:") && docIds.has(id)) out.docs.push(id);
    else if (key.startsWith("f:") && folderIds.has(id)) out.folders.push(id);
  }
  return out;
}

/** A folder and every folder under it. */
export function subtreeIds(folders: readonly WallFolder[], id: string): Set<string> {
  const ids = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parent_id && ids.has(f.parent_id) && !ids.has(f.id)) {
        ids.add(f.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** How many documents a folder holds, at any depth. */
export function countUnder(folders: readonly WallFolder[], docs: readonly WallDocument[], id: string): number {
  const ids = subtreeIds(folders, id);
  return docs.filter((d) => d.current.folder_id && ids.has(d.current.folder_id)).length;
}

export interface FolderChoice {
  /** Null is the top of the drawer. */
  id: string | null;
  /** Empty for the top: the screen names it after the drawer. */
  name: string;
  depth: number;
  /** A folder being moved cannot go here: it is that folder, or under it. */
  off: boolean;
}

/** Where something may be moved to: the top, then every folder of the drawer under its parent. */
export function folderChoices(folders: readonly WallFolder[], kind: WallFileKind, moving: readonly string[]): FolderChoice[] {
  const shut = new Set<string>();
  for (const id of moving) for (const x of subtreeIds(folders, id)) shut.add(x);
  const out: FolderChoice[] = [{ id: null, name: "", depth: 0, off: false }];
  const walk = (parent: string | null, depth: number) => {
    for (const f of childFolders(folders, kind, parent)) {
      out.push({ id: f.id, name: f.name, depth, off: shut.has(f.id) });
      if (depth < FOLDER_DEPTH + 1) walk(f.id, depth + 1);
    }
  };
  walk(null, 1);
  return out;
}

/** A folder's name as the module keeps it. */
export function folderName(raw: string): string {
  return raw.trim();
}

/** Why this cannot be a folder's name here, or null when it can. `siblings` are the names beside it. */
export function folderNameError(raw: string, siblings: readonly string[]): string | null {
  const name = folderName(raw);
  if (!name) return "A folder needs a name";
  if (name.length > FOLDER_NAME_MAX) return "A folder's name has eighty characters at most";
  if (name === "." || name === ".." || /[/\\\x00-\x1f\x7f]/.test(name)) {
    return "A folder's name cannot be dots, or have a slash in it";
  }
  if (siblings.some((s) => s.toLowerCase() === name.toLowerCase())) return "There is already a folder with that name here";
  return null;
}

export interface FolderGroup {
  /** "Lobby › Option A"; empty for the top of the drawer. */
  path: string;
  docs: WallDocument[];
}

/**
 * A list that is looked at, not walked (what was sent for approval, what
 * Marketing's steps are shown): the documents of the top first, then each
 * folder that holds some under its path, in the order of the tree. With
 * nothing in a folder it is one group with no path — the list as it always was.
 */
export function groupByFolder(docs: readonly WallDocument[], folders: readonly WallFolder[], sep = " › "): FolderGroup[] {
  const groups: FolderGroup[] = [];
  const top = docsIn(docs, null, folders);
  if (top.length || docs.length === 0) groups.push({ path: "", docs: top });
  const kinds = [...new Set(docs.map((d) => d.current.kind))];
  for (const kind of kinds) {
    for (const choice of folderChoices(folders, kind, [])) {
      if (!choice.id) continue;
      const mine = docs.filter((d) => d.current.kind === kind && d.current.folder_id === choice.id);
      if (mine.length) groups.push({ path: folderPath(folders, choice.id, sep), docs: mine });
    }
  }
  return groups.length ? groups : [{ path: "", docs: [] }];
}

/**
 * What a zip is given for each document: its name, and the folders it sits in
 * counted from the place being downloaded (`rootId`; null is the whole drawer).
 */
export function zipItems(
  docs: readonly WallDocument[],
  folders: readonly WallFolder[],
  rootId: string | null,
): { folders: string[]; name: string }[] {
  return docs.map((d) => {
    const trail = folderTrail(folders, d.current.folder_id ?? null);
    const from = rootId ? trail.findIndex((f) => f.id === rootId) + 1 : 0;
    return { folders: trail.slice(from).map((f) => f.name), name: d.current.file_name };
  });
}
