"use client";

// WHAT TO DO NEXT, under the cards of a dealer in Connect: the stage's own list
// (lib/openings/next-moves.ts), one card each, side by side, the thing to do now
// first (Andre, 2026-12-29). Only what the stage asks for: what the rep books is
// a list of its own (booked-list.tsx, meeting of 2026-12-30). When they do not
// fit they are a carousel: swiped, or moved with the two arrows.

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronRightIcon } from "@/components/icons";
import { inOrder, type Move } from "@/lib/openings/next-moves";

export function NextMoves({ stage, moves }: { /** The stage being read, by its name. */ stage: string; moves: readonly Move[] }) {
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
  const title = `What to do next in ${stage}`;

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
        {inOrder(moves).map((c) => (
          <li key={c.key} className="move" data-now={c.now || undefined} data-done={c.done || undefined}>
            <span className="move-tag">
              {c.now ? "Do this next" : c.done ? (
                <>
                  <CheckIcon size={14} /> Done
                </>
              ) : null}
            </span>
            <span className="move-text">{c.text}</span>
            {c.fact && <span className="move-fact">{c.fact}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
