"use client";

// Display Walls — every trip to the database, in one place.
//
// The module is online-only: nothing here goes through the offline layer,
// which is the rep's day. Reads that need an account's name go through the
// wall_* functions (a wall-only person cannot read an account); the history
// and the comments are read straight from their tables, which module members
// may. Every WRITE is a function, comments aside.
//
// A refusal from the database comes back as a sentence a person can read
// ("This step belongs to another team") and is thrown as is.

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  MAX_BYTES,
  contentTypeOf,
  extOf,
  isImage,
  storagePaths,
  unsigned,
  type SignedCache,
} from "./files";
import { makeCopies } from "./image";
import { isPdf, makePdfCopies } from "./pdf";
import type {
  WallAccess,
  WallAccountHit,
  WallBoardRow,
  WallComment,
  WallDetail,
  WallEvent,
  WallFileKind,
  WallPerson,
  WallServiceKey,
  WallServiceProvider,
  WallServiceStatus,
  WallStepDef,
  WallSurface,
  WallTeam,
} from "./types";

function db() {
  return getSupabaseBrowserClient();
}

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function fetchWallAccess(): Promise<WallAccess> {
  const me = must(await db().rpc("wall_me")) as {
    member: boolean;
    admin: boolean;
    wall_only: boolean;
    membership_id: string | null;
    team_ids: string[];
  };
  return {
    member: me.member === true,
    admin: me.admin === true,
    wallOnly: me.wall_only === true,
    membershipId: me.membership_id ?? null,
    teamIds: me.team_ids ?? [],
  };
}

export async function fetchBoard(includeArchived = false): Promise<WallBoardRow[]> {
  return must(
    await db().rpc("wall_board", { p_include_archived: includeArchived }),
  ) as WallBoardRow[];
}

export async function fetchDetail(id: string): Promise<WallDetail | null> {
  return (must(await db().rpc("wall_detail", { p_wall_id: id })) as WallDetail | null) ?? null;
}

export async function fetchPeople(): Promise<WallPerson[]> {
  return must(await db().rpc("wall_people")) as WallPerson[];
}

export async function fetchStepDefs(): Promise<WallStepDef[]> {
  return must(
    await db()
      .from("wall_step_definitions")
      .select("step_no, key, name, team_id, sla_days")
      .order("step_no"),
  ) as WallStepDef[];
}

export async function fetchTeams(): Promise<WallTeam[]> {
  return must(
    await db().from("wall_teams").select("id, key, name, sort").order("sort"),
  ) as WallTeam[];
}

/** Newest first. Ordered by seq: two lines of one click share a timestamp. */
export async function fetchEvents(wallId: string): Promise<WallEvent[]> {
  return must(
    await db()
      .from("wall_events")
      .select("id, wall_id, step_no, kind, params, actor_id, created_at, seq")
      .eq("wall_id", wallId)
      .order("seq", { ascending: false })
      .limit(1000),
  ) as WallEvent[];
}

export async function fetchComments(wallId: string): Promise<WallComment[]> {
  return must(
    await db()
      .from("wall_comments")
      .select("id, wall_id, author_id, body, created_at")
      .eq("wall_id", wallId)
      .order("created_at")
      .limit(1000),
  ) as WallComment[];
}

/** The database signs and clocks the comment itself; what is sent as author is ignored. */
export async function postComment(
  wallId: string,
  orgId: string,
  authorId: string,
  body: string,
): Promise<void> {
  must(
    await db()
      .from("wall_comments")
      .insert({ wall_id: wallId, org_id: orgId, author_id: authorId, body })
      .select("id"),
  );
}

export async function stepAction(
  wallId: string,
  stepNo: number,
  action: "complete" | "skip" | "reopen" | "start",
  reason?: string,
): Promise<void> {
  must(
    await db().rpc("wall_step_action", {
      p_wall_id: wallId,
      p_step_no: stepNo,
      p_action: action,
      p_reason: reason ?? null,
    }),
  );
}

