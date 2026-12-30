"use client";

// TWO MORE THINGS SAY IT UNDERSTANDS (Andre, 2026-12-30), each a card to check:
// the Connect steps that are done, and an order the dealer placed. Drawn in Say
// it's panel with a button of their own ("confirm"), and in the visit's form
// with a box, written when the form is saved ("include").
//
// The steps go through the same database functions a tick on the dealer uses,
// so they need a signal, and a refusal comes back in the database's words. The
// order rides the outbox, as on the dealer's page.

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Row } from "@/components/booking-card";
import { ChipSelect } from "@/components/chip-select";
import { CheckIcon } from "@/components/icons";
import { dealerOrderCreateSchema } from "@/lib/domain/schemas";
import { fetchBoard, nameContact, setItem, startCards } from "@/lib/openings/data";
import { KIND_LABEL, type OrderKind } from "@/lib/openings/orders";
import type { BoardDealer } from "@/lib/openings/types";
import { originLabel, personLabel } from "@/lib/openings/view";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { matchPerson, stepNames, type OrderSaid, type SaidStep, type StepKey, type StepsSaid } from "@/lib/voice/dealer-said";

type Mode = "confirm" | "include";
interface Pick {
  id: string;
  name: string;
}

// ── The Connect steps ────────────────────────────────────────────────────────

export interface StepRow extends SaidStep {
  on: boolean;
  /** Somebody already at the dealer; null is a new person; undefined, whoever the name matches. */
  contactId?: string | null;
}
export interface StepsCardState extends Omit<StepsSaid, "steps"> {
  key: string;
  done: boolean;
  include: boolean;
  steps: StepRow[];
}

export function stepsState(said: readonly StepsSaid[], key: string): StepsCardState[] {
  return said.map((s, i) => ({ ...s, key: `${key}-steps-${i}`, done: false, include: true, steps: s.steps.map((x) => ({ ...x, on: true })) }));
}

const STEP_LABEL: Record<StepKey, string> = {
  decision_maker: "Decision maker identified",
  legend: "Legend identified",
  mail_decision_maker: "Email the decision maker: the 4 steps of the program",
  mail_legend: "Email the legend: visit, PK with builders, projects",
  mail_distributor: "Email the distributor's rep and manager: where the account stands",
  mail_distributor_next: "Next steps written in that email",
  portal_registered: "Registered in the dealer portal",
  marketing_presented: "Marketing tools presented, or support turned on",
};

interface Person {
  id: string;
  name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
}

async function peopleOf(supabase: SupabaseClient, accountId: string): Promise<Person[]> {
  const { data, error } = await supabase
    .from("contacts")
    .select("id, name, job_title, email, phone")
    .eq("account_id", accountId)
    .order("name");
  if (error) throw new Error(error.message);
  return (data as Person[] | null) ?? [];
}

const chosen = (s: StepRow, people: readonly Person[]): Person | null =>
  s.contactId === undefined ? matchPerson(s.name, people) : (people.find((p) => p.id === s.contactId) ?? null);

export function stepsProblem(c: StepsCardState): string | null {
  if (!c.accountId) return "Pick the dealer first.";
  const on = c.steps.filter((s) => s.on);
  if (on.length === 0) return "Keep at least one step.";
  const nameless = on.find((s) => stepNames(s.step) && !s.contactId && !s.name.trim());
  if (nameless) return `Say who the ${nameless.step === "legend" ? "legend" : "decision maker"} is.`;
  return null;
}

/** Marks what is kept, and says which it marked. What is already done is left as it is, so it can be tried again. */
export async function saveSteps(c: StepsCardState, role: string | null | undefined): Promise<StepKey[]> {
  const supabase = getSupabaseBrowserClient();
  const accountId = c.accountId as string;
  if (!navigator.onLine) throw new Error("The steps need a signal. Try again when you are back online.");
  let card = (await fetchBoard(supabase, { accountId }))[0];
  if (!card) {
    if (role !== "rep") throw new Error("The Connect steps of this dealer were not started yet. Start them on its page first.");
    await startCards(supabase, accountId);
    card = (await fetchBoard(supabase, { accountId }))[0];
  }
  const people = c.steps.some((s) => s.on && stepNames(s.step)) ? await peopleOf(supabase, accountId) : [];
  const marked: StepKey[] = [];
  for (const s of c.steps) {
    if (!s.on) continue;
    const item = card?.items.find((i) => i.step_key === s.step);
    if (!item) throw new Error("This dealer has no such step.");
    if (item.done_at) continue;
    marked.push(s.step);
    if (!stepNames(s.step)) {
      await setItem(supabase, item.id, true);
      continue;
    }
    const known = chosen(s, people);
    // What the file already says of a person is not written over by a sentence.
    await nameContact(
      supabase,
      item.id,
      known
        ? {
            contactId: known.id,
            jobTitle: known.job_title ? undefined : s.jobTitle,
            email: known.email ? undefined : s.email,
            phone: known.phone ? undefined : s.phone,
          }
        : { name: s.name.trim(), jobTitle: s.jobTitle, email: s.email, phone: s.phone },
    );
  }
  return marked;
}

