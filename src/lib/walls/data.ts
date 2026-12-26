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

import type { ApprovalGuests, GuestRole, InviteResult, RoundDecision } from "./approval-page";
import type { Json } from "@/lib/database.types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/page";
import {
  contentTypeOf,
  extOf,
  fileAddFolder,
  isImage,
  isVideo,
  MAX_BYTES,
  type SignedCache,
  storagePaths,
  unsigned,
} from "./files";
import { makeCopies } from "./image";
import { type OrderRow, type RawOrder, toOrderRows } from "./order-list";
import { isPdf, loadPdfjs, makePdfCopies } from "./pdf";
import type { PlaqueArt } from "./plaque-order";
import type { QuoteReading } from "./quote-schema";
import type { PageText, ReadSign } from "./takeoff-read";
import { makeVideoCopies } from "./video";
import type { InviteOutcome } from "./invite-link";
import type { WallMark } from "./marks";
import type { Roster } from "./people";
import type { TakeoffStatus } from "./takeoff";
import type { YardAdded } from "./yard";
import type {
  WallAccess,
  WallAccountHit,
  WallBoardRow,
  WallComment,
  WallDetail,
  WallEvent,
  WallFileComment,
  WallFileKind,
  WallOrderKind,
  WallPerson,
  WallServiceKey,
  WallServiceProvider,
  WallServiceStatus,
  WallStepDef,
  WallStepNote,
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
  const detail = (must(await db().rpc("wall_detail", { p_wall_id: id })) as WallDetail | null) ?? null;
  if (detail?.sees_price && detail.orders?.some((o) => o.quote_no || o.ready_on || o.price !== null)) {
    const quotes = await fetchQuotes(id);
    detail.orders = detail.orders.map((o) => (quotes[o.id] ? { ...o, quote: quotes[o.id] } : o));
  }
  return detail;
}

export async function fetchPeople(): Promise<WallPerson[]> {
  return must(await db().rpc("wall_people")) as WallPerson[];
}

/** The module's people, the invitations still open and the teams: for who keeps the people. */
export async function fetchRoster(): Promise<Roster> {
  return must(await db().rpc("wall_roster")) as unknown as Roster;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !data) throw new Error(data?.error ?? "The server did not answer");
  return data;
}

/**
 * Invites somebody and e-mails them (the server route makes the link and
 * sends it). Somebody with a login is in at once ("added") and is told;
 * somebody with none gets the invitation with its link ("invited"). An e-mail
 * that did not go is in the answer, not an error: the invitation stands.
 */
export async function invitePerson(input: {
  email: string;
  fullName: string | null;
  teamIds: string[];
  isAdmin: boolean;
}): Promise<InviteOutcome> {
  return postJson<InviteOutcome>("/api/walls/people/invite", input);
}

/** Sends an open invitation again (its older link stops working), or a sign-in link to a wall-only person. */
export async function sendLink(
  target: { invitationId: string } | { membershipId: string },
): Promise<{ email: string; mailed: boolean; mailError: string | null }> {
  return postJson("/api/walls/people/link", target);
}

export async function cancelInvitation(invitationId: string): Promise<void> {
  must(await db().rpc("wall_invitation_cancel", { p_invitation_id: invitationId }));
}

/** Somebody's teams and the admin's key, as they are to be from now on. */
export async function setMemberRoles(membershipId: string, teamIds: string[], isAdmin: boolean): Promise<void> {
  must(
    await db().rpc("wall_member_set", {
      p_membership_id: membershipId,
      p_team_ids: teamIds,
      p_is_admin: isAdmin,
    }),
  );
}

/** Out of the module; a wall-only person then signs in to nothing. */
export async function removeMember(membershipId: string): Promise<void> {
  must(await db().rpc("wall_member_remove", { p_membership_id: membershipId }));
}

// The steps as THIS PAGE read them. Two steps traded numbers on 22 Dec 2026
// (Take-Off 4, Marketing 5), and they may again: a page left open keeps the
// numbers it loaded. So every call that names a step by number also says the
// key the page believes that number has, and the database refuses the call
// when they no longer agree ("The steps changed order. Reload the page…").
let stepsRead: readonly WallStepDef[] = [];

