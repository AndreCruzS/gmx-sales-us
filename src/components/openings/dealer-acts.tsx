"use client";

// THE PANELS A DEALER'S WORK IS DONE IN, opened over whichever page asked: the
// rep's Home (dealer-row.tsx) and the dealer's own page. Nobody is sent away to
// act (Andre, 2026-12-29).

import { useState, type ReactNode } from "react";
import { DealForm } from "@/components/deal-form";
import { DealerItemForm } from "@/components/dealer-item-form";
import { OrderPanel, StockPanel } from "@/components/dealer-records";
import { PlanVisit } from "@/components/plan-visit";
import { SidePanel } from "@/components/side-panel";
import { displayAccountName } from "@/lib/format";
import type { Booked } from "@/lib/openings/next-up";
import type { PlayAct } from "@/lib/openings/plays";

export function useDealerActs({
  dealer,
  onBooked,
  onQuoted,
  onRecorded,
}: {
  dealer: { id: string; name: string };
  /** A visit or a next step was booked. */
  onBooked: (item: Booked) => void;
  onQuoted: () => void;
  /** An order or a look at the stock was written down. */
  onRecorded: () => void;
}): { act: (act: PlayAct) => void; panels: ReactNode } {
  const [open, setOpen] = useState<PlayAct | null>(null);
  const close = () => setOpen(null);
  const name = displayAccountName(dealer.name);

  let panels: ReactNode = null;
  if (open === null) panels = null;
  else if ("order" in open) panels = <OrderPanel dealer={dealer} onClose={close} onSaved={onRecorded} />;
  else if ("stock" in open) panels = <StockPanel dealer={dealer} onClose={close} onSaved={onRecorded} />;
  else if ("quote" in open) {
    panels = (
      <SidePanel wide title="Create a quote" crumb={name} onClose={close}>
        <DealForm
          accountId={dealer.id}
          stage="QUOTE"
          onSaved={() => {
            close();
            onQuoted();
          }}
        />
      </SidePanel>
    );
  } else if ("visit" in open) {
    panels = (
      <PlanVisit
        account={{ id: dealer.id, name: dealer.name }}
        objective={open.visit}
        onClose={close}
        onPlanned={(v) => {
          onBooked({
            id: v.id,
            action: v.action,
            due_date: v.due_date,
            due_time: v.due_time,
            account_id: v.account_id,
            completed_at: null,
            owner_id: null,
            kind: "VISIT",
          });
          close();
        }}
      />
    );
  } else {
    panels = (
      <SidePanel title="Add a next step" crumb={name} onClose={close}>
        <DealerItemForm
          accountId={dealer.id}
          accountName={name}
          words={open.nextStep}
          onDone={close}
          onSaved={(item) =>
            onBooked({
              id: item.id,
              action: item.action,
              due_date: item.due_date,
              due_time: null,
              account_id: item.account_id,
              completed_at: null,
              owner_id: item.owner_id,
            })
          }
        />
      </SidePanel>
    );
  }
  return { act: setOpen, panels };
}