export async function assignStep(
  wallId: string,
  stepNo: number,
  assigneeId: string | null,
): Promise<void> {
  must(
    await db().rpc("wall_step_assign", {
      p_wall_id: wallId,
      p_step_no: stepNo,
      p_assignee_id: assigneeId,
    }),
  );
}

export async function finishWall(wallId: string): Promise<void> {
  must(await db().rpc("wall_finish", { p_wall_id: wallId }));
}

/** One field or several; each that really changed leaves its own history line. */
export async function updateWall(
  wallId: string,
  patch: Partial<{
    sales_rep_id: string | null;
    owner_id: string | null;
    display_type: string | null;
    target_deadline: string | null;
    next_action: string | null;
    priority: boolean;
    archived: boolean;
  }>,
): Promise<void> {
  must(await db().rpc("wall_update", { p_wall_id: wallId, p_patch: patch }));
}

export async function createWall(input: {
  accountId: string;
  salesRepId?: string | null;
  priority?: boolean;
  targetDeadline?: string | null;
  displayType?: string | null;
}): Promise<string> {
  return must(
    await db().rpc("wall_create", {
      p_account_id: input.accountId,
      p_sales_rep_id: input.salesRepId ?? null,
      p_priority: input.priority ?? false,
      p_target_deadline: input.targetDeadline || null,
      p_display_type: input.displayType || null,
    }),
  ) as string;
}

export async function searchAccounts(q: string): Promise<WallAccountHit[]> {
  return must(await db().rpc("wall_account_search", { p_q: q })) as WallAccountHit[];
}

// ── A step's own deadline, and the Warehouse's services ──────────────────────

/** The day the step's team promises to deliver by; null takes it back. */
export async function setStepDue(wallId: string, stepNo: number, due: string | null): Promise<void> {
  must(
    await db().rpc("wall_step_due", { p_wall_id: wallId, p_step_no: stepNo, p_due: due as string }),
  );
}

/** Milling or Painting: where it stands, who does it, the shop's name. */
export async function setService(
  wallId: string,
  service: WallServiceKey,
  patch: Partial<{
    status: WallServiceStatus;
    provider: WallServiceProvider | null;
    provider_name: string | null;
  }>,
): Promise<void> {
  must(await db().rpc("wall_service_set", { p_wall_id: wallId, p_service: service, p_patch: patch }));
}

// ── Surfaces ─────────────────────────────────────────────────────────────────

export type SurfacePatch = Partial<
  Pick<WallSurface, "name" | "kind" | "width_in" | "height_in" | "depth_in" | "notes">
>;

/** Adds a surface (no id) or changes one; only what really changed reaches the history. */
export async function saveSurface(
  wallId: string,
  surfaceId: string | null,
  patch: SurfacePatch,
): Promise<string> {
  return must(
    await db().rpc("wall_surface_save", {
      p_wall_id: wallId,
      p_surface_id: surfaceId as string,
      p_patch: patch,
    }),
  ) as string;
}

export async function removeSurface(surfaceId: string): Promise<void> {
  const paths = must(await db().rpc("wall_surface_remove", { p_surface_id: surfaceId })) as string[];
  await dropObjects(paths);
}

// ── Documents ────────────────────────────────────────────────────────────────

const BUCKET = "walls";

function bucket() {
  return db().storage.from(BUCKET);
}

/** Objects no row points at any more. A failure leaves an orphan, never a broken document. */
async function dropObjects(paths: string[]): Promise<void> {
  if (paths.length) await bucket().remove(paths);
}

function uploadError(message: string): Error {
  if (/mime type/i.test(message)) return new Error("That kind of file is not accepted here");
  if (/exceeded the maximum|too large/i.test(message)) return new Error("That file is over 50 MB");
  return new Error(message);
}

/**
 * A file goes from the browser STRAIGHT to the private bucket, then is
 * registered. A picture travels with its two copies, made here. With
 * `replacesId` it becomes the next version of that document; the older one is
 * not touched. If anything fails, what was uploaded is taken back.
 */
