// Display Walls — READING THE SIGNS OUT OF A TAKE-OFF (Andre with Gabriela
// Traya, 23 Dec 2026).
//
// Architecture's take-off ends in a table of two columns, "Sign" and "Size".
// A row whose size reads "Metal Sign" is a metal plaque, named by its wood
// ("Ayous Ebony T&G Nickel Gap"); any other row is a sign made for the store,
// with its size ("19’ 3/16” x 11”") or "TBD". Marketing used to copy that
// table by hand into a checklist. Here it is read, as the table itself says
// it, and what the reading had to GUESS is marked for a person to look at:
//
//   * HOW MANY. One of each, unless the row says so ("2 Pcs").
//   * THE PROFILE. The take-off calls the profiles by its own words. "T&G
//     Nickel Gap" is, by the house's habit, "T&G V-Joint - Nickel Gap" (the
//     square-back one is rarely asked for). A word the reference has no single
//     profile for ("Fluted") is left unsaid, to be chosen.
//   * THE COATING. A coating's name is taken as it is. "Natural" is not one
//     thing (a conditioner, the natural tone, or nothing at all): the plaque
//     is read bare and marked.
//
// The text comes from pdf.js as loose pieces, each with where it sits on the
// page. Nothing here touches pdf.js: `readTakeoffSigns` takes the pieces.

import { PLAQUE_SPECIES_NAMES, PLAQUE_TEXTURES, coatingsOf, profilesOf } from "./plaques";

/** One piece of text of a page: what it says and where its left end and its baseline are, in points. */
export interface PageText {
  s: string;
  x: number;
  y: number;
}

export interface ReadSign {
  plaque_species: string | null;
  plaque_profile: string | null;
  plaque_coating: string | null;
  plaque_texture: string | null;
  /** A store's sign: what it is called. Null for a plaque. */
  content: string | null;
  width_in: number | null;
  height_in: number | null;
  quantity: number;
  /** The take-off's own words for the row. */
  said: string;
  /** The reading was a guess, or left something unsaid. */
  needs_check: boolean;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const FEET = "['’′‘`´]";
const INCH = '(?:["”″“]|\'\'|’’)';

/**
 * One measure as the take-off writes it, in inches: "19’ 3/16”", "2’ 11”",
 * "11”", "6’", "1’3”". Null when it is not a measure.
 */
export function readMeasure(raw: string): number | null {
  const t = squash(raw);
  const m = new RegExp(
    `^(?:(\\d+(?:[.,]\\d+)?)\\s*${FEET})?\\s*(?:(\\d+(?:[.,]\\d+)?)?\\s*(?:(\\d+)\\s*/\\s*(\\d+))?\\s*${INCH})?$`,
  ).exec(t);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) return null;
  const num = (v: string | undefined) => (v === undefined ? 0 : Number(v.replace(",", ".")));
  const frac = m[3] !== undefined && Number(m[4]) > 0 ? Number(m[3]) / Number(m[4]) : 0;
  const inches = num(m[1]) * 12 + num(m[2]) + frac;
  return inches > 0 && Number.isFinite(inches) ? Math.round(inches * 100) / 100 : null;
}

/** "39’ 9” x 2’ 11”" → the two measures, as written (the first, then the second). */
export function readSize(raw: string): { width_in: number; height_in: number } | null {
  const parts = squash(raw).split(/\s*[x×]\s*/i);
  if (parts.length !== 2) return null;
  const w = readMeasure(parts[0]);
  const h = readMeasure(parts[1]);
  return w !== null && h !== null ? { width_in: w, height_in: h } : null;
}

/** "2 Pcs", "3pcs", "4 diferent pieces": how many, and the words without it. */
export function readQuantity(raw: string): { quantity: number | null; rest: string } {
  const m = /(\d{1,4})\s*(?:[a-z]+\s+)?(?:pcs?|pieces?)\b\.?/i.exec(raw);
  if (!m) return { quantity: null, rest: squash(raw) };
  const n = Number(m[1]);
  return { quantity: n >= 1 ? n : null, rest: squash(raw.replace(m[0], " ")) };
}

