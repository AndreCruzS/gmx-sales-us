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
