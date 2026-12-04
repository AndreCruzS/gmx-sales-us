// Display Walls — a wall's documents: the drawers, the paths, the versions.
//
// A document sits in a DRAWER (`kind`) and the drawer belongs to a step, by
// the step's key (the same map lives in the database:
// private.wall_file_step_key). A row of wall_files is one VERSION of a
// document; `documents()` puts the versions back together and every list
// shows the newest.

import type { WallAccess, WallFile, WallFileKind, WallStepDef } from "./types";

export const FILE_KINDS: Record<WallFileKind, { stepKey: string | null; label: string; images: boolean }> = {
  surface_photo: { stepKey: "measurements", label: "Surface photos", images: true },
  drawing: { stepKey: "measurements", label: "Technical drawings & sketches", images: false },
  rendering: { stepKey: "renderings", label: "Proposed renderings", images: false },
  before_photo: { stepKey: "renderings", label: "Before installation", images: true },
  marketing: { stepKey: "marketing", label: "Marketing material", images: false },
  takeoff: { stepKey: "takeoff", label: "Take-off files", images: false },
  signage_art: { stepKey: "signage", label: "Artwork", images: false },
  shipping: { stepKey: "shipping", label: "Pallet photos & BOL", images: false },
  during_photo: { stepKey: "installation", label: "During installation", images: true },
  completed_photo: { stepKey: "installation", label: "Completed display", images: true },
  additional: { stepKey: null, label: "Additional documents", images: false },
};

/** The bucket's own limit: 50 MB a file. */
export const MAX_BYTES = 52_428_800;

// Extensions beside the types: Windows hands a .heic over with no type at all.
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
const DOC_ACCEPT =
  `${IMAGE_ACCEPT},application/pdf,.pdf,` +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx," +
  "application/vnd.ms-excel,.xls,text/csv,.csv";

export const ACCEPT = Object.fromEntries(
  (Object.keys(FILE_KINDS) as WallFileKind[]).map((k) => [k, FILE_KINDS[k].images ? IMAGE_ACCEPT : DOC_ACCEPT]),
) as Record<WallFileKind, string>;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls",
  "text/csv": "csv",
};
const MIME_BY_EXT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])),
  jpeg: "image/jpeg",
};

/** The extension the object is stored under: the file's own when it is plain, else the type's. */
export function extOf(fileName: string, mime: string): string {
  const dot = fileName.lastIndexOf(".");
  const own = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : "";
  if (/^[a-z0-9]{1,5}$/.test(own)) return own;
  return EXT_BY_MIME[mime] ?? "bin";
}

/** The type the bucket is told: the browser's, or the extension's when the browser has none. */
export function contentTypeOf(fileName: string, mime: string): string {
  return mime || MIME_BY_EXT[extOf(fileName, mime)] || "application/octet-stream";
}

export function isImage(mime: string): boolean {
  return mime.startsWith("image/");
}

export function storagePaths(
  orgId: string,
  wallId: string,
  fileId: string,
  ext: string,
  hasView: boolean,
): { original: string; view: string | null; thumb: string | null } {
  const base = `${orgId}/${wallId}/${fileId}`;
  return {
    original: `${base}/original.${ext}`,
    view: hasView ? `${base}/view.jpg` : null,
    thumb: hasView ? `${base}/thumb.jpg` : null,
  };
}

/**
 * The same signed link, asking the bucket to hand the file over under ITS OWN
 * name. Objects are stored as `original.<ext>`, so without this every download
 * is "original.pdf" and two versions cannot be told apart on disk.
 */
export function downloadUrl(signed: string, fileName: string): string {
  return `${signed}${signed.includes("?") ? "&" : "?"}download=${encodeURIComponent(fileName)}`;
}

/** Signed links already held: path → link and the moment it stops working. */
export type SignedCache = Record<string, { url: string; until: number }>;

