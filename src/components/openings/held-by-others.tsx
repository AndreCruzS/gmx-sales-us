"use client";

// WHAT IS OWED TO A DEALER AND IS WITH SOMEBODY ELSE, for its rep while the
// dealer is in Connect (Andre, 2026-12-31). Past it the checklists say so on
// their own steps. Only read: whoever has it checks it off. Nothing when there
// is none, or for whoever may write them all and so has them in the list above.

import { useEffect, useState } from "react";
import { heldBy, howToCheck, type DevAction } from "@/lib/openings/checklist";
import { fetchHeldByOthers } from "@/lib/openings/checklist-data";
import { whenLabel } from "@/lib/openings/next-up";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function HeldByOthers({ dealerId, today }: { dealerId: string; /** YYYY-MM-DD, the reader's own day. */ today: string }) {
  const [items, setItems] = useState<readonly DevAction[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    fetchHeldByOthers(getSupabaseBrowserClient(), dealerId).then(
      (list) => {
        if (gone) return;
        setItems(list);
        setFailed(false);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [dealerId]);
  // Not said as "none": there may be some.
  if (failed) return <p className="t-sub">What others have to deliver here needs a signal.</p>;
  if (items.length === 0) return null;
  return (
    <div className="booked">
      <h3 className="drow-booked-title">With others</h3>
      <p className="t-sub">{howToCheck(items, "")}</p>
      <ul>
        {items.map((a) => {
          const when = whenLabel({ action: a.action, date: a.due_date, time: a.due_time ?? null }, today);
          return (
            <li key={a.id}>
              <span className="booked-what">{a.action}</span>
              <span className="held-by">{`With ${heldBy(a)}`}</span>
              <span className="drow-when" data-tone={when.tone}>
                {when.text}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