/** The key this page believes a step number has; null before the steps are read. */
function keyOf(stepNo: number): string | null {
  return stepsRead.find((d) => d.step_no === stepNo)?.key ?? null;
}

export async function fetchStepDefs(): Promise<WallStepDef[]> {
  const defs = must(
    await db()
      .from("wall_step_definitions")
      .select("step_no, key, name, team_id, sla_days")
      .order("step_no"),
  ) as WallStepDef[];
  stepsRead = defs;
  return defs;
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
      p_key: keyOf(stepNo),
    }),
  );
}

/** Says who a step is with: the whole list, as it should stand. */
export async function setStepPeople(wallId: string, stepNo: number, ids: string[]): Promise<void> {
  must(
    await db().rpc("wall_step_people_set", {
      p_wall_id: wallId,
      p_step_no: stepNo,
      p_people: ids,
      p_key: keyOf(stepNo),
    }),
  );
}

/** What the server did about an e-mail: who was told (names), or why nobody was. */
export interface StepMailResult {
  sent: string[];
  /** Nothing was owed: everybody was told already, or there is nobody to tell. */
  nobody?: boolean;
}

/**
 * Asks the server to send what is owed for a step: "given" (the step is with
 * you), "turn" (your step started), "owner" (the project is yours). The server
 * decides who is owed, reads their addresses (none reaches the browser) and
 * never tells anybody twice. Throws, in words a person can read, when
 * something was owed and did not go.
 */
export async function sendStepMail(
  wallId: string,
  stepNo: number | null,
  kind: "given" | "turn" | "owner" | "changes",
): Promise<StepMailResult> {
  const res = await fetch("/api/walls/step-mail", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallId, stepNo, kind }),
  });
  const body = (await res.json().catch(() => ({}))) as { sent?: string[]; nobody?: boolean; error?: string | null };
  if (!res.ok || body.error) throw new Error(body.error || "The e-mail was not sent");
  return { sent: body.sent ?? [], nobody: body.nobody };
}

export async function finishWall(wallId: string): Promise<void> {
  must(await db().rpc("wall_finish", { p_wall_id: wallId }));
}

/** One field or several; each that really changed leaves its own history line. */
export async function updateWall(
  wallId: string,
  patch: Partial<{
    owner_id: string | null;
    contact_name: string | null;
    contact_phone: string | null;
    contact_email: string | null;
    store_street: string | null;
    store_city: string | null;
    store_state: string | null;
    store_zip: string | null;
    display_type: string | null;
    target_deadline: string | null;
    next_action: string | null;
    priority: boolean;
    archived: boolean;
  }>,
): Promise<void> {
  must(await db().rpc("wall_update", { p_wall_id: wallId, p_patch: patch }));
}

/**
 * Step 2's closing act while the dealer has not answered: the renderings there
 * are, at their newest versions, go out as a round. Returns the round's number.
 */
export async function sendForApproval(wallId: string): Promise<number> {
  return must(await db().rpc("wall_approval_send", { p_wall_id: wallId })) as number;
}

/** The dealer's answer recorded from the approval page, rendering by rendering. */
export async function answerApprovalEach(
  wallId: string,
  answer: "approved" | "changes",
  words: string | null,
  decisions: RoundDecision[],
): Promise<void> {
  must(
    await db().rpc("wall_approval_answer_each" as never, {
      p_wall_id: wallId,
      p_answer: answer,
      p_words: words?.trim() || undefined,
      p_decisions: decisions,
    } as never),
  );
}

/** The species the project uses, as its tags. */
export async function fetchWallSpecies(wallId: string): Promise<string[]> {
  const { data, error } = await db().from("walls").select("species" as never).eq("id", wallId).maybeSingle();
  if (error) throw new Error(error.message);
  return ((data as unknown as { species?: string[] } | null)?.species ?? []) as string[];
}

/** Says the project's species anew; what came in and went out is a line of the history. */
export async function setWallSpecies(wallId: string, species: string[]): Promise<string[]> {
  return must(await db().rpc("wall_species_set" as never, { p_wall_id: wallId, p_species: species } as never)) as unknown as string[];
}

