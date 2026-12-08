"use client";

// One dealer: its name (to the account), when the cards started, how far
// along it is, the three cards and the next step. A page may hang something
// under it (Give to…, for a dealer with no rep yet).

import Link from "next/link";
import type { ReactNode } from "react";
import { displayAccountName } from "@/lib/format";
import { cardsOf, dealerProgress, startLabel } from "@/lib/openings/view";
import type { BoardDealer } from "@/lib/openings/types";
import { NextStepBlock } from "./next-step-block";
import { OpeningCard } from "./opening-card";

export function OpeningColumn({
  dealer,
  now,
  disabled,
  onToggle,
  onNextStepAdded,
  footer,
}: {
  dealer: BoardDealer;
  now: Date;
  disabled: boolean;
  onToggle: (itemId: string, done: boolean) => void;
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
        <span className="op-eyebrow">
          {startLabel(dealer, now)} · {progress.state} · {progress.done} of {progress.total} checks
        </span>
      </header>
      {cardsOf(dealer, now).map((card) => (
        <OpeningCard key={card.key} card={card} now={now} disabled={disabled} onToggle={onToggle} />
      ))}
      <NextStepBlock dealer={dealer} now={now} onAdded={onNextStepAdded} />
      {footer && <div className="op-col-foot">{footer}</div>}
    </article>
  );
}
