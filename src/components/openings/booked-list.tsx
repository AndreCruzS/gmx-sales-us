"use client";

// WHAT IS BOOKED WITH A DEALER, in a list of its own. It used to stand among the
// cards of "What to do next", where a step the rep wrote pushed the stage's own
// aside (meeting of 2026-12-30). A to-do is checked off here; a visit is
// reported, and what is on the agenda can be cancelled.

import Link from "next/link";
import { useState } from "react";
import { CancelEvent, mayCancel } from "@/components/cancel-event";
import { whenLabel, type Booked } from "@/lib/openings/next-up";
import { getOfflineLayer } from "@/lib/offline";
import { writeNow } from "@/lib/offline/write-now";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

async function checkOff(id: string): Promise<void> {
  if (!navigator.onLine) throw new Error("Checking it off needs a signal. Try again when you are back online.");
  const { sync } = getOfflineLayer();
  // One written a moment ago may still be on its way.
  await sync.drain().catch(() => undefined);
  const { data, error } = await getSupabaseBrowserClient().from("next_actions").select("updated_at").eq("id", id).maybeSingle();
  if (error || !data) throw new Error("It was not saved. Try again in a moment.");
  await writeNow("next_action", { id, completed_at: new Date().toISOString() }, data.updated_at);
  await sync.pull().catch(() => undefined);
}

export function BookedList({
  booked,
  today,
  disabled = false,
  mine,
  onChanged,
}: {
  booked: readonly Booked[];
  /** YYYY-MM-DD, the reader's own day. */
  today: string;
  disabled?: boolean;
  /** Read by its rep: the visits are theirs to report. */
  mine: boolean;
  /** One was done or cancelled. Absent, the list is only read. */
  onChanged?: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (booked.length === 0) return null;
  return (
    <div className="booked">
      <h3 className="drow-booked-title">Next steps</h3>
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <ul>
        {booked.map((b) => {
          const when = whenLabel({ action: b.action, date: b.due_date, time: b.due_time ?? null }, today);
          const visit = b.kind === "VISIT" || (!b.kind && !!b.objective);
          // One still to come has nothing to tell.
          const report = visit && mine && b.account_id !== null && b.due_date <= today;
          return (
            <li key={b.id}>
              {visit ? (
                <span className="booked-what">{b.action}</span>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    checked={busy === b.id}
                    disabled={disabled || busy !== null || !onChanged}
                    onChange={() => {
                      setBusy(b.id);
                      setError(null);
                      checkOff(b.id).then(
                        () => {
                          setBusy(null);
                          onChanged?.();
                        },
                        (e: unknown) => {
                          setBusy(null);
                          setError(e instanceof Error ? e.message : "It was not saved. Try again.");
                        },
                      );
                    }}
                  />
                  <span className="booked-what">{b.action}</span>
                </label>
              )}
              <span className="drow-when" data-tone={when.tone}>
                {when.text}
              </span>
              {onChanged && !disabled && (report || (b.kind && mayCancel(b))) && (
                <span className="booked-acts">
                  {report && (
                    <Link href={`/say?visit=${b.id}&account=${b.account_id}`} className="btn-secondary act-btn">
                      Say how it went
                    </Link>
                  )}
                  {b.kind && mayCancel(b) && <CancelEvent event={{ id: b.id, kind: b.kind }} onCancelled={onChanged} />}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
