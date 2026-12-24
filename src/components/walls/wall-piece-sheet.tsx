"use client";

// THE PIECES, TO PRINT (Gabriela, 8 Dec): when the boxes reach Miami she opens
// them against a list — the picture, what it is, its size, how many, where it
// stands. The sheet is drawn only for the printer; the page itself does not
// change. Pictures are fetched when printing is asked, and the print waits for
// them.

import { useState } from "react";
import { signedUrls } from "@/lib/walls/data";
import type { WallDocument } from "@/lib/walls/files";
import { sizeLabel } from "@/lib/walls/measure";
import { orderCode, orderKindLabel, orderLine, ordersOfPiece } from "@/lib/walls/orders";
import { arrivalLabel, signName } from "@/lib/walls/signage";
import type { WallInfo, WallOrder, WallSignageItem } from "@/lib/walls/types";

export function WallPieceSheet({
  wall,
  items,
  orders,
  art,
}: {
  wall: WallInfo;
  items: WallSignageItem[];
  orders: WallOrder[];
  art: WallDocument[];
}) {
  const [urls, setUrls] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The first artwork of each piece, in its small copy.
  const picture = (item: WallSignageItem) => {
    const f = art.find((d) => d.current.signage_item_id === item.id)?.current;
    return f ? (f.thumb_path ?? f.view_path) : null;
  };

  async function print() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const paths = items.map(picture).filter((p): p is string => !!p);
      setUrls(paths.length ? await signedUrls(paths) : {});
      // Let the sheet draw, and its pictures arrive, before the printer is asked.
      await new Promise((r) => setTimeout(r, 50));
      await Promise.all(
        [...document.querySelectorAll<HTMLImageElement>(".dw-sheet img")].map((img) =>
          img.complete ? null : img.decode().catch(() => undefined),
        ),
      );
      window.print();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The sheet could not be made");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="dw-upload-btn dw-sheet-btn" disabled={busy} onClick={() => void print()}>
        {busy ? "Preparing…" : "Print the pieces"}
      </button>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      {urls !== null && (
        <section className="dw-sheet" aria-hidden="true">
          <header className="dw-sheet-head">
            <h1>{wall.account_name}</h1>
            <p>
              <span className="dw-sheet-fig">{wall.code}</span>
              {" · "}Plaques &amp; Signage
            </p>
            {orders.map((o) => (
              <p key={o.id}>
                <span className="dw-sheet-fig">{orderCode(wall.code, o)}</span> {o.name ?? orderKindLabel(o.kind)}: {orderLine(o)}
              </p>
            ))}
          </header>
          <table className="dw-sheet-table">
            <thead>
              <tr>
                <th>Piece</th>
                <th>Picture</th>
                <th>Type</th>
                <th>Size</th>
                <th>Qty</th>
                <th>Content &amp; specs</th>
                <th>Order</th>
                <th>Arrival</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => {
                const path = picture(item);
                return (
                  <tr key={item.id}>
                    <td>
                      <span className="dw-sheet-fig">{i + 1}</span> {signName(item)}
                    </td>
                    {/* A signed, short-lived address of the module's own bucket: next/image has nothing to optimise for paper. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <td>{path && urls[path] ? <img src={urls[path]} alt="" /> : "—"}</td>
                    <td>{item.type ?? "—"}</td>
                    <td className="dw-sheet-fig">{sizeLabel(item.width_in, item.height_in) || "—"}</td>
                    <td className="dw-sheet-fig">{item.quantity}</td>
                    <td>{item.content ?? ""}</td>
                    <td className="dw-sheet-fig">{ordersOfPiece(wall.code, orders, item.id) || "—"}</td>
                    <td>{arrivalLabel(item.arrival)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
