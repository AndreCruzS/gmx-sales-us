"use client";

// THE PRINT ORDERS — the first thing on step 6 (the design of 24 Dec 2026).
//
// A project goes to the printer as orders: the metal plaques, the black signs,
// and later whatever came short or broken. Each is one block: its code, what
// it is of, where it stands, what is in it. Where it stands is never chosen:
// "I sent it to the printer" makes it await its quote; the quote's number and
// the day it is ready make it quoted; "It arrived" marks its pieces arrived.
// The rules are the database's; the price is handed only to who may see it.

import { useRef, useState } from "react";
import { makeOrders, orderArrived, removeOrder, saveOrder, type OrderPatch } from "@/lib/walls/data";
import { fullDate } from "@/lib/walls/format";
import { localDay } from "@/lib/walls/logic";
import { sizeLabel } from "@/lib/walls/measure";
import {
  ORDER_KINDS,
  ORDER_STATE_LABEL,
  itemsOfOrder,
  orderCode,
  orderKindLabel,
  orderPieces,
  orderState,
  ordersMissing,
  parsePrice,
  piecesForKind,
  piecesLabel,
  priceLabel,
  unordered,
} from "@/lib/walls/orders";
import { plaqueKey } from "@/lib/walls/plaque-order";
import { isPlaque } from "@/lib/walls/plaques";
import { serialQueue } from "@/lib/walls/queue";
import { MAX_QUANTITY, signName } from "@/lib/walls/signage";
import { canWriteStep } from "@/lib/walls/steps";
import type { WallInfo, WallOrder, WallOrderKind, WallSignageItem } from "@/lib/walls/types";
import { usePlaqueArt } from "./use-plaque-art";
import { useWallShell } from "./wall-context";
import { PlaquesPdf } from "./wall-plaque-order";
import { openQuote, QuotePanel } from "./wall-quote";

type Pick = { id: string; quantity: number };

/** What a sign says of itself on one line: a plaque its four words, a store's sign its words and its size. */
function pieceWords(item: WallSignageItem): string {
  if (isPlaque(item)) return signName(item);
  const size = sizeLabel(item.width_in, item.height_in);
  return [item.store_label ?? item.content ?? signName(item), size].filter(Boolean).join(" · ");
}

