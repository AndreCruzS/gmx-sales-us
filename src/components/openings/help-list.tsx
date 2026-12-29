"use client";

// THE DESK'S SIDE of a help request, at the top of Reps: who is stuck, where,
// on what. Take it (the rep then reads your name on the step) or answer it.

import Link from "next/link";
import { useState } from "react";
import { displayAccountName } from "@/lib/format";
import { agoLabel, firstName, reasonLabel, type OpenHelp } from "@/lib/openings/help";

export function HelpList({
  requests,
  now,
  me,
  onTake,
  onAnswer,
}: {
  requests: readonly OpenHelp[];
  now: Date;
  me: string | null;
  /** Both resolve with the refusal, or null once saved. */
  onTake: (id: string) => Promise<string | null>;
  onAnswer: (id: string, answer: string) => Promise<string | null>;
}) {
  return (
    <ul className="help-list">
      {requests.map((h) => (
        <HelpRow key={h.id} help={h} now={now} mine={h.taken_by !== null && h.taken_by === me} onTake={onTake} onAnswer={onAnswer} />
      ))}
    </ul>
  );
}

function HelpRow({
  help: h,
  now,
  mine,
  onTake,
  onAnswer,
}: {
  help: OpenHelp;
  now: Date;
  mine: boolean;
  onTake: (id: string) => Promise<string | null>;
  onAnswer: (id: string, answer: string) => Promise<string | null>;
}) {
  const [writing, setWriting] = useState(false);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const late = Date.parse(h.answer_due) < now.getTime();
  const rep = firstName(h.asked_by_name) || "A rep";

  async function run(act: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const refused = await act();
    setBusy(false);
    if (refused !== null) setError(refused);
  }

  return (
    <li className="help-row">
      <div className="help-row-what">
        <Link href={`/accounts/${h.account_id}`} className="help-row-dealer">
          {displayAccountName(h.account_name)}
        </Link>
        <p className="help-row-step">{h.step}</p>
      </div>
      <div className="help-row-why">
        <p>
          <strong>{rep}:</strong> {reasonLabel(h.reason)}
          {h.note ? `. “${h.note}”` : ""}
        </p>
        <p className="help-row-when" data-late={late || undefined}>
          Asked {agoLabel(h.asked_at, now)}
          {h.taken_by_name ? ` · ${mine ? "With you" : `With ${firstName(h.taken_by_name)}`}` : " · Nobody has it yet"}
        </p>
      </div>
      {!writing && (
        <div className="help-row-acts">
          <button type="button" className="btn-primary" onClick={() => setWriting(true)}>
            Answer
          </button>
          {!mine && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(() => onTake(h.id))}>
              {h.taken_by ? "Take it over" : "I'll take it"}
            </button>
          )}
        </div>
      )}
      {writing && (
        <form
          className="help-row-answer"
          onSubmit={(e) => {
            e.preventDefault();
            if (!answer.trim()) setError("Write the answer");
            else void run(() => onAnswer(h.id, answer));
          }}
        >
          <textarea
            autoFocus
            className="field"
            rows={3}
            maxLength={2000}
            aria-label={`Answer to ${rep}`}
            placeholder={`What should ${rep} do next?`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <div className="help-row-acts">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Sending…" : "Send the answer"}
            </button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => setWriting(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="op-alert help-row-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
