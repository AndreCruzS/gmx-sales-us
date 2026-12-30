// EVERYTHING THAT HAPPENED AT A DEALER, ONE LINE EACH, newest first (the drawing
// of 2026-12-29). The page used to keep visits, quotes, e-mails and orders in
// lists of their own, and what a file said it bought nowhere. Pure.

import { humanize } from "@/lib/domain/enums";
import type { Via } from "@/lib/domain/via";
import { displayAccountName } from "@/lib/format";
import type { FileMonth } from "@/lib/openings/orders";
import type { BoardDealer } from "@/lib/openings/types";
import type { WallBrief } from "./standing";

export type EventKind = "VISIT" | "NOTE" | "QUOTE" | "ORDER" | "STEP" | "EMAIL" | "WALL";
export interface TimelineEvent {
  key: string;
  kind: EventKind;
  /** ISO. */
  at: string;
  /** A file says the month, not the day. */
  monthOnly?: boolean;
  title: string;
  who?: string | null;
  text?: string | null;
  /** The one thing to remember of a visit. */
  info?: string | null;
  via?: Via | null;
  href?: string;
  /** Set on an order or a stock check: it can be taken back. */
  removes?: string;
}

export type TimelineFilter = "ALL" | "VISIT" | "NOTE" | "QUOTE" | "ORDER";
export const TIMELINE_FILTERS: readonly { key: TimelineFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "VISIT", label: "Visits and calls" },
  { key: "NOTE", label: "Notes" },
  { key: "QUOTE", label: "Quotes" },
  { key: "ORDER", label: "Orders" },
];

export interface TimelineSources {
  activities: readonly {
    id: string;
    activity_type: string;
    occurred_at: string;
    what_happened: string | null;
    key_information: string | null;
    created_via?: Via | null;
    mine?: boolean;
    by_name?: string | null;
  }[];
  notes: readonly { id: string; body: string; created_at: string; author: string | null; created_via?: Via | null }[];
  buying: readonly { id: string; at: string; title: string; text: string | null; via: Via | null }[];
  quotes: readonly { id: string; name: string; stage: string; created_at?: string; value?: string | null }[];
  /** Promises kept; the opening's own checks come with the opening. */
  kept: readonly { id: string; action: string; completed_at: string }[];
  emails: readonly { id: string; subject: string | null; last_message_at: string | null; last_direction: string | null }[];
  months: readonly FileMonth[];
  /** The houses' names, by id. */
  houses: ReadonlyMap<string, string>;
  opening: BoardDealer | null;
  wall?: WallBrief | null;
}

const monthEnd = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0, 12)).toISOString();
};

export function timelineOf(s: TimelineSources): TimelineEvent[] {
  const out: TimelineEvent[] = [
    ...s.activities.map((a) => ({
      key: `activity-${a.id}`,
      kind: (a.activity_type === "EMAIL" ? "EMAIL" : "VISIT") as EventKind,
      at: a.occurred_at,
      title: humanize(a.activity_type),
      who: a.mine === false ? (a.by_name ?? null) : null,
      text: a.what_happened,
      info: a.key_information,
      via: a.created_via ?? null,
    })),
    ...s.notes.map((x) => ({
      key: `note-${x.id}`,
      kind: "NOTE" as const,
      at: x.created_at,
      title: "Note",
      who: x.author,
      text: x.body,
      via: x.created_via ?? null,
    })),
    ...s.buying.map((b) => ({ key: `buying-${b.id}`, kind: "ORDER" as const, at: b.at, title: b.title, text: b.text, via: b.via, removes: b.id })),
    ...s.quotes.flatMap((q) =>
      q.created_at
        ? [{ key: `quote-${q.id}`, kind: "QUOTE" as const, at: q.created_at, title: "Quote", text: [q.name, q.value, humanize(q.stage)].filter(Boolean).join(" · ") }]
        : [],
    ),
    ...s.kept.map((k) => ({ key: `kept-${k.id}`, kind: "STEP" as const, at: k.completed_at, title: "Next step done", text: k.action })),
    ...s.emails.flatMap((e) =>
      e.last_message_at
        ? [
            {
              key: `email-${e.id}`,
              kind: "EMAIL" as const,
              at: e.last_message_at,
              title: e.subject?.trim() || "E-mail with no subject",
              text: e.last_direction === "INBOUND" ? "They wrote last: a reply may be owed" : "You wrote last",
            },
          ]
        : [],
    ),
    ...s.months.map((m) => {
      const houses = m.houses.flatMap((h) => (s.houses.has(h) ? [displayAccountName(s.houses.get(h)!)] : []));
      return {
        key: `month-${m.period}`,
        kind: "ORDER" as const,
        at: monthEnd(m.period),
        monthOnly: true,
        title: m.lf > 0 ? `Bought ${Math.round(m.lf).toLocaleString("en-US")} LF` : "Bought",
        text: houses.length ? `Through ${houses.join(" and ")}, from the monthly file` : "From the distributor's monthly file",
      };
    }),
  ];
  if (s.opening) {
    out.push({ key: "opening", kind: "STEP", at: s.opening.started_at, title: "First 8 checks started" });
    // A morning's worth of ticks is one thing that happened, not eight.
    const byDay = new Map<string, { label: string; at: string; who: string | null }[]>();
    for (const i of s.opening.items) {
      if (!i.done_at) continue;
      const day = new Date(i.done_at).toDateString();
      byDay.set(day, [...(byDay.get(day) ?? []), { label: i.label, at: i.done_at, who: i.done_by_name }]);
    }
    for (const [day, done] of byDay) {
      const names = [...new Set(done.map((d) => d.who).filter((w): w is string => !!w))];
      out.push({
        key: `checks-${day}`,
        kind: "STEP",
        at: done.map((d) => d.at).sort().at(-1)!,
        title: done.length === 1 ? done[0].label : `${done.length} Connect checks done`,
        who: names.length === 1 ? names[0] : null,
        text: done.length === 1 ? null : done.map((d) => d.label).join("\n"),
      });
    }
  }
  if (s.wall) {
    out.push({ key: `wall-${s.wall.id}`, kind: "WALL", at: s.wall.createdAt, title: "Display wall requested", text: s.wall.code, href: `/walls/${s.wall.id}` });
    if (s.wall.completedAt) out.push({ key: `wall-done-${s.wall.id}`, kind: "WALL", at: s.wall.completedAt, title: "Display wall finished", text: s.wall.code, href: `/walls/${s.wall.id}` });
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.key.localeCompare(b.key));
}

export const inTimeline = (e: TimelineEvent, f: TimelineFilter) => f === "ALL" || e.kind === f;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 4" over nothing, or the year under it when it is another one; a month out of a file has no day. */
export function eventDay(e: TimelineEvent, now: Date): { day: string; year: string | null } {
  const d = new Date(e.at);
  const [y, m] = e.monthOnly ? [d.getUTCFullYear(), d.getUTCMonth()] : [d.getFullYear(), d.getMonth()];
  return { day: e.monthOnly ? MONTHS[m] : `${MONTHS[m]} ${d.getDate()}`, year: e.monthOnly || y !== now.getFullYear() ? String(y) : null };
}