/** The catalog's species names, to suggest. An unreachable catalog suggests nothing. */
export async function fetchSpeciesNames(): Promise<string[]> {
  const res = await fetch("/api/walls/species");
  const body = (await res.json().catch(() => ({}))) as { species?: string[] };
  return res.ok ? (body.species ?? []) : [];
}

/** Who is invited to the project's approval page, and whether the reader may manage them. */
export async function fetchApprovalGuests(wallId: string): Promise<ApprovalGuests> {
  return must(await db().rpc("wall_approval_guests", { p_wall_id: wallId })) as unknown as ApprovalGuests;
}

/** Invites somebody, or changes their name and role (one row per address per project). */
export async function saveApprovalGuest(wallId: string, name: string, email: string, role: GuestRole): Promise<string> {
  return must(
    await db().rpc("wall_approval_guest_save", { p_wall_id: wallId, p_name: name, p_email: email, p_role: role }),
  ) as string;
}

/** The person's link dies at once; they stay listed as removed. */
export async function removeApprovalGuest(guestId: string): Promise<void> {
  must(await db().rpc("wall_approval_guest_remove", { p_guest_id: guestId }));
}

/** A fresh link by e-mail to each of these people; says, for each, whether it went. */
export async function sendApprovalLinks(wallId: string, guestIds: string[]): Promise<InviteResult[]> {
  if (guestIds.length === 0) return [];
  const res = await fetch("/api/walls/approval/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallId, guestIds }),
  });
  const body = (await res.json().catch(() => ({}))) as { results?: InviteResult[]; error?: string | null };
  if (!res.ok || body.error) throw new Error(body.error || "The links were not sent");
  return body.results ?? [];
}

/** Step 3's closing act: what the dealer answered. "changes" needs the dealer's words. */
export async function answerApproval(
  wallId: string,
  answer: "approved" | "changes",
  words?: string | null,
): Promise<void> {
  must(
    await db().rpc("wall_approval_answer", {
      p_wall_id: wallId,
      p_answer: answer,
      p_words: words?.trim() || undefined,
    }),
  );
}

/** Step 6: every piece of the signed checklist that is in no order goes to one of its kind. */
export async function makeOrders(wallId: string): Promise<void> {
  must(await db().rpc("wall_orders_make", { p_wall_id: wallId }));
}

export type OrderPatch = Partial<{
  kind: WallOrderKind;
  name: string | null;
  pieces: string | null;
  sent_on: string | null;
  quote_no: string | null;
  ready_on: string | null;
  price: string | null;
  items: { id: string; quantity: number }[];
}>;

/** An order is changed, or, with no id, a new one is made. */
export async function saveOrder(wallId: string, orderId: string | null, patch: OrderPatch): Promise<void> {
  must(await db().rpc("wall_order_save", { p_wall_id: wallId, p_order_id: orderId, p_patch: patch as Json }));
}

/** It arrived that day, and its pieces with it; null when it did not after all. */
export async function orderArrived(orderId: string, on: string | null): Promise<void> {
  must(await db().rpc("wall_order_arrived", { p_order_id: orderId, p_on: on }));
}

export async function removeOrder(orderId: string): Promise<void> {
  must(await db().rpc("wall_order_remove", { p_order_id: orderId }));
}

/** Every order whose price I may see, named by its project: the database answers nobody else's. */
export async function fetchOrders(board: readonly WallBoardRow[]): Promise<OrderRow[]> {
  const raw = await fetchAllPages<RawOrder>(
    (from, to) =>
      db()
        .from("wall_orders" as never)
        .select(
          "id, wall_id, order_no, kind, name, pieces, sent_on, quote_no, ready_on, arrived_on, price, quote:wall_quotes(storage_path, file_name), items:wall_order_items(item_id, quantity, item:wall_signage_items(quantity))" as never,
        )
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: RawOrder[] | null; error: { message: string } | null }>,
  );
  return toOrderRows(raw, board);
}

