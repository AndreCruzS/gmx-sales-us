"use client";

// ONE CHECK. The box says it is done; the words open what it asks for: what to
// write and to whom, or, for the two people a dealer must have, the place to
// name them (Andre, 2026-12-29: "não pode ser só um checklist, tem que ter a
// possibilidade de inserir alguém"). Naming the person is what ticks the box.

import { useEffect, useId, useState } from "react";
import { ChevronDownIcon } from "@/components/icons";
import { stepGuide } from "@/lib/openings/guide";
import type { PersonInput } from "@/lib/openings/data";
import type { BoardDealer } from "@/lib/openings/types";
import { canDate, namesPerson, originLabel, personLabel, taskLabel, type ItemView } from "@/lib/openings/view";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { firstName, isWaiting, waitingLabel } from "@/lib/openings/help";
import { HelpAsk, type HelpActions } from "./help-ask";
import { ItemDate, type SaveDate } from "./item-date";

/** Saves the person a step names; the refusal as the database worded it, or null. */
export type SaveName = (itemId: string, person: PersonInput) => Promise<string | null>;

interface Person {
  id: string;
  name: string;
  job_title: string | null;
  email: string | null;
  influence_level: string | null;
  is_champion: boolean;
}

/** The dealer's people, read when a step that needs them is open. */
function usePeople(accountId: string, on: boolean): Person[] | null {
  const [people, setPeople] = useState<Person[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    void (async () => {
      const { data } = await getSupabaseBrowserClient()
        .from("contacts")
        .select("id, name, job_title, email, influence_level, is_champion")
        .eq("account_id", accountId)
        .order("name");
      if (!gone) setPeople((data as Person[] | null) ?? []);
    })().catch(() => {
      if (!gone) setPeople([]);
    });
    return () => {
      gone = true;
    };
  }, [accountId, on]);
  return people;
}

export function OpeningItem({
  item,
  dealer,
  now,
  disabled,
  pending = false,
  onToggle,
  onSetDate,
  onName,
  help,
}: {
  item: ItemView;
  dealer: BoardDealer;
  now: Date;
  disabled: boolean;
  /** No deadline is read on it (opening-card.tsx). */
  pending?: boolean;
  onToggle: (itemId: string, done: boolean) => void;
  onSetDate?: SaveDate;
  onName?: SaveName;
  /** Ask for help on a step; absent for whoever answers it. */
  help?: HelpActions;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const { done } = item;
  const guide = stepGuide(item.step_key);
  const names = namesPerson(item);
  const people = usePeople(dealer.account_id, open && (names || guide?.to !== undefined));
  const task = !done && !pending && item.task ? taskLabel(item.task, now) : null;
  const note = done ? originLabel(item, now) : (task?.text ?? "");
  const person = done ? personLabel(item) : null;
  const to = guide?.to
    ? (people?.find((p) => (guide.to === "LEGEND" ? p.is_champion : p.influence_level === "DECISION_MAKER")) ?? null)
    : null;

  return (
    <li className="op-item" data-open={open || undefined}>
      <div className="op-check">
        <input
          type="checkbox"
          aria-label={item.label}
          checked={done}
          disabled={disabled}
          onChange={(e) => {
            // Somebody has to be named before this one is done.
            if (e.target.checked && names) setOpen(true);
            else onToggle(item.id, e.target.checked);
          }}
        />
        <button type="button" className="op-check-text" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
          <span className="op-check-label" data-done={done || undefined}>
            {item.label}
          </span>
          {person && <span className="op-person">{person}</span>}
          {isWaiting(item) ? (
            <span className="op-waiting">{waitingLabel(item.help!)}</span>
          ) : (
            !done && item.help?.answer && (
              <span className="op-waiting">{`${firstName(item.help.answered_by_name) || "The office"} answered`}</span>
            )
          )}
          {note && !isWaiting(item) && (
            <span className="op-note" data-task={task ? true : undefined} data-late={task?.late || undefined}>
              {note}
            </span>
          )}
          {/* Inside the button: the arrow opens the step too (Andre, 2026-12-30). */}
          <ChevronDownIcon size={16} />
        </button>
      </div>

      {open && (
        <div className="op-item-panel" id={panel}>
          {guide && (
            <div className="op-guide">
              <p>{guide.text}</p>
              {guide.points && (
                <ol>
                  {guide.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ol>
              )}
              {guide.to && people !== null && (
                <p className="op-guide-to">
                  {to ? (
                    <>
                      To <strong>{to.name}</strong>
                      {to.email ? (
                        <>
                          {" · "}
                          <a href={`mailto:${to.email}`}>{to.email}</a>
                        </>
                      ) : (
                        " · no e-mail on file yet"
                      )}
                    </>
                  ) : guide.to === "LEGEND" ? (
                    "Identify the legend first, to know who this goes to."
                  ) : (
                    "Identify the decision maker first, to know who this goes to."
                  )}
                </p>
              )}
            </div>
          )}
          {names && !done && onName && !disabled && (
            <NamePerson
              legend={item.rule === "CONTACT_LEGEND"}
              people={people}
              onSave={async (p) => {
                const refused = await onName(item.id, p);
                if (refused === null) setOpen(false);
                return refused;
              }}
            />
          )}
          <HelpAsk item={item} now={now} disabled={disabled} actions={help} />
          {onSetDate && !disabled && canDate(item, dealer) && <ItemDate item={item} now={now} onSave={onSetDate} />}
        </div>
      )}
    </li>
  );
}

/** Somebody already at the dealer, in one press; or a new person. */
function NamePerson({
  legend,
  people,
  onSave,
}: {
  legend: boolean;
  people: Person[] | null;
  onSave: (person: PersonInput) => Promise<string | null>;
}) {
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = legend ? "legend" : "decision maker";

  async function save(person: PersonInput) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const refused = await onSave(person);
    setBusy(false);
    if (refused !== null) setError(refused);
  }

  return (
    <form
      className="op-name"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) setError("A name is needed");
        else void save({ name, jobTitle: title, email, phone });
      }}
    >
      {people !== null && people.length > 0 && (
        <fieldset className="op-name-known" disabled={busy}>
          <legend>Already at this dealer</legend>
          {people.map((p) => (
            <button key={p.id} type="button" onClick={() => void save({ contactId: p.id })}>
              <strong>{p.name}</strong>
              {p.job_title && <span>{p.job_title}</span>}
            </button>
          ))}
        </fieldset>
      )}
      <p className="op-name-head">{people !== null && people.length > 0 ? "Or somebody new" : `Who is the ${who}?`}</p>
      <input className="field" aria-label={`Name of the ${who}`} placeholder="Name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" aria-label="Job title" placeholder="Job title" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="field" type="email" aria-label="E-mail" placeholder="E-mail" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="field" type="tel" aria-label="Phone" placeholder="Phone" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? "Saving…" : `Save the ${who}`}
      </button>
    </form>
  );
}
