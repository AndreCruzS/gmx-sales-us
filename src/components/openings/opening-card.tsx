"use client";

// One of a dealer's three cards: which step it is, its title (with the stroke
// while it is the card in force), the count, a dot a check, the status word,
// its checks (opening-item.tsx) and what was said about it (card-comments.tsx). Every word and number comes from the view model.

import type { CardView } from "@/lib/openings/view";
import type { NoteCard } from "@/lib/domain/schemas";
import type { BoardDealer, CardKey } from "@/lib/openings/types";
import type { SaveDate } from "./item-date";
import type { HelpActions } from "./help-ask";
import { CardComments } from "./card-comments";
import { OpeningItem, type SaveName } from "./opening-item";
import { StepDots } from "./stage-track";

const NOTE_CARD: Record<CardKey, NoteCard> = { DEALER: "dealer", DISTRIBUTOR: "distributor", MARKETING: "marketing" };

export function OpeningCard({
  card,
  dealer,
  now,
  disabled,
  pending = false,
  onToggle,
  onSetDate,
  onName,
  help,
}: {
  card: CardView;
  dealer: BoardDealer;
  now: Date;
  /** The boxes cannot be ticked: offline, or the viewer may not tick this rep's cards. No dates either. */
  disabled: boolean;
  /** What is unticked has no deadline: no task line, nothing late. */
  pending?: boolean;
  onToggle: (itemId: string, done: boolean) => void;
  /** Give an open item a day; absent, the card offers no dates. */
  onSetDate?: SaveDate;
  /** Name the person a step asks for. */
  onName?: SaveName;
  help?: HelpActions;
}) {
  return (
    <section className="op-card" data-current={card.current || undefined}>
      <span className="op-card-step">{card.step}</span>
      <div className="op-card-head">
        <h3 className="op-card-title">
          <span className={card.current ? "hl" : undefined}>{card.title}</span>
        </h3>
        <span className="op-fig">
          {card.done}/{card.total}
        </span>
      </div>
      <StepDots done={card.items.map((i) => i.done)} late={card.late} />
      <span
        className="op-status"
        data-late={card.late || undefined}
        data-done={card.complete || undefined}
      >
        {card.status}
      </span>
      <ul className="op-items">
        {card.items.map((item) => (
          <OpeningItem
            key={item.id}
            item={item}
            dealer={dealer}
            now={now}
            disabled={disabled}
            pending={pending}
            onToggle={onToggle}
            onSetDate={onSetDate}
            onName={onName}
            help={help}
          />
        ))}
      </ul>
      <CardComments card={NOTE_CARD[card.key]} title={card.title} />
    </section>
  );
}
