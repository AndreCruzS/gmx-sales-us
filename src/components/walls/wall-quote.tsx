"use client";

// THE PRINTER'S QUOTE, dropped on its order (step 6; Andre, 26 Dec 2026).
//
// The PDF goes to its private place and is read; what was read is shown to be
// checked, and NOTHING is saved until somebody presses. A paper that cannot be
// read leaves the same form empty: the PDF is kept all the same. What of the
// reading is believed is lib/walls/quote.ts.

import { useEffect, useMemo, useRef, useState } from "react";
import { dropQuote, putQuote, quoteUrl, readQuote, saveQuote } from "@/lib/walls/data";
import { orderCode, orderKindLabel, orderPieces, parsePrice, piecesLabel, priceLabel } from "@/lib/walls/orders";
import { quoteFound, startingPrices, type QuoteFound } from "@/lib/walls/quote";
import type { WallInfo, WallOrder } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

/** The PDF in a tab of its own. The tab is opened in the click, before the link is asked for, or it is blocked. */
export async function openQuote(path: string): Promise<void> {
  const tab = window.open("about:blank", "_blank");
  try {
    const url = await quoteUrl(path);
    if (!tab) throw new Error("The browser did not let the PDF open in a new tab");
    tab.opener = null;
    tab.location.href = url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

const NOTHING: QuoteFound = { number: "", readyOn: "", totalCents: null, parts: [], warnings: [] };

export function QuotePanel({
  wall,
  order,
  orders,
  file,
  onClose,
  onSaved,
}: {
  wall: WallInfo;
  order: WallOrder;
  orders: WallOrder[];
  file: File;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { orgId } = useWallShell();
  const [path, setPath] = useState<string | null>(null);
  const [found, setFound] = useState<QuoteFound | null>(null);
  const [number, setNumber] = useState("");
  const [readyOn, setReadyOn] = useState("");
  /** The orders it covers; the one it was dropped on is always there. */
  const [covers, setCovers] = useState<string[]>([order.id]);
  const [covering, setCovering] = useState(false);
  /** The prices somebody typed; the others are the reading's. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(false);

  // Only what was sent has a quote.
  const others = orders.filter((o) => o.id !== order.id && o.sent_on);
  const listed = orders.filter((o) => o.id === order.id || o.sent_on);
  const covered = listed.filter((o) => covers.includes(o.id));
  const starting = useMemo(
    () => startingPrices(found ?? NOTHING, orders.filter((o) => covers.includes(o.id))),
    [found, orders, covers],
  );
  // What the paper does not say, somebody may have typed already: that stays, unless another PDF said it.
  const kept = (id: string) => {
    const o = orders.find((x) => x.id === id);
    return o && !o.quote && o.price !== null ? o.price.toFixed(2) : "";
  };
  const priceOf = (id: string) => typed[id] ?? (starting[id] || kept(id));

  // Put and read once, when the panel opens. Closed without saving, what was put is taken back.
  useEffect(() => {
    let gone = false;
    let put: string | null = null;
    const takeBack = () => {
      if (put && !saved.current) void dropQuote(put).catch(() => undefined);
    };
    (async () => {
      put = await putQuote(orgId, wall.id, file);
      if (gone) return takeBack();
      setPath(put);
      let read = NOTHING;
      try {
        read = quoteFound(await readQuote(put), order.sent_on);
      } catch {
        read = { ...NOTHING, warnings: ["The quote could not be read. Its PDF is kept: type what it says."] };
      }
      if (gone) return;
      setFound(read);
      setNumber(read.number || (order.quote ? "" : (order.quote_no ?? "")));
      setReadyOn(read.readyOn || (order.quote ? "" : (order.ready_on ?? "")));
      // The paper names two POs: the orders of their kinds that still wait for a quote are ticked to begin with.
      if (read.parts.length > 1 && others.length > 0) {
        const kinds = read.parts.map((p) => p.kind);
        setCovers([
          order.id,
          ...others.filter((o) => !o.quote_no && o.kind !== order.kind && kinds.includes(o.kind)).map((o) => o.id),
        ]);
        setCovering(true);
      }
    })().catch((e: unknown) => {
      if (!gone) setError(e instanceof Error ? e.message : "The PDF did not go up");
    });
    return () => {
      gone = true;
      takeBack();
    };
    // The panel is keyed by its file: it opens once for each.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!path) return;
    if (!number.trim()) return setError("Say the quote\u2019s number");
    const list: { id: string; price: string | null }[] = [];
    for (const o of covered) {
      const price = parsePrice(priceOf(o.id));
      if (price === undefined) return setError("A price is an amount in dollars, like 145.52");
      list.push({ id: o.id, price });
    }
    setSaving(true);
    setError(null);
    try {
      await saveQuote(wall.id, { path, fileName: file.name, number: number.trim(), readyOn: readyOn || null, orders: list });
      saved.current = true;
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
      setSaving(false);
    }
  }

  const said = covered.reduce((n, o) => n + Math.round(Number(parsePrice(priceOf(o.id)) ?? 0) * 100), 0);
  const left = found?.totalCents == null ? null : found.totalCents - said;

  const priceField = (o: WallOrder, label?: string) => (
    <input
      type="text"
      inputMode="decimal"
      className="field dw-fig-field"
      aria-label={label}
      value={priceOf(o.id)}
      placeholder="0.00"
      disabled={saving}
      onChange={(e) => setTyped({ ...typed, [o.id]: e.target.value })}
    />
  );

  return (
    <div className="dw-quo" role="group" aria-label={`The quote of ${orderCode(wall.code, order)}`} aria-busy={!found || saving}>
      <div className="dw-quo-head">
        <b>{found ? "Check what was read" : error ? "The quote" : "Reading the quote\u2026"}</b>
        <span>{file.name}</span>
        {path && (
          <button
            type="button"
            className="dw-link"
            onClick={() =>
              openQuote(path).catch((e: unknown) => setError(e instanceof Error ? e.message : "The quote could not be opened"))
            }
          >
            Open the PDF
          </button>
        )}
      </div>

      {found && (
        <>
          <div className="dw-fields">
            <label className="dw-field">
              <span className="dw-label">Quote number</span>
              <input
                type="text"
                className="field dw-fig-field"
                maxLength={80}
                value={number}
                placeholder="The printer’s number"
                disabled={saving}
                onChange={(e) => setNumber(e.target.value)}
              />
            </label>
            <label className="dw-field">
              <span className="dw-label">Ready on</span>
              <input
                type="date"
                className="field"
                value={readyOn}
                disabled={saving}
                onChange={(e) => setReadyOn(e.target.value)}
              />
            </label>
            {!covering && (
              <label className="dw-field">
                <span className="dw-label">Price, tax included</span>
                {priceField(order)}
              </label>
            )}
          </div>
          {found.warnings.map((w) => (
            <p key={w} className="dw-quo-warn">
              {w}
            </p>
          ))}

          {covering && (
            <>
              <ul className="dw-quo-cover">
                {listed.map((o) => (
                  <li key={o.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={covers.includes(o.id)}
                        disabled={saving || o.id === order.id}
                        onChange={(e) =>
                          setCovers(e.target.checked ? [...covers, o.id] : covers.filter((id) => id !== o.id))
                        }
                      />
                      <span>
                        <span className="dw-ord-code">{orderCode(wall.code, o)}</span>
                        {orderKindLabel(o.kind)}, {piecesLabel(orderPieces(o)).toLowerCase()}
                        {o.quote_no && o.id !== order.id && `, has quote ${o.quote_no}`}
                      </span>
                    </label>
                    {covers.includes(o.id) && priceField(o, `Price of ${orderCode(wall.code, o)}, tax included`)}
                  </li>
                ))}
              </ul>
              {found.parts.length > 0 && (
                <p className="t-hint">
                  With tax:{" "}
                  {found.parts.map((p) => `PO ${p.po} is ${priceLabel(p.cents / 100)}`).join(", ")}
                </p>
              )}
              {left !== null && (
                <p className="dw-quo-sum">
                  <span>
                    Total on the quote <b>{priceLabel(found.totalCents! / 100)}</b>
                  </span>
                  <span>
                    {left < 0 ? "Over by" : "Left to say"} <b>{priceLabel(Math.abs(left) / 100)}</b>
                  </span>
                </p>
              )}
            </>
          )}
        </>
      )}

      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      <div className="dw-chk-acts">
        {found && (
          <button type="button" className="dw-upload-btn" disabled={saving} onClick={() => void save()}>
            {saving
              ? "Saving\u2026"
              : covered.length > 1
                ? `Save to ${covered.length} orders`
                : `Save to ${orderCode(wall.code, order)}`}
          </button>
        )}
        {found && !covering && others.length > 0 && (
          <button type="button" className="dw-link" disabled={saving} onClick={() => setCovering(true)}>
            It also covers another order
          </button>
        )}
        <button type="button" className="dw-link" disabled={saving} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