export function StepsCard({
  card: c,
  dealers,
  mode,
  busy = false,
  rep,
  onPatch,
  onConfirm,
}: {
  card: StepsCardState;
  dealers: readonly Pick[];
  mode: Mode;
  busy?: boolean;
  /** The speaker is a rep: steps not started yet are started with this. */
  rep: boolean;
  onPatch: (p: Partial<StepsCardState>) => void;
  onConfirm?: () => void;
}) {
  // What the dealer has now: which steps are done already, and its people.
  const [read, setRead] = useState<{ id: string; card: BoardDealer | null; people: Person[]; at: Date } | null>(null);
  const { accountId, done } = c;
  useEffect(() => {
    if (!accountId || done) return;
    let gone = false;
    const supabase = getSupabaseBrowserClient();
    void Promise.all([fetchBoard(supabase, { accountId }), peopleOf(supabase, accountId)])
      .then(([board, people]) => {
        if (!gone) setRead({ id: accountId, card: board[0] ?? null, people, at: new Date() });
      })
      // Not read (no signal): the card stands on what was said; saving says why not.
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [accountId, done]);
  const now = read && read.id === accountId ? read : null;
  const patchStep = (step: StepKey, p: Partial<StepRow>) =>
    onPatch({ steps: c.steps.map((s) => (s.step === step ? { ...s, ...p } : s)) });
  const itemOf = (s: StepRow) => now?.card?.items.find((i) => i.step_key === s.step) ?? null;
  const open = c.steps.filter((s) => s.on && !itemOf(s)?.done_at).length;
  const dealer = dealers.find((d) => d.id === accountId)?.name;

  return (
    <section className="card card-pad say-card" data-off={(mode === "include" && !c.include) || undefined}>
      <div className="say-card-head">
        <p className="say-card-title">{c.steps.length > 1 ? "Connect steps" : "Connect step"}</p>
      </div>
      {c.done ? (
        <p className="t-sub say-marked">
          <CheckIcon size={16} />
          <span>
            Marked on {dealer}:{" "}
            {c.steps
              .filter((s) => s.on)
              .map((s) => `${STEP_LABEL[s.step]}${s.name ? ` (${s.name})` : ""}`)
              .join("; ")}
          </span>
        </p>
      ) : (
        <>
          <div className="say-fields">
            <Row label="Dealer">
              <ChipSelect
                label="Which dealer"
                value={c.accountId ?? ""}
                options={dealers.map((d) => ({ id: d.id, label: d.name }))}
                allLabel={c.accountHeard ? `Pick it (heard “${c.accountHeard}”)` : "Pick it"}
                onChange={(id) => onPatch({ accountId: id || null, steps: c.steps.map((s) => ({ ...s, contactId: undefined })) })}
              />
            </Row>
          </div>
          {now && !now.card && (
            <p className="t-hint">
              {rep ? "The steps of this dealer start now, with these done." : "The steps of this dealer were not started yet. Start them on its page first."}
            </p>
          )}
          <ul className="say-steps">
            {c.steps.map((s) => {
              const item = itemOf(s);
              const was = item?.done_at ? item : null;
              const who = stepNames(s.step) && !was && s.on;
              const known = who && now ? chosen(s, now.people) : null;
              return (
                <li key={s.step}>
                  <label>
                    <input
                      type="checkbox"
                      checked={was !== null || s.on}
                      disabled={was !== null}
                      onChange={(e) => patchStep(s.step, { on: e.target.checked })}
                    />
                    <span>
                      {item?.label ?? STEP_LABEL[s.step]}
                      {was && now && (
                        <span className="t-hint">
                          {["Done already", personLabel(was), originLabel(was, now.at)].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </label>
                  {who && (
                    <div className="say-who">
                      {now && now.people.length > 0 && (
                        <ChipSelect
                          label={s.step === "legend" ? "Who the legend is" : "Who the decision maker is"}
                          value={known?.id ?? ""}
                          options={now.people.map((p) => ({ id: p.id, label: p.name, hint: p.job_title ?? undefined }))}
                          allLabel="Somebody new"
                          onChange={(id) => patchStep(s.step, { contactId: id || null })}
                        />
                      )}
                      {!known && (
                        <div className="say-who-new">
                          <input
                            className="field"
                            aria-label="Name"
                            placeholder="Name"
                            autoComplete="off"
                            value={s.name}
                            onChange={(e) => patchStep(s.step, { name: e.target.value })}
                          />
                          <input
                            className="field"
                            aria-label="Job title"
                            placeholder="Job title"
                            autoComplete="off"
                            value={s.jobTitle}
                            onChange={(e) => patchStep(s.step, { jobTitle: e.target.value })}
                          />
                        </div>
                      )}
                      {(s.email || s.phone) && <p className="t-hint">{[s.email, s.phone].filter(Boolean).join(" · ")}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {mode === "confirm" ? (
            <button type="button" className="btn-primary say-go" disabled={busy || (now !== null && (open === 0 || (!now.card && !rep)))} onClick={onConfirm}>
              {busy ? "Saving…" : open > 1 ? `Mark ${open} steps` : "Mark it"}
            </button>
          ) : (
            <label className="say-include">
              <input type="checkbox" checked={c.include} onChange={(e) => onPatch({ include: e.target.checked })} />
              Mark on the dealer when I save
            </label>
          )}
        </>
      )}
    </section>
  );
}

// ── The order ────────────────────────────────────────────────────────────────

export interface OrderCardState extends Omit<OrderSaid, "lf"> {
  key: string;
  done: boolean;
  include: boolean;
  /** As typed. */
  lf: string;
}

export function ordersState(said: readonly OrderSaid[], key: string): OrderCardState[] {
  return said.map((o, i) => ({ ...o, lf: o.lf === null ? "" : o.lf.toLocaleString("en-US"), key: `${key}-order-${i}`, done: false, include: true }));
}

const amountOf = (lf: string) => (lf.trim() === "" ? null : Number(lf.replaceAll(",", "")));

export function orderProblem(o: OrderCardState, today: string): string | null {
  if (!o.accountId) return "Pick the dealer that ordered.";
  if (!o.kind) return "Say if the order was for stock or for a project.";
  if (!o.orderedOn || o.orderedOn > today) return "Pick the day of the order, today or before.";
  const lf = amountOf(o.lf);
  if (lf !== null && !(lf > 0)) return "The LF is a number above zero. Leave it empty if you do not know it.";
  return null;
}

export function orderPayload(o: OrderCardState, id: string, orgId: string): Record<string, unknown> & { id: string } {
  return dealerOrderCreateSchema.parse({
    id,
    org_id: orgId,
    account_id: o.accountId,
    ordered_on: o.orderedOn,
    kind: o.kind,
    lf: amountOf(o.lf),
    distributor_id: o.distributorId,
    note: o.note.trim() || null,
  });
}

export function OrderCard({
  card: o,
  dealers,
  houses,
  mode,
  today,
  busy = false,
  onPatch,
  onConfirm,
}: {
  card: OrderCardState;
  dealers: readonly Pick[];
  houses: readonly Pick[];
  mode: Mode;
  today: string;
  busy?: boolean;
  onPatch: (p: Partial<OrderCardState>) => void;
  onConfirm?: () => void;
}) {
  const dealer = useMemo(() => dealers.find((d) => d.id === o.accountId)?.name, [dealers, o.accountId]);
  return (
    <section className="card card-pad say-card" data-off={(mode === "include" && !o.include) || undefined}>
      <div className="say-card-head">
        <p className="say-card-title">Order placed</p>
      </div>
      {o.done ? (
        <p className="t-sub say-marked">
          <CheckIcon size={16} />
          <span>
            Recorded for {dealer}: {[o.lf && `${o.lf} LF`, o.kind && KIND_LABEL[o.kind].toLowerCase()].filter(Boolean).join(", ")}
          </span>
        </p>
      ) : (
        <>
          <div className="say-fields">
            <Row label="Dealer">
              <ChipSelect
                label="Which dealer ordered"
                value={o.accountId ?? ""}
                options={dealers.map((d) => ({ id: d.id, label: d.name }))}
                allLabel={o.accountHeard ? `Pick it (heard “${o.accountHeard}”)` : "Pick it"}
                onChange={(id) => onPatch({ accountId: id || null })}
              />
            </Row>
            <Row label="For">
              <div className="say-kind" role="group" aria-label="What it was for">
                {(["STOCK", "PROJECT"] as const satisfies readonly OrderKind[]).map((k) => (
                  <button key={k} type="button" className="chip" aria-pressed={o.kind === k} onClick={() => onPatch({ kind: k })}>
                    {KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            </Row>
            <Row label="LF">
              <input
                className="field"
                inputMode="decimal"
                aria-label="How many linear feet"
                placeholder="Leave empty if not known"
                value={o.lf}
                onChange={(e) => onPatch({ lf: e.target.value })}
              />
            </Row>
            <Row label="When">
              <input
                type="date"
                className="field"
                aria-label="Day of the order"
                max={today}
                value={o.orderedOn}
                onChange={(e) => onPatch({ orderedOn: e.target.value })}
              />
            </Row>
            <Row label="Through">
              <ChipSelect
                label="The distributor it was bought through"
                value={o.distributorId ?? ""}
                options={houses.map((h) => ({ id: h.id, label: h.name }))}
                allLabel="Not known"
                onChange={(id) => onPatch({ distributorId: id || null })}
              />
            </Row>
            <Row label="Note">
              <textarea className="field" rows={2} aria-label="Note" placeholder="Optional" value={o.note} onChange={(e) => onPatch({ note: e.target.value })} />
            </Row>
          </div>
          {mode === "confirm" ? (
            <button type="button" className="btn-primary say-go" disabled={busy} onClick={onConfirm}>
              {busy ? "Saving…" : "Save the order"}
            </button>
          ) : (
            <label className="say-include">
              <input type="checkbox" checked={o.include} onChange={(e) => onPatch({ include: e.target.checked })} />
              Save the order when I save
            </label>
          )}
        </>
      )}
    </section>
  );
}