/** The pieces an order is for: ticked, each with how many of it. */
function PiecePicker({
  items,
  picked,
  disabled,
  onChange,
}: {
  items: WallSignageItem[];
  picked: Pick[];
  disabled: boolean;
  onChange: (next: Pick[]) => void;
}) {
  return (
    <ul className="dw-ord-picks">
      {items.map((item) => {
        const mine = picked.find((p) => p.id === item.id);
        return (
          <li key={item.id}>
            <label>
              <input
                type="checkbox"
                checked={!!mine}
                disabled={disabled}
                onChange={() =>
                  onChange(
                    mine
                      ? picked.filter((p) => p.id !== item.id)
                      : [...picked, { id: item.id, quantity: item.quantity }],
                  )
                }
              />
              <span>{pieceWords(item)}</span>
            </label>
            {mine && (
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_QUANTITY}
                className="field dw-fig-field dw-ord-qty"
                aria-label={`How many of ${pieceWords(item)}`}
                defaultValue={mine.quantity}
                disabled={disabled}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY) {
                    onChange(picked.map((p) => (p.id === item.id ? { ...p, quantity: n } : p)));
                  }
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function WallOrders({
  wall,
  orders,
  items,
  seesPrice,
  onChanged,
}: {
  wall: WallInfo;
  orders: WallOrder[];
  items: WallSignageItem[];
  seesPrice: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  // Saves wait their turn: a field left while another save is in flight is saved after it.
  const [queue] = useState(serialQueue);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Counts the refusals: a field whose value was refused is drawn again with what is kept.
  const [refused, setRefused] = useState(0);
  const [asking, setAsking] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ id: string; picked: Pick[] } | null>(null);
  const [making, setMaking] = useState<{ kind: WallOrderKind | null; name: string; pieces: string; picked: Pick[] } | null>(
    null,
  );
  /** The quote being read or checked: its PDF, and the order it was dropped on. */
  const [quoting, setQuoting] = useState<{ orderId: string; file: File } | null>(null);
  const quoteInput = useRef<HTMLInputElement>(null);
  const quoteFor = useRef<string | null>(null);
  const { art, urls } = usePlaqueArt(items);
  const busy = pending > 0;
  const canWrite = canWriteStep(access, defs, "signage", wall);
  const signed = !!wall.signs_locked_at;
  const left = unordered(orders, items);
  const missing = ordersMissing(wall.code, orders);
  const waiting = orders.filter((o) => orderState(o) === "awaiting").length;

  /** True when it was kept. */
  function run(fn: () => Promise<unknown>): Promise<boolean> {
    setPending((n) => n + 1);
    return new Promise((resolve) => {
      void queue(async () => {
        setError(null);
        let kept = false;
        try {
          await fn();
          kept = true;
        } catch (e) {
          setError(e instanceof Error ? e.message : "That did not save");
          setRefused((n) => n + 1);
        } finally {
          await onChanged().catch(() => undefined);
          setPending((n) => n - 1);
          resolve(kept);
        }
      });
    });
  }
  const save = (o: WallOrder, patch: OrderPatch) => run(() => saveOrder(wall.id, o.id, patch));

  function pickKind(kind: WallOrderKind) {
    // The pieces in no order yet are what a new order is most often for.
    const free = unordered(orders, piecesForKind(kind, items));
    setMaking({ kind, name: making?.name ?? "", pieces: "", picked: free.map((i) => ({ id: i.id, quantity: i.quantity })) });
  }

  async function create() {
    if (!making?.kind) return;
    const { kind, name, pieces, picked } = making;
    const kept = await run(() =>
      saveOrder(wall.id, null, {
        kind,
        name: name.trim() || null,
        ...(picked.length ? { items: picked } : { pieces: pieces.trim() || null }),
      }),
    );
    if (kept) setMaking(null);
  }

  const contents = (o: WallOrder) => {
    const inside = itemsOfOrder(o, items);
    if (inside.length === 0) return null;
    return (
      <details className="dw-ord-in">
        <summary>What is in it</summary>
        <ul>
          {inside.map((item) => {
            const src = urls[art[plaqueKey(item) ?? ""]?.thumb_path ?? ""];
            return (
              <li key={item.id}>
                <span className="dw-ord-n">{item.quantity}</span>
                {/* The picture's place is kept for a plaque with no art yet, so the names stand in one column. */}
                {isPlaque(item) && (
                  <span className="dw-ord-pic">
                    {/* A signed link to our own bucket, already the right size. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src && <img src={src} alt="" loading="lazy" />}
                  </span>
                )}
                <span>{pieceWords(item)}</span>
              </li>
            );
          })}
        </ul>
      </details>
    );
  };

  const fields = (o: WallOrder) => (
    <div className="dw-fields">
      <label className="dw-field">
        <span className="dw-label">Sent on</span>
        <input
          type="date"
          className="field"
          key={`s-${o.sent_on ?? ""}-${refused}`}
          defaultValue={o.sent_on ?? ""}
          onBlur={(e) => {
            // Emptying the day is "not sent after all", which is a button of its own.
            if (!e.target.value) e.target.value = o.sent_on ?? "";
            else if (e.target.value !== o.sent_on) void save(o, { sent_on: e.target.value });
          }}
        />
      </label>
      <label className="dw-field">
        <span className="dw-label">Quote number</span>
        <input
          type="text"
          className="field dw-fig-field"
          maxLength={80}
          key={`q-${o.quote_no ?? ""}-${refused}`}
          defaultValue={o.quote_no ?? ""}
          placeholder="The printer’s number"
          onBlur={(e) => {
            const next = e.target.value.trim() || null;
            if (next !== (o.quote_no ?? null)) void save(o, { quote_no: next });
          }}
        />
      </label>
      <label className="dw-field">
        <span className="dw-label">Ready on</span>
        <input
          type="date"
          className="field"
          key={`r-${o.ready_on ?? ""}-${refused}`}
          defaultValue={o.ready_on ?? ""}
          onBlur={(e) => {
            const next = e.target.value || null;
            if (next !== (o.ready_on ?? null)) void save(o, { ready_on: next });
          }}
        />
      </label>
      {o.arrived_on && (
        <label className="dw-field">
          <span className="dw-label">Arrived on</span>
          <input
            type="date"
            className="field"
            key={`a-${o.arrived_on}-${refused}`}
            defaultValue={o.arrived_on}
            onBlur={(e) => {
              const next = e.target.value;
              if (!next) e.target.value = o.arrived_on ?? "";
              else if (next !== o.arrived_on) void run(() => orderArrived(o.id, next));
            }}
          />
        </label>
      )}
      {seesPrice && (
        <label className="dw-field">
          <span className="dw-label">Price</span>
          <input
            type="text"
            inputMode="decimal"
            className="field dw-fig-field"
            key={`p-${o.price ?? ""}-${refused}`}
            defaultValue={o.price === null ? "" : o.price.toFixed(2)}
            placeholder="0.00"
            onBlur={(e) => {
              const next = parsePrice(e.target.value);
              if (next === undefined) {
                setError("A price is an amount in dollars, like 145.52");
                return;
              }
              if ((next === null ? null : Number(next)) !== o.price) void save(o, { price: next });
            }}
          />
        </label>
      )}
    </div>
  );

  const facts = (o: WallOrder) => (
    <dl className="dw-facts">
      <div>
        <dt>Sent on</dt>
        <dd>{o.sent_on ? fullDate(o.sent_on) : "—"}</dd>
      </div>
      <div>
        <dt>Quote number</dt>
        <dd className="dw-measure-fact">{o.quote_no ?? "—"}</dd>
      </div>
      <div>
        <dt>Ready on</dt>
        <dd>{o.ready_on ? fullDate(o.ready_on) : "—"}</dd>
      </div>
      {seesPrice && (
        <div>
          <dt>Price</dt>
          <dd className="dw-measure-fact">{priceLabel(o.price)}</dd>
        </div>
      )}
    </dl>
  );

  function pickQuote(o: WallOrder) {
    quoteFor.current = o.id;
    quoteInput.current?.click();
  }
  const openPdf = (path: string) => {
    setError(null);
    openQuote(path).catch((e: unknown) => setError(e instanceof Error ? e.message : "The quote could not be opened"));
  };
  /** Its PDF, for who sees prices; whoever writes the step puts one or another. */
  const quoteActs = (o: WallOrder) =>
    seesPrice && (
      <>
        {o.quote && (
          <button type="button" className="dw-link" onClick={() => openPdf(o.quote!.path)}>
            Open the quote
          </button>
        )}
        {canWrite && (
          <button type="button" className="dw-link" disabled={busy || !!quoting} onClick={() => pickQuote(o)}>
            {o.quote ? "Replace the PDF" : "Add the quote\u2019s PDF"}
          </button>
        )}
      </>
    );

  const acts = (o: WallOrder) => {
    const state = orderState(o);
    const code = orderCode(wall.code, o);
    if (state === "draft") {
      if (asking === o.id) {
        return (
          <span className="dw-doc-ask">
            Remove {code}? Its pieces stay on the checklist.
            <button
              type="button"
              className="dw-link dw-danger"
              disabled={busy}
              onClick={() => void run(() => removeOrder(o.id)).then(() => setAsking(null))}
            >
              Yes, remove
            </button>
            <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
              Keep
            </button>
          </span>
        );
      }
      return (
        <>
          <button
            type="button"
            className="dw-upload-btn"
            disabled={busy}
            onClick={() => void save(o, { sent_on: localDay(new Date()) })}
          >
            I sent it to the printer
          </button>
          {piecesForKind(o.kind, items).length > 0 && (
            <button
              type="button"
              className="dw-link"
              disabled={busy}
              onClick={() => setPicking({ id: o.id, picked: o.items })}
            >
              Change the pieces
            </button>
          )}
          <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(o.id)}>
            Remove
          </button>
        </>
      );
    }
    if (state === "arrived") {
      return (
        <>
          {quoteActs(o)}
          <button type="button" className="dw-link" disabled={busy} onClick={() => void run(() => orderArrived(o.id, null))}>
            Not arrived after all
          </button>
        </>
      );
    }
    // What the order waits for is the button; the other is a link beside it.
    const waitsQuote = state === "awaiting" && seesPrice && !o.quote;
    return (
      <>
        {waitsQuote ? (
          <button type="button" className="dw-upload-btn" disabled={busy || !!quoting} onClick={() => pickQuote(o)}>
            Add the quote&rsquo;s PDF
          </button>
        ) : null}
        <button
          type="button"
          className={waitsQuote ? "dw-link" : "dw-upload-btn"}
          disabled={busy}
          onClick={() => void run(() => orderArrived(o.id, localDay(new Date())))}
        >
          It arrived
        </button>
        {!waitsQuote && quoteActs(o)}
        {state === "awaiting" && !o.quote_no && !o.ready_on && o.price === null && (
          <button type="button" className="dw-link" disabled={busy} onClick={() => void save(o, { sent_on: null })}>
            Not sent after all
          </button>
        )}
      </>
    );
  };

  return (
    <section className="dw-own dw-ords" aria-label="Print orders" aria-busy={busy}>
      <h3 className="dw-own-name">Print orders</h3>
      {orders.length === 0 ? (
        <p className="dw-own-line">No order yet.</p>
      ) : (
        <p className="dw-own-line">
          {orders.length} order{orders.length === 1 ? "" : "s"}
          {waiting > 0 && `, ${waiting} awaiting ${waiting === 1 ? "its quote" : "their quotes"}`}
        </p>
      )}

      <input
        ref={quoteInput}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        aria-label="The quote’s PDF"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && quoteFor.current) setQuoting({ orderId: quoteFor.current, file });
        }}
      />

      {orders.map((o) => {
        const state = orderState(o);
        const inside = itemsOfOrder(o, items);
        return (
          <article key={o.id} className="dw-ord" aria-label={orderCode(wall.code, o)}>
            <header className="dw-ord-head">
              <h4>
                <span className="dw-ord-code">{orderCode(wall.code, o)}</span> {orderKindLabel(o.kind)}
              </h4>
              <span className="dw-ord-count">{piecesLabel(orderPieces(o))}</span>
              <span className="dw-ord-state" data-state={state}>
                {ORDER_STATE_LABEL[state]}
                {state === "arrived" && ` ${fullDate(o.arrived_on)}`}
              </span>
            </header>
            {o.name && <p className="dw-own-line">{o.name}</p>}
            {quoting?.orderId === o.id && (
              <QuotePanel
                key={`${quoting.file.name}-${quoting.file.lastModified}`}
                wall={wall}
                order={o}
                orders={orders}
                file={quoting.file}
                onClose={() => setQuoting(null)}
                onSaved={async () => {
                  await onChanged().catch(() => undefined);
                  setQuoting(null);
                }}
              />
            )}
            {o.sent_on && quoting?.orderId !== o.id && (canWrite ? fields(o) : facts(o))}
            {picking?.id === o.id ? (
              <div>
                <PiecePicker
                  items={piecesForKind(o.kind, items)}
                  picked={picking.picked}
                  disabled={busy}
                  onChange={(picked) => setPicking({ id: o.id, picked })}
                />
                <div className="dw-chk-acts">
                  <button
                    type="button"
                    className="dw-upload-btn"
                    disabled={busy || picking.picked.length === 0}
                    onClick={() =>
                      void save(o, { items: picking.picked }).then((kept) => {
                        if (kept) setPicking(null);
                      })
                    }
                  >
                    Keep these pieces
                  </button>
                  <button type="button" className="dw-link" disabled={busy} onClick={() => setPicking(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                {contents(o)}
                {inside.some(isPlaque) && (signed || o.sent_on) && (
                  <PlaquesPdf plaques={inside.filter(isPlaque)} fileOf={orderCode(wall.code, o)} account={wall.account_name} />
                )}
                {canWrite && quoting?.orderId !== o.id && <div className="dw-chk-acts">{acts(o)}</div>}
                {!canWrite && seesPrice && o.quote && <div className="dw-chk-acts">{quoteActs(o)}</div>}
              </>
            )}
          </article>
        );
      })}

      {canWrite && signed && left.length > 0 && !making && (
        <div className="dw-chk-acts">
          <button
            type="button"
            className="dw-upload-btn"
            disabled={busy}
            onClick={() => void run(() => makeOrders(wall.id))}
          >
            {orders.length === 0 ? "Make the orders from the checklist" : "Put the rest in orders"}
          </button>
          <span className="t-hint">
            {left.length} line{left.length === 1 ? "" : "s"} of the signed checklist in no order: the metal plaques go in one,
            the black signs in another
          </span>
        </div>
      )}

      {canWrite &&
        (making ? (
          <div className="dw-ord dw-ord-new" role="group" aria-label="New order">
            <div className="chip-row dw-service-row" role="radiogroup" aria-label="What kind of order it is">
              {ORDER_KINDS.map((k) => (
                <button
                  key={k.key}
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={making.kind === k.key}
                  onClick={() => making.kind !== k.key && pickKind(k.key)}
                >
                  {k.label}
                </button>
              ))}
            </div>
            {making.kind && (
              <>
                {piecesForKind(making.kind, items).length > 0 && (
                  <PiecePicker
                    key={making.kind}
                    items={piecesForKind(making.kind, items)}
                    picked={making.picked}
                    disabled={busy}
                    onChange={(picked) => setMaking({ ...making, picked })}
                  />
                )}
                <div className="dw-fields">
                  {making.picked.length === 0 && (
                    <label className="dw-field">
                      <span className="dw-label">How many pieces</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="field dw-fig-field"
                        maxLength={4}
                        value={making.pieces}
                        onChange={(e) => setMaking({ ...making, pieces: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="dw-field">
                    <span className="dw-label">A word on it</span>
                    <input
                      type="text"
                      className="field"
                      maxLength={120}
                      value={making.name}
                      placeholder="The two that came broken"
                      onChange={(e) => setMaking({ ...making, name: e.target.value })}
                    />
                  </label>
                </div>
              </>
            )}
            <div className="dw-chk-acts">
              <button type="button" className="dw-upload-btn" disabled={busy || !making.kind} onClick={() => void create()}>
                Add the order
              </button>
              <button type="button" className="dw-link" disabled={busy} onClick={() => setMaking(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="dw-link dw-plq-go"
            disabled={busy}
            onClick={() => setMaking({ kind: null, name: "", pieces: "", picked: [] })}
          >
            New order
          </button>
        ))}

      {canWrite && missing && (
        <p className="t-hint">The step is completed once every order has its quote&rsquo;s number and the day it is ready.</p>
      )}
      {canWrite && seesPrice && orders.some((o) => o.sent_on) && (
        <p className="t-hint">
          The price and the quote&rsquo;s PDF are seen only by this step&rsquo;s people and the admins. Add the PDF on its
          order: what is in the Print order drawer is seen by everybody in the project.
        </p>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
