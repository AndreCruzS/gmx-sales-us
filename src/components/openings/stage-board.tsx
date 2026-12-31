"use client";

// DEVELOP AND RETAIN, AS CHECKLISTS (Bianca's, 2026-12-30): five columns side by
// side, a card for each step. What the app already knows checks itself; pressing
// any other opens the one thing to do there (lib/openings/checklist.ts). On a
// phone the columns are read one under the other.

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CancelEvent, mayCancel } from "@/components/cancel-event";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { useOffline } from "@/components/offline-provider";
import { localIsoDate } from "@/lib/domain/deadline";
import { getOfflineLayer } from "@/lib/offline";
import { writeNow } from "@/lib/offline/write-now";
import { heldBy, locked, upToDate, type ChecklistReads, type Column, type DevAction, type DevQuote, type Doing, type Step } from "@/lib/openings/checklist";
import { addMark, fetchChecklist, photoUrl, removeMark, storePhoto } from "@/lib/openings/checklist-data";
import { developOf } from "@/lib/openings/develop";
import { whenLabel } from "@/lib/openings/next-up";
import { RETAIN_LF } from "@/lib/openings/orders";
import { ordersToGo, type PlayAct, type PlayFacts } from "@/lib/openings/plays";
import { EXTRA_WORDS, retainOf } from "@/lib/openings/retain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { onSaid } from "@/lib/voice/say-open";
import { makeCopies } from "@/lib/walls/image";
import { StepDots } from "./stage-track";

type Contact = Extract<Doing, { by: "contact" }>;
type Result = Extract<Doing, { by: "result" }>;

/** What a card can do; the refusal comes back in words, or null. */
export interface Hands {
  act: (act: PlayAct) => void;
  mark: (d: Extract<Doing, { by: "mark" }>) => Promise<string | null>;
  unmark: (id: string) => Promise<string | null>;
  photo: (file: File) => Promise<string | null>;
  /** An event was cancelled: it is read again. */
  cancelled: () => void;
  note: (d: Extract<Doing, { by: "note" }>, words: string) => Promise<string | null>;
  product: (name: string) => Promise<string | null>;
  extra: (lf: string, what: string, day: string) => Promise<string | null>;
  contact: (d: Contact, said: ContactSaid) => Promise<string | null>;
  deliver: (item: DevAction) => Promise<string | null>;
  result: (quote: DevQuote, said: ResultSaid) => Promise<string | null>;
}
export interface ResultSaid {
  stage: "WON" | "LOST" | "ON_HOLD";
  why: string;
  /** On hold, with nothing booked on it: the day to look at it again. */
  again: string | null;
}
export interface ContactSaid {
  how: "PHONE_CALL" | "EMAIL";
  words: string;
  next: { action: string; date: string } | null;
}

