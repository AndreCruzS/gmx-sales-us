"use client";

// PRINT ORDERS — every order of every project, one line each (Andre with
// Marketing's sheet, 26 Dec 2026). What needs a hand comes first: past
// its day, then awaiting its quote. The rules and the counting are
// lib/walls/order-list.ts; an order is still written in its project, except
// for the one thing said from here every day: it arrived.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { SearchIcon } from "@/components/icons";
import { Pager, usePaged, usePageSize } from "@/components/pager";
import { fetchOrders, orderArrived } from "@/lib/walls/data";
import { shortDate } from "@/lib/walls/format";
import { localDay } from "@/lib/walls/logic";
import {
  filterOrders,
  monthLabel,
  monthsOf,
  orderFigures,
  ordersFoot,
  ordersInScope,
  readyNote,
  seesOrders,
  sortOrders,
  standOf,
  type OrderFigure,
  type OrderRow,
} from "@/lib/walls/order-list";
import { ORDER_KINDS, ORDER_STATE_LABEL, orderKindLabel, orderPieces, piecesLabel, priceLabel } from "@/lib/walls/orders";
import { useWallShell } from "./wall-context";
import { openQuote } from "./wall-quote";
import { wallSections } from "./wall-sidebar";

const FIGURES: { key: OrderFigure; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Not arrived" },
  { key: "late", label: "Past its day" },
  { key: "awaiting", label: "Awaiting quote" },
  { key: "arrived", label: "Arrived" },
];

export function WallOrderList() {
  const { access, defs, board } = useWallShell();
  const pathname = usePathname();
  const allowed = seesOrders(access, defs);
  const [now] = useState(() => new Date());
  const today = localDay(now);
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The order just said to have arrived: said back, with the way to undo it. */
  const [said, setSaid] = useState<{ id: string; code: string } | null>(null);
  const [figure, setFigure] = useState<OrderFigure>("all");
  const [month, setMonth] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    if (allowed && board) setRows(await fetchOrders(board));
  }, [allowed, board]);

  // Read again whenever the board is: on arriving, and when the tab is looked at again.
  useEffect(() => {
    if (!allowed || !board) return;
    let stale = false;
    fetchOrders(board)
      .then((r) => {
        if (!stale) setRows(r);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "The orders could not be loaded");
      });
    return () => {
      stale = true;
    };
  }, [allowed, board]);

  const scope = useMemo(() => ordersInScope(rows ?? [], month, kind), [rows, month, kind]);
  const figures = useMemo(() => orderFigures(scope, today), [scope, today]);
  const shown = useMemo(() => sortOrders(filterOrders(scope, figure, q, today), today), [scope, figure, q, today]);
  const foot = ordersFoot(shown);
  const size = usePageSize(20, 10);
  const { slice, page, pages, from, setPage, total } = usePaged(shown, size);

  async function arrived(o: { id: string; code: string }, on: string | null) {
    setBusy(true);
    setError(null);
    try {
      await orderArrived(o.id, on);
      setSaid(on ? { id: o.id, code: o.code } : null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      setBusy(false);
    }
  }
  function openPdf(path: string) {
    setError(null);
    openQuote(path).catch((e: unknown) => setError(e instanceof Error ? e.message : "The quote could not be opened"));
  }

  if (!allowed) {
    return (
      <div className="dw-page">
        <Link href="/walls" className="dw-link dw-back">
          ‹ Projects
        </Link>
        <p className="dw-note">The print orders are for the people of Plaques &amp; Signage.</p>
      </div>
    );
  }

  return (
    <div className="dw-page" aria-busy={busy}>
      {!access.wallOnly && (
        <nav className="dw-tabs" aria-label="Display Walls sections">
          {wallSections(pathname, true).map((s) => (
            <Link key={s.href} href={s.href} className="chip" aria-pressed={s.active}>
              {s.label}
            </Link>
          ))}
        </nav>
      )}
      <Link href="/walls" className="dw-link dw-back">
        ‹ Projects
      </Link>
      <header className="dw-head">
        <h1 className="t-page">Print orders</h1>
      </header>

      <div className="dw-kpis dw-po-figs" role="group" aria-label="Narrow the list by a figure">
        {FIGURES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className="dw-kpi"
            aria-pressed={figure === key}
            data-warn={(key === "late" && figures.late > 0) || undefined}
            onClick={() => setFigure(figure === key ? "all" : key)}
          >
            <span className="fig-xl">
              {figure === key ? <span className="hl">{figures[key]}</span> : figures[key]}
            </span>
            <span className="dw-kpi-label">{label}</span>
          </button>
        ))}
      </div>

      <div className="dw-filters">
        <div className="chip-row dw-filter-chips">
          <ChipSelect
            label="Narrow to the month it was sent"
            allLabel="Every month"
            value={month}
            options={monthsOf(rows ?? []).map((m) => ({
              id: m,
              label: monthLabel(m),
              hint: String(ordersInScope(rows ?? [], m, kind).length),
            }))}
            onChange={setMonth}
          />
          <ChipSelect
            label="Narrow to one kind"
            allLabel="Every kind"
            value={kind}
            options={ORDER_KINDS.map((k) => ({
              id: k.key,
              label: k.label,
              hint: String(ordersInScope(rows ?? [], month, k.key).length),
            }))}
            onChange={setKind}
          />
        </div>
        <label className="search-field dw-search">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Search a project, an order or a quote"
            aria-label="Search a project, an order or a quote"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      {said && (
        <p className="dw-po-said" role="status">
          <span>
            <span className="dw-po-fig">{said.code}</span> arrived today.
          </span>
          <button type="button" className="dw-link" disabled={busy} onClick={() => void arrived(said, null)}>
            Undo
          </button>
        </p>
      )}

      {rows === null ? (
        !error && (
          <p className="dw-note" aria-busy="true">
            Loading the orders…
          </p>
        )
      ) : shown.length === 0 ? (
        <p className="dw-note">
          {rows.length === 0 ? "No print order yet. They are made on step 6 of a project." : "No order like that."}
        </p>
      ) : (
        <>
          <div className="dw-po-list" role="table" aria-label="Print orders">
            <div className="dw-po-head dw-label" role="row">
              <span role="columnheader">Order</span>
              <span role="columnheader">Sent</span>
              <span role="columnheader">Quote</span>
              <span role="columnheader">Ready</span>
              <span role="columnheader" className="dw-num">
                Price
              </span>
              <span role="columnheader" aria-label="Arrived" />
            </div>
            {slice.map((o) => (
              <Row
                key={o.id}
                order={o}
                today={today}
                now={now}
                busy={busy}
                onArrived={() => void arrived(o, today)}
                onOpen={openPdf}
              />
            ))}
          </div>
          <p className="dw-po-foot">
            <span>
              <span className="dw-po-fig">{foot.count}</span> order{foot.count === 1 ? "" : "s"},{" "}
              <strong className="dw-po-fig">{priceLabel(foot.total)}</strong>
            </span>
            {foot.unpriced > 0 && (
              <span>
                <span className="dw-po-fig">{foot.unpriced}</span> with no price yet
              </span>
            )}
          </p>
          {pages > 1 && (
            <Pager
              className="dw-pager"
              page={page}
              pages={pages}
              from={from}
              shown={slice.length}
              total={total}
              status={`${from + 1}–${from + slice.length} of ${total} orders · page ${page + 1} of ${pages}`}
              onPage={setPage}
            />
          )}
        </>
      )}
    </div>
  );
}

