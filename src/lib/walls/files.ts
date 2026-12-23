// Display Walls — a wall's documents: the drawers, the paths, the versions.
//
// A document sits in a DRAWER (`kind`) and the drawer belongs to a step, by
// the step's key (the same map lives in the database:
// private.wall_file_step_key). A row of wall_files is one VERSION of a
// document; `documents()` puts the versions back together and every list
// shows the newest.

import type { WallAccess, WallFile, WallFileKind, WallStepDef } from "./types";
import { mineStep } from "./with";

// THE FLOW OF 8 DEC 2026: whoever asks for a wall already has the photos and
// the measures, so the surfaces' photos and the photos before installation are
// step 1's. Design & Rendering has the technical drawings FIRST, then the
// renderings — one drawer: what the dealer was shown and what was approved is
// said by the rounds of Dealer Approval (approval.ts), not by a second drawer.
export const FILE_KINDS: Record<WallFileKind, { stepKey: string | null; label: string; images: boolean }> = {
  surface_photo: { stepKey: "general", label: "Surface photos", images: true },
  before_photo: { stepKey: "general", label: "Before installation", images: true },
  drawing: { stepKey: "renderings", label: "Technical drawings & sketches", images: false },
  rendering: { stepKey: "renderings", label: "Renderings", images: false },
  // The first material and the one that was settled on, apart (Alexandre, 2026-12-04).
  marketing: { stepKey: "marketing", label: "Initial marketing material", images: false },
  final_marketing: { stepKey: "marketing", label: "Final marketing material", images: false },
  // Marketing's last check before production, written down; approved beside it (checklist.ts).
  checklist: { stepKey: "marketing", label: "Checklist", images: false },
  takeoff: { stepKey: "takeoff", label: "Take-off files", images: false },
  signage_art: { stepKey: "signage", label: "Artwork", images: false },
  // The print shop's own order, when it comes as a document (9 Dec).
  print_order: { stepKey: "signage", label: "Print order", images: false },
  shipping: { stepKey: "shipping", label: "Pallet photos & BOL", images: false },
  during_photo: { stepKey: "installation", label: "During installation", images: true },
  completed_photo: { stepKey: "installation", label: "Completed display", images: true },
  additional: { stepKey: null, label: "Additional documents", images: false },
};

/**
 * The drawer a document may be MOVED to, whole (every version with it). Only
 * between an initial drawer and its final one: something that was settled on
 * becomes final without being uploaded again, and goes back if that was a
 * mistake. The database keeps the same pairs (private.wall_file_move_target).
 */
const MOVES: Partial<Record<WallFileKind, WallFileKind>> = {
  marketing: "final_marketing",
  final_marketing: "marketing",
};

export function moveTarget(kind: WallFileKind): WallFileKind | null {
  return MOVES[kind] ?? null;
}

/** The bucket's own limit: 50 MB a file. */
export const MAX_BYTES = 52_428_800;

// Extensions beside the types: Windows hands a .heic over with no type at all.
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
/**
 * A VIDEO OF THE PLACE (asked on 23 Dec 2026: "eu tenho um arquivo de vídeo
 * pra o pessoal ver o ambiente, só que só vai foto"). Step 1's two drawers of
 * photos take a short video beside them: what a phone or WhatsApp hands over.
 * The bucket's 50 MB a file holds for it as for anything else.
 */
const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";
const VIDEO_KINDS: ReadonlySet<WallFileKind> = new Set<WallFileKind>(["surface_photo", "before_photo"]);

/** Does this drawer take a video beside its photos? */
export function takesVideo(kind: WallFileKind): boolean {
  return VIDEO_KINDS.has(kind);
}
/**
 * THE WORKING FORMATS (Andre, 9 Dec): what Design and Marketing actually work
 * in. A drawer of documents takes them as they are — no preview, a named tile,
 * Download — so a folder handed over arrives whole. Known by the extension:
 * the computer gives most of them no type at all. The database holds the same
 * list (private.wall_work_exts).
 */
export const WORK_EXTS = ["dwg", "dxf", "skp", "ai", "psd", "eps", "indd", "docx", "pptx", "zip"] as const;
const WORK = new Set<string>(WORK_EXTS);
const DOC_ACCEPT =
  `${IMAGE_ACCEPT},application/pdf,.pdf,` +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx," +
  "application/vnd.ms-excel,.xls,text/csv,.csv," +
  WORK_EXTS.map((e) => `.${e}`).join(",");

