"use client";

// THE PRINT ORDER — the first thing on step 6 (meeting of 8 Dec 2026). The
// print shop's own number, the one Juan answers to, and the day he promised
// the pieces. Production is handed the project only once both are said: the
// step is not completed without them. (That day is not the step's own "Deliver
// by": step 6 is done when the order is placed.)

import { useState } from "react";
import { setPrintOrder } from "@/lib/walls/data";
import { fullDate } from "@/lib/walls/format";
import { canWriteStep, printOrderMissing } from "@/lib/walls/steps";
import type { WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

export function WallPrintOrder({ wall, onChanged }: { wall: WallInfo; onChanged: () => Promise<void> }) {
  const { access, defs } = useWallShell();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canWrite = canWriteStep(access, defs, "signage", wall);
  const missing = printOrderMissing(wall);

  async function save(field: "print_order_no" | "print_expected_on", value: string) {
    const next = value.trim() || null;
    if (next === (wall[field] ?? null)) return;
    setSaving(true);
    setError(null);
    try {
      await setPrintOrder(wall.id, { [field]: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(false);
    }
  }

  if (!canWrite) {
    return (
      <section className="dw-own" aria-label="Print order">
        <h3 className="dw-own-name">Print order</h3>
        <dl className="dw-facts">
          <div>
            <dt>Order number</dt>
            <dd className="dw-measure-fact">{wall.print_order_no ?? "—"}</dd>
          </div>
          <div>
            <dt>Expected delivery</dt>
            <dd>{wall.print_expected_on ? fullDate(wall.print_expected_on) : "—"}</dd>
          </div>
        </dl>
      </section>
    );
  }

  return (
    <section className="dw-own" aria-label="Print order" aria-busy={saving}>
      <h3 className="dw-own-name">Print order</h3>
      <div className="dw-fields">
        <label className="dw-field">
          <span className="dw-label">Order number</span>
          <input
            type="text"
            className="field dw-fig-field"
            maxLength={80}
            key={`no-${wall.print_order_no ?? ""}`}
            defaultValue={wall.print_order_no ?? ""}
            placeholder="The print shop’s own number"
            onBlur={(e) => void save("print_order_no", e.target.value)}
          />
        </label>
        <label className="dw-field">
          <span className="dw-label">Expected delivery</span>
          <input
            type="date"
            className="field"
            key={`on-${wall.print_expected_on ?? ""}`}
            defaultValue={wall.print_expected_on ?? ""}
            onBlur={(e) => void save("print_expected_on", e.target.value)}
          />
        </label>
      </div>
      <p className="t-hint">
        {missing
          ? "The step is completed once both are said: Production asks the print shop by this number."
          : "The day the print shop promised the pieces in Miami."}
      </p>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
