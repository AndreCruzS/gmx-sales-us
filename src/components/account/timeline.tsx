"use client";

// EVERYTHING THAT HAPPENED HERE, one line each (lib/accounts/timeline.ts).

import Link from "next/link";
import { useState } from "react";
import { CheckIcon } from "@/components/icons";
import { ViaAgent } from "@/components/via-agent";
import { TIMELINE_FILTERS, eventDay, inTimeline, type TimelineEvent, type TimelineFilter } from "@/lib/accounts/timeline";

/** Enough to see where things are; the rest is one press away. */
const FIRST = 12;

export function Timeline({
  events,
  offline = false,
  now,
  onAddNote,
  mayRemove,
  onRemove,
}: {
  events: readonly TimelineEvent[];
  /** Only what the device holds. */
  offline?: boolean;
  now: Date;
  onAddNote: () => void;
  mayRemove: (id: string) => boolean;
  onRemove: (id: string) => void;
}) {
  const [filter, setFilter] = useState<TimelineFilter>("ALL");
  const [all, setAll] = useState(false);
  const kept = events.filter((e) => inTimeline(e, filter));
  const shown = all ? kept : kept.slice(0, FIRST);

  return (
    <section className="acct-time">
      <div className="section-head">
        <h2 className="t-section">What happened</h2>
        <button type="button" className="t-action" onClick={onAddNote}>
          Add a note
        </button>
      </div>
      {/* Words to choose between, once there is a choice. */}
      {TIMELINE_FILTERS.some((f) => f.key !== "ALL" && events.some((e) => inTimeline(e, f.key))) && (
        <div className="chip-row" role="group" aria-label="What to read">
          {TIMELINE_FILTERS.map((f) => {
            const n = events.filter((e) => inTimeline(e, f.key)).length;
            // A word that keeps nothing is not offered.
            if (n === 0 && f.key !== filter) return null;
            return (
              <button key={f.key} type="button" className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label} <span className="chip-count">{n}</span>
              </button>
            );
          })}
        </div>
      )}
      {events.length === 0 ? (
        <p className="acct-missing">
          {offline
            ? "Nothing on this device. The history needs a signal."
            : "Nothing recorded here yet. The first visit you log, or a note you add, starts this dealer's history."}
        </p>
      ) : (
        <ol className="acct-events">
          {shown.map((e) => {
            const { day, year } = eventDay(e, now);
            return (
              <li key={e.key} data-kind={e.kind}>
                <span className="acct-event-day">
                  {day}
                  {year && <span>{year}</span>}
                </span>
                <span className="acct-event">
                  <span className="acct-event-title">
                    {e.href ? <Link href={e.href}>{e.title}</Link> : <strong>{e.title}</strong>}
                    {e.who && <span>{` · ${e.who}`}</span>}
                  </span>
                  {e.text && <span className="acct-event-text">{e.text}</span>}
                  {e.info && (
                    <span className="acct-event-info">
                      <CheckIcon size={12} />
                      {e.info}
                    </span>
                  )}
                  <ViaAgent via={e.via} />
                </span>
                {e.removes && mayRemove(e.removes) && (
                  <button type="button" className="btn-quiet" onClick={() => onRemove(e.removes!)}>
                    Remove
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {kept.length > shown.length && (
        <button type="button" className="btn-quiet acct-more" onClick={() => setAll(true)}>
          {`Show all ${kept.length}`}
        </button>
      )}
    </section>
  );
}
