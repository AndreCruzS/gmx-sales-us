"use client";

// A project's chat, to and from the database. Messages are READ straight from
// their table (module members may); every WRITE is a function, which signs and
// clocks the message itself.

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ChatMessage, ChatSeen, ChatUnread } from "./chat";

function db() {
  return getSupabaseBrowserClient();
}

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** How many messages one load brings. */
export const CHAT_PAGE = 200;

const COLUMNS = "id, wall_id, author_id, body, mentions, reactions, created_at";

/** A row as the table, a function or the live feed hands it, made safe to draw. */
export function asChatMessage(raw: unknown): ChatMessage | null {
  const r = raw as Partial<ChatMessage> | null;
  if (!r || typeof r.id !== "string" || typeof r.wall_id !== "string" || typeof r.created_at !== "string") return null;
  const reactions =
    r.reactions && typeof r.reactions === "object" && !Array.isArray(r.reactions) ? r.reactions : {};
  return {
    id: r.id,
    wall_id: r.wall_id,
    author_id: String(r.author_id ?? ""),
    body: String(r.body ?? ""),
    mentions: Array.isArray(r.mentions) ? r.mentions.map(String) : [],
    reactions: reactions as Record<string, string[]>,
    created_at: r.created_at,
  };
}

/** The newest messages (before `before`, when loading earlier ones), oldest first. */
export async function fetchChat(wallId: string, before?: string): Promise<ChatMessage[]> {
  let q = db().from("wall_chat_messages").select(COLUMNS).eq("wall_id", wallId);
  if (before) q = q.lt("created_at", before);
  const rows = must(await q.order("created_at", { ascending: false }).limit(CHAT_PAGE)) as unknown[];
  return rows
    .map(asChatMessage)
    .filter((m): m is ChatMessage => m !== null)
    .reverse();
}

export async function sendChat(wallId: string, body: string, mentionIds: string[]): Promise<ChatMessage> {
  const m = asChatMessage(
    must(await db().rpc("wall_chat_send", { p_wall_id: wallId, p_body: body, p_mentions: mentionIds })),
  );
  if (!m) throw new Error("The message was not sent");
  return m;
}

export async function reactChat(messageId: string, emoji: string): Promise<ChatMessage> {
  const m = asChatMessage(must(await db().rpc("wall_chat_react", { p_message_id: messageId, p_emoji: emoji })));
  if (!m) throw new Error("The reaction was not kept");
  return m;
}

/**
 * I have read this project's chat up to now. Answers where my reading stood
 * BEFORE: what I had read, or, the first time, the day I joined the module.
 */
export async function markChatRead(wallId: string): Promise<string | null> {
  return (must(await db().rpc("wall_chat_mark_read", { p_wall_id: wallId })) as string | null) ?? null;
}

export async function fetchChatUnread(): Promise<ChatUnread[]> {
  return (must(await db().rpc("wall_chat_unread")) ?? []) as ChatUnread[];
}

/** How far the OTHERS have read this project's chat. */
export async function fetchChatSeen(wallId: string): Promise<ChatSeen[]> {
  return (must(await db().rpc("wall_chat_seen", { p_wall_id: wallId })) ?? []) as ChatSeen[];
}