// ── The printer's quote ──────────────────────────────────────────────────────
// Its PDF shows a price, so it is in a bucket and a table of its own, answered
// only to step 6's people and the admins. wall_detail does not speak of it.

const QUOTES = "wall-quotes";
export const MAX_QUOTE_BYTES = 10 * 1024 * 1024;

/** The PDF of each order that has one, by the order's id. */
async function fetchQuotes(wallId: string): Promise<Record<string, { path: string; file_name: string }>> {
  const rows = must(
    await db()
      .from("wall_orders" as never)
      .select("id, quote:wall_quotes(storage_path, file_name)" as never)
      .eq("wall_id", wallId)
      .not("quote_id", "is", null),
  ) as unknown as { id: string; quote: { storage_path: string; file_name: string } | null }[];
  return Object.fromEntries(
    rows.flatMap((r) => (r.quote ? [[r.id, { path: r.quote.storage_path, file_name: r.quote.file_name }]] : [])),
  );
}

/** The PDF goes to its private place. Nothing points at it until it is saved. */
export async function putQuote(orgId: string, wallId: string, file: File): Promise<string> {
  if (!isPdf(contentTypeOf(file.name, file.type))) throw new Error("The quote is a PDF");
  if (file.size === 0) throw new Error("That file is empty");
  if (file.size > MAX_QUOTE_BYTES) throw new Error("That PDF is over 10 MB");
  const path = `${orgId}/${wallId}/${crypto.randomUUID()}.pdf`;
  const { error } = await db().storage.from(QUOTES).upload(path, file, { contentType: "application/pdf", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

/** What the PDF prints, as the model copied it. */
export async function readQuote(path: string): Promise<QuoteReading> {
  return (await postJson<{ reading: QuoteReading }>("/api/walls/quote-read", { path })).reading;
}

/** The PDF, its number and its day on every order it covers, each with its own price: all of it or nothing. */
export async function saveQuote(
  wallId: string,
  q: { path: string; fileName: string; number: string; readyOn: string | null; orders: { id: string; price: string | null }[] },
): Promise<void> {
  must(
    await db().rpc("wall_quote_save", {
      p_wall_id: wallId,
      p_path: q.path,
      p_file_name: q.fileName,
      p_quote_no: q.number,
      p_ready_on: q.readyOn,
      p_orders: q.orders as Json,
    }),
  );
}

/** A PDF that was not saved after all. A failure leaves one nothing points at. */
export async function dropQuote(path: string): Promise<void> {
  await db().storage.from(QUOTES).remove([path]);
}

export async function quoteUrl(path: string): Promise<string> {
  const { data, error } = await db().storage.from(QUOTES).createSignedUrl(path, HOUR);
  if (error || !data) throw new Error(error?.message ?? "The quote could not be opened");
  return data.signedUrl;
}

/** Installation: the day, the crew, either or both. */
export async function setInstallation(
  wallId: string,
  patch: Partial<{ installed_on: string | null; installed_by: string | null }>,
): Promise<void> {
  must(await db().rpc("wall_installation_set", { p_wall_id: wallId, p_patch: patch }));
}

/** Step 4: the take-off is being revised, or is approved. Back to Revising clears the ticks. */
export async function setTakeoffStatus(wallId: string, status: TakeoffStatus): Promise<void> {
  must(await db().rpc("wall_takeoff_status", { p_wall_id: wallId, p_status: status }));
}

/** A word on where the take-off stands; empty clears it. It goes when the status changes. */
export async function setTakeoffNote(wallId: string, note: string | null): Promise<void> {
  must(await db().rpc("wall_takeoff_note", { p_wall_id: wallId, p_note: note ?? "" }));
}

/** Ticks an approval line, or takes the tick back. */
export async function tickTakeoffLine(lineId: string, checked: boolean): Promise<void> {
  must(await db().rpc("wall_takeoff_tick", { p_line_id: lineId, p_checked: checked }));
}

/** Adds an approval line (no id) or changes one. */
export async function saveTakeoffLine(
  wallId: string,
  lineId: string | null,
  patch: Partial<{ action: string; label: string; member_id: string | null }>,
): Promise<void> {
  must(
    await db().rpc("wall_takeoff_line_save", {
      p_wall_id: wallId,
      p_line_id: lineId as string,
      p_patch: patch,
    }),
  );
}

export async function removeTakeoffLine(lineId: string): Promise<void> {
  must(await db().rpc("wall_takeoff_line_remove", { p_line_id: lineId }));
}

/** Shipping & Delivery: any of its fields; an empty one is cleared. */
export async function setDelivery(wallId: string, patch: Record<string, string | null>): Promise<void> {
  must(await db().rpc("wall_delivery_set", { p_wall_id: wallId, p_patch: patch }));
}

/** The distributor branches to pick from: names only, and only for who may write the step. */
export async function fetchDistributorBranches(): Promise<{ id: string; label: string }[]> {
  return (must(await db().rpc("wall_distributor_branches")) ?? []) as { id: string; label: string }[];
}

/** Step 6: adds a sign piece (no id) or changes one. */
export async function saveSignageItem(
  wallId: string,
  itemId: string | null,
  patch: Partial<{
    store_label: string | null;
    render_no: string | null;
    type_id: string | null;
    width_in: number | null;
    height_in: number | null;
    content: string | null;
    arrival: string;
    quantity: number;
    plaque_species: string | null;
    plaque_profile: string | null;
    plaque_coating: string | null;
    plaque_texture: string | null;
    needs_check: boolean;
    art_file_id: string | null;
  }>,
): Promise<void> {
  must(await db().rpc("wall_signage_save", { p_wall_id: wallId, p_item_id: itemId as string, p_patch: patch }));
}

/** The signs read out of a take-off (takeoff-read.ts), written in one go. Returns how many. */
export async function readSignsIn(wallId: string, rows: readonly ReadSign[], fileName: string): Promise<number> {
  return must(
    await db().rpc("wall_signs_read", { p_wall_id: wallId, p_rows: rows as unknown as Json, p_file: fileName }),
  ) as number;
}

/** A stored PDF's text, a page after the other, each piece with where it sits (for takeoff-read.ts). */
export async function pdfPageTexts(storagePath: string): Promise<PageText[][]> {
  const urls = await signedUrls([storagePath]);
  const url = urls[storagePath];
  if (!url) throw new Error("That file could not be opened");
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ url });
  const doc = await task.promise;
  try {
    const pages: PageText[][] = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n);
      const text = await page.getTextContent();
      pages.push(
        text.items.flatMap((i) =>
          "str" in i && i.str.trim() ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number }] : [],
        ),
      );
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Removes a piece; its artwork goes back to the Artwork drawer. */
export async function removeSignageItem(itemId: string): Promise<void> {
  must(await db().rpc("wall_signage_remove", { p_item_id: itemId }));
}