export async function uploadWallFile(input: {
  orgId: string;
  wallId: string;
  kind: WallFileKind;
  surfaceId?: string | null;
  file: File;
  replacesId?: string | null;
}): Promise<string> {
  const { orgId, wallId, kind, file } = input;
  if (file.size > MAX_BYTES) throw new Error("That file is over 50 MB");
  if (file.size === 0) throw new Error("That file is empty");

  const id = crypto.randomUUID();
  const type = contentTypeOf(file.name, file.type);
  // A picture gives its two copies; a PDF gives the same two, of its first page.
  const picture = isImage(type) ? await makeCopies(file) : null;
  const copies = picture ?? (isPdf(type) ? await makePdfCopies(file) : null);
  const paths = storagePaths(orgId, wallId, id, extOf(file.name, file.type), copies !== null);

  const sent: string[] = [];
  const put = async (path: string, body: Blob, contentType: string) => {
    // An object is never overwritten, so it may be cached for good.
    const { error } = await bucket().upload(path, body, { contentType, upsert: false, cacheControl: "31536000" });
    if (error) throw uploadError(error.message);
    sent.push(path);
  };

  try {
    await put(paths.original, file, type);
    if (copies && paths.view && paths.thumb) {
      await put(paths.view, copies.view, "image/jpeg");
      await put(paths.thumb, copies.thumb, "image/jpeg");
    }
    must(
      await db().rpc("wall_file_add", {
        p_id: id,
        p_wall_id: wallId,
        p_kind: kind,
        p_surface_id: (input.surfaceId ?? null) as string,
        p_file_name: file.name,
        p_mime_type: type,
        p_size_bytes: file.size,
        p_ext: extOf(file.name, file.type),
        p_has_view: copies !== null,
        // A size in pixels is a picture's; a PDF has pages, not pixels.
        p_width_px: (picture?.pixelWidth ?? null) as number,
        p_height_px: (picture?.pixelHeight ?? null) as number,
        p_replaces_id: (input.replacesId ?? null) as string,
      }),
    );
  } catch (err) {
    await dropObjects(sent).catch(() => undefined);
    throw err;
  }
  return id;
}

/** Takes ONE version away; the document's other versions stay. */
export async function removeWallFile(fileId: string): Promise<void> {
  const paths = must(await db().rpc("wall_file_remove", { p_file_id: fileId })) as string[];
  await dropObjects(paths);
}

const HOUR = 3600;

// Links already made in this tab. An object never changes, so a link is good
// until it runs out — and asking again would hand back a NEW address for the
// same picture, which the browser would download a second time.
const signed: SignedCache = {};

/**
 * Links to objects, made by the member's own session and good for an hour.
 * One request for every path not held yet; a grid that gains one photo asks
 * for one link, and the thumbnails already on screen stay as they are.
 */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const missing = unsigned(signed, paths, now);
  if (missing.length > 0) {
    const { data, error } = await bucket().createSignedUrls(missing, HOUR);
    if (error || !data) throw new Error(error?.message ?? "The files could not be opened");
    for (const row of data) {
      if (row.path && row.signedUrl) signed[row.path] = { url: row.signedUrl, until: now + HOUR * 1000 };
    }
  }
  const out: Record<string, string> = {};
  for (const p of paths) if (signed[p]) out[p] = signed[p].url;
  return out;
}

// ── The shipping alert ───────────────────────────────────────────────────────

/**
 * Asks the server to tell the people involved that the wall shipped. The
 * server decides again who they are, reads their addresses (no address reaches
 * the browser) and never sends twice for the same completion. Throws with the
 * reason, in words a person can read, when nothing was sent and something was owed.
 */
export async function sendShippingAlert(wallId: string): Promise<{ sent: boolean; already?: boolean }> {
  const res = await fetch("/api/walls/shipping-alert", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallId }),
  });
  const body = (await res.json().catch(() => ({}))) as { sent?: boolean; already?: boolean; error?: string | null };
  if (!res.ok || (!body.sent && !body.already)) {
    throw new Error(body.error || "The alert was not sent");
  }
  return { sent: body.sent === true, already: body.already };
}
