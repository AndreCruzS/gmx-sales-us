"use client";

// "Give to…": an admin or a manager hands a dealer with no rep to a rep.
// "Move to…": the same on a rep's board, to another rep; the current owner is
// not among the choices. The opening's open tasks follow it; the page reads
// the board again, and a moved dealer leaves that rep's board.

import { useState } from "react";
import { ChipSelect, type ChipOption } from "@/components/chip-select";
import { assignOpening } from "@/lib/openings/data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function GiveTo({
  openingId,
  reps,
  ownerId = null,
  onDone,
}: {
  openingId: string;
  /** Active reps: id is the membership id. */
  reps: readonly ChipOption[];
  /** The rep the dealer is with now: the control reads as a move, without them. */
  ownerId?: string | null;
  onDone: () => void;
}) {
  const move = ownerId !== null;
  const choices = move ? reps.filter((r) => r.id !== ownerId) : reps;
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
      setError(
        e instanceof Error
          ? e.message
          : move
            ? "The dealer could not be moved to that rep"
            : "The dealer could not be given to that rep",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ChipSelect
        label={move ? "Move to another rep" : "Give to a rep"}
        allLabel={move ? "Move to…" : "Give to…"}
        value=""
        options={choices}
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
