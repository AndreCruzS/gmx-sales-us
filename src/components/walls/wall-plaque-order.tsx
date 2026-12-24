"use client";

// THE METAL PLAQUES FOR THE PRINTER — on Plaques & Signage. One PDF with every
// metal plaque of an order, one page a piece (plaque-order.ts). It is offered
// once the checklist is signed: what is signed is what is ordered. A plaque
// with no art is named here, before anybody sends an order that is short of it.
//
// It lives inside each order (wall-orders.tsx). While the plaques are in no
// order yet, the section below says where they stand, and the way to the
// checklist.

import { useMemo, useState } from "react";
import { plaqueBytes } from "@/lib/walls/data";
import { mergePlaques, plaqueFileName, plaqueOrder } from "@/lib/walls/plaque-order";
import { isPlaque } from "@/lib/walls/plaques";
import type { WallInfo, WallSignageItem } from "@/lib/walls/types";
import { usePlaqueArt } from "./use-plaque-art";

/** The plaques in one PDF, and the ones it cannot hold. */
export function PlaquesPdf({
  plaques,
  fileOf,
  account,
}: {
  plaques: WallSignageItem[];
  /** What the file is named by: the order's code. */
  fileOf: string;
  account: string;
}) {
  const { art, known, failed } = usePlaqueArt(plaques);
  const order = plaqueOrder(plaques, art);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const parts = [];
      for (const p of order.pages) parts.push({ bytes: await plaqueBytes(p.path), count: p.count });
      const pdf = await mergePlaques(parts);
      const href = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = href;
      a.download = plaqueFileName(fileOf, account);
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (e) {
      setError(e instanceof Error ? `The PDF could not be made: ${e.message}` : "The PDF could not be made");
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <p className="dw-own-line">The plaques&rsquo; art could not be read. Reload the page to try again.</p>;
  if (!known) return <p className="t-hint">Looking for the plaques&rsquo; art…</p>;
  return (
    <>
      {order.covered > 0 && (
        <div className="dw-chk-acts" aria-busy={busy}>
          <button type="button" className="dw-upload-btn" disabled={busy} onClick={() => void download()}>
            {busy ? "Making the PDF…" : "Download the plaques in one PDF"}
          </button>
          <span className="t-hint">
            {order.covered} page{order.covered === 1 ? "" : "s"}, one for each plaque
          </span>
        </div>
      )}
      {order.missing.length > 0 && (
        <div className="dw-chk-warn" role="status">
          {order.covered > 0 ? "Not in the PDF, because they have" : "These plaques have"} no art in the system:
          <ul className="dw-plq-missing">
            {order.missing.map((m, i) => (
              <li key={`${i}-${m}`}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function WallPlaqueOrder({
  wall,
  items,
  onChecklist,
}: {
  wall: WallInfo;
  /** The project's pieces that are in no order yet. */
  items: WallSignageItem[];
  /** Goes to Marketing's step, where the checklist is. */
  onChecklist: () => void;
}) {
  const plaques = useMemo(() => items.filter((i) => isPlaque(i)), [items]);
  const pieces = plaques.reduce((sum, i) => sum + Math.max(1, i.quantity || 1), 0);
  const locked = !!wall.signs_locked_at;
  return (
    <section className="dw-own" aria-label="Metal plaques for the printer">
      <h3 className="dw-own-name">Metal plaques for the printer</h3>
      {plaques.length === 0 ? (
        <p className="dw-own-line">No metal plaque on the sign checklist yet.</p>
      ) : !locked ? (
        <p className="dw-own-line">
          {pieces} plaque{pieces === 1 ? "" : "s"} on the sign checklist. Their PDF is made here once everybody has signed it.
        </p>
      ) : (
        <PlaquesPdf plaques={plaques} fileOf={wall.code} account={wall.account_name} />
      )}
      {!locked && (
        <button type="button" className="dw-link dw-plq-go" onClick={onChecklist}>
          Open the sign checklist
        </button>
      )}
    </section>
  );
}
