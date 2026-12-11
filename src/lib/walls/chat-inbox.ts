"use client";

// WHAT IS NEW IN THE CHATS, for the signed-in person, kept in ONE place for the
// whole app: the Display Walls tab (how often I was called), the projects list
// (which rows have something new), the Chat button on a project, and the
// notice that somebody called me.
//
// One live subscription feeds all of them: every insert and update of
// wall_chat_messages that row security lets this person see (the module's
// members of the org). The open chat panel listens to the same feed, so the
// app holds a single socket subscription for messages however many places
// show them.

import { useEffect, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ChatMessage, ChatUnread } from "./chat";
import { asChatMessage, fetchChatUnread } from "./chat-data";
import { fetchPeople } from "./data";

export interface ChatNotice {
  /** The message that called me: one notice a message. */
  id: string;
  wallId: string;
  author: string;
  code: string | null;
  name: string | null;
}

export interface ChatInboxState {
  rows: ChatUnread[];
  notice: ChatNotice | null;
}

const EMPTY: ChatInboxState = { rows: [], notice: null };

let state: ChatInboxState = EMPTY;
const watchers = new Set<() => void>();
const listeners = new Set<(m: ChatMessage, event: "INSERT" | "UPDATE") => void>();

let me: string | null = null;
let users = 0;
let serial = 0;
let channel: RealtimeChannel | null = null;
let openWall: string | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let names: Promise<Map<string, string>> | null = null;

function set(next: ChatInboxState) {
  state = next;
  watchers.forEach((w) => w());
}

export async function refreshChatInbox(): Promise<void> {
  if (!me) return;
  try {
    const rows = await fetchChatUnread();
    set({ ...state, rows });
  } catch {
    // A count that could not be read stays what it was; the next message asks again.
  }
}

function refreshSoon() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void refreshChatInbox();
  }, 250);
}

function authorName(id: string): Promise<string> {
  names ??= fetchPeople()
    .then((people) => new Map(people.map((p) => [p.membership_id, p.full_name?.trim() || "Someone"])))
    .catch(() => {
      names = null;
      return new Map<string, string>();
    });
  return names.then((m) => m.get(id) ?? "Someone");
}

/** Is this person looking at that project's chat right now? */
function watching(wallId: string): boolean {
  return openWall === wallId && typeof document !== "undefined" && document.visibilityState === "visible";
}

async function notify(m: ChatMessage) {
  const [author] = await Promise.all([authorName(m.author_id), refreshChatInbox()]);
  if (watching(m.wall_id)) return;
  const row = state.rows.find((r) => r.wall_id === m.wall_id);
  set({ ...state, notice: { id: m.id, wallId: m.wall_id, author, code: row?.code ?? null, name: row?.name ?? null } });
}

function onChange(payload: { eventType: string; new: unknown }) {
  if (payload.eventType !== "INSERT" && payload.eventType !== "UPDATE") return;
  const m = asChatMessage(payload.new);
  if (!m) return;
  listeners.forEach((l) => l(m, payload.eventType as "INSERT" | "UPDATE"));
  if (payload.eventType !== "INSERT" || m.author_id === me) return;
  if (me && m.mentions.includes(me) && !watching(m.wall_id)) void notify(m);
  else refreshSoon();
}

function start() {
  const supabase = getSupabaseBrowserClient();
  channel = supabase
    // A name of its own each time: asking again for a topic that is still being
    // left would be handed the dying channel, and hear nothing.
    .channel(`wall-chat-inbox-${(serial += 1)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "wall_chat_messages" }, onChange)
    .subscribe((status) => {
      // Also after a reconnect: what was said meanwhile was not heard.
      if (status === "SUBSCRIBED") void refreshChatInbox();
    });
}

function stop() {
  if (channel) void getSupabaseBrowserClient().removeChannel(channel);
  channel = null;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  names = null;
  me = null;
  set(EMPTY);
}

function onVisible() {
  if (document.visibilityState === "visible") void refreshChatInbox();
}

function subscribe(watcher: () => void) {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/**
 * What is new in the chats for this person. `membershipId` is null for
 * somebody who is not in Display Walls: nothing is asked and nothing is heard.
 */
export function useChatInbox(membershipId: string | null): ChatInboxState {
  useEffect(() => {
    if (!membershipId) return;
    if (users === 0 || me !== membershipId) {
      if (channel) stop();
      me = membershipId;
      start();
      document.addEventListener("visibilitychange", onVisible);
    }
    users += 1;
    return () => {
      users -= 1;
      if (users === 0) {
        document.removeEventListener("visibilitychange", onVisible);
        stop();
      }
    };
  }, [membershipId]);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
}

/** Every message that arrives or changes, for the open panel. */
export function onChatMessage(listener: (m: ChatMessage, event: "INSERT" | "UPDATE") => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Which project's chat is open on this screen (null: none), so it is not announced to its own reader. */
export function setOpenChat(wallId: string | null) {
  openWall = wallId;
  if (wallId && state.notice?.wallId === wallId) set({ ...state, notice: null });
}

export function dismissChatNotice() {
  if (state.notice) set({ ...state, notice: null });
}
