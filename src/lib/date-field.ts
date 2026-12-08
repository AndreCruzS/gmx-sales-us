// The date field's arithmetic, pure: no clock is read here. A day is always a
// string YYYY-MM-DD, the shape <input type="date"> reads and writes.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day written YYYY-MM-DD (Feb 30 is not one). */
export function isIsoDate(s: string | null | undefined): s is string {
  const m = s ? ISO.exec(s) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(Date.UTC(y, mo - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d;
}

/**
 * A day before the minimum becomes the minimum. Anything that is not a day is
 * returned as it is: the field keeps showing it and the caller refuses it.
 */
export function clampToMin(value: string | null, min?: string | null): string | null {
  if (!isIsoDate(value) || !isIsoDate(min)) return value;
  return value < min ? min : value;
}

/** The day a moment falls on in a zone (the viewer's own when none is given or it is unknown). */
export function todayIso(now: Date, timeZone?: string): string {
  const pick = (tz?: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  try {
    return pick(timeZone);
  } catch {
    return pick();
  }
}