/** The organisation's kinds of piece, in their order. */
export async function fetchSignageTypes(): Promise<{ id: string; label: string }[]> {
  const rows = must(await db().from("wall_signage_types").select("id, name, sort").order("sort")) ?? [];
  return rows.map((r) => ({ id: r.id, label: r.name }));
}

/** The store's point of contact, as New project and step 1 write it. */
export type WallContact = Partial<
  Record<
    "contact_name" | "contact_phone" | "contact_email" | "store_street" | "store_city" | "store_state" | "store_zip",
    string
  >
>;

export async function createWall(input: {
  accountId: string;
  /** The project's owner; whoever is creating it when not said. */
  ownerId?: string | null;
  priority?: boolean;
  targetDeadline?: string | null;
  displayType?: string | null;
  contact?: WallContact;
}): Promise<string> {
  return must(
    await db().rpc("wall_create", {
      p_account_id: input.accountId,
      p_owner_id: (input.ownerId || null) as string,
      p_priority: input.priority ?? false,
      p_target_deadline: (input.targetDeadline || null) as string,
      p_display_type: (input.displayType || null) as string,
      p_contact: input.contact ?? {},
    }),
  ) as string;
}

export async function searchAccounts(q: string): Promise<WallAccountHit[]> {
  return must(await db().rpc("wall_account_search", { p_q: q })) as WallAccountHit[];
}

