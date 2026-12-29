"use client";

// "Need help" inside a step: the button, the short form, and afterwards what
// came of it — who has it, or the answer.

import { useState } from "react";
import { agoLabel, firstName, helpReasons, isWaiting, reasonLabel, type HelpReason } from "@/lib/openings/help";
import type { BoardItem } from "@/lib/openings/types";

export interface HelpActions {
  /** Both resolve with the refusal, or null once saved and read again. */
  ask: (itemId: string, reason: HelpReason, note: string) => Promise<string | null>;
  withdraw: (helpId: string) => Promise<string | null>;
}

export function HelpAsk({
  item,
  now,
  disabled,
  actions,
}: {
  item: BoardItem;
  now: Date;
  disabled: boolean;
  /** Absent: the reader only sees what was asked. */
  actions?: HelpActions;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<HelpReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { help } = item;
  const waiting = isWaiting(item);

  async function run(act: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const refused = await act();
    setBusy(false);
    if (refused !== null) setError(refused);
    else {
      setOpen(false);
      setReason(null);
      setNote("");
    }
  }

  const alert = error && (
    <p className="op-alert" role="alert">
      {error}
    </p>
  );

  if (waiting && help) {
    const who = firstName(help.taken_by_name);
    return (
      <div className="op-help" data-open>
        <p className="op-help-head">{who ? `${who} is on it` : "Help asked"}</p>
        <p>
          {reasonLabel(help.reason)}
          {help.note ? `: “${help.note}”` : ""}
        </p>
        <p className="op-help-quiet">
          Asked {agoLabel(help.asked_at, now)}. This step does not count as late while you wait.
        </p>
        {actions && !disabled && (
          <button type="button" className="t-action op-help-link" disabled={busy} onClick={() => void run(() => actions.withdraw(help.id))}>
            I don&rsquo;t need it any more
          </button>
        )}
        {alert}
      </div>
    );
  }

  return (
    <>
      {help?.answer && (
        <div className="op-help">
          <p className="op-help-head">{`${firstName(help.answered_by_name) || "The office"} answered`}</p>
          <p>{help.answer}</p>
        </div>
      )}
      {actions && !disabled && item.done_at === null && !open && (
        <button type="button" className="btn-primary act-btn" onClick={() => setOpen(true)}>
          {help?.answer ? "Still stuck? Ask again" : "Stuck? Need help"}
        </button>
      )}
      {open && actions && (
        <form
          className="op-help-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason) setError("Pick what is stopping you");
            else if (reason === "OTHER" && !note.trim()) setError("Say what you need");
            else void run(() => actions.ask(item.id, reason, note));
          }}
        >
          <fieldset disabled={busy}>
            <legend>What is stopping you?</legend>
            {helpReasons(item.card).map((r) => (
              <label key={r.key}>
                <input type="radio" name={`help-${item.id}`} checked={reason === r.key} onChange={() => setReason(r.key)} />
                {r.label}
              </label>
            ))}
          </fieldset>
          <textarea
            className="field"
            rows={2}
            maxLength={1000}
            aria-label="What you need"
            placeholder={reason === "OTHER" ? "What do you need?" : "Anything else they should know (optional)"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {alert}
          <div className="op-help-actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Sending…" : "Ask for help"}
            </button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );
}
