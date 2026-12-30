"use client";

// CANCEL WHAT IS ON THE AGENDA: a visit, a call or a meeting that will not
// happen is deleted, here and, on its next pass, in Google Calendar (Andre,
// 2026-12-30). It cannot be brought back, so it asks once. Who may, and what
// may not go, is the database's to say (cancel_event).

import { useState } from "react";
import { isAgendaKind } from "@/lib/domain/commitments";
import { getOfflineLayer } from "@/lib/offline";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface Cancellable {
  id: string;
  kind?: string | null;
}

/** On the agenda, and so cancelled; a to-do is checked off instead. */
export function mayCancel(e: Cancellable): boolean {
  return isAgendaKind(e.kind);
}

const WORD: Record<string, string> = { CALL: "call", MEETING: "meeting" };

async function cancel(id: string): Promise<void> {
  if (!navigator.onLine) throw new Error("Cancelling needs a signal. Try again when you are back online.");
  const { sync } = getOfflineLayer();
  // One planned a moment ago may still be on its way.
  await sync.drain().catch(() => undefined);
  const { error } = await getSupabaseBrowserClient().rpc("cancel_event", { p_id: id });
  if (error) throw new Error(error.message);
  await sync.pull().catch(() => undefined);
}

export function CancelEvent({ event, onCancelled }: { event: Cancellable; onCancelled: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const word = WORD[event.kind ?? ""] ?? "visit";

  if (!asking) {
    return (
      <button type="button" className="btn-quiet shrink-0" aria-label={`Cancel this ${word}`} onClick={() => setAsking(true)}>
        Cancel
      </button>
    );
  }
  return (
    <div className="cancel-ask" role="group" aria-label={`Cancel this ${word}`}>
      <p>
        <strong>Cancel this {word}?</strong> It is deleted, from Google Calendar too, and cannot be brought back.
      </p>
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <div>
        <button
          type="button"
          className="btn-primary act-btn"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            cancel(event.id).then(onCancelled, (e: unknown) => {
              setBusy(false);
              setError(e instanceof Error ? e.message : "It was not cancelled. Try again.");
            });
          }}
        >
          {busy ? "Cancelling…" : `Yes, cancel the ${word}`}
        </button>
        <button type="button" className="btn-secondary act-btn" disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </button>
      </div>
    </div>
  );
}
