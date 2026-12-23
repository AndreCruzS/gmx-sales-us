// Display Walls — THE METAL PLAQUES' ART, and the one PDF of them the printer
// gets (Gabriela Traya, 23 Dec 2026).
//
// The printer asked for the metal plaques in a single document. It has ONE
// PAGE A PIECE: two of a plaque are two pages, as in the orders Marketing has
// always sent (its order 84617: sixteen pages, quoted as sixteen signs). Each
// page is the art as it is kept, crop marks and all; nothing is redrawn.

import { isPlaque, plaqueName, type PlaqueWords } from "./plaques";
import type { WallSignageItem } from "./types";

/** A plaque that has art, and where it is. */
export interface PlaqueArt {
  species: string;
  profile: string;
  coating: string;
  texture: string;
  art_path: string;
  thumb_path: string;
}

export function plaqueWords(item: Partial<PlaqueWords>): PlaqueWords {
  return {
    plaque_species: item.plaque_species ?? null,
    plaque_profile: item.plaque_profile ?? null,
    plaque_coating: item.plaque_coating ?? null,
    plaque_texture: item.plaque_texture ?? null,
  };
}

/** A plaque's four words as one key; null while its wood or profile is not said. */
export function plaqueKey(p: Partial<PlaqueWords>): string | null {
  if (!p.plaque_species || !p.plaque_profile) return null;
  return [p.plaque_species, p.plaque_profile, p.plaque_coating ?? "None", p.plaque_texture ?? "None"].join("|");
}

export function artByKey(rows: readonly PlaqueArt[]): Record<string, PlaqueArt> {
  return Object.fromEntries(rows.map((r) => [[r.species, r.profile, r.coating, r.texture].join("|"), r]));
}

export interface PlaqueOrder {
  /** Each art and how many pages of it, in the checklist's order. */
  pages: { path: string; count: number }[];
  /** How many plaques the project asks for, with art or without. */
  pieces: number;
  /** How many of them the PDF holds: its pages. */
  covered: number;
  /** The ones it cannot hold, by name. */
  missing: string[];
}

export function plaqueOrder(items: readonly WallSignageItem[], art: Record<string, PlaqueArt>): PlaqueOrder {
  const out: PlaqueOrder = { pages: [], pieces: 0, covered: 0, missing: [] };
  for (const item of items) {
    if (!isPlaque(item)) continue;
    const count = Math.max(1, item.quantity || 1);
    out.pieces += count;
    const found = art[plaqueKey(item) ?? ""];
    if (found) {
      out.pages.push({ path: found.art_path, count });
      out.covered += count;
    } else {
      const unsaid = item.plaque_profile ? "" : ", its profile not chosen";
      out.missing.push(`${plaqueName(plaqueWords(item))}${count > 1 ? ` (${count})` : ""}${unsaid}`);
    }
  }
  return out;
}

/** The arts, one after the other, `count` pages of each. The art's own pages are copied, boxes and all. */
export async function mergePlaques(parts: readonly { bytes: Uint8Array; count: number }[]): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(part.bytes);
    // One copy call for all of a plaque's pages: what is drawn is stored once.
    const pages = await out.copyPages(src, Array.from({ length: part.count }, () => 0));
    for (const p of pages) out.addPage(p);
  }
  return out.save();
}

/** "DW-004 Lowe's Houston - metal plaques.pdf", with nothing a computer refuses in a name. */
export function plaqueFileName(code: string, account: string): string {
  return `${code} ${account} - metal plaques.pdf`.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ");
}