export const ACCEPT = Object.fromEntries(
  (Object.keys(FILE_KINDS) as WallFileKind[]).map((k) => [
    k,
    takesVideo(k) ? `${IMAGE_ACCEPT},${VIDEO_ACCEPT}` : FILE_KINDS[k].images ? IMAGE_ACCEPT : DOC_ACCEPT,
  ]),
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
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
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

/** Is this one of the working formats, by its name? */
export function isWorkFile(fileName: string): boolean {
  return WORK.has(extOf(fileName, ""));
}

/**
 * The type the bucket is told: the browser's, or the extension's when the
 * browser has none. A working format is stored with NO type of its own,
 * whatever the browser calls it: it is handed back as a download, never shown.
 */
export function contentTypeOf(fileName: string, mime: string): string {
  if (isWorkFile(fileName)) return "application/octet-stream";
  return mime || MIME_BY_EXT[extOf(fileName, mime)] || "application/octet-stream";
}

/**
 * The folder named to wall_file_add — only when there is one. A database that
 * has no folders yet (the screens published a moment before their migration)
 * knows no such argument, and would refuse every file that named it.
 */
export function fileAddFolder(folderId: string | null | undefined): { p_folder_id?: string } {
  return folderId ? { p_folder_id: folderId } : {};
}

/** What the computer handed over: a file, and where it sat in the folder that was chosen. */
export interface Picked {
  name: string;
  type: string;
  webkitRelativePath?: string;
}

// Files a computer keeps in every folder; nobody chose them.
const LITTER = new Set(["thumbs.db", "desktop.ini"]);
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** A folder's own files first, then its folders; "2" before "10". */
function byPath(a: string, b: string): number {
  const x = a.split("/");
  const y = b.split("/");
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const lastX = i === x.length - 1;
    const lastY = i === y.length - 1;
    if (lastX !== lastY) return lastX ? -1 : 1;
    const c = byName.compare(x[i], y[i]);
    if (c !== 0) return c;
  }
  return x.length - y.length;
}

/**
 * A whole FOLDER was chosen: which of its files go into the drawer, in the
 * order a person reads the folder, and which are left out BY NAME — a drawer
 * takes its own kinds of file and says what it did not take. Folders within
 * the folder are gone through too; the drawer itself has no folders.
 */
export function pickUploads<T extends Picked>(files: T[], kind: WallFileKind): { take: T[]; skipped: string[] } {
  const path = (f: T) => f.webkitRelativePath || f.name;
  const take: T[] = [];
  const skipped: string[] = [];
  for (const f of [...files].sort((a, b) => byPath(path(a), path(b)))) {
    if (isLitter(f.name)) continue;
    if (takesFile(kind, f)) take.push(f);
    else skipped.push(f.name);
  }
  return { take, skipped };
}

function isLitter(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith(".") || lower.startsWith("~$") || LITTER.has(lower);
}

/** Does the drawer take this file? By its type, or by its extension when the computer gives none (or a wrong one). */
export function takesFile(kind: WallFileKind, f: Picked): boolean {
  const accepted = new Set(ACCEPT[kind].split(","));
  // A working format is known by its extension alone: a .psd calls itself a picture.
  if (isWorkFile(f.name)) return accepted.has(`.${extOf(f.name, "")}`);
  return accepted.has(f.type) || accepted.has(contentTypeOf(f.name, ""));
}

/**
 * A whole folder was chosen, and its FOLDERS ARE KEPT: each file the drawer
 * takes with the folders it sat in (the chosen folder first, names trimmed as
 * the module keeps them), in the order a person reads the folder. What the
 * drawer does not take is named with its folder, and no folder is made for
 * it. `tooDeep` is how many levels the deepest file would sit at, counted from
 * `baseDepth` (how deep the place it is put already is), when that passes ten.
 */
export function planFolderUpload<T extends Picked>(
  files: T[],
  kind: WallFileKind,
  baseDepth = 0,
): { take: { file: T; path: string[] }[]; skipped: string[]; tooDeep: number | null } {
  const whole = (f: T) => f.webkitRelativePath || f.name;
  const take: { file: T; path: string[] }[] = [];
  const skipped: string[] = [];
  let deepest = 0;
  for (const f of [...files].sort((a, b) => byPath(whole(a), whole(b)))) {
    if (isLitter(f.name)) continue;
    const parts = whole(f).split("/");
    const path = parts
      .slice(0, -1)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!takesFile(kind, f)) {
      skipped.push([...path, f.name].join("/"));
      continue;
    }
    take.push({ file: f, path });
    deepest = Math.max(deepest, path.length);
  }
  return { take, skipped, tooDeep: baseDepth + deepest > 10 ? baseDepth + deepest : null };
}

/**
 * A thumbnail shown WHOLE on its square, not cropped to fill it: a page (a
 * wide sheet cropped is a few letters of its title) and a sign's artwork (a
 * banner cropped loses the ends of its words). A photograph fills the square.
 */
export function shownWhole(file: { kind: WallFileKind; mime_type: string }): boolean {
  return file.mime_type === "application/pdf" || file.kind === "signage_art";
}

export function isImage(mime: string): boolean {
  return mime.startsWith("image/");
}

export function isVideo(mime: string): boolean {
  return mime.startsWith("video/");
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
  // The step's team, or whoever is with that step on the project in view.
  const def = defs.find((d) => d.key === FILE_KINDS[kind].stepKey);
  return def !== undefined && mineStep(access, def);
}

/**
 * May this person remove ANY file of the drawer (their own they always may)?
 * The drawer's team and admins; for the additional documents, admins only.
 */
export function canManageKind(access: WallAccess, defs: WallStepDef[], kind: WallFileKind): boolean {
  if (kind === "additional") return access.member && access.admin;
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