function Row({
  order: o,
  today,
  now,
  busy,
  onArrived,
  onOpen,
}: {
  order: OrderRow;
  today: string;
  now: Date;
  busy: boolean;
  onArrived: () => void;
  onOpen: (path: string) => void;
}) {
  const stand = standOf(o, today);
  const note = readyNote(o, today);
  return (
    <div className="dw-po-row" role="row" data-stand={stand}>
      <span role="cell" className="dw-po-order">
        <Link href={`/walls/${o.wall_id}?step=signage`} className="dw-po-name">
          {o.project}
        </Link>
        <span className="dw-row-meta">
          <span className="dw-po-code">{o.code}</span> · {orderKindLabel(o.kind)} · {piecesLabel(orderPieces(o))}
        </span>
        {o.name && <span className="dw-row-meta">{o.name}</span>}
      </span>
      <span role="cell" className="dw-po-cell">
        <span className="dw-label dw-po-label">Sent</span>
        <span className="dw-po-fig">{o.sent_on ? shortDate(o.sent_on, now) : "—"}</span>
      </span>
      <span role="cell" className="dw-po-cell dw-po-quote">
        <span className="dw-label dw-po-label">Quote</span>
        {o.quote ? (
          <button type="button" className="dw-link dw-po-fig" onClick={() => onOpen(o.quote!.path)}>
            {o.quote_no ?? "Open"}
          </button>
        ) : o.quote_no ? (
          <span className="dw-po-fig">{o.quote_no}</span>
        ) : o.sent_on && !o.arrived_on && !o.finished ? (
          <span className="dw-po-waits">Awaiting</span>
        ) : (
          "—"
        )}
      </span>
      <span role="cell" className="dw-po-cell dw-po-ready">
        <span className="dw-label dw-po-label">Ready</span>
        <span className="dw-po-fig">{o.ready_on ? shortDate(o.ready_on, now) : "—"}</span>
        {note && <span className="dw-row-meta">{note}</span>}
      </span>
      <span role="cell" className="dw-po-cell dw-po-price">
        <span className="dw-label dw-po-label">Price</span>
        <span className="dw-po-fig">{priceLabel(o.price)}</span>
      </span>
      <span role="cell" className="dw-po-act">
        {stand === "arrived" ? (
          `Arrived ${shortDate(o.arrived_on, now)}`
        ) : stand === "closed" ? (
          "Project finished"
        ) : stand === "draft" ? (
          ORDER_STATE_LABEL.draft
        ) : (
          <button type="button" className="dw-upload-btn" disabled={busy} onClick={onArrived}>
            It arrived
          </button>
        )}
      </span>
    </div>
  );
}
