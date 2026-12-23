// Display Walls — the pieces of Plaques & Signage (step 6).
//
// A wall's signs are PIECES, one row each: where in the store it goes, which
// rendering shows it, what kind of piece it is, how wide and how high it is
// (two measures in inches, read and shown as a surface's are: measure.ts),
// how many of it are made, what it says, and where it stands on its way — in production, not
// arrived, arrived, arrived with an error, shipped to the client. "Arrived" is
// arrival AT THE MIAMI WAREHOUSE from the printer, before the pallet ships.
// The rules are the database's (wall_signage_*); what is here is the words
// and the counting.

import { plaqueName } from "./plaques";
import type { WallSignageItem } from "./types";

export type SignArrival = WallSignageItem["arrival"];

export const SIGN_ARRIVALS: readonly { key: SignArrival; label: string }[] = [
  { key: "in_production", label: "In production" },
  { key: "not_arrived", label: "Not arrived" },
  { key: "arrived", label: "Arrived" },
  { key: "arrived_with_error", label: "Arrived with error" },
  { key: "shipped_to_client", label: "Shipped to client" },
];

export function arrivalLabel(key: unknown): string {
  if (key === null || key === undefined) return "—";
  return SIGN_ARRIVALS.find((a) => a.key === key)?.label ?? String(key);
}

/**
 * What a piece is called: the store's label, else what plaque it is, else its
 * type, else its place in the list.
 */
export function signName(item: {
  store_label?: unknown;
  label?: unknown;
  type?: unknown;
  position?: unknown;
  plaque_species?: string | null;
  plaque_profile?: string | null;
  plaque_coating?: string | null;
  plaque_texture?: string | null;
}): string {
  const plaque = item.plaque_species
    ? plaqueName({
        plaque_species: item.plaque_species,
        plaque_profile: item.plaque_profile ?? null,
        plaque_coating: item.plaque_coating ?? null,
        plaque_texture: item.plaque_texture ?? null,
      })
    : "";
  const said = [item.store_label, item.label, plaque, item.type]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .find(Boolean);
  return said || `Piece ${String(item.position ?? "?")}`;
}

/** The most of one piece the database takes. */
export const MAX_QUANTITY = 9999;

/**
 * How many of a piece, as typed: a whole number from 1. An emptied field is
 * one again; anything else is not a quantity (null) and is not saved.
 */
export function parseQuantity(text: string): number | null {
  const t = text.trim();
  if (t === "") return 1;
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= MAX_QUANTITY ? n : null;
}

export interface SignCounters {
  /** The rows of the list. */
  pieces: number;
  /** What is made: each piece times its quantity. */
  units: number;
  /** At the warehouse, or already on its way to the client from there. */
  arrived: number;
  /** Still being made, or made and not yet at the warehouse. */
  notArrived: number;
  withError: number;
}

export function signCounters(items: WallSignageItem[]): SignCounters {
  const n = (...keys: SignArrival[]) => items.filter((i) => keys.includes(i.arrival)).length;
  return {
    pieces: items.length,
    units: items.reduce((sum, i) => sum + (i.quantity ?? 1), 0),
    arrived: n("arrived", "shipped_to_client"),
    notArrived: n("in_production", "not_arrived"),
    withError: n("arrived_with_error"),
  };
}

/** "5 pieces · 2 arrived · 2 not arrived · 1 with an error"; "2 pieces, 13 units · …" once a piece is more than one. */
export function countersLine(items: WallSignageItem[]): string {
  const c = signCounters(items);
  if (c.pieces === 0) return "No piece yet";
  return [
    `${c.pieces} piece${c.pieces === 1 ? "" : "s"}${c.units > c.pieces ? `, ${c.units} units` : ""}`,
    c.arrived > 0 && `${c.arrived} arrived`,
    c.notArrived > 0 && `${c.notArrived} not arrived`,
    c.withError > 0 && `${c.withError} with an error`,
  ]
    .filter(Boolean)
    .join(" · ");
}
