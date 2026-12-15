// COMMENTS ON A RENDERING (Alex, 15 Dec 2026): what is said about ONE picture,
// kept with it at the version it was said of. Read as one list per DOCUMENT,
// every version together, so a remark on v1 is still in sight on v2.

import type { WallFile, WallFileComment } from "./types";

/** A comment, and the version of the document it was said of. */
export interface FileRemark extends WallFileComment {
  version_no: number;
}

/** The comments of each document, oldest first, by its doc id. */
export function remarksByDoc(
  comments: readonly WallFileComment[],
  files: readonly Pick<WallFile, "id" | "doc_id" | "version_no">[],
): Map<string, FileRemark[]> {
  const byFile = new Map(files.map((f) => [f.id, f]));
  const out = new Map<string, FileRemark[]>();
  for (const c of [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const f = byFile.get(c.file_id);
    if (!f) continue;
    const list = out.get(f.doc_id) ?? [];
    list.push({ ...c, version_no: f.version_no });
    out.set(f.doc_id, list);
  }
  return out;
}

/** "1 comment", "3 comments". */
export function commentCount(n: number): string {
  return `${n} ${n === 1 ? "comment" : "comments"}`;
}

/** Asked before a version is removed: what was said of it goes too. Empty when nothing was. */
export function goesToo(remarks: readonly FileRemark[], fileId: string): string {
  const n = remarks.filter((r) => r.file_id === fileId).length;
  return n === 0 ? "" : ` Its ${commentCount(n)} ${n === 1 ? "goes" : "go"} too.`;
}
