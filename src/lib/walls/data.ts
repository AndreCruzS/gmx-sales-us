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
import type {
  WallAccess,
  WallAccountHit,
  WallBoardRow,
  WallComment,
  WallDetail,
  WallEvent,
  WallPerson,
  WallStepDef,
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