/**
 * The yard the search did not find, added to Accounts there and then. A name
 * already in Accounts comes back as that account (`status: "existing"`).
 */
export async function addYard(y: { name: string; city: string; state: string }): Promise<YardAdded> {
  return must(
    await db().rpc("wall_account_add", { p_name: y.name, p_city: y.city, p_state: y.state }),
  ) as unknown as YardAdded;
}

// ── A step's own deadline, and the Warehouse's services ──────────────────────

/** The day the step's team promises to deliver by; null takes it back. */
export async function setStepDue(wallId: string, stepNo: number, due: string | null): Promise<void> {
  must(
    await db().rpc("wall_step_due", {
      p_wall_id: wallId,
      p_step_no: stepNo,
      p_due: due as string,
      p_key: keyOf(stepNo),
    }),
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
  Pick<WallSurface, "name" | "kind" | "width_in" | "height_in" | "depth_in">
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
  /** An artwork added ON a sign piece: it is tied to that piece once it is registered. */
  signageItemId?: string | null;
  file: File;
  replacesId?: string | null;
  /** The folder a NEW document goes into; a new version stays where its document is. */
  folderId?: string | null;
}): Promise<string> {
  const { orgId, wallId, kind, file } = input;
  if (file.size > MAX_BYTES) throw new Error("That file is over 50 MB");
  if (file.size === 0) throw new Error("That file is empty");

  const id = crypto.randomUUID();
  const type = contentTypeOf(file.name, file.type);
  // A picture gives its two copies; a PDF gives the same two, of its first
  // page; a video, of one frame a moment in.
  const picture = isImage(type) ? await makeCopies(file) : null;
  const copies =
    picture ??
    (isPdf(type) ? await makePdfCopies(file) : null) ??
    (isVideo(type) ? await makeVideoCopies(file) : null);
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
        ...fileAddFolder(input.folderId),
      }),
    );
  } catch (err) {
    await dropObjects(sent).catch(() => undefined);
    throw err;
  }
  // The file is in the Artwork drawer whatever happens next; a tie that fails
  // leaves it there, in sight, and says so.
  if (input.signageItemId && !input.replacesId) {
    const tied = await db().rpc("wall_signage_file_link", { p_file_id: id, p_item_id: input.signageItemId });
    if (tied.error) throw new Error(`Added to the Artwork drawer, but not put on the piece: ${tied.error.message}`);
  }
  return id;
}

/** The whole document, every version with it, goes from its initial drawer to the final one, or back. */
export async function moveWallFile(fileId: string, kind: WallFileKind): Promise<void> {
  must(await db().rpc("wall_file_move", { p_file_id: fileId, p_kind: kind }));
}

/** Every quote PDF of a project, the replaced ones too: its objects are under the project's own prefix. */
async function quotePaths(wallId: string): Promise<string[]> {
  const wall = must(await db().from("walls").select("org_id" as never).eq("id", wallId).maybeSingle()) as {
    org_id: string;
  } | null;
  if (!wall) return [];
  const prefix = `${wall.org_id}/${wallId}`;
  const { data } = await db().storage.from(QUOTES).list(prefix, { limit: 1000 });
  return (data ?? []).map((o) => `${prefix}/${o.name}`);
}

/**
 * Deletes the project for good, by its code as the admin typed it. Its
 * objects leave the bucket after its rows; one that stays behind is an orphan
 * nothing points at, and the database kept its path.
 */
export async function deleteWall(wallId: string, code: string): Promise<void> {
  const quotes = await quotePaths(wallId).catch(() => []);
  const paths = must(await db().rpc("wall_delete", { p_wall_id: wallId, p_code: code })) as string[];
  await dropObjects(paths).catch(() => undefined);
  if (quotes.length) await db().storage.from(QUOTES).remove(quotes).catch(() => undefined);
}

// ── Folders in a drawer ──────────────────────────────────────────────────────

/** A new, empty folder in a place of a drawer (`parentId` null is the top). Hands back its id. */
export async function createWallFolder(
  wallId: string,
  kind: WallFileKind,
  parentId: string | null,
  name: string,
): Promise<string> {
  return must(
    await db().rpc("wall_folder_create", {
      p_wall_id: wallId,
      p_kind: kind,
      p_parent_id: parentId as string,
      p_name: name,
    }),
  ) as string;
}

