"use client";

// One dealer: its name (to the account), when the cards started, how far
// along it is, the three cards and the next step. A page may hang something
// under it (Give to…, for a dealer with no rep yet).

import Link from "next/link";
import type { ReactNode } from "react";
import { displayAccountName } from "@/lib/format";
import { cardsOf, columnLine, dealerProgress } from "@/lib/openings/view";
import type { BoardDealer } from "@/lib/openings/types";
import type { SaveDate } from "./item-date";
import { NextStepBlock } from "./next-step-block";
import { OpeningCard } from "./opening-card";
import type { HelpActions } from "./help-ask";
import type { SaveName } from "./opening-item";

export function OpeningColumn({
  dealer,
  now,
  disabled,
  onToggle,
  onSetDate,
  onName,
  help,
  onNextStepAdded,
  footer,
}: {
  dealer: BoardDealer;
  now: Date;
  disabled: boolean;
  onToggle: (itemId: string, done: boolean) => void;
  onSetDate?: SaveDate;
  onName?: SaveName;
  help?: HelpActions;
  onNextStepAdded?: () => void;
  footer?: ReactNode;
}) {
  const progress = dealerProgress(dealer);
  return (
    <article className="op-col" aria-label={displayAccountName(dealer.account_name)}>
      <header className="op-col-head">
        <Link href={`/accounts/${dealer.account_id}`} className="op-col-name">
          {displayAccountName(dealer.account_name)}
        </Link>
        <div className="op-progress">
          <div className="op-bar op-bar-lg" aria-hidden="true">
            <span style={{ width: `${progress.pct}%` }} />
          </div>
          <span className="op-fig">{progress.pct}%</span>
        </div>
        <span className="op-eyebrow">{columnLine(dealer, now)}</span>
      </header>
      {cardsOf(dealer, now).map((card) => (
        <OpeningCard
          key={card.key}
          card={card}
          dealer={dealer}
          now={now}
          disabled={disabled}
          onToggle={onToggle}
          onSetDate={onSetDate}
          onName={onName}
          help={help}
        />
      ))}
      <NextStepBlock dealer={dealer} now={now} onAdded={onNextStepAdded} />
      {footer && <div className="op-col-foot">{footer}</div>}
    </article>
  );
}
