"use client";

// THE SHIPPING ALERT, on the shipping step. Before the step is completed it
// says who will be told; after, whether they were — and when the alert did not
// go (mail not set up, nobody to tell, the mail server refusing), why, with a
// button to send it. An alert is owed once per completion: a step reopened and
// completed again tells them again.

import { useState } from "react";
import { sendShippingAlert } from "@/lib/walls/data";
import { shippingAlertRecipients, shippingAlertState } from "@/lib/walls/alerts";
import { personName } from "@/lib/walls/events";
import { shortDateTime } from "@/lib/walls/format";
import type { WallEvent, WallInfo, WallStep, WallStepDef } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export function WallShippingAlert({
  wall,
  step,
  def,
  steps,
  events,
  onChanged,
}: {
  wall: WallInfo;
  step: WallStep;
  def: WallStepDef;
  steps: WallStep[];
  events: WallEvent[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs, people } = useWallShell();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state = shippingAlertState(events, defs);
  const names = shippingAlertRecipients(wall, steps, defs).map((id) => personName(id, people));
  const canSend = access.member && (access.admin || access.teamIds.includes(def.team_id));
  const skipped = step.status === "skipped";
  if (skipped || wall.archived_at) return null;

  async function send() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await sendShippingAlert(wall.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The alert was not sent");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <section className="dw-alert" aria-label="Shipping alert">
      <h3 className="dw-label">Shipping alert</h3>
      {state.sent ? (
        <p className="dw-alert-line">
          Sent to {list(((state.sent.params.to as string[] | undefined) ?? []).map((id) => personName(id, people)))}
          <time dateTime={state.sent.created_at}>{shortDateTime(state.sent.created_at)}</time>
        </p>
      ) : names.length === 0 ? (
        <p className="dw-alert-line">
          Nobody to tell yet. Set the sales rep, the project owner or who has Installation.
        </p>
      ) : state.due ? (
        <p className="dw-alert-line" data-owed>
          Not sent yet to {list(names)}.
        </p>
      ) : (
        <p className="dw-alert-line">When this step is completed, an e-mail goes to {list(names)}.</p>
      )}
      {state.due && canSend && names.length > 0 && (
        <button type="button" className="dw-upload-btn" disabled={busy} onClick={send}>
          {busy ? "Sending…" : "Send the shipping alert"}
        </button>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
