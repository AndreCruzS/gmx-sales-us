"use client";

// The fourth block under the cards. It is not an item: it reads the dealer's
// tasks. Before the cards are done it only says when it will ask; once the
// dealer is opened it shows the next booked step, or says there is none and
// opens the app's own to-do form with the dealer filled in.

import { useState } from "react";
import { DealerItemForm } from "@/components/dealer-item-form";
import { displayAccountName } from "@/lib/format";
import { dealerProgress, nextStepLabel } from "@/lib/openings/view";
import type { BoardDealer } from "@/lib/openings/types";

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
  const opened = dealerProgress(dealer).state === "Opened";

  return (
    <section className="op-next">
      <h3 className="op-next-title">Next step</h3>
      {!opened ? (
        <p className="op-next-quiet">Asked for when the three cards are done.</p>
      ) : dealer.next_step ? (
        <p className="op-next-step">{nextStepLabel(dealer.next_step, now)}</p>
      ) : adding ? (
        <DealerItemForm
          accountId={dealer.account_id}
          accountName={displayAccountName(dealer.account_name)}
          onDone={() => setAdding(false)}
          onSaved={() => onAdded?.()}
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