export function StageBoard({
  dealer,
  now,
  disabled,
  mine,
  stage,
  facts,
  stamp,
  unread,
  onAct,
  onChanged,
}: {
  dealer: { id: string; name: string };
  now: Date;
  /** Nothing can be checked now: no signal, or the dealer is somebody else's. */
  disabled: boolean;
  /** Read by its rep: the visit on the agenda is theirs to report. */
  mine: boolean;
  stage: "DEVELOPMENT" | "RECURRING";
  facts: PlayFacts;
  /** Changes when something was saved about this dealer elsewhere on the page. */
  stamp: string;
  /** What the device holds, for when the checklist cannot be read. */
  unread?: ReactNode;
  onAct: (act: PlayAct) => void;
  /** Something was written: the page reads the dealer again. */
  onChanged: () => void;
}) {
  const { profile } = useOffline();
  const [reads, setReads] = useState<ChecklistReads | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const { id } = dealer;

  useEffect(() => {
    let gone = false;
    fetchChecklist(getSupabaseBrowserClient(), id, new Date()).then(
      (r) => {
        if (gone) return;
        setReads(r);
        setFailed(false);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [id, turn, stamp]);
  useEffect(() => onSaid(() => setTurn((n) => n + 1)), []);

  const changed = useCallback(() => {
    setTurn((n) => n + 1);
    onChanged();
  }, [onChanged]);
  const attempt = useCallback(
    async (what: () => Promise<unknown>): Promise<string | null> => {
      try {
        await what();
      } catch (e) {
        return e instanceof Error ? e.message : "It was not saved. Try again.";
      }
      changed();
      return null;
    },
    [changed],
  );

  if (!reads) {
    return failed ? (
      <>
        <p className="t-sub">The checklist needs a signal.</p>
        {unread}
      </>
    ) : (
      <span className="skel" style={{ width: "100%", height: 220 }} aria-busy="true" />
    );
  }

  const supabase = getSupabaseBrowserClient();
  const hands: Hands = {
    act: onAct,
    cancelled: changed,
    mark: (d) => attempt(() => addMark(supabase, { orgId: profile!.orgId, accountId: id, key: d.key })),
    unmark: (markId) => attempt(() => removeMark(supabase, markId)),
    photo: (file) =>
      attempt(async () => {
        const copies = await makeCopies(file);
        if (!copies) throw new Error("This photo could not be read. Try another one.");
        const path = await storePhoto(supabase, profile!.orgId, id, copies.view);
        await addMark(supabase, { orgId: profile!.orgId, accountId: id, key: "display_installed", photoPath: path });
      }),
    contact: (d, said) =>
      attempt(async () => {
        const at = new Date().toISOString();
        const activity = crypto.randomUUID();
        await writeNow("activity", {
          id: activity,
          org_id: profile!.orgId,
          activity_type: d.kind === "FOLLOW_UP" ? said.how : d.kind,
          primary_account_id: id,
          owner_id: profile!.membershipId,
          occurred_at: at,
          what_happened: said.words,
          follow_up_required: said.next !== null,
        });
        if (d.key) await addMark(supabase, { orgId: profile!.orgId, accountId: id, key: d.key });
        if (!said.next) return;
        await writeNow("next_action", {
          id: crypto.randomUUID(),
          org_id: profile!.orgId,
          action: said.next.action,
          owner_id: profile!.membershipId,
          due_date: said.next.date,
          account_id: id,
          activity_id: activity,
        });
        await getOfflineLayer().sync.pull().catch(() => undefined);
      }),
    note: (d, words) =>
      attempt(async () => {
        await writeNow("account_note", {
          id: crypto.randomUUID(),
          org_id: profile!.orgId,
          account_id: id,
          author_id: profile!.membershipId,
          body: `${d.ask} ${words}`,
        });
        await addMark(supabase, { orgId: profile!.orgId, accountId: id, key: d.key });
      }),
    product: (name) => attempt(() => addMark(supabase, { orgId: profile!.orgId, accountId: id, key: "new_product", note: name })),
    extra: (lf, what, day) =>
      attempt(async () => {
        await writeNow("next_action", {
          id: crypto.randomUUID(),
          org_id: profile!.orgId,
          action: `${EXTRA_WORDS}: ${[lf && `${lf} LF`, what].filter(Boolean).join(", ")}`,
          owner_id: profile!.membershipId,
          due_date: day,
          account_id: id,
        });
        await getOfflineLayer().sync.pull().catch(() => undefined);
      }),
    deliver: (item) =>
      attempt(async () => {
        await writeNow("next_action", { id: item.id, completed_at: new Date().toISOString() }, item.updated_at);
        await getOfflineLayer().sync.pull().catch(() => undefined);
      }),
    result: (q, said) =>
      attempt(async () => {
        // First what comes next: a quote still open must have it (the database asks).
        if (said.again) {
          await writeNow("next_action", {
            id: crypto.randomUUID(),
            org_id: profile!.orgId,
            action: `Look at the quote again: ${q.name}`,
            owner_id: profile!.membershipId,
            due_date: said.again,
            account_id: id,
            opportunity_id: q.id,
          });
        }
        await writeNow(
          "opportunity",
          {
            id: q.id,
            stage: said.stage,
            current_status: [RESULTS[said.stage], said.why].filter(Boolean).join(": "),
            current_blocker: said.stage === "WON" ? null : said.why || null,
          },
          q.updated_at,
        );
        await getOfflineLayer().sync.pull().catch(() => undefined);
      }),
  };

  return (
    <div className="dev">
      <StageGoal stage={stage} facts={facts} />
      <StageColumns columns={stage === "DEVELOPMENT" ? developOf(reads, now) : retainOf(reads, facts.orders, facts.orderMonths, now)} dealerId={id} disabled={disabled || !profile} mine={mine} now={now} hands={hands} />
    </div>
  );
}

/** What the stage is for; nothing once the dealer keeps ordering. */
export function StageGoal({ stage, facts }: { stage: "DEVELOPMENT" | "RECURRING"; facts: PlayFacts }) {
  const { done, goal } = ordersToGo(facts);
  if (stage === "DEVELOPMENT")
    return (
      <p className="plays-goal">
        <strong>{`The goal is ${RETAIN_LF.toLocaleString("en-US")} LF in 6 months, or stock on their yard.`}</strong> {`${facts.orders.lf6.toLocaleString("en-US")} LF so far.`}
      </p>
    );
  if (done >= goal) return null;
  return (
    <p className="plays-goal">
      <strong>The goal is the habit: 3 orders in 6 months.</strong> {`${done} of ${goal} so far.`}
    </p>
  );
}

/** The five columns, from what was read. The guide draws them too, with no hands. */
export function StageColumns({
  columns,
  dealerId,
  disabled,
  mine,
  now,
  hands,
}: {
  columns: readonly Column[];
  dealerId: string;
  disabled: boolean;
  mine: boolean;
  now: Date;
  hands: Hands | null;
}) {
  return (
    <div className="dev-cols">
      {columns.map((c) => (
        <section key={c.key} className="dev-col" aria-label={c.title}>
          <header className="dev-head">
            <h3>{c.title}</h3>
            {/* Not "2 of 4": these come back, and have no end. */}
            <span className="dev-left" data-late={c.steps.some((s) => s.late) || undefined}>
              {c.todo > 0 ? `${c.todo} to do` : c.steps.every((s) => s.state === "NONE") ? "Nothing due" : "Up to date"}
            </span>
            <StepDots dots={c.steps.map((s) => (s.late ? "late" : s.state === "TODO" ? "todo" : s.state === "NONE" ? "none" : "done"))} />
            {c.about && <p>{c.about}</p>}
          </header>
          {c.tool && (
            <div className="dev-tool">
              <p>{c.tool.fact}</p>
              {hands && !disabled && <Again doing={c.tool.doing} hands={hands} />}
            </div>
          )}
          <ul>
            {c.steps.map((s) => (
              <StepCard key={s.key} step={s} dealerId={dealerId} disabled={disabled} mine={mine} now={now} hands={hands} />
            ))}
          </ul>
          {c.again && hands && !disabled && <Again doing={c.again} hands={hands} />}
        </section>
      ))}
    </div>
  );
}

function Again({ doing, hands }: { doing: Doing; hands: Hands }) {
  const [busy, setBusy] = useState(false);
  if (doing.by === "product") return <ProductForm label={doing.label} busy={busy} onSave={(n) => { setBusy(true); void hands.product(n).then(() => setBusy(false)); }} />;
  if (doing.by === "form") {
    return (
      <button type="button" className="btn-primary act-btn" onClick={() => hands.act(doing.act)}>
        {doing.act.label}
      </button>
    );
  }
  if (doing.by !== "mark") return null;
  return (
    <button
      type="button"
      className="btn-primary act-btn"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void hands.mark(doing).then(() => setBusy(false));
      }}
    >
      {doing.label}
    </button>
  );
}

function StepCard({
  step: s,
  dealerId,
  disabled,
  mine,
  now,
  hands,
}: {
  step: Step;
  dealerId: string;
  disabled: boolean;
  mine: boolean;
  now: Date;
  hands: Hands | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const panel = useId();
  const off = disabled || busy || hands === null;

  async function run(what: Promise<string | null>) {
    setBusy(true);
    setError(null);
    const refused = await what;
    setBusy(false);
    setError(refused);
    if (refused === null) setOpen(false);
  }
  const buttons: ReactNode[] = [];
  const forms: ReactNode[] = [];
  let contact: Contact | null = null;
  let result: Result | null = null;
  s.doing.forEach((d, i) => {
    const look = `${i === 0 ? "btn-primary" : "btn-secondary"} act-btn`;
    if (d.by === "contact") contact = d;
    else if (d.by === "cancel") {
      if (hands) forms.push(<CancelEvent key={d.event.id} event={d.event} onCancelled={hands.cancelled} />);
    } else if (d.by === "note") forms.push(<NoteForm key={i} ask={d.ask} busy={busy} onSave={(t) => hands && void run(hands.note(d, t))} />);
    else if (d.by === "product") forms.push(<ProductForm key={i} label={d.label} busy={busy} onSave={(n) => hands && void run(hands.product(n))} />);
    else if (d.by === "extra") forms.push(<ExtraForm key={i} busy={busy} onSave={(...a) => hands && void run(hands.extra(...a))} />);
    else if (d.by === "say") {
      const href = `/say?${new URLSearchParams({ ...(mine && d.visitId ? { visit: d.visitId } : {}), account: dealerId })}`;
      buttons.push(
        // Opens over the page (say-panel.tsx).
        <Link key={i} href={href} className={look}>
          {d.label}
        </Link>,
      );
    } else if (d.by === "form")
      buttons.push(
        <button key={i} type="button" className={look} disabled={off} onClick={() => hands?.act(d.act)}>
          {d.act.label}
        </button>,
      );
    else if (d.by === "result") result = d;
    else if (d.by === "photo")
      buttons.push(
        <button key={i} type="button" className={look} disabled={off} onClick={() => file.current?.click()}>
          {busy ? "Sending…" : d.label}
        </button>,
      );
    else if (s.state === "TODO" || s.state === "NONE" || d.key === "display_checked")
      buttons.push(
        <button key={i} type="button" className={look} disabled={off} onClick={() => hands && void run(hands.mark(d))}>
          {d.label}
        </button>,
      );
  });
  // A step that only the rep can vouch for is checked by its box; every other
  // box opens what checks it.
  const byHand = s.doing.length === 1 && s.doing[0].by === "mark" ? s.doing[0] : null;

  return (
    <li className="dev-step" data-state={s.state} data-open={open || undefined}>
      <div className="op-check">
        {s.state === "CURRENT" || s.state === "NONE" ? (
          // Neither is over: no box, no tick. The words beside it say what it is.
          <span className="step-state" aria-hidden="true">
            {s.state === "CURRENT" && <CheckIcon size={14} />}
          </span>
        ) : (
          <input
            type="checkbox"
            aria-label={s.label}
            checked={s.done}
            disabled={off}
            onChange={() => {
              if (!hands) return;
              if (s.done && s.markId && !s.photo) void run(hands.unmark(s.markId));
              else if (!s.done && byHand) void run(hands.mark(byHand));
              else setOpen(true);
            }}
          />
        )}
        <button type="button" className="op-check-text" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
          <span className="op-check-label" data-done={s.state === "DONE" || undefined}>
            {s.label}
          </span>
          {s.fact && (
            <span className="op-note" data-task={!s.done || undefined} data-late={s.late || undefined}>
              {s.fact}
            </span>
          )}
          {s.state === "CURRENT" && <span className="step-again">{upToDate(s, now)}</span>}
          <ChevronDownIcon size={16} />
        </button>
      </div>
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      {open && (
        <div className="dev-panel" id={panel}>
          <p className="dev-what">{s.what}</p>
          {s.promised && s.promised.length > 0 && (
            <ul className="dev-promised">
              {s.promised.map((a) => {
                const when = whenLabel({ action: a.action, date: a.due_date, time: a.due_time ?? null }, localIsoDate(now));
                return (
                  <li key={a.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={a.completed_at !== null}
                        disabled={off || a.completed_at !== null || locked(a)}
                        onChange={() => hands && void run(hands.deliver(a))}
                      />
                      <span>
                        {a.action}
                        {!a.completed_at && (
                          <span className="drow-when" data-tone={when.tone}>
                            {when.text}
                          </span>
                        )}
                        {heldBy(a) && <span className="held-by">{`With ${heldBy(a)}`}</span>}
                      </span>
                    </label>
                    {hands && !disabled && !a.completed_at && !locked(a) && a.kind !== null && a.kind !== undefined && mayCancel(a) && <CancelEvent event={a} onCancelled={hands.cancelled} />}
                  </li>
                );
              })}
            </ul>
          )}
          {s.photo && <Photo path={s.photo} />}
          {buttons.length > 0 && <div className="dev-acts">{buttons}</div>}
          {hands && !disabled && forms}
          {contact && hands && !disabled && <ContactForm doing={contact} busy={busy} onSave={(d, said) => void run(hands.contact(d, said))} />}
          {result && hands && !disabled && <ResultForm key={(result as Result).quote.id} doing={result} busy={busy} onSave={(d, said) => void run(hands.result(d.quote, said))} />}
          {s.state === "CURRENT" && s.markId && (
            <button type="button" className="t-action" disabled={off} onClick={() => hands && void run(hands.unmark(s.markId!))}>
              It was not done
            </button>
          )}
          {s.markId && s.photo && (
            <button type="button" className="t-action" disabled={off} onClick={() => hands && void run(hands.unmark(s.markId!))}>
              Remove this photo
            </button>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f && hands) void run(hands.photo(f));
            }}
          />
        </div>
      )}
    </li>
  );
}

function Photo({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void photoUrl(getSupabaseBrowserClient(), path).then((u) => {
      if (!gone) setUrl(u);
    });
    return () => {
      gone = true;
    };
  }, [path]);
  if (!url) return <span className="skel" style={{ width: "100%", height: 120 }} aria-busy="true" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="dev-photo">
      {/* A signed address, good for an hour: not one the image optimiser may keep. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="The display wall on their floor" />
    </a>
  );
}

function NoteForm({ ask, busy, onSave }: { ask: string; busy: boolean; onSave: (words: string) => void }) {
  const [words, setWords] = useState("");
  return (
    <form
      className="dev-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (words.trim()) onSave(words.trim());
      }}
    >
      <label>
        <span>{ask}</span>
        <textarea className="field" rows={3} value={words} onChange={(e) => setWords(e.target.value)} />
      </label>
      <button type="submit" className="btn-primary act-btn" disabled={busy || !words.trim()}>
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

function ProductForm({ label, busy, onSave }: { label: string; busy: boolean; onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="dev-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
      }}
    >
      <label>
        <span>{label}</span>
        <input className="field" placeholder="Thermo-Ash decking" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button type="submit" className="btn-primary act-btn" disabled={busy || !name.trim()}>
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

function ExtraForm({ busy, onSave }: { busy: boolean; onSave: (lf: string, what: string, day: string) => void }) {
  const [lf, setLf] = useState("");
  const [what, setWhat] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="dev-form"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(lf.replaceAll(",", ""));
        if (!(n > 0)) return setError("Say how many LF, about.");
        if (!date) return setError("Pick the day to confirm it.");
        setError(null);
        onSave(n.toLocaleString("en-US"), what.trim(), date);
      }}
    >
      <label>
        <span>How many extra LF?</span>
        <input className="field" inputMode="decimal" autoComplete="off" value={lf} onChange={(e) => setLf(e.target.value)} />
      </label>
      <label>
        <span>For what? (optional)</span>
        <input className="field" placeholder="The same job, ipe 1x6" autoComplete="off" value={what} onChange={(e) => setWhat(e.target.value)} />
      </label>
      <label>
        <span>Confirm it on</span>
        <input type="date" className="field" min={localIsoDate()} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary act-btn" disabled={busy}>
        {busy ? "Saving…" : "Log it"}
      </button>
    </form>
  );
}

const RESULTS: Record<ResultSaid["stage"], string> = { WON: "Won", LOST: "Lost", ON_HOLD: "On hold" };

function ResultForm({ doing: d, busy, onSave }: { doing: Result; busy: boolean; onSave: (d: Result, said: ResultSaid) => void }) {
  const [stage, setStage] = useState<ResultSaid["stage"] | null>(null);
  const [why, setWhy] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const askDay = stage === "ON_HOLD" && !d.chased;
  return (
    <form
      className="dev-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!stage) return setError("Say if it was won, lost, or is on hold.");
        if (stage !== "WON" && !why.trim()) return setError(stage === "LOST" ? "Say why it was lost." : "Say what it is waiting for.");
        if (askDay && !again) return setError("Pick the day to look at it again.");
        setError(null);
        onSave(d, { stage, why: why.trim(), again: askDay ? again : null });
      }}
    >
      <div className="say-kind" role="group" aria-label={`The result of ${d.quote.name}`}>
        {(["WON", "LOST", "ON_HOLD"] as const).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={stage === k} onClick={() => setStage(k)}>
            {RESULTS[k]}
          </button>
        ))}
      </div>
      {stage && stage !== "WON" && (
        <label>
          <span>{stage === "LOST" ? "Why was it lost?" : "What is it waiting for?"}</span>
          <textarea className="field" rows={2} value={why} onChange={(e) => setWhy(e.target.value)} />
        </label>
      )}
      {askDay && (
        <label>
          <span>Look at it again on</span>
          <input type="date" className="field" min={localIsoDate()} value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
      )}
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary act-btn" disabled={busy}>
        {busy ? "Saving…" : "Save the result"}
      </button>
    </form>
  );
}

function ContactForm({ doing: d, busy, onSave }: { doing: Contact; busy: boolean; onSave: (d: Contact, said: ContactSaid) => void }) {
  const [how, setHow] = useState<ContactSaid["how"]>("PHONE_CALL");
  const [words, setWords] = useState("");
  const [next, setNext] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="dev-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!words.trim()) return setError("Write it down first: what was it about?");
        if (next.trim() && !date) return setError("Pick the day of the next step.");
        if (date && !next.trim()) return setError("Say what the next step is.");
        setError(null);
        onSave(d, { how, words: words.trim(), next: next.trim() ? { action: next.trim(), date } : null });
      }}
    >
      {d.kind === "FOLLOW_UP" && (
        <div className="say-kind" role="group" aria-label="How">
          {(["PHONE_CALL", "EMAIL"] as const).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={how === k} onClick={() => setHow(k)}>
              {k === "EMAIL" ? "E-mail" : "Call"}
            </button>
          ))}
        </div>
      )}
      <label>
        <span>{d.ask}</span>
        <textarea className="field" rows={3} value={words} onChange={(e) => setWords(e.target.value)} />
      </label>
      <label>
        <span>Next step (optional)</span>
        <input className="field" placeholder="What comes next" autoComplete="off" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      {next.trim() !== "" && <input type="date" className="field" aria-label="Day of the next step" min={localIsoDate()} value={date} onChange={(e) => setDate(e.target.value)} />}
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary act-btn" disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
