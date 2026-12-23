// Display Walls — THE SIGN CHECKLIST's words and counting (step 5, Marketing).
//
// The checklist is the project's sign pieces, read as Marketing reads them:
// the METAL PLAQUES (what plaque each is) and the SIGNS made for the store
// (what they say, their size). It is signed by the take-off's approval lines,
// and LOCKS when the last of them is signed (the database decides: the
// project's detail says signs_locked_at). What is here is what a screen says
// of it.

import { documents, type WallDocument } from "./files";
import { parseMeasure } from "./measure";
import { isPlaque, plaqueExists } from "./plaques";
import type { WallFile, WallSignageItem, WallTakeoffLine } from "./types";

export function splitSigns(items: readonly WallSignageItem[]): { plaques: WallSignageItem[]; signs: WallSignageItem[] } {
  return { plaques: items.filter((i) => isPlaque(i)), signs: items.filter((i) => !isPlaque(i)) };
}

/** "12 kinds · 14 pieces": rows, and the quantities added up. */
export function countLine(items: readonly WallSignageItem[]): string {
  if (items.length === 0) return "none yet";
  const pieces = items.reduce((n, i) => n + (i.quantity || 1), 0);
  return `${items.length} kind${items.length === 1 ? "" : "s"} · ${pieces} piece${pieces === 1 ? "" : "s"}`;
}

/** What still stands between a row and the printer: said in a few words, or null. */
export function rowTrouble(item: WallSignageItem): string | null {
  if (isPlaque(item)) {
    if (!item.plaque_profile) return "Choose the profile";
    if (
      !plaqueExists({
        plaque_species: item.plaque_species ?? null,
        plaque_profile: item.plaque_profile ?? null,
        plaque_coating: item.plaque_coating ?? null,
        plaque_texture: item.plaque_texture ?? null,
      })
    ) {
      return "Not a plaque of the reference";
    }
  } else if (item.width_in === null || item.height_in === null) {
    return item.needs_check ? "Check the size" : "No size yet";
  }
  return item.needs_check ? "Check against the take-off" : null;
}

export interface SignedState {
  of: number;
  signed: number;
  /** Every line is signed, and there is at least one. */
  all: boolean;
}

export function signedState(lines: readonly WallTakeoffLine[]): SignedState {
  const signed = lines.filter((l) => l.checked_at !== null).length;
  return { of: lines.length, signed, all: lines.length > 0 && signed === lines.length };
}

/** The newest take-off that is a PDF: the one the "Sign / Size" table is read from. */
export function takeoffToRead(files: readonly WallFile[]): WallDocument | null {
  const docs = documents(files.filter((f) => f.kind === "takeoff")).filter(
    (d) => d.current.mime_type === "application/pdf",
  );
  if (docs.length === 0) return null;
  return [...docs].sort((a, b) => b.current.created_at.localeCompare(a.current.created_at))[0];
}

/** The files Design made for the signs: Marketing's two drawers of material, newest version of each. */
export function designFiles(files: readonly WallFile[]): WallDocument[] {
  return documents(files.filter((f) => f.kind === "marketing" || f.kind === "final_marketing"));
}

/**
 * A sign from the file Design made for it. Its name is the file's, without
 * the date, the house's prefixes and the designer's marks; its size is read
 * from the name when the name says it ("…_8ft-3in-x-1ft-8in_v1_FL.png",
 * "…_20ft x 1ft 2,9375in_v1_FL.pdf").
 */
export function signFromFile(fileName: string): { content: string; width_in: number | null; height_in: number | null } {
  const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, "");
  const one = String.raw`\d+(?:[.,]\d+)?\s*(?:ft|in)(?:[\s-]*\d+(?:[.,]\d+)?\s*in)?`;
  const m = new RegExp(`(${one})[\\s_-]*x[\\s_-]*(${one})`, "i").exec(base);
  const measure = (raw: string) => parseMeasure(raw.replace(/-/g, " ").replace(/\s+/g, " ").trim());
  const width_in = m ? measure(m[1]) : null;
  const height_in = m ? measure(m[2]) : null;
  const content = (m ? base.replace(m[0], " ") : base)
    .replace(/^\d{6}[\s_-]+/, "")
    .replace(/(^|[\s_-])v\d+(?=$|[\s_-])/gi, " ")
    .replace(/(^|[\s_-])(FL|GT)(?=$|[\s_-])/g, " ")
    .replace(/(^|[\s_-])(PRINT|MAXIMO|SIGNS?|PDV)(?=$|[\s_-])/gi, " ")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s-]+|[\s-]+$/g, "");
  return { content: content || base, width_in: width_in && height_in ? width_in : null, height_in: width_in && height_in ? height_in : null };
}
