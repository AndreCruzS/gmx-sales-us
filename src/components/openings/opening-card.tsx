"use client";

// One of a dealer's three cards: its title (with the stroke while it is the
// card in force), the count, a bar, the status word, then one box per item.
// Under a ticked item, who or what ticked it; under an open one, its task,
// and (for whoever may tick, online, on an opening with a rep) a quiet "Set a
// date" or "Change date". Every word and number comes from the view model.

import { canDate, originLabel, taskLabel, type CardView } from "@/lib/openings/view";
import type { BoardDealer } from "@/lib/openings/types";
import { ItemDate, type SaveDate } from "./item-date";

export function OpeningCard({
  card,
  dealer,
  now,
  disabled,
  onToggle,
  onSetDate,
}: {
  card: CardView;
  dealer: BoardDealer;
  now: Date;
  /** The boxes cannot be ticked: offline, or the viewer may not tick this rep's cards. No dates either. */
  disabled: boolean;
  onToggle: (itemId: string, done: boolean) => void;
  /** Give an open item a day; absent, the card offers no dates. */
  onSetDate?: SaveDate;
}) {
  return (
    <section className="op-card" data-current={card.current || undefined}>
      <div className="op-card-head">
        <h3 className="op-card-title">
          <span className={card.current ? "hl" : undefined}>{card.title}</span>
        </h3>
        <span className="op-fig">
          {card.done}/{card.total}
        </span>
      </div>
      <div className="op-bar" data-late={card.late || undefined} aria-hidden="true">
        <span style={{ width: `${card.pct}%` }} />
      </div>
      <span
        className="op-status"
        data-late={card.late || undefined}
        data-done={card.complete || undefined}
      >
        {card.status}
      </span>
      <ul className="op-items">
        {card.items.map((item) => {
          const done = item.done;
          const task = !done && item.task ? taskLabel(item.task, now) : null;
          const note = done ? originLabel(item, now) : task?.text ?? "";
          return (
            <li key={item.id} className="op-item">
              <label className="op-check">
                <input
                  type="checkbox"
                  checked={done}
                  disabled={disabled}
                  onChange={(e) => onToggle(item.id, e.target.checked)}
                />
                <span className="op-check-text">
                  <span className="op-check-label" data-done={done || undefined}>
                    {item.label}
                  </span>
                  {note && (
                    <span
                      className="op-note"
                      data-task={task ? true : undefined}
                      data-late={task?.late || undefined}
                    >
                      {note}
                    </span>
                  )}
                </span>
              </label>
              {onSetDate && !disabled && canDate(item, dealer) && (
                <ItemDate item={item} now={now} onSave={onSetDate} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
