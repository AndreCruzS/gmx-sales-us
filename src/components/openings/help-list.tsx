"use client";

// THE DESK'S SIDE of a help request, at the top of Reps: who is stuck, where,
// on what. Take it (the rep then reads your name on the step) or answer it.
// More than one is a carousel, one at a time under how many there are (Andre,
// 2026-12-30), so that the page below stays where it is.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRightIcon } from "@/components/icons";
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
  const strip = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  // What a colleague already took goes last.
  const theirs = (h: OpenHelp) => h.taken_by !== null && h.taken_by !== me;
  const list = [...requests.filter((h) => !theirs(h)), ...requests.filter(theirs)];
  const many = list.length > 1;
  const measure = useCallback(() => {
    const el = strip.current;
    if (!el || el.children.length === 0) return;
    const left = el.getBoundingClientRect().left;
    const gaps = [...el.children].map((c) => Math.abs(c.getBoundingClientRect().left - left));
    // At the end the last one may not reach the edge.
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setAt(end && el.scrollLeft > 0 ? gaps.length - 1 : gaps.indexOf(Math.min(...gaps)));
  }, []);
  // One answered leaves the list: the place is read again.
  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [measure, list.length]);
  const go = (to: number) => {
    const el = strip.current;
    const card = el?.children[to];
    if (!el || !card) return;
    el.scrollTo({ left: el.scrollLeft + card.getBoundingClientRect().left - el.getBoundingClientRect().left, behavior: "smooth" });
  };
  const here = Math.min(at, list.length - 1);
  return (
    <>
      <div className="help-head" hidden={!many}>
        <h2>
          {list.length} <span>help requests</span>
        </h2>
        <span className="help-at" aria-live="polite">{`${here + 1} of ${list.length}`}</span>
        <div className="next-moves-arrows">
          <button type="button" aria-label="The one before" disabled={here === 0} onClick={() => go(here - 1)}>
            <ChevronRightIcon size={18} />
          </button>
          <button type="button" aria-label="The next one" disabled={here === list.length - 1} onClick={() => go(here + 1)}>
            <ChevronRightIcon size={18} />
          </button>
        </div>
      </div>
      <ul className="help-list" data-many={many || undefined} ref={strip} onScroll={measure}>
        {list.map((h) => (
          <HelpRow key={h.id} help={h} now={now} mine={h.taken_by !== null && h.taken_by === me} onTake={onTake} onAnswer={onAnswer} />
        ))}
      </ul>
    </>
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
    <li className="help-row" data-taken={(h.taken_by !== null && !mine) || undefined}>
      <div className="help-row-what">
        <p className="help-row-who">{mine ? `${rep} is waiting for you` : `${rep} needs help`}</p>
        <Link href={`/accounts/${h.account_id}`} className="help-row-dealer">
          {displayAccountName(h.account_name)}
        </Link>
        <p className="help-row-step">{h.step}</p>
      </div>
      <div className="help-row-why">
        <p>
          <strong>{reasonLabel(h.reason)}</strong>
        </p>
        {h.note && <p>{`“${h.note}”`}</p>}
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