/** Which of these paths still need a link: not held, or about to run out (ten minutes left). */
export function unsigned(cache: SignedCache, paths: string[], now: number): string[] {
  const margin = 10 * 60_000;
  return [...new Set(paths)].filter((p) => !cache[p] || cache[p].until - now < margin);
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** May this person add to the drawer? The database decides again on its side. */
export function canWriteKind(access: WallAccess, defs: WallStepDef[], kind: WallFileKind): boolean {
  if (!access.member) return false;
  if (access.admin || kind === "additional") return true;
  const onTeamOf = (key: string | null) => {
    const team = defs.find((d) => d.key === key)?.team_id;
    return team !== undefined && access.teamIds.includes(team);
  };
  if (onTeamOf(FILE_KINDS[kind].stepKey)) return true;
  // Sales is on site first: it may add a surface's photos.
  return kind === "surface_photo" && onTeamOf("general");
}

/**
 * May this person remove ANY file of the drawer (their own they always may)?
 * The drawer's team and admins; for the additional documents, admins only.
 */
export function canManageKind(access: WallAccess, defs: WallStepDef[], kind: WallFileKind): boolean {
  if (kind === "additional") return access.member && access.admin;
  if (kind === "surface_photo") return canWriteKind(access, defs, "drawing");
  return canWriteKind(access, defs, kind);
}

/** A document: its versions, newest first, and the one every list shows. */
export interface WallDocument {
  docId: string;
  current: WallFile;
  versions: WallFile[];
}

/** One per document, in the order each first arrived. */
export function documents(files: WallFile[]): WallDocument[] {
  const byDoc = new Map<string, WallFile[]>();
  for (const f of files) {
    const list = byDoc.get(f.doc_id);
    if (list) list.push(f);
    else byDoc.set(f.doc_id, [f]);
  }
  const first = (versions: WallFile[]) =>
    versions.reduce((min, v) => (v.created_at < min ? v.created_at : min), versions[0].created_at);
  return [...byDoc.entries()]
    .map(([docId, versions]) => {
      const sorted = [...versions].sort((a, b) => b.version_no - a.version_no);
      return { docId, current: sorted[0], versions: sorted, at: first(versions) };
    })
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.docId < b.docId ? -1 : 1))
    .map(({ docId, current, versions }) => ({ docId, current, versions }));
}

/** Where a document stands among the ones shown with it, and the ones beside it. */
export interface DocNeighbours {
  /** 1 for the first; 0 when the list no longer holds it. */
  at: number;
  of: number;
  prev: string | null;
  next: string | null;
}

/** The list has two ends: the first has nothing before it, the last nothing after. */
export function neighbours(docs: WallDocument[], docId: string): DocNeighbours {
  const i = docs.findIndex((d) => d.docId === docId);
  return {
    at: i + 1,
    of: docs.length,
    prev: i > 0 ? docs[i - 1].docId : null,
    next: i >= 0 && i < docs.length - 1 ? docs[i + 1].docId : null,
  };
}

export interface FileGroup {
  /** Null for the additional documents, and for a drawer whose step this organisation has not. */
  stepNo: number | null;
  kind: WallFileKind;
  docs: WallDocument[];
}

/** Steps in order, each step's drawers in theirs, additional last; empty drawers left out. */
export function filesByStep(files: WallFile[], defs: WallStepDef[]): FileGroup[] {
  const docs = documents(files);
  const kinds = Object.keys(FILE_KINDS) as WallFileKind[];
  const ordered = [...defs].sort((a, b) => a.step_no - b.step_no);
  const known = new Set(ordered.map((d) => d.key));
  const groups: FileGroup[] = [];
  const push = (stepNo: number | null, kind: WallFileKind) => {
    const mine = docs.filter((d) => d.current.kind === kind);
    if (mine.length) groups.push({ stepNo, kind, docs: mine });
  };
  for (const def of ordered) {
    for (const kind of kinds) if (FILE_KINDS[kind].stepKey === def.key) push(def.step_no, kind);
  }
  for (const kind of kinds) {
    const key = FILE_KINDS[kind].stepKey;
    if (key !== null && !known.has(key)) push(null, kind);
  }
  push(null, "additional");
  return groups;
}