/** Takes `words` out of `text` where they stand as whole words; null when they do not. */
function take(text: string, words: string): string | null {
  const esc = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const re = new RegExp(`(^|\\s)${esc}(?=\\s|$)`, "i");
  return re.test(text) ? squash(text.replace(re, " ")) : null;
}

const longestFirst = (list: readonly string[]) => [...list].sort((a, b) => b.length - a.length);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9#/]+/g, " ").trim();

/**
 * The profile the take-off's words mean, for a species: the reference's own
 * name when the words are it, the house's habit for "nickel gap", else none.
 */
export function readProfile(species: string, words: string): { profile: string | null; sure: boolean } {
  const has = profilesOf(species);
  const w = plain(words);
  if (!w) return { profile: null, sure: false };
  const exact = has.find((p) => plain(p) === w);
  // The take-off's "T&G Nickel Gap" (or plain "Nickel Gap") is the V-joint one, by habit.
  // Where a species also has a profile called just that (Clear Radiata), the plain words
  // could be either: the habit is kept, and a person looks at it.
  if (/^(t g )?nickel gap$/.test(w) && has.includes("T&G V-Joint - Nickel Gap")) {
    return { profile: "T&G V-Joint - Nickel Gap", sure: !exact };
  }
  if (exact) return { profile: exact, sure: true };
  return { profile: null, sure: false };
}

