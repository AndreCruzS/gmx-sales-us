"use client";

// SHIPPING & DELIVERY'S OWN FIELDS: where the pallet goes and how it travels.
//
// Three short blocks — who receives it and where, who to call there, the
// freight — and the distributor's branch it goes through. Each field saves
// when it is left, with its line in the history. Most pallets go to the yard
// the wall is for, so while nothing says where this one goes, one button
// starts the address from the yard's own. Everyone else in the module reads
// what was written.

import { useEffect, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { fetchDistributorBranches, setDelivery } from "@/lib/walls/data";
import {
  DELIVERY_FIELDS,
  deliveryPlace,
  money,
  storeAddress,
  trackingLink,
  type DeliveryField,
} from "@/lib/walls/delivery";
import { fullDate } from "@/lib/walls/format";
import { canWriteStep } from "@/lib/walls/steps";
import type { WallDelivery, WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

const GROUPS: { key: DeliveryField["group"]; label: string }[] = [
  { key: "to", label: "Deliver to" },
  { key: "contact", label: "Contact at the site" },
  { key: "freight", label: "Freight" },
];

export function WallDeliveryFields({
  wall,
  delivery,
  onChanged,
}: {
  wall: WallInfo;
  delivery: WallDelivery | null;
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<{ id: string; label: string }[]>([]);
  const canWrite = canWriteStep(access, defs, "shipping", wall);

  useEffect(() => {
    if (!canWrite) return;
    let stale = false;
    fetchDistributorBranches()
      .then((list) => {
        if (!stale) setBranches(list);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [canWrite]);

  async function save(patch: Record<string, string | null>) {
    setSaving(true);
    setError(null);
    try {
      await setDelivery(wall.id, patch);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(false);
    }
  }

  // As text, whatever the column holds (the freight's cost comes back a number).
  const value = (f: DeliveryField): string | null => {
    const v = delivery?.[f.key] ?? null;
    return v === null ? null : String(v);
  };
  // The store's point of contact, to start from: most pallets go to the store.
  const store = storeAddress(wall, delivery);
  const track = trackingLink(delivery?.tracking_url);

  if (!canWrite) {
    const said = DELIVERY_FIELDS.filter((f) => value(f) && f.group !== "to");
    const place = deliveryPlace(delivery);
    if (!delivery || (!place && !delivery.recipient && said.length === 0 && !delivery.distributor)) {
      return (
        <section className="dw-own" aria-label="Delivery">
          <h3 className="dw-own-name">Delivery</h3>
          <p className="t-hint">Nothing said of the delivery yet.</p>
        </section>
      );
    }
    return (
      <section className="dw-own" aria-label="Delivery">
        <h3 className="dw-own-name">Delivery</h3>
        <dl className="dw-facts">
          {(delivery.recipient || place) && (
            <div className="dw-fact-wide">
              <dt>Deliver to</dt>
              <dd>{[delivery.recipient, place].filter(Boolean).join(" · ")}</dd>
            </div>
          )}
          {said.map((f) => (
            <div key={f.key} className={f.kind === "long" ? "dw-fact-wide" : undefined}>
              <dt>{f.label}</dt>
              <dd className={f.kind === "long" ? "dw-notes-read" : f.kind === "money" ? "dw-measure-fact" : undefined}>
                {f.kind === "date" ? (
                  fullDate(value(f))
                ) : f.kind === "money" ? (
                  money(value(f))
                ) : f.kind === "link" && track ? (
                  <a href={track} target="_blank" rel="noopener noreferrer" className="dw-link">
                    Track the shipment
                  </a>
                ) : (
                  value(f)
                )}
              </dd>
            </div>
          ))}
          {delivery.distributor && (
            <div className="dw-fact-wide">
              <dt>Distributor</dt>
              <dd>{delivery.distributor}</dd>
            </div>
          )}
        </dl>
      </section>
    );
  }

  return (
    <section className="dw-own dw-delivery" aria-label="Delivery" aria-busy={saving}>
      <h3 className="dw-own-name">Delivery</h3>
      {GROUPS.map((g) => (
        <div key={g.key} className="dw-delivery-group">
          <div className="dw-delivery-head">
            <h4 className="dw-label">{g.label}</h4>
            {g.key === "to" && store && (
              <button type="button" className="dw-link" disabled={saving} onClick={() => void save(store)}>
                Use the store’s address
              </button>
            )}
          </div>
          <div className="dw-fields">
            {DELIVERY_FIELDS.filter((f) => f.group === g.key).map((f) => {
              const now = value(f);
              const onBlur = (e: { target: { value: string } }) => {
                const next = e.target.value.trim() || null;
                if (next !== now) void save({ [f.key]: next });
              };
              return (
                <label key={f.key} className={`dw-field${f.kind === "long" ? " dw-field-wide" : ""}`}>
                  <span className="dw-label">{f.label}</span>
                  {f.kind === "long" ? (
                    <textarea
                      className="field dw-notes"
                      rows={3}
                      key={`${f.key}-${now ?? ""}`}
                      defaultValue={now ?? ""}
                      onBlur={onBlur}
                    />
                  ) : (
                    <input
                      type={f.kind === "date" ? "date" : f.kind === "link" ? "url" : "text"}
                      inputMode={f.kind === "money" ? "decimal" : undefined}
                      className={`field${f.kind === "money" ? " dw-fig-field" : ""}`}
                      key={`${f.key}-${now ?? ""}`}
                      defaultValue={now ?? ""}
                      placeholder={f.placeholder}
                      onBlur={onBlur}
                    />
                  )}
                  {/* Once saved, the link is there to try: it is what the e-mail's button opens. */}
                  {f.kind === "link" && track && (
                    <a href={track} target="_blank" rel="noopener noreferrer" className="dw-link">
                      Open the tracking page
                    </a>
                  )}
                  {f.kind === "money" && now && <span className="dw-measure-read">{money(now)}</span>}
                </label>
              );
            })}
            {g.key === "freight" && (
              <div className="dw-field dw-field-pick dw-field-wide" role="group" aria-label="Distributor">
                <span className="dw-label">Distributor</span>
                <ChipSelect
                  label="The distributor branch the pallet goes through"
                  allLabel="None"
                  value={delivery?.distributor_branch_id ?? ""}
                  options={
                    // The branch on the wall is offered even before the list arrives.
                    branches.length > 0
                      ? branches
                      : delivery?.distributor_branch_id && delivery.distributor
                        ? [{ id: delivery.distributor_branch_id, label: delivery.distributor }]
                        : []
                  }
                  disabled={saving}
                  onChange={(id) => void save({ distributor_branch_id: id || null })}
                />
              </div>
            )}
          </div>
        </div>
      ))}
      <p className="t-hint">Each field saves when you leave it.</p>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
