"use client";

// "Give to…": an admin hands a dealer with no rep (or another rep's dealer)
// to a rep. The opening's open tasks follow it; the page reads the board again.

import { useState } from "react";
import { ChipSelect, type ChipOption } from "@/components/chip-select";
import { assignOpening } from "@/lib/openings/data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function GiveTo({
  openingId,
  reps,
  onDone,
}: {
  openingId: string;
  /** Active reps: id is the membership id. */
  reps: readonly ChipOption[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function give(ownerId: string) {
    if (!ownerId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await assignOpening(getSupabaseBrowserClient(), openingId, ownerId);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The dealer could not be given to that rep");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ChipSelect
        label="Give to a rep"
        allLabel="Give to…"
        value=""
        options={reps}
        disabled={busy}
        onChange={(id) => void give(id)}
      />
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
