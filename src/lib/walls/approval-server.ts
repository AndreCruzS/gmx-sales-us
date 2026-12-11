// The approval page, built ON THE SERVER — SERVER ONLY (the server's own key).
//
// The database says what the page holds (wall_approval_guest_peek for a link,
// wall_approval_view for somebody of the team): the project, its rounds, and
// in each round the files that were sent, by id. Here each file becomes
// something a browser can show: short-lived signed addresses, made only for
// files of THIS project that a round names. The reader's browser never talks
// to the database or the bucket's own API.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApprovalPageData, PageFile, PageRound } from "./approval-page";
import { downloadUrl } from "./files";

const HOUR = 3600;

interface RawSent {
  file_id: string;
  version_no?: number;
  file_name: string;
  path?: string | null;
}
interface RawRound extends Omit<PageRound, "files"> {
  files: RawSent[];
}
export interface RawPage {
  wall: ApprovalPageData["wall"] & { org_id?: string };
  open: boolean;
  guest?: ApprovalPageData["guest"];
  can_record?: boolean;
  approval_step?: number | null;
  rounds: RawRound[];
}

type Row = {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  view_path: string | null;
  thumb_path: string | null;
};

export async function buildPage(admin: SupabaseClient, raw: RawPage): Promise<ApprovalPageData> {
  const ids = [...new Set(raw.rounds.flatMap((r) => r.files).map((f) => f.file_id))];
  let rows: Row[] = [];
  if (ids.length > 0) {
    const { data, error } = await admin
      .from("wall_files")
      .select("id, file_name, mime_type, size_bytes, storage_path, view_path, thumb_path")
      .eq("wall_id", raw.wall.id)
      .in("id", ids);
    if (error) throw new Error(error.message);
    rows = (data ?? []) as Row[];
  }
  const byId = new Map(rows.map((r) => [r.id, r]));
  const paths = [...new Set(rows.flatMap((r) => [r.storage_path, r.view_path, r.thumb_path]).filter((p): p is string => !!p))];
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data, error } = await admin.storage.from("walls").createSignedUrls(paths, HOUR);
    if (error) throw new Error(error.message);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const link = (p: string | null) => (p ? (signed.get(p) ?? null) : null);

  const file = (sent: RawSent): PageFile => {
    const row = byId.get(sent.file_id);
    const base = { id: sent.file_id, name: sent.file_name, path: sent.path ?? null, version: sent.version_no ?? 1 };
    if (!row) return { ...base, kind: "file", size: 0, thumb: null, view: null, open: null, download: null, gone: true };
    const original = link(row.storage_path);
    const kind: PageFile["kind"] =
      row.mime_type === "application/pdf" ? "pdf" : row.mime_type.startsWith("image/") && row.view_path ? "image" : "file";
    return {
      ...base,
      kind,
      size: row.size_bytes,
      thumb: link(row.thumb_path),
      view: link(row.view_path),
      // A working format is never opened in the browser: it is handed over.
      open: kind === "file" ? null : original,
      download: original ? downloadUrl(original, row.file_name) : null,
      gone: false,
    };
  };

  return {
    wall: {
      id: raw.wall.id,
      code: raw.wall.code,
      account_name: raw.wall.account_name,
      store_city: raw.wall.store_city,
      store_state: raw.wall.store_state,
      closed: raw.wall.closed,
    },
    open: raw.open,
    guest: raw.guest ? { name: raw.guest.name, role: raw.guest.role } : null,
    can_record: !raw.guest && raw.can_record === true,
    approval_step: raw.guest ? null : (raw.approval_step ?? null),
    rounds: raw.rounds.map((r) => ({ ...r, decisions: r.decisions ?? [], files: r.files.map(file) })),
  };
}
