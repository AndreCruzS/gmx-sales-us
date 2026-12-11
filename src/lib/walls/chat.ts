// A PROJECT'S CHAT (Alex Mattos and Gabriela, 10 Dec 2026): the casual talk of
// the people on a project, whatever step it is on. Comments stay the pointed,
// formal remark; this is the flow beside them.
//
// Everything here is plain working-out, with no database and no screen: what
// the panel shows, in which order, under which day, and who a message calls.

import { splitMentions } from "./mentions";
import type { WallPerson } from "./types";

export interface ChatMessage {
  id: string;
  wall_id: string;
  author_id: string;
  body: string;
  /** Membership ids of the people called with @. */
  mentions: string[];
  /** {"👍": [membership ids]}; an emoji nobody holds has no key. */
  reactions: Record<string, string[]>;
  created_at: string;
}

/** One project with something new for me (wall_chat_unread). */
export interface ChatUnread {
  wall_id: string;
  unread: number;
  /** How many of the unread call me. */
  mentions: number;
  code: string | null;
  name: string | null;
}

/** The six reactions, in the order they are offered and shown. The database takes no other. */
export const CHAT_REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "✅"] as const;

/** The same person writing again within this long carries no second name. */
const RUN_MS = 2 * 60 * 1000;

export type ChatRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "new"; key: string }
  | { kind: "message"; key: string; message: ChatMessage; mine: boolean; head: boolean };

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const DAY_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "Today", "Yesterday", "Tue 8 Dec"; the year once it is not this one. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (dayKey(d) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return "Yesterday";
  const date = d.getFullYear() === now.getFullYear() ? DAY.format(d) : DAY_YEAR.format(d);
  return `${WEEKDAY.format(d)} ${date}`;
}

/**
 * The conversation as the panel draws it: a line for each day, one "New" line
 * before the first thing somebody else said that I have not read, and each
 * message with whether it is mine and whether it opens a run (name and time).
 * `readAt` is what I had read when the panel opened; null means there is
 * nothing to mark. `upTo` is the newest message the panel opened with: what
 * arrives after it, while I am reading, is not announced as "New".
 */
export function chatRows(
  messages: readonly ChatMessage[],
  opts: { me: string | null; readAt: string | null; upTo?: string | null; now?: Date },
): ChatRow[] {
  const now = opts.now ?? new Date();
  const readMs = opts.readAt ? new Date(opts.readAt).getTime() : null;
  const upToMs = opts.upTo ? new Date(opts.upTo).getTime() : Infinity;
  const rows: ChatRow[] = [];
  let lastDay = "";
  let prev: ChatMessage | null = null;
  let marked = false;
  for (const m of messages) {
    const d = new Date(m.created_at);
    const day = dayKey(d);
    let breaks = false;
    if (day !== lastDay) {
      rows.push({ kind: "day", key: `day-${day}`, label: dayLabel(m.created_at, now) });
      lastDay = day;
      breaks = true;
    }
    if (!marked && readMs !== null && m.author_id !== opts.me && d.getTime() > readMs && d.getTime() <= upToMs) {
      rows.push({ kind: "new", key: "new" });
      marked = true;
      breaks = true;
    }
    const head =
      breaks ||
      !prev ||
      prev.author_id !== m.author_id ||
      d.getTime() - new Date(prev.created_at).getTime() > RUN_MS;
    rows.push({ kind: "message", key: m.id, message: m, mine: m.author_id === opts.me, head });
    prev = m;
  }
  return rows;
}

/** The list with this message in it: added in time order, or put in place of the one it already has. */
export function mergeMessage(list: readonly ChatMessage[], m: ChatMessage): ChatMessage[] {
  const without = list.filter((x) => x.id !== m.id);
  const at = new Date(m.created_at).getTime();
  let i = without.length;
  while (i > 0 && new Date(without[i - 1].created_at).getTime() > at) i -= 1;
  return [...without.slice(0, i), m, ...without.slice(i)];
}

/** Who a message calls: the people on the panel named with @ in it, never the writer. */
export function mentionedIds(body: string, people: readonly WallPerson[], me: string | null): string[] {
  const named = new Set(
    splitMentions(body, people)
      .filter((p) => p.mention)
      .map((p) => p.text.slice(1)),
  );
  if (named.size === 0) return [];
  return people
    .filter((p) => p.is_member && p.active && p.membership_id !== me && named.has(p.full_name?.trim() ?? ""))
    .map((p) => p.membership_id);
}

export interface ReactionChip {
  emoji: string;
  count: number;
  mine: boolean;
  /** Who holds it, for the hover. */
  names: string;
}

export function reactionChips(
  reactions: Record<string, string[]> | null | undefined,
  me: string | null,
  people: readonly WallPerson[],
): ReactionChip[] {
  const name = (id: string) => people.find((p) => p.membership_id === id)?.full_name?.trim() || "Someone";
  return CHAT_REACTIONS.flatMap((emoji) => {
    const ids = reactions?.[emoji] ?? [];
    if (ids.length === 0) return [];
    return [{ emoji, count: ids.length, mine: !!me && ids.includes(me), names: ids.map(name).join(", ") }];
  });
}

/** "Alex is typing…": first names, and a count once there are more than two. */
export function typingLabel(names: readonly string[]): string {
  const first = names.map((n) => n.trim().split(/\s+/)[0]).filter(Boolean);
  if (first.length === 0) return "";
  if (first.length === 1) return `${first[0]} is typing…`;
  if (first.length === 2) return `${first[0]} and ${first[1]} are typing…`;
  return `${first.length} people are typing…`;
}

export function unreadTotals(rows: readonly ChatUnread[]): { unread: number; mentions: number } {
  return rows.reduce(
    (t, r) => ({ unread: t.unread + r.unread, mentions: t.mentions + r.mentions }),
    { unread: 0, mentions: 0 },
  );
}

/** How far somebody else has read a project's chat (wall_chat_seen). */
export interface ChatSeen {
  membership_id: string;
  last_read_at: string;
}

export interface ChatTick {
  /** sent: nobody has read it yet · seen: somebody has · all: everybody has. */
  state: "sent" | "seen" | "all";
  /** For the hover: "Seen by Alex, Kelcy", or "Sent". */
  label: string;
}

/**
 * The check on one of MY messages (Andre, 11 Dec): one check when it is sent,
 * two when somebody has read it, two in yellow when EVERYBODY has. Everybody
 * is whoever takes part in this project's chat (has opened it at least once)
 * plus whoever the message calls: the whole module would never all read it.
 */
export function chatTick(
  m: ChatMessage,
  seen: readonly ChatSeen[],
  me: string | null,
  people: readonly WallPerson[],
): ChatTick {
  const at = new Date(m.created_at).getTime();
  const others = seen.filter((s) => s.membership_id !== me);
  const readers = others.filter((s) => new Date(s.last_read_at).getTime() >= at).map((s) => s.membership_id);
  if (readers.length === 0) return { state: "sent", label: "Sent" };
  const due = new Set([...others.map((s) => s.membership_id), ...m.mentions.filter((id) => id !== me)]);
  const all = [...due].every((id) => readers.includes(id));
  const names = readers
    .map((id) => people.find((p) => p.membership_id === id)?.full_name?.trim().split(/\s+/)[0] || "Someone")
    .sort((a, b) => a.localeCompare(b));
  return { state: all ? "all" : "seen", label: `Seen by ${all ? "everyone: " : ""}${names.join(", ")}` };
}
