// Display Walls — THE PRINTER'S QUOTE as it was read (Andre, 26 Dec 2026).
//
// A model copies what the PDF prints (api/walls/quote-read); what is believed
// of it is decided here, and a person has the last word. Three things are never
// taken as they come: a pickup day before the paper's own date (five of the
// first eight had one), a total its own lines do not add up to, and one price
// for a paper that covers two orders.

import { fullDate } from "./format";
import type { QuoteReading } from "./quote-schema";
import type { WallOrder, WallOrderKind } from "./types";

/** What one PO of the paper comes to, its share of the tax and the shipping in it. */
export interface QuotePart {
  po: string;
  kind: WallOrderKind | null;
  cents: number;
}

export interface QuoteFound {
  number: string;
  /** Empty when none is printed, or when what is printed cannot be right. */
  readyOn: string;
  totalCents: number | null;
  /** Two or more, or none at all. */
  parts: QuotePart[];
  /** What was left empty, and why. */
  warnings: string[];
}

const cents = (n: number | null) => Math.round((n ?? 0) * 100);

function realDay(text: string | null): string | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text ? text : null;
}

/** "Silver brush maxmetal signs" are the plaques; the black signs are cut from styrene ("Polyestyrene", as the printer writes it). */
function kindOf(descriptions: string[]): WallOrderKind | null {
  const metal = descriptions.every((d) => /metal/i.test(d));
  const black = descriptions.every((d) => /styrene/i.test(d));
  return metal === black ? null : metal ? "metal" : "black";
}

function partsOf(r: QuoteReading, totalCents: number): QuotePart[] {
  const lines = r.lines.filter((l) => l.price !== null);
  const sum = lines.reduce((n, l) => n + cents(l.price), 0);
  if (sum <= 0 || sum !== cents(r.subtotal) || lines.some((l) => !l.po?.trim())) return [];
  const pos = [...new Set(lines.map((l) => l.po!.trim()))];
  if (pos.length < 2) return [];
  const parts = pos.map((po) => {
    const own = lines.filter((l) => l.po!.trim() === po);
    return {
      po,
      kind: kindOf(own.map((l) => l.description)),
      cents: Math.round((own.reduce((n, l) => n + cents(l.price), 0) * totalCents) / sum),
    };
  });
  // Rounding leaves a cent over or short: the largest part takes it, so the parts are the total.
  const largest = parts.reduce((a, b) => (b.cents > a.cents ? b : a));
  largest.cents += totalCents - parts.reduce((n, p) => n + p.cents, 0);
  return parts;
}

/** What the form opens with, from what was read. `sentOn` is the day the order went to the printer. */
export function quoteFound(r: QuoteReading, sentOn: string | null): QuoteFound {
  const warnings: string[] = [];

  let readyOn = realDay(r.ready_date) ?? "";
  const dated = realDay(r.quote_date);
  if (readyOn && dated && readyOn < dated) {
    warnings.push(
      `The quote says pickup on ${fullDate(readyOn)}, before its own date, ${fullDate(dated)}. Ask the printer for the day.`,
    );
    readyOn = "";
  } else if (readyOn && sentOn && readyOn < sentOn) {
    warnings.push(
      `The quote says pickup on ${fullDate(readyOn)}, before the order was sent, ${fullDate(sentOn)}. Ask the printer for the day.`,
    );
    readyOn = "";
  }

  let totalCents = r.total !== null && r.total >= 0 ? cents(r.total) : null;
  if (
    totalCents !== null &&
    r.subtotal !== null &&
    cents(r.subtotal) + cents(r.shipping) + cents(r.postage) + cents(r.tax) !== totalCents
  ) {
    warnings.push("The amounts on the quote do not add up to its total as it was read. Look at the PDF and type the price.");
    totalCents = null;
  }

  return {
    number: r.number?.trim().slice(0, 80) ?? "",
    readyOn,
    totalCents,
    parts: totalCents === null ? [] : partsOf(r, totalCents),
    warnings,
  };
}

/**
 * The price each of these orders starts with. One order takes the whole total;
 * of several, an order takes a PO's part only when it is the one order, and
 * that the one part, of its kind.
 */
export function startingPrices(
  found: Pick<QuoteFound, "totalCents" | "parts">,
  orders: readonly Pick<WallOrder, "id" | "kind">[],
): Record<string, string> {
  if (orders.length === 1) return { [orders[0].id]: found.totalCents === null ? "" : dollars(found.totalCents) };
  return Object.fromEntries(
    orders.map((o) => {
      const parts = found.parts.filter((p) => p.kind === o.kind);
      const alone = orders.filter((x) => x.kind === o.kind).length === 1;
      return [o.id, alone && parts.length === 1 ? dollars(parts[0].cents) : ""];
    }),
  );
}

/** 67044 as the price field has it: "670.44". */
export function dollars(n: number): string {
  return (n / 100).toFixed(2);
}
