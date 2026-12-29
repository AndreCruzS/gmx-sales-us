"use client";

// The fourth block under the cards. It is not an item: it reads the dealer's
// tasks. Before the cards are done it only says when it will ask; once the
// dealer is opened it shows the next booked step, or says there is none and
// opens the app's own to-do form with the dealer filled in.
//
// THE FORM SAVES THROUGH THE OUTBOX, so the board read right after it may not
// have the row yet. The step just written is kept here and shown until the
// board brings one of its own; a board without one does not erase it while
// this block is on screen.

import { useState } from "react";
import { DealerItemForm } from "@/components/dealer-item-form";
import { displayAccountName } from "@/lib/format";
import { dealerProgress, nextStepFromItem, nextStepLabel } from "@/lib/openings/view";
import type { BoardDealer, NextStep } from "@/lib/openings/types";

export function NextStepBlock({
  dealer,
  now,
  onAdded,
}: {
  dealer: BoardDealer;
  now: Date;
  /** A next step was written: the page reads the board again. */
  onAdded?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState<NextStep | null>(null);
  const opened = dealerProgress(dealer).state === "Connected";
  const step = dealer.next_step ?? justAdded;

  return (
    <section className="op-next">
      <h3 className="op-next-title">Next step</h3>
      {!opened ? (
        <p className="op-next-quiet">Asked for when the three cards are done.</p>
      ) : step ? (
        <p className="op-next-step">{nextStepLabel(step, now)}</p>
      ) : adding ? (
        <DealerItemForm
          accountId={dealer.account_id}
          accountName={displayAccountName(dealer.account_name)}
          onDone={() => setAdding(false)}
          onSaved={(item) => {
            setJustAdded(nextStepFromItem(item, dealer.account_id, new Date()));
            onAdded?.();
          }}
        />
      ) : (
        <>
          <p className="op-next-missing">No next step</p>
          <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
            Add a next step
          </button>
        </>
      )}
    </section>
  );
}