/**
 * The folders of a path, made where they are missing and used where they are
 * there (a folder handed over from a computer). Hands back the last one: where
 * the files go.
 */
export async function ensureWallFolders(
  wallId: string,
  kind: WallFileKind,
  parentId: string | null,
  path: string[],
): Promise<string | null> {
  return (
    (must(
      await db().rpc("wall_folder_ensure", {
        p_wall_id: wallId,
        p_kind: kind,
        p_parent_id: parentId as string,
        p_path: path,
      }),
    ) as string | null) ?? null
  );
}

export async function renameWallFolder(folderId: string, name: string): Promise<void> {
  must(await db().rpc("wall_folder_rename", { p_folder_id: folderId, p_name: name }));
}

/** Documents and folders of one drawer, to another place in it (`to` null is the top). How many changed place. */
export async function moveToWallFolder(
  wallId: string,
  kind: WallFileKind,
  docIds: string[],
  folderIds: string[],
  to: string | null,
): Promise<number> {
  return must(
    await db().rpc("wall_folder_move", {
      p_wall_id: wallId,
      p_kind: kind,
      p_doc_ids: docIds,
      p_folder_ids: folderIds,
      p_to: to as string,
    }),
  ) as number;
}

/**
 * Removes the folder WITH everything in it: the folders inside it and every
 * document in them, every version (Alex, 9 Dec). Their objects leave the
 * bucket after their rows; one that stays behind is an orphan nothing points at.
 */
export async function deleteWallFolder(folderId: string, docs: number, folders: number, files: number): Promise<void> {
  // `docs`, `folders` and `files` (versions) are what the screen counted in it
  // when it asked: if the folder holds something else by now, the database
  // removes nothing.
  const paths = must(
    await db().rpc("wall_folder_delete", {
      p_folder_id: folderId,
      p_docs: docs,
      p_folders: folders,
      p_files: files,
    }),
  ) as string[];
  await dropObjects(paths ?? []).catch(() => undefined);
}

/** A project's step notes, oldest first: each signed by who wrote it. */
export async function fetchStepNotes(wallId: string): Promise<WallStepNote[]> {
  return must(
    await db()
      .from("wall_step_notes")
      .select("id, wall_id, step_no, surface_id, author_id, body, edited_at, created_at")
      .eq("wall_id", wallId)
      .order("created_at")
      .limit(2000),
  ) as WallStepNote[];
}

/** Adds a note to a step, signed by the session. */
export async function addStepNote(wallId: string, stepNo: number, note: string): Promise<void> {
  must(
    await db().rpc("wall_step_note_add", {
      p_wall_id: wallId,
      p_step_no: stepNo,
      p_note: note,
      p_key: keyOf(stepNo),
    }),
  );
}

/** Adds a site note to a surface, signed by the session. */
export async function addSurfaceNote(surfaceId: string, note: string): Promise<void> {
  must(await db().rpc("wall_surface_note_add", { p_surface_id: surfaceId, p_note: note }));
}

/** Its author changes a note. */
export async function editStepNote(noteId: string, note: string): Promise<void> {
  must(await db().rpc("wall_step_note_edit", { p_note_id: noteId, p_note: note }));
}

/** Its author removes a note. */
export async function removeStepNote(noteId: string): Promise<void> {
  must(await db().rpc("wall_step_note_remove", { p_note_id: noteId }));
}

// ── Comments on a rendering ──────────────────────────────────────────────────

/** Everything said of a project's renderings, oldest first. */
export async function fetchFileComments(wallId: string): Promise<WallFileComment[]> {
  return must(
    await db()
      .from("wall_file_comments")
      .select("id, file_id, author_id, body, marks, edited_at, created_at")
      .eq("wall_id", wallId)
      .order("created_at")
      .limit(1000),
  ) as WallFileComment[];
}

