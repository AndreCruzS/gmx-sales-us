"use client";

// WHAT TO DO NEXT, under the cards of an open dealer: one card each, side by
// side, the thing to do now first (Andre, 2026-12-29). What is booked, then the
// list of the stage (lib/openings/next-moves.ts). When they do not fit they are
// a carousel: swiped, or moved with the two arrows.

import { useCallback, useEffect, useRef, useState } from "react";
import { CancelEvent, mayCancel } from "@/components/cancel-event";
import { CheckIcon, ChevronRightIcon } from "@/components/icons";
import { inOrder, type Move } from "@/lib/openings/next-moves";
import { whenLabel, type Booked } from "@/lib/openings/next-up";
import type { PlayAct } from "@/lib/openings/plays";

export function NextMoves({
  stage,
  moves,
  booked,
  today,
  onAct,
  onChecks,
  onCancelled,
}: {
  /** The stage being read, by its name; null while it is not known. */
  stage: string | null;
  moves: readonly Move[];
  booked: readonly Booked[];
  today: string;
  onAct: (act: PlayAct) => void;
  /** Opens the first 8 checks, where a Connect card is done. Absent when they are in sight. */
  onChecks?: () => void;
  /** A booked visit, call or meeting was cancelled. Absent, none can be. */
  onCancelled?: () => void;
}) {
  const strip = useRef<HTMLUListElement>(null);
  // Which way there is more to see; none when all of it fits.
  const [more, setMore] = useState({ back: false, on: false });
  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const back = el.scrollLeft > 4;
    const on = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.back === back && m.on === on ? m : { back, on }));
  }, []);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [measure]);
  const move = (by: 1 | -1) => {
    const el = strip.current;
    el?.scrollBy({ left: by * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const cards = inOrder(moves, booked, today);
  const title = stage ? `What to do next in ${stage}` : "What to do next";

  return (
    <div className="next-moves">
      <div className="next-moves-head">
        <h3 className="drow-booked-title">{title}</h3>
        {(more.back || more.on) && (
          <div className="next-moves-arrows">
            <button type="button" aria-label="Show the ones before" disabled={!more.back} onClick={() => move(-1)}>
              <ChevronRightIcon size={18} />
            </button>
            <button type="button" aria-label="Show more" disabled={!more.on} onClick={() => move(1)}>
              <ChevronRightIcon size={18} />
            </button>
          </div>
        )}
      </div>
      <ul className="moves" ref={strip} onScroll={measure} aria-label={title}>
        {cards.map((c) => {
          const when = c.booked
            ? whenLabel({ action: c.booked.action, date: c.booked.due_date, time: c.booked.due_time ?? null }, today)
            : null;
          return (
            <li key={c.key} className="move" data-now={c.now || undefined} data-done={c.done || undefined}>
              <span className="move-tag">
                {c.now ? "Do this next" : c.booked ? "Booked" : c.done ? (
                  <>
                    <CheckIcon size={14} /> Done
                  </>
                ) : null}
              </span>
              <span className="move-text">{c.text}</span>
              {when ? (
                <span className="drow-when" data-tone={when.tone}>
                  {when.text}
                </span>
              ) : (
                c.fact && <span className="move-fact">{c.fact}</span>
              )}
              {c.booked && c.booked.kind && mayCancel(c.booked) && onCancelled && <CancelEvent event={{ id: c.booked.id, kind: c.booked.kind }} onCancelled={onCancelled} />}
              {c.act && (
                <button type="button" className={`${c.now ? "btn-primary" : "btn-secondary"} act-btn`} onClick={() => onAct(c.act!)}>
                  {c.act.label}
                </button>
              )}
              {!c.act && !c.booked && !c.done && onChecks && (
                <button type="button" className={`${c.now ? "btn-primary" : "btn-secondary"} act-btn`} onClick={onChecks}>
                  Open the checks
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