/** A plaque, from its name in the take-off: "Scandinavian White Oak T&G Nickel Gap". */
export function readPlaque(name: string): Omit<ReadSign, "quantity" | "said" | "content" | "width_in" | "height_in"> {
  let rest = squash(name);
  let species: string | null = null;
  for (const s of longestFirst(PLAQUE_SPECIES_NAMES)) {
    const left = take(rest, s);
    // The species opens the name: "Ayous Natural" is a coating further in.
    if (left !== null && new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`, "i").test(rest)) {
      species = s;
      rest = left;
      break;
    }
  }
  if (!species) {
    return { plaque_species: null, plaque_profile: null, plaque_coating: null, plaque_texture: null, needs_check: true };
  }
  let check = false;
  let texture = "None";
  for (const t of longestFirst(PLAQUE_TEXTURES.filter((x) => x !== "None"))) {
    const left = take(rest, t);
    if (left !== null) {
      texture = t;
      rest = left;
      break;
    }
  }
  let coating = "None";
  for (const c of longestFirst(coatingsOf(species).filter((x) => x !== "None" && x !== "Natural"))) {
    const left = take(rest, c);
    if (left !== null) {
      coating = c;
      rest = left;
      break;
    }
  }
  // "Natural" alone is three things in this house, though there is a plaque that
  // says just that: read bare, and looked at.
  const natural = take(rest, "Natural");
  if (natural !== null && coating === "None") {
    rest = natural;
    check = true;
  }
  const { profile, sure } = readProfile(species, rest);
  return {
    plaque_species: species,
    plaque_profile: profile,
    plaque_coating: coating,
    plaque_texture: texture,
    needs_check: check || !sure,
  };
}

interface Line {
  s: string;
  y: number;
}

/**
 * The signs a take-off lists, in the order it lists them; none when it has no
 * "Sign / Size" table. `pages` is the document's text, a page after the other.
 */
export function readTakeoffSigns(pages: readonly (readonly PageText[])[]): ReadSign[] {
  // The table's head: "Sign" with "Size" beside it, on one line.
  let at = -1;
  let head: { y: number; signX: number; sizeX: number } | null = null;
  for (let p = 0; p < pages.length && !head; p += 1) {
    for (const a of pages[p]) {
      if (!/^signs?$/i.test(a.s.trim())) continue;
      const b = pages[p].find((o) => /^size$/i.test(o.s.trim()) && Math.abs(o.y - a.y) <= 4 && o.x > a.x);
      if (b) {
        at = p;
        head = { y: a.y, signX: a.x, sizeX: b.x };
        break;
      }
    }
  }
  if (!head) return [];
  // Left of this a piece of text is a name, right of it a size. Both columns
  // are centred, so the names' own left ends wander; the sizes' hardly do.
  const split = head.sizeX - 50;
  const far = head.sizeX + 170;

  const out: ReadSign[] = [];
  for (let p = at; p < pages.length; p += 1) {
    const items = pages[p].filter((i) => i.s.trim() && (p > at || i.y < head.y - 4) && i.x < far);
    const sizes = items.filter((i) => i.x >= split).sort((a, b) => b.y - a.y);
    const names = items.filter((i) => i.x < split).sort((a, b) => b.y - a.y);
    // A page with nothing in the size column is past the table.
    if (sizes.length === 0) {
      if (p > at) break;
      continue;
    }
    // A size written on two lines is one cell.
    const cells: { y: number; lines: Line[]; names: Line[] }[] = [];
    for (const s of sizes) {
      const last = cells[cells.length - 1];
      if (last && Math.abs(last.lines[last.lines.length - 1].y - s.y) <= 14) last.lines.push({ s: s.s, y: s.y });
      else cells.push({ y: s.y, lines: [{ s: s.s, y: s.y }], names: [] });
    }
    for (const c of cells) c.y = c.lines.reduce((sum, l) => sum + l.y, 0) / c.lines.length;
    // A name belongs to the size it stands nearest to: it may be one line or
    // three, above and below the size's own line.
    for (const n of names) {
      let best = cells[0];
      for (const c of cells) if (Math.abs(c.y - n.y) < Math.abs(best.y - n.y)) best = c;
      if (Math.abs(best.y - n.y) <= 60) best.names.push({ s: n.s, y: n.y });
    }
    for (const c of cells) {
      const sizeText = squash(c.lines.map((l) => l.s).join(" "));
      const nameText = squash(c.names.map((l) => l.s).join(" "));
      if (!nameText) continue;
      const fromName = readQuantity(nameText);
      const fromSize = readQuantity(sizeText);
      const quantity = fromName.quantity ?? fromSize.quantity ?? 1;
      const said = squash(`${nameText} — ${sizeText}`).slice(0, 300);
      if (/^metal\s+signs?$/i.test(fromSize.rest)) {
        const plaque = readPlaque(fromName.rest);
        // A wood the reference does not know is kept by its name, to be looked at.
        out.push({
          ...plaque,
          content: plaque.plaque_species ? null : fromName.rest || null,
          width_in: null,
          height_in: null,
          quantity,
          said,
        });
        continue;
      }
      const size = readSize(fromSize.rest);
      out.push({
        plaque_species: null,
        plaque_profile: null,
        plaque_coating: null,
        plaque_texture: null,
        content: fromName.rest || null,
        width_in: size?.width_in ?? null,
        height_in: size?.height_in ?? null,
        quantity,
        said,
        // A size that is "TBD", words where a size should be, or a side under
        // three inches (the take-offs mistake the inch mark for the foot's) is looked at.
        needs_check: size === null || Math.min(size.width_in, size.height_in) < 3,
      });
    }
  }
  return out;
}

/** "12 metal plaques and 4 signs": what a reading found, for the screen to say. */
export function readSummary(rows: readonly ReadSign[]): string {
  const plaques = rows.filter((r) => r.plaque_species !== null).length;
  const signs = rows.length - plaques;
  const part = (n: number, one: string, many: string) => (n === 0 ? null : `${n} ${n === 1 ? one : many}`);
  return [part(plaques, "metal plaque", "metal plaques"), part(signs, "sign", "signs")].filter(Boolean).join(" and ");
}