/** Says something of one version of a rendering, with what was drawn over it; signed by the session. */
export async function addFileComment(fileId: string, body: string, marks: readonly WallMark[]): Promise<void> {
  must(
    await db().rpc("wall_file_comment_add", {
      p_file_id: fileId,
      p_body: body,
      p_marks: marks.length > 0 ? marks : null,
    }),
  );
}

/** Its author changes a comment. */
export async function editFileComment(commentId: string, body: string): Promise<void> {
  must(await db().rpc("wall_file_comment_edit", { p_comment_id: commentId, p_body: body }));
}

/** Its author removes a comment. */
export async function removeFileComment(commentId: string): Promise<void> {
  must(await db().rpc("wall_file_comment_remove", { p_comment_id: commentId }));
}

// ── Marketing's checklist ────────────────────────────────────────────────────

/** Records that this version of a checklist was approved, and by whom (a name). */
export async function approveChecklist(fileId: string, name: string): Promise<void> {
  must(await db().rpc("wall_checklist_approve", { p_file_id: fileId, p_name: name }));
}

/** Takes the approval of this version back. */
export async function unapproveChecklist(fileId: string): Promise<void> {
  must(await db().rpc("wall_checklist_unapprove", { p_file_id: fileId }));
}

/**
 * Removes what is ticked in a drawer: the documents (every version) and the
 * folders, each with what is in it. `docs`, `folders` and `files` (versions)
 * are how many of each go in all, as the screen counted them: if what is
 * ticked is something else by now, the database removes nothing.
 */
export async function deleteWallSelection(
  wallId: string,
  kind: WallFileKind,
  docIds: string[],
  folderIds: string[],
  docs: number,
  folders: number,
  files: number,
): Promise<void> {
  const paths = must(
    await db().rpc("wall_selection_delete", {
      p_wall_id: wallId,
      p_kind: kind,
      p_doc_ids: docIds,
      p_folder_ids: folderIds,
      p_docs: docs,
      p_folders: folders,
      p_files: files,
    }),
  ) as string[];
  await dropObjects(paths ?? []).catch(() => undefined);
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

// ── The metal plaques' art ───────────────────────────────────────────────────

const PLAQUES = "plaques";
const signedPlaques: SignedCache = {};

/** The art of these plaques (plaqueKey's keys); one with no art is simply not in the answer. */
export async function fetchPlaqueArt(keys: readonly string[]): Promise<PlaqueArt[]> {
  if (keys.length === 0) return [];
  const words = keys.map((k) => k.split("|"));
  const col = (i: number) => [...new Set(words.map((w) => w[i]))];
  // Asked by the four lists, so a few neighbours come too; paged, as they may pass a thousand.
  const rows = await fetchAllPages<PlaqueArt>((from, to) =>
    db()
      .from("wall_plaques")
      .select("species, profile, coating, texture, art_path, thumb_path")
      .in("species", col(0))
      .in("profile", col(1))
      .in("coating", col(2))
      .in("texture", col(3))
      .order("id")
      .range(from, to),
  );
  const wanted = new Set(keys);
  return rows.filter((r) => wanted.has([r.species, r.profile, r.coating, r.texture].join("|")));
}

/** Links to the plaques' art, good for an hour and kept while they are. */
export async function plaqueUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const missing = unsigned(signedPlaques, paths, now);
  if (missing.length > 0) {
    const { data, error } = await db().storage.from(PLAQUES).createSignedUrls(missing, HOUR);
    if (error || !data) throw new Error(error?.message ?? "The plaques could not be opened");
    for (const row of data) {
      if (row.path && row.signedUrl) signedPlaques[row.path] = { url: row.signedUrl, until: now + HOUR * 1000 };
    }
  }
  const out: Record<string, string> = {};
  for (const p of paths) if (signedPlaques[p]) out[p] = signedPlaques[p].url;
  return out;
}

/** A plaque's PDF, whole. */
export async function plaqueBytes(path: string): Promise<Uint8Array> {
  const { data, error } = await db().storage.from(PLAQUES).download(path);
  if (error || !data) throw new Error(error?.message ?? "a plaque could not be opened");
  return new Uint8Array(await data.arrayBuffer());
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
