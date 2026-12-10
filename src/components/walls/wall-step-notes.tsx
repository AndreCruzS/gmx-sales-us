"use client";

// A STEP'S NOTES (Alex Mattos, 10 Dec 2026). Design & Rendering had nowhere to
// write an observation that stays, so it was being written as a comment — which
// stays, and which nobody can change. A step keeps one note: whoever has the
// step writes and changes it, everybody else reads it, and it says who changed
// it last and when. Comments stay what they are: the conversation.
//
// It is saved with a button, not on leaving the field: what is on screen after
// "Save notes" is what is kept.

import { useState } from "react";
import { setStepNote } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import type { WallStep } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

export function WallStepNotes({
  wallId,
  step,
  canWrite,
  onChanged,
}: {
  wallId: string;
  step: WallStep;
  /** Has the step, on a project that still takes changes. */
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const { people } = useWallShell();
  const kept = step.notes ?? "";
  const [text, setText] = useState(kept);
  // The note changed underneath (saved here, or by somebody else and re-read): start from it.
  const [from, setFrom] = useState(kept);
  if (from !== kept) {
    setFrom(kept);
    setText(kept);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = text.trim() !== kept.trim();

  if (!canWrite && !kept) return null;

  async function save() {
    if (busy || !dirty) return;
    setBusy(true);
    setError(null);
    try {
      await setStepNote(wallId, step.step_no, text);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The notes were not saved");
    } finally {
      setBusy(false);
    }
  }

  const who = step.notes_by ? personName(step.notes_by, people) : null;
  const stamp = kept && step.notes_at ? `Last changed ${shortDate(step.notes_at)}${who ? ` by ${who}` : ""}` : null;

  return (
    <section className="dw-own dw-step-notes" aria-label="Notes of this step">
      {canWrite ? (
        <>
          <label className="dw-field">
            <span className="dw-label">Notes</span>
            <textarea
              className="field dw-notes"
              value={text}
              maxLength={4000}
              placeholder="What the next person needs to know about this step"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="dw-step-notes-do">
            <button type="button" className="dw-upload-btn" disabled={busy || !dirty} onClick={() => void save()}>
              {busy ? "Saving…" : "Save notes"}
            </button>
            {dirty && !busy && (
              <button type="button" className="dw-link" onClick={() => setText(kept)}>
                Undo
              </button>
            )}
            <span className="t-hint">{dirty ? "Not saved yet." : (stamp ?? "Nothing written yet.")}</span>
          </div>
        </>
      ) : (
        <>
          <h3 className="dw-label">Notes</h3>
          <p className="dw-notes-read">{kept}</p>
          {stamp && <p className="t-hint">{stamp}</p>}
        </>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
