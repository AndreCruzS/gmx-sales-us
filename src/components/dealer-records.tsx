"use client";

// TWO THINGS TO WRITE DOWN ABOUT A DEALER'S BUYING (Bianca, 2026-12-29), each in
// the panel over the page: an order it placed, even through a distributor, and
// what the look at its stock found. The rules that read them are
// lib/openings/orders.ts.
//
// Both ride the outbox: an order heard of in a yard with no signal is not lost.

import { useEffect, useState } from "react";
import { ChipSelect, type ChipOption } from "@/components/chip-select";
import { useOffline } from "@/components/offline-provider";
import { SidePanel } from "@/components/side-panel";
import { dealerOrderCreateSchema, dealerStockCheckCreateSchema, type EntityType } from "@/lib/domain/schemas";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer } from "@/lib/offline";
import type { OrderKind, StockCheck } from "@/lib/openings/orders";

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

interface Dealer {
  id: string;
  name: string;
}

/** Puts a row in the outbox and sends it; resolves once it was tried. */
async function record(entityType: EntityType, payload: Record<string, unknown> & { id: string }): Promise<void> {
  const { sync } = getOfflineLayer();
  await sync.enqueue({ clientId: payload.id, entityType, op: "create", payload, baseVersion: null, blobRef: null });
  await sync.drain().catch(() => undefined);
}

function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T | null;
  options: readonly { key: T; label: string; hint: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="rec-choice">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.key} data-on={value === o.key || undefined}>
          <input type="radio" name={legend} checked={value === o.key} onChange={() => onChange(o.key)} />
          <span>
            <strong>{o.label}</strong>
            <span>{o.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function OrderPanel({ dealer, onClose, onSaved }: { dealer: Dealer; onClose: () => void; onSaved: () => void }) {
  const { profile } = useOffline();
  const [day, setDay] = useState(() => isoOf(new Date()));
  const [kind, setKind] = useState<OrderKind | null>(null);
  const [lf, setLf] = useState("");
  const [house, setHouse] = useState("");
  const [houses, setHouses] = useState<readonly ChipOption[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void getOfflineLayer()
      .local.getAccounts()
      .then((all) => {
        if (gone) return;
        setHouses(
          all
            .filter((a) => a.account_type === "DISTRIBUTOR")
            .map((a) => ({ id: a.id, label: displayAccountName(a.name) }))
            .sort((a, b) => a.label.localeCompare(b.label)),
        );
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  async function save() {
    if (!profile || busy) return;
    const amount = lf.trim() === "" ? null : Number(lf.replaceAll(",", ""));
    if (!kind) return setError("Say if it was for stock or for a project.");
    if (!day || day > isoOf(new Date())) return setError("Pick the day of the order, today or before.");
    if (amount !== null && !(amount > 0)) return setError("The LF is a number above zero. Leave it empty if you do not know it.");
    const payload = {
      id: crypto.randomUUID(),
      org_id: profile.orgId,
      account_id: dealer.id,
      ordered_on: day,
      kind,
      lf: amount,
      distributor_id: house || null,
      note: note.trim() || null,
    };
    if (!dealerOrderCreateSchema.safeParse(payload).success) return setError("Something in the form is not right.");
    setBusy(true);
    setError(null);
    try {
      await record("dealer_order", payload);
      onSaved();
      onClose();
    } catch {
      setError("It could not be saved on this device. Try again.");
      setBusy(false);
    }
  }

  return (
    <SidePanel title="Record an order" crumb={displayAccountName(dealer.name)} onClose={onClose}>
      <form
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="t-sub">An order this dealer placed, even through a distributor.</p>
        <label className="rec-field">
          <span>Day of the order</span>
          <input type="date" className="field" value={day} max={isoOf(new Date())} onChange={(e) => setDay(e.target.value)} />
        </label>
        <Choice
          legend="What was it for?"
          value={kind}
          onChange={setKind}
          options={[
            { key: "STOCK", label: "Stock", hint: "To keep on their yard and sell" },
            { key: "PROJECT", label: "Project", hint: "For one job, already sold" },
          ]}
        />
        <label className="rec-field">
          <span>How many LF</span>
          <input
            className="field"
            inputMode="decimal"
            placeholder="Leave empty if you do not know"
            value={lf}
            onChange={(e) => setLf(e.target.value)}
          />
        </label>
        <div className="rec-field">
          <span>Bought through</span>
          <ChipSelect label="The distributor it was bought through" allLabel="Not known" value={house} options={houses} onChange={setHouse} />
        </div>
        <label className="rec-field">
          <span>Note</span>
          <textarea className="field" rows={2} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && (
          <p className="op-alert" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save the order"}
        </button>
      </form>
    </SidePanel>
  );
}

export function StockPanel({ dealer, onClose, onSaved }: { dealer: Dealer; onClose: () => void; onSaved: () => void }) {
  const { profile } = useOffline();
  const [outcome, setOutcome] = useState<StockCheck["outcome"] | null>(null);
  const [reorder, setReorder] = useState(() => inDays(30));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = isoOf(new Date());

  async function save() {
    if (!profile || busy) return;
    if (!outcome) return setError("Say if it is selling or not.");
    if (outcome === "SELLING" && reorder && reorder < today) return setError("The next order is a day to come.");
    if (outcome === "NOT_MOVING" && !note.trim()) return setError("Write the plan to win them back.");
    const payload = {
      id: crypto.randomUUID(),
      org_id: profile.orgId,
      account_id: dealer.id,
      checked_on: today,
      outcome,
      reorder_on: outcome === "SELLING" ? reorder || null : null,
      note: note.trim() || null,
    };
    if (!dealerStockCheckCreateSchema.safeParse(payload).success) return setError("Something in the form is not right.");
    setBusy(true);
    setError(null);
    try {
      await record("dealer_stock_check", payload);
      onSaved();
      onClose();
    } catch {
      setError("It could not be saved on this device. Try again.");
      setBusy(false);
    }
  }

  return (
    <SidePanel title="Check the stock" crumb={displayAccountName(dealer.name)} onClose={onClose}>
      <form
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="t-sub">Look at how much is left on their yard, and ask what is moving.</p>
        <Choice
          legend="What did you find?"
          value={outcome}
          onChange={setOutcome}
          options={[
            { key: "SELLING", label: "It is selling", hint: "Say when they should order again" },
            { key: "NOT_MOVING", label: "It is not moving", hint: "The dealer is marked At risk, with your plan" },
          ]}
        />
        {outcome === "SELLING" && (
          <label className="rec-field">
            <span>Next order expected</span>
            <input type="date" className="field" value={reorder} min={today} onChange={(e) => setReorder(e.target.value)} />
          </label>
        )}
        {outcome && (
          <label className="rec-field">
            <span>{outcome === "NOT_MOVING" ? "The plan to win them back" : "Note"}</span>
            <textarea
              className="field"
              rows={3}
              placeholder={outcome === "NOT_MOVING" ? "What will you do, and by when?" : "How much is left, what is moving (optional)"}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p className="op-alert" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
      </form>
    </SidePanel>
  );
}
