// Display Walls — a surface's measures.
//
// The database keeps INCHES, a number with two decimals (the prototype kept
// text, so "9ft 7" and "115" could never be compared). People type what they
// read off the tape: 115, 115", 9' 7", 9ft 7.5in. This reads it, and says it
// back in inches with feet beside them.

/** What the column holds: numeric(7,2). */
const MAX_INCHES = 99999.99;

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const FEET = new RegExp(String.raw`^${NUM}\s*(?:'|ft|feet|foot)\s*(?:${NUM}\s*(?:"|in|inch|inches)?)?$`, "i");
const INCHES = new RegExp(String.raw`^${NUM}\s*(?:"|in|inch|inches)?$`, "i");

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Inches from what was typed; null when it is not a measure (or is not above zero). */
export function parseMeasure(text: string): number | null {
  const t = text
    .trim()
    .replace(/[’′‘]/g, "'")
    .replace(/[”″“]/g, '"')
    .replace(",", ".");
  if (!t) return null;
  let inches: number;
  const feet = FEET.exec(t);
  if (feet) {
    inches = Number(feet[1]) * 12 + (feet[2] ? Number(feet[2]) : 0);
  } else {
    const plain = INCHES.exec(t);
    if (!plain) return null;
    inches = Number(plain[1]);
  }
  inches = round2(inches);
  if (!Number.isFinite(inches) || inches <= 0 || inches > MAX_INCHES) return null;
  return inches;
}

/** `115″`, or a dash. */
export function inches(n: number | null | undefined): string {
  return n === null || n === undefined ? "—" : `${round2(Number(n))}″`;
}

/** `115″ · 9′ 7″`: inches as stored, feet beside them once there is a foot. */
export function formatMeasure(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  const total = round2(Number(n));
  if (total < 12) return inches(total);
  const feet = Math.floor(total / 12);
  const rest = round2(total - feet * 12);
  return `${inches(total)} · ${feet}′${rest ? ` ${inches(rest)}` : ""}`;
}

/**
 * A sign piece's size as the team writes it: "20 x 30", "20x30", "9ft x 2ft",
 * "20 by 30" (meeting of 8 Dec — whoever orders the signs writes it that way,
 * and the take-off prints it that way). Read into its two measures, each by
 * the reader above, so the database keeps numbers it can compare. Nothing
 * typed is "empty" (a piece may have no size); anything that is not exactly
 * two measures is null — never guessed.
 */
export function parseSize(text: string): { width_in: number; height_in: number } | null | "empty" {
  const t = text.trim();
  if (!t) return "empty";
  const sides = t.split(/\s*(?:x|×|\bby\b)\s*/i);
  if (sides.length !== 2) return null;
  // "1,000 x 30" is a thousand, not one: a comma followed by three digits is
  // refused rather than read as a decimal.
  if (sides.some((s) => /\d,\d{3}(?!\d)/.test(s))) return null;
  // A unit said once is meant for both sides: "9 x 2ft" is nine feet by two.
  const UNIT = /(ft|feet|foot|'|in|inch|inches|")\s*$/i;
  const bare = (s: string) => /^\d+(?:[.,]\d+)?$/.test(s.trim());
  const [a, b] = sides;
  const unitOf = (s: string) => UNIT.exec(s.trim())?.[1] ?? null;
  const left = bare(a) && unitOf(b) ? `${a.trim()}${unitOf(b)}` : a;
  const right = bare(b) && unitOf(a) ? `${b.trim()}${unitOf(a)}` : b;
  const width_in = parseMeasure(left);
  const height_in = parseMeasure(right);
  if (width_in === null || height_in === null) return null;
  return { width_in, height_in };
}

/** `20″ × 30″`: the size said back; nothing when there is none. */
export function sizeLabel(w: number | null | undefined, h: number | null | undefined): string {
  if ((w === null || w === undefined) && (h === null || h === undefined)) return "";
  return `${inches(w)} × ${inches(h)}`;
}

/**
 * What the size field starts from: the two measures as they would be typed. A
 * piece with only ONE side said (the old form had two fields) shows that side
 * — "20 x" — so leaving the field never empties what was there.
 */
export function sizeTyped(w: number | null | undefined, h: number | null | undefined): string {
  const has = (v: number | null | undefined): v is number => v !== null && v !== undefined;
  if (has(w) && has(h)) return `${w} x ${h}`;
  if (has(w)) return `${w} x`;
  if (has(h)) return `x ${h}`;
  return "";
}
